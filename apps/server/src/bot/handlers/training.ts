// The training flow of the chat: delivering prompts, grading typed answers, "don't know", stop, and the prompt sync.
//
// A text message carries no question id, so the bot supplies the one whose prompt it really DELIVERED
// (bot_state.prompt_question_id) and ignores texts that are older than that prompt. Every prompt goes through
// sendPrompt(), which records the delivery only after the message exists.
import { ACCEPT_COPY, ADD_ERROR_COPY, canOverrule, type AnswerResult, type Question } from '@words/core';
import type { BotDeps } from '../../contracts';
import { isAppError } from '../../errors';
import type { NoSessionDetails } from '../../errors';
import type { BotContext, Toast } from '../context';
import * as kb from '../keyboards';
import { M } from '../messages';
import { edit, send, setKeyboard, stripKeyboard } from '../telegram';

export interface TrainingFlow {
  /** true while the bot session of the user is asking a question (ends an idle session, repairs a vanished question) */
  sessionActive(ctx: BotContext): boolean;
  /** `/train` and the train buttons: starts a session or shows the current question again. */
  train(ctx: BotContext): Promise<void>;
  /** A text that reached routing rule 6. */
  answer(ctx: BotContext, text: string): Promise<void>;
  /** The "don't know" button of question `questionId`, pressed on message `pressedId`. */
  reveal(ctx: BotContext, questionId: string, pressedId: number): Promise<Toast | undefined>;
  /** «Мій переклад теж правильний» for the answer to question `questionId`, pressed on message `pressedId`. */
  accept(ctx: BotContext, questionId: string, pressedId: number): Promise<Toast>;
  /** `/stop` (no `pressedId`) and the stop button. */
  stop(ctx: BotContext, pressedId?: number): Promise<Toast | undefined>;
  /** Ends a running session without its summary (the record mode starts): the prompt loses its buttons. No session = nothing. */
  endSilently(ctx: BotContext): Promise<void>;
  /**
   * A pending input starts: no training prompt may keep its buttons while it is active.
   * Resolves true while a session is asking (the pending prompt must then be a new message at the bottom of the chat).
   */
  releasePrompt(ctx: BotContext): Promise<boolean>;
  /** The prompt-sync rule: runs after every handler of a private-chat update. */
  sync(ctx: BotContext): Promise<void>;
}

export function createTrainingFlow({ services, logger }: BotDeps): TrainingFlow {
  const { training, botState } = services;

  const sessionActive = (ctx: BotContext): boolean => training.getState(ctx.user.id, 'bot').status === 'asking';

  /**
   * The single way a question reaches the chat. The delivery is recorded only after the message exists, so
   * prompt_question_id is never ahead of what the user has seen; afterwards at most one message has live buttons.
   */
  async function sendPrompt(ctx: BotContext, text: string, question: Question, acceptId: string | null = null): Promise<void> {
    const uid = ctx.user.id;
    const message = await send(ctx, text, { reply_markup: kb.training(question.id, acceptId) });
    await stripKeyboard(ctx, botState.get(uid).promptMessageId);
    botState.setPrompt(uid, message.message_id, question.id);
    ctx.flags.sentPrompt = true;
  }

  /** There is no session (any more): no message keeps training buttons and no question is bound to the chat. */
  async function forgetPrompt(ctx: BotContext, pressedId?: number): Promise<void> {
    const uid = ctx.user.id;
    const st = botState.get(uid);
    await stripKeyboard(ctx, st.promptMessageId);
    if (pressedId !== undefined && pressedId !== st.promptMessageId) await stripKeyboard(ctx, pressedId);
    if (st.promptMessageId !== null || st.promptQuestionId !== null) botState.clearPrompt(uid, 'all');
  }

  /** A stale button was pressed: that message loses its keyboard; the prompt sync then delivers the current question. */
  async function releaseButtons(ctx: BotContext, pressedId: number): Promise<void> {
    const uid = ctx.user.id;
    await stripKeyboard(ctx, pressedId);
    if (botState.get(uid).promptMessageId === pressedId) botState.clearPrompt(uid, 'buttons');
  }

  /** One message: the verdict with the canonical answer, then the next prompt. */
  async function sendOutcome(ctx: BotContext, result: AnswerResult): Promise<void> {
    const { outcome, state } = result;
    // A typed answer that was not right can be overruled from the buttons of the next prompt.
    const acceptId = canOverrule(outcome) ? outcome.questionId : null;
    if (state.status === 'asking') {
      await sendPrompt(ctx, M.answerReply(outcome, state.question, ctx.user), state.question, acceptId);
      return;
    }
    // Only a replay can get here: the answer was recorded earlier and the user's last card has been deleted since.
    await send(ctx, M.answerReply(outcome, null, ctx.user));
    await forgetPrompt(ctx);
  }

  async function train(ctx: BotContext): Promise<void> {
    // Words end a grammar round of the chat (TrainingService.start does that too): its prompt loses its buttons.
    const grammarPrompt = botState.get(ctx.user.id);
    if (grammarPrompt.grammarMessageId !== null || grammarPrompt.grammarItemId !== null) {
      await stripKeyboard(ctx, grammarPrompt.grammarMessageId);
      botState.setGrammarPrompt(ctx.user.id, null, null);
    }
    const state = training.start(ctx.user.id, 'bot');
    if (state.status === 'idle') {
      await send(ctx, M.trainNoCardsFor(ctx.user.foreignLang));
      return;
    }
    await sendPrompt(ctx, `${M.trainIntro(state.counts)}\n\n${M.prompt(state.question, ctx.user)}`, state.question);
  }

  async function answer(ctx: BotContext, text: string): Promise<void> {
    const uid = ctx.user.id;
    const st = botState.get(uid);

    // No question has been delivered since the session started (or there is no session): nothing can be graded.
    // With a session the prompt sync delivers the question now.
    if (st.promptQuestionId === null) {
      if (!sessionActive(ctx)) await send(ctx, M.hint);
      return;
    }

    // Typed before the user could see the delivered question: two messages in a row, or a backlog kept by Telegram.
    const messageId = ctx.msg?.message_id;
    if (messageId !== undefined && st.promptFirstMessageId !== null && messageId < st.promptFirstMessageId) {
      logger.debug({ where: 'answer', update_id: ctx.update.update_id }, 'text is older than the delivered prompt: ignored');
      return;
    }

    let result: AnswerResult;
    try {
      result = training.answer(uid, 'bot', { questionId: st.promptQuestionId, answer: text });
    } catch (error) {
      if (!isAppError(error)) throw error;
      // The delivered question is gone (its card was deleted): nothing was recorded, the prompt sync shows the new one.
      if (error.code === 'stale_question') {
        // …unless it was the user's last card: there is no question to show, and a text must never stay without a reply.
        if (!sessionActive(ctx)) {
          await send(ctx, M.trainNoCardsFor(ctx.user.foreignLang));
          await forgetPrompt(ctx);
        }
        return;
      }
      if (error.code !== 'no_session') throw error;
      const expired = (error.details as NoSessionDetails | undefined)?.expired === true;
      await forgetPrompt(ctx);
      if (expired) await send(ctx, M.sessionPaused, { reply_markup: kb.resume() });
      else await send(ctx, M.hint);
      return;
    }
    // A replayed result is the verdict of an answer whose reply was lost; it is shown now and the session moves on.
    await sendOutcome(ctx, result);
  }

  async function reveal(ctx: BotContext, questionId: string, pressedId: number): Promise<Toast | undefined> {
    let result: AnswerResult;
    try {
      result = training.reveal(ctx.user.id, 'bot', { questionId });
    } catch (error) {
      if (!isAppError(error) || (error.code !== 'stale_question' && error.code !== 'no_session')) throw error;
      if (error.code === 'no_session') await forgetPrompt(ctx, pressedId);
      else await releaseButtons(ctx, pressedId);
      return { text: M.staleButton };
    }
    // The pressed message is never rewritten: it usually holds the verdict of the previous card.
    await releaseButtons(ctx, pressedId);
    if (result.replayed) return { text: M.staleButton };
    await sendOutcome(ctx, result);
    return undefined;
  }

  async function accept(ctx: BotContext, questionId: string, pressedId: number): Promise<Toast> {
    const uid = ctx.user.id;
    let result;
    try {
      result = training.accept(uid, 'bot', { questionId });
    } catch (error) {
      if (!isAppError(error) || (error.code !== 'stale_question' && error.code !== 'no_session' && error.code !== 'validation')) throw error;
      // The button is useless now; the prompt keeps its other buttons.
      const st = botState.get(uid);
      if (pressedId === st.promptMessageId && st.promptQuestionId !== null) {
        await setKeyboard(ctx, pressedId, kb.training(st.promptQuestionId));
      } else await stripKeyboard(ctx, pressedId);
      return { text: error.code === 'validation' ? ADD_ERROR_COPY.card_limit : ACCEPT_COPY.unavailable };
    }
    const { outcome, card, state } = result;
    // The pressed message holds the verdict and the current prompt: the verdict is shown as accepted, the button goes.
    const st = botState.get(uid);
    if (state.status === 'asking' && pressedId === st.promptMessageId && st.promptQuestionId === state.question.id) {
      await edit(ctx, pressedId, M.answerReply(outcome, state.question, ctx.user), { reply_markup: kb.training(state.question.id) });
    } else await stripKeyboard(ctx, pressedId);
    return { text: ACCEPT_COPY.done(`${card.foreign} — ${card.native}`).slice(0, 190) };
  }

  async function stop(ctx: BotContext, pressedId?: number): Promise<Toast | undefined> {
    const result = training.stop(ctx.user.id, 'bot');
    if (!result.stopped) {
      if (pressedId === undefined) {
        await send(ctx, M.notTraining);
        return undefined;
      }
      await forgetPrompt(ctx, pressedId);
      return { text: M.notTraining };
    }
    await forgetPrompt(ctx, pressedId);
    await send(ctx, M.stopSummary(result.summary), { reply_markup: kb.afterStop() });
    return undefined;
  }

  async function releasePrompt(ctx: BotContext): Promise<boolean> {
    const uid = ctx.user.id;
    const asking = sessionActive(ctx);
    const st = botState.get(uid);
    if (st.promptMessageId !== null) {
      await stripKeyboard(ctx, st.promptMessageId);
      // During a session the question stays bound to the chat; without one the buttons were leftovers.
      botState.clearPrompt(uid, asking ? 'buttons' : 'all');
    }
    return asking;
  }

  async function sync(ctx: BotContext): Promise<void> {
    const uid = ctx.user.id;
    const st = botState.get(uid);
    // The next text will not be an answer.
    if (st.pending !== null) return;

    const state = training.getState(uid, 'bot');
    if (state.status === 'idle') {
      // The session ended behind the chat's back: idle expiry, or the last card was deleted.
      if (st.promptMessageId !== null) {
        await stripKeyboard(ctx, st.promptMessageId);
        botState.clearPrompt(uid, 'all');
      }
      return;
    }

    const { question } = state;
    const pushedUp = ctx.flags.sentMessage && !ctx.flags.sentPrompt;
    const replaced = st.promptQuestionId !== question.id;
    const noButtons = st.promptMessageId === null;
    if (!pushedUp && !replaced && !noButtons) return;

    const notice = replaced && st.promptQuestionId !== null ? `${M.questionChanged}\n\n` : '';
    await sendPrompt(ctx, notice + M.prompt(question, ctx.user), question);
  }

  async function endSilently(ctx: BotContext): Promise<void> {
    if (!sessionActive(ctx)) return;
    training.stop(ctx.user.id, 'bot');
    await forgetPrompt(ctx);
  }

  return { sessionActive, train, answer, reveal, accept, stop, endSilently, releasePrompt, sync };
}
