// Random walks in a world where Telegram FAILS: every Bot API call may be refused (5xx, 403, 400) at random.
// The chat can then not always be kept tidy (9.4: a handler that throws skips the prompt sync), but the safety
// properties must hold after every update all the same:
//   * bot.handleUpdate() resolves — the error boundary never lets an update reject (9.2);
//   * every callback query gets exactly one answerCallbackQuery attempt (9.5 rule 1);
//   * one update records at most one answer, and only for the question whose prompt was really DELIVERED (D23);
//   * while a pending input is active no message is recorded as carrying the training buttons (D24);
//   * the log holds flat, harmless records only (9.6) — never the bot token.
// Afterwards, once Telegram works again, one ordinary update puts the current question back in front of the user (D11).
import { PENDING_TTL_MS, TRAINING_IDLE_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { TEST_BOT_TOKEN } from '../helpers/harness';
import { USER_ID, createSeededHarness, stateOf } from './support';
import type { BotHarness } from './support';

const SEEDS = [11, 12, 13, 14];
const STEPS = 300;
const COMMANDS = ['start', 'help', 'train', 'stop', 'words', 'find', 'mode', 'stats', 'app', 'undo', 'cancel', 'logout'];
/** The record `logBotError` writes (9.6), plus the level and the message the test logger adds. */
const SAFE_LOG_KEYS = new Set(['level', 'msg', 'where', 'update_id', 'name', 'method', 'error_code', 'description', 'message', 'stack']);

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

const pick = <T>(random: () => number, items: readonly T[]): T | undefined => items[Math.floor(random() * items.length)];

interface SessionRow {
  question_id: string;
  card_id: number | null;
  direction: 'foreign_to_native' | 'native_to_foreign';
  updated_at: number;
}

/** The bot session as it is stored — read without the side effects of training.getState(). */
const sessionRow = (bh: BotHarness): SessionRow | undefined =>
  bh.h.db
    .prepare("SELECT question_id, card_id, direction, updated_at FROM training_sessions WHERE user_id = ? AND surface = 'bot'")
    .get(USER_ID) as SessionRow | undefined;

// Word answers only: grammar first attempts are in daily_stats too, and they are not what this walk grades.
const answers = (bh: BotHarness): number =>
  (
    bh.h.db
      .prepare(
        `SELECT coalesce(sum(answers), 0) - (SELECT count(*) FROM grammar_attempts WHERE user_id = ?) AS n
         FROM daily_stats WHERE user_id = ?`,
      )
      .get(USER_ID, USER_ID) as { n: number }
  ).n;

interface Pressable {
  messageId: number;
  data: string;
}

/** What can be pressed: the buttons in the chat now, and every button an existing message showed after some update. */
class Chat {
  private readonly shown = new Map<number, Set<string>>();
  private seenCalls = 0;

  constructor(private readonly bh: BotHarness) {}

  observe(): void {
    for (const [messageId, keyboard] of this.bh.api.keyboards) {
      const known = this.shown.get(messageId) ?? new Set<string>();
      for (const button of keyboard.flat()) if (button.callback_data !== undefined) known.add(button.callback_data);
      this.shown.set(messageId, known);
    }
    for (; this.seenCalls < this.bh.calls.length; this.seenCalls++) {
      const call = this.bh.calls[this.seenCalls];
      if (call?.method === 'deleteMessage') this.shown.delete(Number(call.payload.message_id));
    }
  }

  live(): Pressable[] {
    const out: Pressable[] = [];
    for (const [messageId, keyboard] of this.bh.api.keyboards) {
      for (const button of keyboard.flat()) if (button.callback_data !== undefined) out.push({ messageId, data: button.callback_data });
    }
    return out;
  }

  /** What a slow client or a double tap can still send. */
  everShown(): Pressable[] {
    const out: Pressable[] = [];
    for (const [messageId, known] of this.shown) for (const data of known) out.push({ messageId, data });
    return out;
  }
}

interface Step {
  name: string;
  kind: 'text' | 'press' | 'other';
  data?: string;
  run(): Promise<void>;
}

function nextStep(bh: BotHarness, chat: Chat, random: () => number): Step {
  const row = sessionRow(bh);
  const text = (value: string): Step => ({ name: `text ${JSON.stringify(value)}`, kind: 'text', run: () => bh.text(value) });
  const roll = random();
  if (roll < 0.3) {
    if (row?.card_id != null && random() < 0.6) {
      const card = bh.h.services.cards.get(USER_ID, row.card_id);
      return text(row.direction === 'foreign_to_native' ? card.native : card.foreign);
    }
    return text(pick(random, ['щось не те', 'der Fehler', '?!', 'нове слово', 'a --- b --- c']) ?? '?!');
  }
  if (roll < 0.38) {
    const n = 1 + Math.floor(random() * 20);
    return text(`das Wort${n} --- слово${n}`);
  }
  if (roll < 0.4) return text('Знання — сила');
  if (roll < 0.58) {
    const name = pick(random, COMMANDS) ?? 'help';
    return { name: `/${name}`, kind: 'other', run: () => bh.command(name, name === 'find' && random() < 0.5 ? 'wort' : undefined) };
  }
  if (roll < 0.94) {
    const button = random() < 0.75 ? pick(random, chat.live()) : pick(random, chat.everShown());
    if (button !== undefined) {
      return { name: `press ${button.data} on ${button.messageId}`, kind: 'press', data: button.data, run: () => bh.press(button.data, { messageId: button.messageId }) };
    }
    return { name: '/words', kind: 'other', run: () => bh.command('words') };
  }
  if (roll < 0.97) return { name: 'a sticker', kind: 'other', run: () => bh.media('sticker') };
  return { name: 'an edited message', kind: 'other', run: () => bh.edited('виправлено') };
}

/** Scripts failures for the calls of the next update. `bestEffortToo`: also the calls whose errors the bot ignores. */
function sabotage(bh: BotHarness, random: () => number, bestEffortToo: boolean): string[] {
  const planned: string[] = [];
  const fail = (method: string, chance: number): void => {
    if (random() >= chance) return;
    const kind = random();
    if (kind < 0.6) bh.failNext(method, 500, 'Internal Server Error');
    else if (kind < 0.75) bh.failNext(method, 403, 'Forbidden: bot was blocked by the user');
    else if (kind < 0.9) bh.failNext(method, 429, 'Too Many Requests: retry after 0', { retry_after: 0 });
    else bh.failNext(method, 400, 'Bad Request: message to edit not found');
    planned.push(method);
  };
  fail('sendMessage', 0.18);
  fail('editMessageText', 0.18);
  if (bestEffortToo) {
    fail('editMessageReplyMarkup', 0.2);
    fail('deleteMessage', 0.2);
    fail('answerCallbackQuery', 0.2);
  }
  return planned;
}

describe.each([
  ['sendMessage and editMessageText fail', false],
  ['every Bot API call may fail', true],
] as const)('walks through a failing Telegram: %s', (_name, bestEffortToo) => {
  it.each(SEEDS)('random walk %i keeps the safety properties, and the chat heals afterwards', async (seed) => {
    const random = generator(seed);
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім']);
    const chat = new Chat(bh);
    const trail: string[] = [];
    let presses = 0;
    let gradedTotal = 0;

    for (let step = 1; step <= STEPS; step++) {
      const outside = random();
      if (outside < 0.01) bh.h.clock.advance(TRAINING_IDLE_MS + 1);
      else if (outside < 0.04) bh.h.clock.advance(PENDING_TTL_MS + 1);
      else if (outside < 0.07) {
        const asked = sessionRow(bh)?.card_id;
        if (asked != null) bh.h.services.cards.remove(USER_ID, asked);
      } else bh.h.clock.advance(Math.floor(random() * 20_000));

      const next = nextStep(bh, chat, random);
      const failing = sabotage(bh, random, bestEffortToo);
      trail.push(failing.length > 0 ? `${next.name} [failing: ${failing.join(', ')}]` : next.name);

      const rowBefore = sessionRow(bh);
      const stBefore = stateOf(bh);
      const answersBefore = answers(bh);
      const incomingId = bh.api.nextMessageId() + 1; // the id the next incoming message will get (ids are consecutive)
      if (next.kind === 'press') presses += 1;

      try {
        await next.run(); // must resolve: the error boundary never lets an update reject
        bh.api.clearFailures(); // a failure no call has consumed must not leak into the next update
        chat.observe();

        // every callback query is answered exactly once — attempted once even when Telegram refuses the answer
        expect(bh.api.callsOf('answerCallbackQuery')).toHaveLength(presses);

        const graded = answers(bh) - answersBefore;
        gradedTotal += graded;
        expect(graded === 0 || graded === 1).toBe(true);
        if (graded === 1) {
          // D23: an answer is recorded only for the current question, and a typed one only when exactly that
          // question had been delivered, nothing was pending, and the text is newer than its prompt
          expect(rowBefore).toBeDefined();
          if (next.kind === 'text') {
            expect(stBefore.pending).toBeNull();
            expect(stBefore.expiredPending).toBeNull();
            expect(stBefore.promptQuestionId).toBe(rowBefore?.question_id);
            expect(stBefore.promptFirstMessageId).not.toBeNull();
            expect(incomingId).toBeGreaterThan(stBefore.promptFirstMessageId ?? Infinity);
          } else {
            expect(next.kind).toBe('press');
            expect(next.data).toBe(`t:i:${rowBefore?.question_id}`);
          }
        }

        const st = stateOf(bh);
        // D24 as far as the bot can know it: while a step is pending no message is recorded as carrying the buttons
        if (st.pending !== null) expect(st.promptMessageId).toBeNull();
        // the delivered question is never ahead of what reached the chat: it is a question of some message that was sent
        if (st.promptMessageId !== null) {
          expect(bh.api.sentMessages.some((sent) => sent.messageId === st.promptMessageId)).toBe(true);
          expect(st.promptQuestionId).not.toBeNull();
          expect(st.promptFirstMessageId).toBeLessThanOrEqual(st.promptMessageId);
        }
        if (!bestEffortToo) {
          // when keyboards can always be removed, at most one message has the training buttons: the recorded one
          const withButtons = [...bh.api.keyboards]
            .filter(([, keyboard]) => keyboard.flat().some((button) => button.callback_data?.startsWith('t:i:')))
            .map(([messageId]) => messageId);
          expect(withButtons).toEqual(st.promptMessageId === null ? [] : [st.promptMessageId]);
          if (st.pending !== null) expect(withButtons).toEqual([]);
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`seed ${seed}, step ${step}: ${reason}\nthe last steps: ${trail.slice(-8).join(' → ')}`, { cause: error });
      }
    }

    // the walk really went through failures and through graded answers
    const levels = bh.logLines().map((line) => line.level);
    expect(levels.filter((level) => level === 'error').length).toBeGreaterThan(10);
    expect(gradedTotal).toBeGreaterThan(10);

    // 9.6: every record is flat and harmless
    expect(bh.logs()).not.toContain(TEST_BOT_TOKEN);
    expect(bh.logs()).not.toContain('token-0');
    for (const line of bh.logLines()) {
      for (const [key, value] of Object.entries(line)) {
        expect(SAFE_LOG_KEYS.has(key)).toBe(true);
        expect(typeof value === 'object' && value !== null).toBe(false);
      }
    }

    // Telegram works again: one ordinary update and the current question is in front of the user (D11)
    bh.h.clock.advance(PENDING_TTL_MS + 1); // whatever step was pending has run out
    await bh.command('train');
    const st = stateOf(bh);
    const row = sessionRow(bh);
    if (row === undefined) {
      expect(st.promptMessageId).toBeNull();
    } else {
      expect(st.pending).toBeNull();
      expect(st.promptQuestionId).toBe(row.question_id);
      expect(st.promptMessageId).toBe(bh.api.sentMessages.at(-1)?.messageId);
      expect(bh.api.keyboards.get(st.promptMessageId ?? 0)?.flat().map((button) => button.callback_data)).toEqual([`t:i:${row.question_id}`, 't:s']);
    }
  });
});
