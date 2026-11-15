import type { UserDto } from '@words/core';
import type { Context } from 'grammy';

export type BotContext = Context & {
  user: UserDto;
  /** what the handlers of this update have sent so far (maintained by the helpers of telegram.ts; read by the prompt sync) */
  flags: { sentMessage: boolean; sentPrompt: boolean };
};

/** What a callback handler wants shown by answerCallbackQuery: a toast, or a modal alert when `alert` is set. */
export interface Toast {
  text: string;
  alert?: boolean;
}
