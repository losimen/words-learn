// The record mode (режим запису): the user sends words for a while, and every text message is card input.
// It is on from /record (or /remember) until a stop (the Stop button, /stop, /cancel), /train or /modules (or a
// training or grammar button), or RECORD_TTL_MS without a recorded message. While it is on, a text never reaches
// the training or the grammar answers. A pending input still wins: text.ts asks it first.
import { looksLikeCardInput } from '@words/core';
import type { BotDeps } from '../../contracts';
import type { BotContext, Toast } from '../context';
import * as kb from '../keyboards';
import { M, SPLIT_SUSPECT_LENGTH } from '../messages';
import { send, stripKeyboard } from '../telegram';
import type { TrainingFlow } from './training';

export interface RecordFlow {
  /** `/record` and `/remember`: starts the mode (a training session ends silently) and shows its prompt. */
  start(ctx: BotContext): Promise<void>;
  /** Text routing: a text while the mode is on. Every such text extends the expiry. */
  text(ctx: BotContext, text: string): Promise<void>;
  /** `/stop` and `/cancel`: ends the mode with its summary. false (nothing sent) when it was not on. */
  stop(ctx: BotContext): Promise<boolean>;
  /** The Stop button: ends the mode with its summary, or answers with a toast when it was not on. */
  stopByButton(ctx: BotContext, pressedId: number): Promise<Toast | undefined>;
  /** `/train`, `/modules` and the training and grammar buttons: ends an active mode without a message. */
  endSilently(ctx: BotContext): Promise<void>;
}

export function createRecordFlow({ services }: BotDeps, training: TrainingFlow): RecordFlow {
  const { botState, cards } = services;

  async function start(ctx: BotContext): Promise<void> {
    await training.endSilently(ctx);
    botState.startRecording(ctx.user.id);
    await send(ctx, M.recordStart, { reply_markup: kb.recording() });
  }

  async function text(ctx: BotContext, input: string): Promise<void> {
    const uid = ctx.user.id;
    // A text without a card line is never an answer: a format hint, and the mode goes on.
    if (!looksLikeCardInput(input)) {
      botState.recordAdded(uid, 0);
      await send(ctx, M.recordHint, { reply_markup: kb.recording() });
      return;
    }
    const result = cards.add(uid, { kind: 'text', text: input });
    botState.recordAdded(uid, result.added.length);
    if (result.added.length > 0 && result.duplicates.length === 0 && result.errors.length === 0) {
      await send(ctx, result.added.length === 1 ? M.recordSaved : M.recordSavedCount(result.added.length), { reply_markup: kb.recording() });
      return;
    }
    // Some lines were not added: the add report, with undo for what was added.
    const split = input.length >= SPLIT_SUSPECT_LENGTH;
    await send(ctx, M.addReport(result, split), { reply_markup: kb.recordReport(result.batchId) });
  }

  async function stop(ctx: BotContext): Promise<boolean> {
    const recorded = botState.stopRecording(ctx.user.id);
    if (recorded === null) return false;
    await send(ctx, M.recordStopped(recorded));
    return true;
  }

  async function stopByButton(ctx: BotContext, pressedId: number): Promise<Toast | undefined> {
    const recorded = botState.stopRecording(ctx.user.id);
    // The Stop button leaves the message with the first press, whether or not the mode was still on.
    await stripKeyboard(ctx, pressedId);
    if (recorded === null) return { text: M.recordAlreadyStopped };
    await send(ctx, M.recordStopped(recorded));
    return undefined;
  }

  async function endSilently(ctx: BotContext): Promise<void> {
    botState.stopRecording(ctx.user.id);
  }

  return { start, text, stop, stopByButton, endSilently };
}
