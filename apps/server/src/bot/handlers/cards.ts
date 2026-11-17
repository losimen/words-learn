// Cards in the chat: adding and the add report, undo, the list with paging and search, the card view, editing a side,
// deleting — and the pending-input steps ("the next text is the search query / the new text of a card") they use.
import { randomBytes } from 'node:crypto';
import { LIST_PAGE_SIZE_BOT } from '@words/core';
import type { CardDto, SideErrorCode } from '@words/core';
import type { BotDeps, BotListView, PendingInput } from '../../contracts';
import { isAppError } from '../../errors';
import type { CardFieldErrorDetails } from '../../errors';
import type { CardSide } from '../callback-data';
import type { BotContext, Toast } from '../context';
import * as kb from '../keyboards';
import { M, SPLIT_SUSPECT_LENGTH } from '../messages';
import type { MessageExtra } from '../telegram';
import { edit, remove, send, stripKeyboard } from '../telegram';
import type { TrainingFlow } from './training';

const PAGE = LIST_PAGE_SIZE_BOT;

/** A pending step before its prompt message exists. */
type PendingStep = { kind: 'search_query' } | { kind: 'edit_foreign' | 'edit_native'; cardId: number };

/** Where a pending prompt may replace the pressed message: `target` is the card to return to on cancel, 0 = the list. */
interface InPlace {
  messageId: number;
  target: number;
}

const EDIT_ERROR_TEXT = {
  empty_side: M.editEmpty,
  too_long: M.editTooLong,
  multiple_separators: M.editHasSeparator,
  plural_missing: M.editPluralMissing,
} as const satisfies Record<SideErrorCode, string>;

export interface CardFlows {
  /** Text routing rule 4: the text is card input. */
  add(ctx: BotContext, text: string): Promise<void>;
  /** `/undo`: the latest add batch. */
  undoLast(ctx: BotContext): Promise<void>;
  /** The undo button under an add report: exactly that batch. */
  undoBatch(ctx: BotContext, batchId: number, pressedId: number): Promise<Toast | undefined>;
  /** Opens a fresh list view as a new message (`query` '' = all cards). */
  openList(ctx: BotContext, query: string): Promise<void>;
  /** Drops the search: a fresh view of all cards in the pressed message. */
  showAll(ctx: BotContext, pressedId: number): Promise<void>;
  showPage(ctx: BotContext, listCtx: string, offset: number, pressedId: number): Promise<Toast | undefined>;
  /** Shows the current list view in the pressed message. */
  backToList(ctx: BotContext, pressedId: number): Promise<void>;
  showCard(ctx: BotContext, cardId: number, pressedId: number): Promise<Toast | undefined>;
  askDelete(ctx: BotContext, cardId: number, pressedId: number): Promise<Toast | undefined>;
  confirmDelete(ctx: BotContext, cardId: number, pressedId: number): Promise<Toast | undefined>;
  /** Starts the pending step "the next text is the search query"; without `pressedId` the prompt is an own message. */
  startSearch(ctx: BotContext, pressedId?: number): Promise<void>;
  /** Starts the pending step "the next text is the new text of that side". */
  startEdit(ctx: BotContext, side: CardSide, cardId: number, pressedId: number): Promise<Toast | undefined>;
  /** Text routing rule 2: the text is the input of the active pending step, whatever it contains. */
  pendingInput(ctx: BotContext, pending: PendingInput, text: string): Promise<void>;
  /** Text routing rule 3: the pending step has expired, so the text is not processed at all. */
  pendingExpired(ctx: BotContext, pending: PendingInput): Promise<void>;
  /**
   * Before a command or a callback: an expired step is cleared silently, an active one is cancelled (its prompt
   * message is deleted unless it is the pressed one). Resolves true when an ACTIVE step was cancelled.
   */
  dropPending(ctx: BotContext, pressedId?: number): Promise<boolean>;
  /** The cancel button of a prompt that was edited in place: back to that card, or to the list. */
  cancelInPlace(ctx: BotContext, cardId: number, pressedId: number): Promise<void>;
  /** The cancel button of a prompt that is an own message: the message is deleted. */
  cancelOwnMessage(ctx: BotContext, pressedId: number): Promise<void>;
}

export function createCardFlows({ services, config }: BotDeps, training: TrainingFlow): CardFlows {
  const { cards, botState } = services;

  /** The user's card, or null when it does not exist (also when it belongs to somebody else). */
  function findCard(uid: number, cardId: number): CardDto | null {
    try {
      return cards.get(uid, cardId);
    } catch (error) {
      if (isAppError(error) && error.code === 'not_found') return null;
      throw error;
    }
  }

  // ───────── add & undo ─────────

  async function add(ctx: BotContext, text: string): Promise<void> {
    const result = cards.add(ctx.user.id, { kind: 'text', text });
    // A message this long was probably cut by the Telegram client: the report warns about the seam.
    const split = text.length >= SPLIT_SUSPECT_LENGTH;
    await send(ctx, M.addReport(result, split), { reply_markup: kb.addReport(result.batchId, training.sessionActive(ctx)) });
  }

  /** Undoes the batch; null when it cannot be undone (unknown, somebody else's, already undone, too old). */
  function undo(uid: number, batchId: number): number | null {
    try {
      return cards.undoAdd(uid, batchId).removed;
    } catch (error) {
      if (isAppError(error) && error.code === 'undo_unavailable') return null;
      throw error;
    }
  }

  async function undoLast(ctx: BotContext): Promise<void> {
    const uid = ctx.user.id;
    const last = cards.getLastAdd(uid);
    const removed = last === null ? null : undo(uid, last.batchId);
    await send(ctx, removed === null ? M.undoNothing : M.undoDone(removed));
  }

  async function undoBatch(ctx: BotContext, batchId: number, pressedId: number): Promise<Toast | undefined> {
    const removed = undo(ctx.user.id, batchId);
    if (removed === null) {
      await stripKeyboard(ctx, pressedId);
      return { text: M.undoUnavailable, alert: true };
    }
    await edit(ctx, pressedId, M.undoDone(removed));
    return undefined;
  }

  // ───────── list ─────────

  const freshView = (query: string): BotListView => ({ ctx: randomBytes(3).toString('hex'), query, offset: 0 });

  /** Text and keyboard of a list view; a page that disappeared (cards were deleted) becomes the last page. */
  function render(uid: number, view: BotListView): { text: string; extra: MessageExtra } {
    let page = cards.list(uid, { query: view.query, offset: view.offset, limit: PAGE });
    if (page.items.length === 0 && page.total > 0) {
      const offset = Math.floor((page.total - 1) / PAGE) * PAGE;
      botState.setList(uid, { ...view, offset });
      page = cards.list(uid, { query: view.query, offset, limit: PAGE });
    }
    const keyboard = page.total === 0 ? kb.emptyList(page.query !== '') : kb.list(page, view.ctx, PAGE);
    return { text: M.list(page, PAGE, config.foreignLang), extra: { reply_markup: keyboard } };
  }

  async function showView(ctx: BotContext, view: BotListView, pressedId: number): Promise<void> {
    const { text, extra } = render(ctx.user.id, view);
    await edit(ctx, pressedId, text, extra);
  }

  async function openList(ctx: BotContext, query: string): Promise<void> {
    const uid = ctx.user.id;
    const view = freshView(query);
    botState.setList(uid, view);
    const { text, extra } = render(uid, view);
    await send(ctx, text, extra);
  }

  async function showAll(ctx: BotContext, pressedId: number): Promise<void> {
    const view = freshView('');
    botState.setList(ctx.user.id, view);
    await showView(ctx, view, pressedId);
  }

  async function showPage(ctx: BotContext, listCtx: string, offset: number, pressedId: number): Promise<Toast | undefined> {
    const uid = ctx.user.id;
    const stored = botState.get(uid).list;
    // A button of an older list message: its paging no longer matches the stored view.
    if (stored.ctx !== listCtx) return { text: M.listStale };
    const view = { ...stored, offset };
    botState.setList(uid, view);
    await showView(ctx, view, pressedId);
    return undefined;
  }

  async function backToList(ctx: BotContext, pressedId: number): Promise<void> {
    const uid = ctx.user.id;
    let view = botState.get(uid).list;
    if (view.ctx === '') {
      view = freshView('');
      botState.setList(uid, view);
    }
    await showView(ctx, view, pressedId);
  }

  // ───────── card view & delete ─────────

  /** The card of a button no longer exists: a toast, and the message becomes the current list. */
  async function cardGone(ctx: BotContext, pressedId: number): Promise<Toast> {
    await backToList(ctx, pressedId);
    return { text: M.cardGone };
  }

  async function showCard(ctx: BotContext, cardId: number, pressedId: number): Promise<Toast | undefined> {
    const found = findCard(ctx.user.id, cardId);
    if (found === null) return cardGone(ctx, pressedId);
    await edit(ctx, pressedId, M.cardView(found, ctx.user), { reply_markup: kb.card(found.id) });
    return undefined;
  }

  async function askDelete(ctx: BotContext, cardId: number, pressedId: number): Promise<Toast | undefined> {
    const found = findCard(ctx.user.id, cardId);
    if (found === null) return cardGone(ctx, pressedId);
    await edit(ctx, pressedId, M.deleteConfirm(found), { reply_markup: kb.confirmDelete(found.id) });
    return undefined;
  }

  async function confirmDelete(ctx: BotContext, cardId: number, pressedId: number): Promise<Toast | undefined> {
    let removed: CardDto;
    try {
      removed = cards.remove(ctx.user.id, cardId);
    } catch (error) {
      if (isAppError(error) && error.code === 'not_found') return cardGone(ctx, pressedId);
      throw error;
    }
    // If this card was being asked, the prompt sync replaces the question at once.
    await edit(ctx, pressedId, M.deleted(removed), { reply_markup: kb.afterDelete() });
    return undefined;
  }

  // ───────── pending input ─────────

  /**
   * Starts a pending step and shows its prompt. Without a session the pressed message becomes the prompt (in place);
   * while a session is asking — and for a command — the prompt is a new message at the bottom of the chat, so the
   * next text is always read as what the newest bot message asks for.
   */
  async function startPending(ctx: BotContext, step: PendingStep, text: string, inPlace: InPlace | null): Promise<void> {
    const asking = await training.releasePrompt(ctx);
    const messageId =
      inPlace !== null && !asking
        ? await edit(ctx, inPlace.messageId, text, { reply_markup: kb.pending(inPlace.target) })
        : (await send(ctx, text, { reply_markup: kb.pending('p:d') })).message_id;
    botState.setPending(ctx.user.id, { ...step, messageId });
  }

  async function startSearch(ctx: BotContext, pressedId?: number): Promise<void> {
    await startPending(ctx, { kind: 'search_query' }, M.searchPrompt, pressedId === undefined ? null : { messageId: pressedId, target: 0 });
  }

  async function startEdit(ctx: BotContext, side: CardSide, cardId: number, pressedId: number): Promise<Toast | undefined> {
    const found = findCard(ctx.user.id, cardId);
    if (found === null) return cardGone(ctx, pressedId);
    const kind = side === 'foreign' ? 'edit_foreign' : 'edit_native';
    await startPending(ctx, { kind, cardId }, M.editPrompt(side, found), { messageId: pressedId, target: cardId });
    return undefined;
  }

  /** The pending step is over: its state is cleared and its prompt message deleted (best effort). */
  async function finishPending(ctx: BotContext, pending: PendingInput): Promise<void> {
    botState.clearPending(ctx.user.id);
    await remove(ctx, pending.messageId);
  }

  /** The new text of a card side. On a validation error the step stays active and its expiry is not extended. */
  async function saveEdit(ctx: BotContext, pending: PendingInput & { cardId: number }, text: string): Promise<void> {
    const uid = ctx.user.id;
    const side: CardSide = pending.kind === 'edit_foreign' ? 'foreign' : 'native';
    let before: CardDto;
    let after: CardDto;
    try {
      before = cards.get(uid, pending.cardId);
      after = cards.update(uid, pending.cardId, side === 'foreign' ? { foreign: text } : { native: text });
    } catch (error) {
      if (!isAppError(error)) throw error;
      if (error.code === 'not_found') {
        await finishPending(ctx, pending);
        await send(ctx, M.cardGone);
        return;
      }
      if (error.code === 'duplicate') {
        await send(ctx, M.editDuplicate);
        return;
      }
      const reason = error.code === 'validation' ? (error.details as CardFieldErrorDetails | undefined)?.reason : undefined;
      if (reason === undefined) throw error;
      await send(ctx, EDIT_ERROR_TEXT[reason]);
      return;
    }
    await finishPending(ctx, pending);
    // Showing the old text lets the user undo a slip by sending it back.
    const previous = before[side] === after[side] ? null : before[side];
    await send(ctx, M.editSaved(previous, after, ctx.user), { reply_markup: kb.card(after.id) });
  }

  async function pendingInput(ctx: BotContext, pending: PendingInput, text: string): Promise<void> {
    if (pending.kind !== 'search_query') {
      await saveEdit(ctx, pending, text);
      return;
    }
    await finishPending(ctx, pending);
    await openList(ctx, text);
  }

  async function pendingExpired(ctx: BotContext, pending: PendingInput): Promise<void> {
    await finishPending(ctx, pending);
    await send(ctx, M.pendingExpired);
  }

  async function dropPending(ctx: BotContext, pressedId?: number): Promise<boolean> {
    const uid = ctx.user.id;
    const st = botState.get(uid);
    if (st.pending === null) {
      if (st.expiredPending !== null) botState.clearPending(uid);
      return false;
    }
    botState.clearPending(uid);
    if (st.pending.messageId !== pressedId) await remove(ctx, st.pending.messageId);
    return true;
  }

  async function cancelInPlace(ctx: BotContext, cardId: number, pressedId: number): Promise<void> {
    const uid = ctx.user.id;
    botState.clearPending(uid);
    const found = cardId > 0 ? findCard(uid, cardId) : null;
    if (found === null) await backToList(ctx, pressedId);
    else await edit(ctx, pressedId, M.cardView(found, ctx.user), { reply_markup: kb.card(found.id) });
  }

  async function cancelOwnMessage(ctx: BotContext, pressedId: number): Promise<void> {
    botState.clearPending(ctx.user.id);
    await remove(ctx, pressedId);
  }

  return {
    add,
    undoLast,
    undoBatch,
    openList,
    showAll,
    showPage,
    backToList,
    showCard,
    askDelete,
    confirmDelete,
    startSearch,
    startEdit,
    pendingInput,
    pendingExpired,
    dropPending,
    cancelInPlace,
    cancelOwnMessage,
  };
}
