// The grammar flow of the chat: the module list, a topic menu, rounds (prompts, answers, «Не знаю», stop).
//
// A round of the bot surface is always in grammar_rounds (GrammarService). The chat keeps only what it needs to read a
// typed text: bot_state.grammar_item_id, the item of the prompt it delivered, and grammar_message_id, the message that
// still carries that prompt's buttons. A text is an answer only while such a prompt is open (routing rule 6).
// Words and grammar are exclusive per chat: starting one ends the other (the services do it; the chat also shows the
// summary of a words session that ends this way).
import { InputFile } from 'grammy';
import {
  GRAMMAR_COPY,
  clockSvg,
  getGrammarItem,
  type GrammarAnswerResult,
  type GrammarExercise,
  type GrammarExerciseKind,
  type GrammarRoundMode,
  type GrammarRoundState,
  type GrammarTopicDetail,
  type ModuleWordDto,
  type ModuleWordGroup,
} from '@words/core';
import type { BotDeps } from '../../contracts';
import { isAppError } from '../../errors';
import type { NoSessionDetails } from '../../errors';
import type { BotContext, Toast } from '../context';
import * as kb from '../keyboards';
import { M } from '../messages';
import { edit, send, sendPhoto, stripKeyboard } from '../telegram';
import type { TrainingFlow } from './training';

export interface GrammarFlow {
  /** `/modules` and the list button: the modules as a new message. */
  list(ctx: BotContext): Promise<void>;
  /** A topic: its menu replaces the pressed message. */
  topic(ctx: BotContext, topicId: string, pressedId: number): Promise<Toast | undefined>;
  /** An exercise: its menu replaces the pressed topic message (continue, mistakes, resume). */
  exercise(ctx: BotContext, topicId: string, exercise: GrammarExerciseKind, pressedId: number): Promise<Toast | undefined>;
  /** A round of an exercise (continue or mistakes) or of the weak forms of the module, as a new round. */
  start(ctx: BotContext, topicId: string, exercise: GrammarExerciseKind, mode: GrammarRoundMode): Promise<Toast | undefined>;
  /** «Продовжити»: the open round of the exercise is shown again; without one, the exercise menu. */
  resume(ctx: BotContext, topicId: string, exercise: GrammarExerciseKind, pressedId: number): Promise<Toast | undefined>;
  /** The reference table of a topic, as a new message. */
  reference(ctx: BotContext, topicId: string, plural: boolean): Promise<Toast | undefined>;
  /** The vocabulary of a module, as a new message. */
  words(ctx: BotContext, topicId: string): Promise<Toast | undefined>;
  /** A variant (режим) button of a topic menu: the setting changes (for the web too), the pressed menu shows it. */
  variant(ctx: BotContext, topicId: string, variant: string, pressedId: number): Promise<Toast | undefined>;
  /**
   * «Додати всі» (no group) or «➕ <group>» (`group`): the words the user does not have (of that group) become cards;
   * the pressed words message shows the new counts.
   */
  addWords(ctx: BotContext, topicId: string, pressedId: number, group?: ModuleWordGroup): Promise<Toast | undefined>;
  /** «Не знаю» on the prompt of `itemId`, pressed on message `pressedId`. */
  reveal(ctx: BotContext, itemId: string, pressedId: number): Promise<Toast | undefined>;
  /** The stop button (`pressedId`) and `/stop`-like use. */
  stop(ctx: BotContext, pressedId?: number): Promise<Toast | undefined>;
  /**
   * A text that reached routing rule 6. true = it was taken by a grammar round (answered, or it ended the round);
   * false = no grammar prompt is open, so the text goes on to the words.
   */
  tryAnswer(ctx: BotContext, text: string): Promise<boolean>;
}

const STALE: Toast = { text: M.staleButton };

/** How many words of each group the user does not have yet (the counts of the group buttons). */
function availableByGroup(words: readonly ModuleWordDto[]): Record<ModuleWordGroup, number> {
  const counts: Record<ModuleWordGroup, number> = { verbs: 0, phrases: 0, words: 0 };
  for (const word of words) if (word.status === 'available') counts[word.group] += 1;
  return counts;
}

/** The progress of the open round when it is a round of this exercise, else null. */
function activeProgressOf(state: GrammarRoundState, topicId: string, exercise: GrammarExerciseKind): { answered: number; total: number } | null {
  if (state.status !== 'active' || state.topic !== topicId || state.exercise !== exercise) return null;
  return { answered: state.progress.answered, total: state.progress.total };
}

/** The codes that mean "this button or this text belongs to something that is over". */
const STALE_CODES = new Set(['not_found', 'stale_question']);

export function createGrammarFlow({ services, clockImage, logger }: BotDeps, training: TrainingFlow): GrammarFlow {
  const { grammar, botState, cards } = services;
  /**
   * The Telegram file_id of each picture sent before (a dial position 'dial:h%12:m', a scene or a place 'scene:<item id>'):
   * the same picture is not uploaded twice. Memory only: 720 dials, 36 scenes and 56 places at most, an upload after a
   * restart is cheap.
   */
  const pictureFiles = new Map<string, string>();

  /**
   * Sends the SVG of `svg()` as a PNG photo with `caption` (uploaded once per `key`, then by its file_id). Returns the
   * message id, or null when no picture can be sent (no renderer, a render or upload failure): the caller sends text.
   */
  async function sendPicture(
    ctx: BotContext, key: string, svg: () => string, caption: string, extra: Parameters<typeof send>[2] = {},
  ): Promise<number | null> {
    if (clockImage === undefined) return null;
    try {
      const cached = pictureFiles.get(key);
      if (cached !== undefined) return (await sendPhoto(ctx, cached, caption, extra)).message_id;
      const png = clockImage.render(svg());
      const message = await sendPhoto(ctx, new InputFile(Buffer.from(png), 'picture.png'), caption, extra);
      const fileId = message.photo.at(-1)?.file_id;
      if (fileId !== undefined) pictureFiles.set(key, fileId);
      return message.message_id;
    } catch (error) {
      logger.warn({ err: error }, `${key.startsWith('dial:') ? 'clock' : 'scene'} image not sent, falling back to text`);
      return null;
    }
  }

  /** The dial at h:mm as a photo (sendPicture). */
  const sendDial = (ctx: BotContext, h: number, m: number, caption: string, extra: Parameters<typeof send>[2] = {}): Promise<number | null> =>
    sendPicture(ctx, `dial:${h % 12}:${m}`, () => clockSvg(h, m, { size: 512 }), caption, extra);

  /** The exercise menu, as an edit of the pressed message; STALE for an unknown topic or exercise. */
  async function exerciseMenu(ctx: BotContext, topicId: string, exercise: GrammarExerciseKind, pressedId: number): Promise<Toast | undefined> {
    let detail;
    try {
      detail = grammar.topic(ctx.user.id, topicId);
    } catch (error) {
      if (isAppError(error) && STALE_CODES.has(error.code)) return STALE;
      throw error;
    }
    const item: GrammarExercise | undefined = detail.exercises.find((e) => e.kind === exercise);
    if (item === undefined) return STALE;
    const active = activeProgressOf(grammar.state(ctx.user.id, 'bot'), topicId, exercise);
    await edit(ctx, pressedId, M.gExercise(detail, item), { reply_markup: kb.grammarExercise(detail, item, active) });
    return undefined;
  }

  /** The title and counts of a topic and its words; both reads are refused for an unknown topic (STALE_CODES). */
  function vocabulary(uid: number, topicId: string): { detail: GrammarTopicDetail; words: ModuleWordDto[] } {
    return { detail: grammar.topic(uid, topicId), words: grammar.words(uid, topicId).words };
  }

  /** The open prompt loses its buttons; the chat forgets it. */
  async function retire(ctx: BotContext): Promise<void> {
    const uid = ctx.user.id;
    const st = botState.get(uid);
    if (st.grammarMessageId === null && st.grammarItemId === null) return;
    await stripKeyboard(ctx, st.grammarMessageId);
    botState.setGrammarPrompt(uid, null, null);
  }

  /** The prompt of an active round: a new message at the bottom; the previous prompt loses its buttons. */
  async function sendPrompt(ctx: BotContext, state: Extract<GrammarRoundState, { status: 'active' }>): Promise<void> {
    const uid = ctx.user.id;
    const title = M.gExerciseTitle(state.topic, state.exercise);
    const extra = { reply_markup: kb.grammarPrompt(state.current.itemId) };
    const q = state.current;
    // «Годинник» shows the dial as a photo with the prompt as its caption; without a picture, the hands in words.
    // «Хто перед тобою?» shows the scene the web draws; «Картинка» (a place) shows its drawing the same way. Without a
    // picture, the emoji and the label (the sentence and the noun) carry it.
    const photoId = q.exercise === 'clock-face'
      ? await sendDial(ctx, q.h, q.m, M.gPrompt(state, title, { photo: true }), extra)
      : q.exercise === 'scene' || q.exercise === 'place'
        ? await sendPicture(ctx, `scene:${q.itemId}`, () => q.svg, M.gPrompt(state, title, { photo: true }), extra)
        : null;
    const messageId = photoId ?? (await send(ctx, M.gPrompt(state, title), extra)).message_id;
    await stripKeyboard(ctx, botState.get(uid).grammarMessageId);
    botState.setGrammarPrompt(uid, state.current.itemId, messageId);
  }

  /** The next thing a round shows: the next prompt, or the summary of a round that is finished. */
  async function show(ctx: BotContext, state: GrammarRoundState): Promise<void> {
    if (state.status === 'active') {
      await sendPrompt(ctx, state);
      return;
    }
    await retire(ctx);
    if (state.status === 'finished') {
      const { summary } = state;
      await send(ctx, M.gSummary(summary, false), { reply_markup: kb.grammarSummary(summary.topic, summary.exercise, summary.weak.length > 0) });
    }
  }

  /**
   * One message with the verdict, then the next prompt or the summary. «Чому» follows a wrong answer and every answer
   * of the GRAMMAR_ALWAYS_WHY kinds. A retry (digits in a words exercise …) only says what to change: the prompt stays
   * open, and the next text is an answer to it again.
   */
  async function answered(ctx: BotContext, result: GrammarAnswerResult): Promise<void> {
    if (result.verdict === 'retry') {
      await send(ctx, `✍️ ${result.why}`);
      return;
    }
    const { state } = result;
    const answeredKind = getGrammarItem(result.itemId)?.exercise ?? null;
    await retire(ctx);
    const verdict = M.gVerdict(result, M.gShowWhy(result, answeredKind));
    // «Постав годинник»: the verdict is the caption of the dial at the right time
    const time = answeredKind === 'set-clock' ? result.detail?.time ?? null : null;
    const photoId = time === null ? null : await sendDial(ctx, time.h, time.m, verdict);
    if (photoId === null) await send(ctx, verdict);
    await show(ctx, state);
  }

  return {
    async list(ctx) {
      const { topics } = grammar.topics(ctx.user.id);
      await send(ctx, M.gList(topics), { reply_markup: kb.grammarTopics(topics) });
    },

    async topic(ctx, topicId, pressedId) {
      let detail;
      try {
        detail = grammar.topic(ctx.user.id, topicId);
      } catch (error) {
        if (isAppError(error) && STALE_CODES.has(error.code)) return STALE;
        throw error;
      }
      await edit(ctx, pressedId, M.gTopic(detail), { reply_markup: kb.grammarTopic(detail) });
      return undefined;
    },

    async exercise(ctx, topicId, exercise, pressedId) {
      return exerciseMenu(ctx, topicId, exercise, pressedId);
    },

    async resume(ctx, topicId, exercise, pressedId) {
      const state = grammar.state(ctx.user.id, 'bot');
      if (activeProgressOf(state, topicId, exercise) === null) return exerciseMenu(ctx, topicId, exercise, pressedId);
      await stripKeyboard(ctx, pressedId);
      await show(ctx, state);
      return undefined;
    },

    async start(ctx, topicId, exercise, mode) {
      // Words end first: the word session of the chat gets its own summary, as on /stop.
      if (training.sessionActive(ctx)) await training.stop(ctx);
      let state: GrammarRoundState;
      try {
        state = grammar.start(ctx.user.id, 'bot', { topic: topicId, exercise, mode });
      } catch (error) {
        if (isAppError(error) && STALE_CODES.has(error.code)) return STALE;
        throw error;
      }
      if (state.status === 'idle') {
        // Only «Повторити слабкі» or «Повторити помилки» can end up here: the round was not started, and the old one is over.
        await retire(ctx);
        await send(ctx, mode === 'weak' ? GRAMMAR_COPY.noWeak : GRAMMAR_COPY.noMistakes, { reply_markup: kb.grammarReference(topicId) });
        return undefined;
      }
      await show(ctx, state);
      return undefined;
    },

    async words(ctx, topicId) {
      let view;
      try {
        view = vocabulary(ctx.user.id, topicId);
      } catch (error) {
        if (isAppError(error) && STALE_CODES.has(error.code)) return STALE;
        throw error;
      }
      const { detail, words } = view;
      await send(ctx, M.gWords(detail, words), { reply_markup: kb.grammarWords(topicId, availableByGroup(words)) });
      return undefined;
    },

    async addWords(ctx, topicId, pressedId, group) {
      const uid = ctx.user.id;
      let result;
      try {
        // A group button adds the available words of its group only; «Додати всі» adds every available word.
        const input = group === undefined
          ? {}
          : { ids: vocabulary(uid, topicId).words.filter((w) => w.group === group && w.status === 'available').map((w) => w.id) };
        result = grammar.addWords(uid, topicId, input);
      } catch (error) {
        if (isAppError(error) && STALE_CODES.has(error.code)) return STALE;
        throw error;
      }
      // The batch of the new cards: its undo is the button under the result, as after a typed add.
      const batchId = result.added > 0 ? (cards.getLastAdd(uid)?.batchId ?? null) : null;
      await send(ctx, M.gWordsAdded(result), { reply_markup: kb.addReport(batchId, training.sessionActive(ctx)) });
      // The pressed message shows the new counts; the buttons of what is all the user's are gone.
      const { detail, words } = vocabulary(uid, topicId);
      await edit(ctx, pressedId, M.gWords(detail, words), { reply_markup: kb.grammarWords(topicId, availableByGroup(words)) });
      return undefined;
    },

    async variant(ctx, topicId, variant, pressedId) {
      let detail;
      try {
        detail = grammar.setVariant(ctx.user.id, topicId, variant);
      } catch (error) {
        if (isAppError(error) && (STALE_CODES.has(error.code) || error.code === 'validation')) return STALE;
        throw error;
      }
      await edit(ctx, pressedId, M.gTopic(detail), { reply_markup: kb.grammarTopic(detail) });
      const label = detail.variants.find((v) => v.id === detail.variant)?.label ?? variant;
      return { text: GRAMMAR_COPY.variantChanged(label) };
    },

    async reference(ctx, topicId, plural) {
      let detail;
      try {
        detail = grammar.topic(ctx.user.id, topicId);
      } catch (error) {
        if (isAppError(error) && STALE_CODES.has(error.code)) return STALE;
        throw error;
      }
      // A topic without a paradigm has no reference table: the button of an old menu is stale.
      if (detail.reference === null) return STALE;
      await send(ctx, M.gReference(detail, plural), { reply_markup: kb.grammarReference(topicId) });
      return undefined;
    },

    async reveal(ctx, itemId, pressedId) {
      let result;
      try {
        result = grammar.reveal(ctx.user.id, 'bot', { itemId });
      } catch (error) {
        if (!isAppError(error) || (error.code !== 'stale_question' && error.code !== 'no_session')) throw error;
        await stripKeyboard(ctx, pressedId);
        if (error.code === 'no_session') {
          await retire(ctx);
          if ((error.details as NoSessionDetails | undefined)?.expired === true) await send(ctx, M.gIdle);
        }
        return STALE;
      }
      await stripKeyboard(ctx, pressedId);
      await answered(ctx, result);
      return undefined;
    },

    async stop(ctx, pressedId) {
      const result = grammar.stop(ctx.user.id, 'bot');
      if (pressedId !== undefined) await stripKeyboard(ctx, pressedId);
      await retire(ctx);
      if (!result.stopped || result.summary === null) {
        if (pressedId === undefined) {
          await send(ctx, M.gNotRunning);
          return undefined;
        }
        return { text: M.gNotRunning };
      }
      const { summary } = result;
      await send(ctx, M.gSummary(summary, true), { reply_markup: kb.grammarSummary(summary.topic, summary.exercise, summary.weak.length > 0) });
      return undefined;
    },

    async tryAnswer(ctx, text) {
      const uid = ctx.user.id;
      const itemId = botState.get(uid).grammarItemId;
      if (itemId === null) return false;

      let result;
      try {
        result = grammar.answer(uid, 'bot', { itemId, answer: text });
      } catch (error) {
        if (!isAppError(error)) throw error;
        if (error.code === 'stale_question') {
          // The prompt is not the current item any more: the current one is shown again.
          const state = grammar.state(uid, 'bot');
          if (state.status === 'active') await sendPrompt(ctx, state);
          else await retire(ctx);
          return true;
        }
        if (error.code !== 'no_session') throw error;
        // No round: the text is a word answer. An expired round says so, once.
        await retire(ctx);
        if ((error.details as NoSessionDetails | undefined)?.expired !== true) return false;
        await send(ctx, M.gIdle);
        return true;
      }
      await answered(ctx, result);
      return true;
    },
  };
}
