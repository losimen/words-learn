// Slash commands: /start /help /add /record /train /modules /stop /words /find /mode /stats /app /undo /cancel /logout.
// /remember is a hidden alias of /record. Every command first deals with a pending input (an expired one is cleared
// silently, an active one is cancelled).
import { Composer } from 'grammy';
import type { CommandContext } from 'grammy';
import type { BotDeps } from '../../contracts';
import type { BotContext } from '../context';
import * as kb from '../keyboards';
import { M } from '../messages';
import { send } from '../telegram';
import type { CardFlows } from './cards';
import type { GrammarFlow } from './grammar';
import type { RecordFlow } from './record';
import type { TrainingFlow } from './training';

/** The deep-link payload of `/start web` (the web landing page links to it): behaves exactly as /app. */
const START_PAYLOAD_WEB = 'web';

type CommandHandler = (ctx: CommandContext<BotContext>, cancelledPending: boolean) => Promise<unknown>;

export function createCommands(deps: BotDeps, training: TrainingFlow, cards: CardFlows, grammar: GrammarFlow, record: RecordFlow): Composer<BotContext> {
  const { config, services } = deps;
  const composer = new Composer<BotContext>();

  /** Registers a command; `cancelledPending` tells the handler whether an ACTIVE pending step was cancelled for it. */
  const command = (name: string, handler: CommandHandler): void => {
    composer.command(name, async (ctx) => {
      await handler(ctx, await cards.dropPending(ctx));
    });
  };

  /** The Mini App button and a fresh one-time browser login link; every call invalidates the links issued before. */
  async function app(ctx: BotContext): Promise<void> {
    const link = services.auth.issueLoginLink(ctx.user.id);
    await send(ctx, M.app(link.url, config.publicUrlIsHttps), { reply_markup: kb.app(link.url, config) });
  }

  command('start', async (ctx) => {
    if (ctx.match.trim() === START_PAYLOAD_WEB) await app(ctx);
    else await send(ctx, M.start(ctx.user.firstName, ctx.user.foreignLang), { reply_markup: kb.welcome(config) });
  });

  command('help', (ctx) => send(ctx, M.help(ctx.user.foreignLang)));

  command('add', (ctx) => send(ctx, M.addHowTo(ctx.user.foreignLang)));

  command('record', (ctx) => record.start(ctx));

  // A hidden alias: not in the command list, but it works like /record.
  command('remember', (ctx) => record.start(ctx));

  command('train', async (ctx) => {
    await record.endSilently(ctx);
    await training.train(ctx);
  });

  // Only where the grammar modules exist (the German tenant); elsewhere /modules is an unknown command.
  if (config.grammar) {
    command('modules', async (ctx) => {
      await record.endSilently(ctx);
      await grammar.list(ctx);
    });
  }

  command('stop', async (ctx) => {
    // In the record mode /stop ends it; a training session that runs too ends as before.
    if (await record.stop(ctx)) {
      if (training.sessionActive(ctx)) await training.stop(ctx);
      return;
    }
    await training.stop(ctx);
  });

  command('words', (ctx) => cards.openList(ctx, ''));

  command('find', async (ctx) => {
    const query = ctx.match.trim();
    if (query === '') await cards.startSearch(ctx);
    else await cards.openList(ctx, query);
  });

  command('mode', (ctx) => {
    const { mode } = services.settings.get(ctx.user.id);
    return send(ctx, M.mode(mode, ctx.user), { reply_markup: kb.mode(mode, ctx.user) });
  });

  command('stats', (ctx) => {
    const uid = ctx.user.id;
    const text = M.stats(services.stats.get(uid), services.settings.get(uid).mode, ctx.user);
    return send(ctx, text, { reply_markup: kb.stats(training.sessionActive(ctx)) });
  });

  command('app', (ctx) => app(ctx));

  command('undo', (ctx) => cards.undoLast(ctx));

  command('cancel', async (ctx, cancelledPending) => {
    if (await record.stop(ctx)) return;
    await send(ctx, cancelledPending ? M.cancelled : M.nothingToCancel(training.sessionActive(ctx)));
  });

  command('logout', (ctx) => send(ctx, M.loggedOutEverywhere(services.auth.revokeAll(ctx.user.id))));

  return composer;
}
