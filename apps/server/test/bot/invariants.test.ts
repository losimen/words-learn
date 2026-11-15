// Invariants of the conversation state machine (spec 9.4, D11, D23, D24), checked after EVERY update of long random
// walks through all commands, text kinds, live and stale buttons, and events from outside the chat (the clock, cards
// deleted in the web app, a changed mode). The walks are deterministic: a failure names its seed and its last steps.
import { PENDING_TTL_MS, TRAINING_IDLE_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { M } from '../../src/bot/messages';
import { USER_ID, createSeededHarness, stateOf } from './support';
import type { BotHarness, Button } from './support';

const SEEDS = [1, 2, 3, 4, 5, 6];
const STEPS = 400;

const COMMANDS = ['start', 'help', 'add', 'train', 'stop', 'words', 'find', 'mode', 'stats', 'app', 'undo', 'cancel', 'logout', 'nonsense'];
const MODES = ['random', 'foreign_to_native', 'native_to_foreign'] as const;

/** mulberry32: a small deterministic generator of floats in [0, 1). */
function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, items: readonly T[]): T | undefined {
  return items[Math.floor(random() * items.length)];
}

interface SessionRow {
  question_id: string;
  card_id: number | null;
  direction: 'foreign_to_native' | 'native_to_foreign';
}

/** The bot session as it is stored — read without the side effects of training.getState(). */
function sessionRow(bh: BotHarness): SessionRow | undefined {
  return bh.h.db
    .prepare("SELECT question_id, card_id, direction FROM training_sessions WHERE user_id = ? AND surface = 'bot'")
    .get(USER_ID) as SessionRow | undefined;
}

const cardIds = (bh: BotHarness): number[] =>
  (bh.h.db.prepare('SELECT id FROM cards WHERE user_id = ? ORDER BY id').all(USER_ID) as Array<{ id: number }>).map((row) => row.id);

const answers = (bh: BotHarness): number =>
  (bh.h.db.prepare('SELECT coalesce(sum(answers), 0) AS n FROM daily_stats WHERE user_id = ?').get(USER_ID) as { n: number }).n;

interface Pressable {
  messageId: number;
  data: string;
}

/** What the chat looks like: which bot messages exist, and every button each of them has ever shown. */
class Chat {
  private readonly shown = new Map<number, Set<string>>();
  private readonly deleted = new Set<number>();
  private seenCalls = 0;
  private seenSent = 0;

  constructor(private readonly bh: BotHarness) {}

  /** Takes in the Bot API calls made since the last look. */
  observe(): void {
    const { calls, sentMessages } = this.bh.api;
    for (; this.seenCalls < calls.length; this.seenCalls++) {
      const call = calls[this.seenCalls];
      if (call === undefined) continue;
      if (call.method === 'deleteMessage') this.deleted.add(Number(call.payload.message_id));
      if (call.method !== 'sendMessage' && call.method !== 'editMessageText') continue;
      const messageId = call.method === 'sendMessage' ? sentMessages[this.seenSent++]?.messageId : Number(call.payload.message_id);
      if (messageId === undefined) continue;
      const markup = call.payload.reply_markup as { inline_keyboard?: Button[][] } | undefined;
      const known = this.shown.get(messageId) ?? new Set<string>();
      for (const button of markup?.inline_keyboard?.flat() ?? []) if (button.callback_data !== undefined) known.add(button.callback_data);
      this.shown.set(messageId, known);
    }
  }

  /** The buttons that are in the chat right now. */
  live(): Pressable[] {
    const out: Pressable[] = [];
    for (const [messageId, keyboard] of this.bh.api.keyboards) {
      for (const button of keyboard.flat()) if (button.callback_data !== undefined) out.push({ messageId, data: button.callback_data });
    }
    return out;
  }

  /** Every button an existing message has ever shown: what a slow client or a double tap can still send. */
  everShown(): Pressable[] {
    const out: Pressable[] = [];
    for (const [messageId, known] of this.shown) if (!this.deleted.has(messageId)) for (const data of known) out.push({ messageId, data });
    return out;
  }

  /** The newest bot message that still exists. */
  newest(): number | undefined {
    return this.bh.api.sentMessages.findLast((sent) => !this.deleted.has(sent.messageId))?.messageId;
  }

  withTrainingButtons(): number[] {
    return [...this.bh.api.keyboards]
      .filter(([, keyboard]) => keyboard.flat().some((button) => button.callback_data?.startsWith('t:i:') || button.callback_data === 't:s'))
      .map(([messageId]) => messageId);
  }
}

interface Step {
  name: string;
  /** may this update record an answer? */
  mayAnswer: boolean;
  isPress: boolean;
  run(): Promise<void>;
}

/** Something that happens outside the chat between two updates. */
function outsideEvent(bh: BotHarness, random: () => number): string | null {
  const roll = random();
  if (roll < 0.012) {
    bh.h.clock.advance(TRAINING_IDLE_MS + 1);
    return 'four idle hours pass';
  }
  if (roll < 0.05) {
    bh.h.clock.advance(PENDING_TTL_MS + 1);
    return 'ten minutes pass';
  }
  if (roll < 0.08) {
    const asked = sessionRow(bh)?.card_id;
    if (asked == null) return null;
    bh.h.services.cards.remove(USER_ID, asked);
    return `the asked card ${asked} is deleted in the web app`;
  }
  if (roll < 0.1) {
    const id = pick(random, cardIds(bh));
    if (id === undefined) return null;
    bh.h.services.cards.remove(USER_ID, id);
    return `card ${id} is deleted in the web app`;
  }
  if (roll < 0.12) {
    const mode = pick(random, MODES) ?? 'random';
    bh.h.services.settings.setMode(USER_ID, mode);
    return `the mode becomes ${mode} in the web app`;
  }
  bh.h.clock.advance(Math.floor(random() * 30_000));
  return null;
}

function nextStep(bh: BotHarness, chat: Chat, random: () => number): Step {
  const row = sessionRow(bh);
  const pending = stateOf(bh).pending !== null;
  const text = (name: string, value: string): Step => ({
    name: `text ${JSON.stringify(value.length > 40 ? `${value.slice(0, 40)}…` : value)} (${name})`,
    mayAnswer: true,
    isPress: false,
    run: () => bh.text(value),
  });
  const press = (button: Pressable, note: string): Step => ({
    name: `press ${button.data} on message ${button.messageId}${note}`,
    mayAnswer: button.data.startsWith('t:i:'),
    isPress: true,
    run: () => bh.press(button.data, { messageId: button.messageId }),
  });
  const command = (name: string, args?: string): Step => ({
    name: `/${name}${args === undefined ? '' : ` ${args}`}`,
    mayAnswer: false,
    isPress: false,
    run: () => bh.command(name, args),
  });

  // a pending step tends to get its input: mostly texts that are refused, so that the step is seen for a while
  if (pending && random() < 0.55) {
    if (random() < 0.2) return { name: 'a photo', mayAnswer: false, isPress: false, run: () => bh.media('photo') };
    return text('input for the pending step', pick(random, ['?!', 'a'.repeat(301), 'der Hund --- пес', '…', 'das Wort3', 'нове слово', 'wort']) ?? '?!');
  }
  // a user without a session tends to start one
  if (!pending && row === undefined && random() < 0.3) return command('train');

  const roll = random();
  if (roll < 0.25) {
    // what a learner types: the right answer to the question on the screen, or a wrong one
    if (row?.card_id != null && random() < 0.7) {
      const card = bh.h.services.cards.get(USER_ID, row.card_id);
      return text('the right answer', row.direction === 'foreign_to_native' ? card.native : card.foreign);
    }
    return text('a wrong answer', pick(random, ['щось не те', 'der Fehler', 'не знаю', '???']) ?? '???');
  }
  if (roll < 0.35) {
    const n = 1 + Math.floor(random() * 25);
    const lines = [`das Wort${n} --- слово${n}`, `слово${n + 1} --- das Wort${n + 1}`, 'без роздільника', 'a --- b --- c'];
    return text('card lines', lines.slice(0, random() < 0.6 ? 1 : 1 + Math.floor(random() * lines.length)).join('\n'));
  }
  if (roll < 0.38) return text('an ambiguous dash', pick(random, ['Знання — сила', 'кіт — кішка', 'eins - zwei']) ?? '');
  if (roll < 0.52) {
    const name = pick(random, COMMANDS) ?? 'help';
    return command(name, name === 'find' && random() < 0.5 ? 'wort' : name === 'start' && random() < 0.3 ? 'web' : undefined);
  }
  if (roll < 0.94) {
    const live = chat.live();
    // the buttons that lead into a pending step are rare in the chat: seek them out
    const leadsToPending = live.filter((button) => /^(c:[fn]:|l:f$)/.test(button.data));
    const opensCard = live.filter((button) => button.data.startsWith('c:v:'));
    const kind = random();
    const button =
      kind < 0.25 && leadsToPending.length > 0
        ? pick(random, leadsToPending)
        : kind < 0.4 && opensCard.length > 0
          ? pick(random, opensCard)
          : kind < 0.7
            ? pick(random, live)
            : pick(random, chat.everShown());
    if (button !== undefined) return press(button, kind >= 0.7 ? ' (maybe stale)' : '');
    return command('words');
  }
  if (roll < 0.97) return { name: 'a sticker', mayAnswer: false, isPress: false, run: () => bh.media('sticker') };
  return { name: 'an edited message', mayAnswer: false, isPress: false, run: () => bh.edited('виправлено') };
}

function checkInvariants(bh: BotHarness, chat: Chat): void {
  const st = stateOf(bh);
  const row = sessionRow(bh);
  const withButtons = chat.withTrainingButtons();

  if (st.pending !== null) {
    // D24: while a pending input is active, no training prompt carries buttons
    expect(withButtons).toEqual([]);
    expect(st.promptMessageId).toBeNull();
    return;
  }

  if (row === undefined) {
    // no session: nothing invites an answer
    expect(withButtons).toEqual([]);
    expect(st.promptMessageId).toBeNull();
    return;
  }

  // D11: a session is asking and nothing is pending — the current question is the newest bot message, the only one
  // with training buttons, and the question a text will be graded against (D23)
  expect(row.card_id).not.toBeNull();
  expect(st.promptQuestionId).toBe(row.question_id);
  expect(st.promptMessageId).not.toBeNull();
  expect(withButtons).toEqual([st.promptMessageId]);
  expect(st.promptMessageId).toBe(chat.newest());
  const keyboard = bh.api.keyboards.get(st.promptMessageId ?? 0) ?? [];
  // An answer that was not right may still be overruled: then an accept row for the question before stands on top.
  const data = keyboard.map((buttons) => buttons.map((button) => button.callback_data));
  if (data.length === 2) expect(data[0]).toEqual([expect.stringMatching(/^t:a:[a-z0-9]+$/)]);
  expect(data.at(-1)).toEqual([`t:i:${row.question_id}`, 't:s']);
  expect(st.promptFirstMessageId).toBeLessThanOrEqual(st.promptMessageId ?? 0);
}

describe('conversation invariants', () => {
  /** what all walks together have been through */
  const seen = { asking: 0, pending: 0, pendingWhileAsking: 0, idle: 0, graded: 0 };
  const texts = new Set<string>();
  const toasts = new Set<string>();
  let walksDone = 0;

  it.each(SEEDS)('random walk %i: the question stays in front of the user and no answer goes astray', async (seed) => {
    const random = generator(seed);
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
    const chat = new Chat(bh);
    const trail: string[] = [];
    let presses = 0;

    for (let step = 1; step <= STEPS; step++) {
      const event = outsideEvent(bh, random);
      if (event !== null) trail.push(`[${event}]`);

      const next = nextStep(bh, chat, random);
      trail.push(next.name);
      const answersBefore = answers(bh);
      if (next.isPress) presses += 1;

      await next.run();
      chat.observe();

      try {
        checkInvariants(bh, chat);
        // every callback query is answered exactly once
        expect(bh.api.callsOf('answerCallbackQuery')).toHaveLength(presses);
        // one update records at most one answer, and only an update that can be an answer
        const graded = answers(bh) - answersBefore;
        expect(graded).toBeGreaterThanOrEqual(0);
        expect(graded).toBeLessThanOrEqual(next.mayAnswer ? 1 : 0);
        seen.graded += graded;
        // no handler fails in a world where Telegram always answers
        expect(bh.logLines().filter((line) => line.level === 'warn' || line.level === 'error')).toEqual([]);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`seed ${seed}, step ${step}: ${reason}\nthe last steps: ${trail.slice(-10).join(' → ')}`, { cause: error });
      }

      if (stateOf(bh).pending !== null) {
        seen.pending += 1;
        if (sessionRow(bh) !== undefined) seen.pendingWhileAsking += 1;
      } else if (sessionRow(bh) !== undefined) seen.asking += 1;
      else seen.idle += 1;
    }

    // every message obeyed the sending rules
    for (const call of bh.calls) {
      if (call.method === 'answerCallbackQuery' && typeof call.payload.text === 'string') toasts.add(call.payload.text);
      if (call.method !== 'sendMessage' && call.method !== 'editMessageText') continue;
      expect(call.payload.parse_mode).toBe('HTML');
      expect(String(call.payload.text).length).toBeLessThan(4096);
      texts.add(String(call.payload.text));
    }
    walksDone += 1;
  });

  it('the walks together went through every state and through the rare paths the invariants are about', () => {
    // meaningful only after all walks: a run filtered down to some of them proves nothing about coverage
    if (walksDone < SEEDS.length) return;
    expect(seen.asking).toBeGreaterThan(500);
    expect(seen.idle).toBeGreaterThan(100);
    expect(seen.pending).toBeGreaterThan(100);
    expect(seen.pendingWhileAsking).toBeGreaterThan(30);
    expect(seen.graded).toBeGreaterThan(200);
    const sent = [...texts];
    const some = (fragment: string): boolean => sent.some((text) => text.includes(fragment));
    expect(some(M.questionChanged)).toBe(true);
    expect(some(M.sessionPaused)).toBe(true);
    expect(some(M.pendingExpired)).toBe(true);
    expect(some(M.dashAmbiguous)).toBe(true);
    expect(some(M.cancelled)).toBe(true);
    expect(some(M.editHasSeparator)).toBe(true);
    expect(some(M.pendingNeedsText)).toBe(true);
    expect(some('✅ Збережено.')).toBe(true);
    expect(some('⏹ Тренування зупинено.')).toBe(true);
    expect(some('💡')).toBe(true);
    expect(toasts.has(M.staleButton)).toBe(true);
    expect(toasts.has(M.cardGone)).toBe(true);
    expect(toasts.has(M.undoUnavailable)).toBe(true);
    expect(toasts.has(M.notTraining)).toBe(true);
  });
});
