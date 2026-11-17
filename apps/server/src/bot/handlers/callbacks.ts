// callback_query router. Every query is answered exactly once — with the toast or alert its handler returned,
// otherwise empty — also when the handler throws. Ids inside callback_data are never trusted for ownership:
// every service call passes the user's id, so a foreign card or batch behaves as "not found" / "not undoable".
import type { Mode } from '@words/core';
import type { BotDeps } from '../../contracts';
import type { Parsed } from '../callback-data';
import { parse } from '../callback-data';
import type { BotContext, Toast } from '../context';
import * as kb from '../keyboards';
import { M } from '../messages';
import { answerCallback, edit } from '../telegram';
import type { CardFlows } from './cards';
import type { GrammarFlow } from './grammar';
import type { RecordFlow } from './record';
import type { TrainingFlow } from './training';

/** The buttons that do not cancel a pending input: its own cancel buttons and the page indicator. */
const KEEPS_PENDING: ReadonlySet<Parsed['kind']> = new Set(['pending_back', 'pending_dismiss', 'noop']);

export function createCallbackRouter(
  deps: BotDeps,
  training: TrainingFlow,
  cards: CardFlows,
  grammar: GrammarFlow,
  record: RecordFlow,
): (ctx: BotContext) => Promise<void> {
  const { services } = deps;

  async function setMode(ctx: BotContext, mode: Mode, pressedId: number): Promise<Toast> {
    const uid = ctx.user.id;
    if (services.settings.get(uid).mode !== mode) services.settings.setMode(uid, mode);
    await edit(ctx, pressedId, M.mode(mode, ctx.user), { reply_markup: kb.mode(mode, ctx.user) });
    return { text: M.modeChanged(mode, ctx.user) };
  }

  async function route(ctx: BotContext, action: Parsed, pressedId: number): Promise<Toast | undefined | void> {
    // Grammar buttons are a study of their own: they end the record mode like /train and /modules do.
    if (action.kind.startsWith('grammar_')) await record.endSilently(ctx);
    switch (action.kind) {
      case 'train':
        await record.endSilently(ctx);
        return training.train(ctx);
      case 'idk':
        return training.reveal(ctx, action.questionId, pressedId);
      case 'accept':
        return training.accept(ctx, action.questionId, pressedId);
      case 'stop':
        return training.stop(ctx, pressedId);
      case 'record_stop':
        return record.stopByButton(ctx, pressedId);
      case 'undo':
        return cards.undoBatch(ctx, action.batchId, pressedId);
      case 'list_open':
        return cards.openList(ctx, '');
      case 'list_page':
        return cards.showPage(ctx, action.ctx, action.offset, pressedId);
      case 'list_back':
        return cards.backToList(ctx, pressedId);
      case 'list_search':
        return cards.startSearch(ctx, pressedId);
      case 'list_all':
        return cards.showAll(ctx, pressedId);
      case 'noop':
        return undefined;
      case 'card_view':
        return cards.showCard(ctx, action.cardId, pressedId);
      case 'card_edit':
        return cards.startEdit(ctx, action.side, action.cardId, pressedId);
      case 'card_delete':
        return cards.askDelete(ctx, action.cardId, pressedId);
      case 'card_delete_confirmed':
        return cards.confirmDelete(ctx, action.cardId, pressedId);
      case 'pending_back':
        return cards.cancelInPlace(ctx, action.cardId, pressedId);
      case 'pending_dismiss':
        return cards.cancelOwnMessage(ctx, pressedId);
      case 'mode':
        return setMode(ctx, action.mode, pressedId);
      case 'grammar_list':
        return grammar.list(ctx);
      case 'grammar_topic':
        return grammar.topic(ctx, action.topic, pressedId);
      case 'grammar_exercise':
        return grammar.exercise(ctx, action.topic, action.exercise, pressedId);
      case 'grammar_start':
        return grammar.start(ctx, action.topic, action.exercise, 'continue');
      case 'grammar_mistakes':
        return grammar.start(ctx, action.topic, action.exercise, 'mistakes');
      case 'grammar_weak':
        return grammar.start(ctx, action.topic, action.exercise, 'weak');
      case 'grammar_resume':
        return grammar.resume(ctx, action.topic, action.exercise, pressedId);
      case 'grammar_reference':
        return grammar.reference(ctx, action.topic, action.plural);
      case 'grammar_idk':
        return grammar.reveal(ctx, action.itemId, pressedId);
      case 'grammar_stop':
        return grammar.stop(ctx, pressedId);
      case 'grammar_words':
        return grammar.words(ctx, action.topic);
      case 'grammar_words_add':
        return grammar.addWords(ctx, action.topic, pressedId);
      case 'grammar_words_add_group':
        return grammar.addWords(ctx, action.topic, pressedId, action.group);
      case 'grammar_variant':
        return grammar.variant(ctx, action.topic, action.variant, pressedId);
    }
  }

  async function handle(ctx: BotContext): Promise<Toast | undefined | void> {
    const query = ctx.callbackQuery;
    const action = query?.data === undefined ? null : parse(query.data);
    const pressedId = query?.message?.message_id;
    // Data this bot did not produce, or a button without its message: nothing is touched.
    if (action === null || pressedId === undefined) return { text: M.staleButton };

    if (!KEEPS_PENDING.has(action.kind)) await cards.dropPending(ctx, pressedId);
    return route(ctx, action, pressedId);
  }

  return async (ctx) => {
    let toast: Toast | undefined;
    try {
      toast = (await handle(ctx)) ?? undefined;
    } finally {
      await answerCallback(ctx, toast);
    }
  };
}
