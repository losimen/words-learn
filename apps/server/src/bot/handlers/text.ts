// Routing of a private-chat text message. The FIRST matching rule handles it:
//   1. it starts with '/'            -> a command (registered in commands.ts) or the "unknown command" reply
//   2. a pending input is active     -> the text is that input, whatever it contains
//   3. a pending input has expired   -> the text is not processed at all
//   4. the record mode is on         -> the text is a card line, or a format hint: never an answer
//   5. it looks like card input      -> add cards, also in the middle of a training session
//   6. it has a spaced dash          -> ask what was meant: nothing is added and nothing is graded
//   7. a grammar prompt is open     -> an answer to it (grammar.ts); otherwise
//      otherwise                    -> an answer to the delivered question, or the hint
// A pending step is explicit, visible, cancellable and short-lived, so it wins over the heuristics of rules 4-7.
import { hasWeakDash, looksLikeCardInput } from '@words/core';
import type { BotDeps } from '../../contracts';
import type { BotContext } from '../context';
import { M } from '../messages';
import { send } from '../telegram';
import type { CardFlows } from './cards';
import type { GrammarFlow } from './grammar';
import type { RecordFlow } from './record';
import type { TrainingFlow } from './training';

export function createTextRouter(
  deps: BotDeps,
  training: TrainingFlow,
  cards: CardFlows,
  grammar: GrammarFlow,
  record: RecordFlow,
): (ctx: BotContext, text: string) => Promise<void> {
  const { botState } = deps.services;

  return async (ctx, text) => {
    if (text.startsWith('/')) {
      // A command this bot does not have; like every command it first cancels a pending input.
      await cards.dropPending(ctx);
      await send(ctx, M.unknownCommand);
      return;
    }

    const st = botState.get(ctx.user.id);
    if (st.pending !== null) {
      await cards.pendingInput(ctx, st.pending, text);
    } else if (st.expiredPending !== null) {
      await cards.pendingExpired(ctx, st.expiredPending);
    } else if (st.recording) {
      await record.text(ctx, text);
    } else if (looksLikeCardInput(text)) {
      await cards.add(ctx, text);
    } else if (hasWeakDash(text)) {
      // On an iPhone a typed "---" arrives as one dash: a card line must not be graded as an answer.
      await send(ctx, M.dashAmbiguous);
    } else if (!(await grammar.tryAnswer(ctx, text))) {
      await training.answer(ctx, text);
    }
  };
}
