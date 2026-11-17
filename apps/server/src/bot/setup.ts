// Bot-wide configuration at Telegram: the command list, the chat Menu Button and the two descriptions, plus the
// webhook registration. Every step is idempotent — it reads the current value and writes only when it differs —
// because `tsx watch` restarts the server on every save and unchanged values must not cause four writes each time.
import { GrammyError } from 'grammy';
import type { Api, Bot } from 'grammy';
import type { BotCommand, MenuButton } from 'grammy/types';
import type { AppConfig } from '../config';
import type { Logger } from '../contracts';
import type { BotContext } from './context';
import { logBotError } from './log';
import { BOT_SHORT_DESCRIPTION, botDescription, commandsFor, MENU_BUTTON_TEXT } from './messages';

/** The update kinds the bot asks Telegram for, in polling and in webhook mode. */
export const ALLOWED_UPDATES = ['message', 'edited_message', 'callback_query', 'my_chat_member'] as const;

export const SETUP_STEPS = ['commands', 'menu_button', 'short_description', 'description'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

const PRIVATE_CHATS = { scope: { type: 'all_private_chats' } } as const;

/** True for a Telegram answer with that error code (401 = the token was rejected, 409 = a competing consumer). */
export function isTelegramError(error: unknown, code: number): boolean {
  return error instanceof GrammyError && error.error_code === code;
}

function sameCommands(current: readonly BotCommand[], wanted: readonly BotCommand[]): boolean {
  return (
    current.length === wanted.length &&
    current.every((c, i) => c.command === wanted[i]?.command && c.description === wanted[i]?.description)
  );
}

/** The Mini App button with a public HTTPS URL; otherwise the plain command list (this also removes a stale button). */
function wantedMenuButton(config: AppConfig): MenuButton {
  return config.publicUrlIsHttps
    ? { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: `${config.publicUrl}${config.webBasePath}` } }
    : { type: 'commands' };
}

function sameMenuButton(current: MenuButton, wanted: MenuButton): boolean {
  if (current.type !== wanted.type) return false;
  if (current.type !== 'web_app' || wanted.type !== 'web_app') return true;
  return current.text === wanted.text && current.web_app.url === wanted.web_app.url;
}

function runners(api: Api, config: AppConfig): Record<SetupStep, () => Promise<void>> {
  return {
    async commands() {
      const current = await api.getMyCommands(PRIVATE_CHATS);
      const wanted = commandsFor(config.grammar);
      if (!sameCommands(current, wanted)) await api.setMyCommands(wanted, PRIVATE_CHATS);
    },
    // No chat_id: the default button of all private chats.
    async menu_button() {
      const wanted = wantedMenuButton(config);
      const current = await api.getChatMenuButton();
      if (!sameMenuButton(current, wanted)) await api.setChatMenuButton({ menu_button: wanted });
    },
    async short_description() {
      const current = await api.getMyShortDescription();
      if (current.short_description !== BOT_SHORT_DESCRIPTION) await api.setMyShortDescription(BOT_SHORT_DESCRIPTION);
    },
    async description() {
      const current = await api.getMyDescription();
      const wanted = botDescription(config.foreignLang);
      if (current.description !== wanted) await api.setMyDescription(wanted);
    },
  };
}

/**
 * Runs the given steps (default: all four), each independent of the others. A failing read or write is logged at
 * `warn` and does not stop the rest; the failed steps are returned so that the runtime can retry exactly those.
 * Only a rejected token (401) is thrown: nothing can succeed after it.
 */
export async function setup(
  bot: Bot<BotContext>,
  config: AppConfig,
  logger: Logger,
  steps: readonly SetupStep[] = SETUP_STEPS,
): Promise<SetupStep[]> {
  const run = runners(bot.api, config);
  const failed: SetupStep[] = [];
  for (const step of steps) {
    try {
      await run[step]();
    } catch (error) {
      if (isTelegramError(error, 401)) throw error;
      logBotError(logger, 'warn', 'setup', error);
      failed.push(step);
    }
  }
  return failed;
}

/** Registers the webhook of this server. Pending updates are not dropped: Telegram delivers what it buffered. */
export async function registerWebhook(bot: Bot<BotContext>, config: AppConfig): Promise<void> {
  if (config.webhookSecret === null) throw new Error('registerWebhook requires config.webhookSecret');
  await bot.api.setWebhook(config.webhookUrl, { secret_token: config.webhookSecret, allowed_updates: ALLOWED_UPDATES });
}
