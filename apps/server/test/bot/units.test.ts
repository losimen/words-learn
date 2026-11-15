// Unit tests of the small building blocks: callback_data, keyboards, the keyed queue and logBotError.
import type { CardDto, CardPage, UserDto } from '@words/core';
import { MODE_ORDER } from '@words/core';
import { BotError, GrammyError, HttpError } from 'grammy';
import type { Context } from 'grammy';
import { describe, expect, it } from 'vitest';
import {
  encodeGrammarExercise,
  encodeGrammarIdk,
  encodeGrammarList,
  encodeGrammarReference,
  encodeGrammarStart,
  encodeGrammarStop,
  encodeGrammarTopic,
  encodeGrammarVariant,
  encodeGrammarWeak,
  encodeGrammarWordsAddGroup,
  encodeCardDelete,
  encodeCardDeleteConfirmed,
  encodeCardEdit,
  encodeCardView,
  encodeIdk,
  encodeListAll,
  encodeListBack,
  encodeListOpen,
  encodeListPage,
  encodeListSearch,
  encodeMode,
  encodeNoop,
  encodePendingBack,
  encodePendingDismiss,
  encodeStop,
  encodeTrain,
  encodeUndo,
  parse,
} from '../../src/bot/callback-data';
import * as kb from '../../src/bot/keyboards';
import { logBotError } from '../../src/bot/log';
import { BTN } from '../../src/bot/messages';
import { KeyedQueue } from '../../src/bot/queue';
import { TEST_BOT_TOKEN } from '../helpers/harness';
import { createMemoryLogger, dataOf } from './support';
import type { Button } from './support';

const MAX = Number.MAX_SAFE_INTEGER;
const user: UserDto = { id: 7, firstName: 'Тест', username: 'tester', foreignLang: 'de', nativeLang: 'uk', timezone: 'Europe/Kyiv' };
const https = { publicUrl: 'https://words.test', publicUrlIsHttps: true };
const local = { publicUrl: 'http://localhost:5173', publicUrlIsHttps: false };

const cardWith = (id: number): CardDto => ({
  id,
  foreign: 'der Hund',
  native: 'собака',
  createdAt: 0,
  updatedAt: 0,
  progress: { foreign_to_native: null, native_to_foreign: null },
  stage: 'new',
});

const pageOf = (ids: number[], total: number, offset: number, query = ''): CardPage => ({ items: ids.map(cardWith), total, offset, limit: 8, query });

const rowsOf = (keyboard: { inline_keyboard: unknown } | undefined): Button[][] => (keyboard?.inline_keyboard ?? []) as Button[][];

describe('callback_data', () => {
  it.each([
    [encodeTrain(), 't:go', { kind: 'train' }],
    [encodeIdk('q000000001'), 't:i:q000000001', { kind: 'idk', questionId: 'q000000001' }],
    [encodeStop(), 't:s', { kind: 'stop' }],
    [encodeUndo(12), 'a:u:12', { kind: 'undo', batchId: 12 }],
    [encodeGrammarList(), 'g:o', { kind: 'grammar_list' }],
    [encodeGrammarTopic('modal-verbs'), 'g:t:modal-verbs', { kind: 'grammar_topic', topic: 'modal-verbs' }],
    [encodeGrammarStart('modal-verbs', 'table'), 'g:x:modal-verbs:t', { kind: 'grammar_start', topic: 'modal-verbs', exercise: 'table' }],
    [encodeGrammarStart('emotions', 'pictures'), 'g:x:emotions:p', { kind: 'grammar_start', topic: 'emotions', exercise: 'pictures' }],
    [encodeGrammarExercise('separable-verbs', 'sentences'), 'g:e:separable-verbs:s', { kind: 'grammar_exercise', topic: 'separable-verbs', exercise: 'sentences' }],
    [encodeGrammarWeak('modal-verbs', 'forms'), 'g:w:modal-verbs:f', { kind: 'grammar_weak', topic: 'modal-verbs', exercise: 'forms' }],
    [encodeGrammarReference('modal-verbs', true), 'g:r:modal-verbs:p', { kind: 'grammar_reference', topic: 'modal-verbs', plural: true }],
    [encodeGrammarIdk('mv-c-017'), 'g:i:mv-c-017', { kind: 'grammar_idk', itemId: 'mv-c-017' }],
    [encodeGrammarStop(), 'g:s', { kind: 'grammar_stop' }],
    [encodeGrammarWordsAddGroup('modal-verbs', 'verbs'), 'g:vg:modal-verbs:v', { kind: 'grammar_words_add_group', topic: 'modal-verbs', group: 'verbs' }],
    [encodeGrammarWordsAddGroup('modal-verbs', 'phrases'), 'g:vg:modal-verbs:p', { kind: 'grammar_words_add_group', topic: 'modal-verbs', group: 'phrases' }],
    [encodeGrammarWordsAddGroup('modal-verbs', 'words'), 'g:vg:modal-verbs:w', { kind: 'grammar_words_add_group', topic: 'modal-verbs', group: 'words' }],
    [encodeListOpen(), 'l:o', { kind: 'list_open' }],
    [encodeListPage('0a1b2c', 16), 'l:p:0a1b2c:16', { kind: 'list_page', ctx: '0a1b2c', offset: 16 }],
    [encodeListPage('0a1b2c', 0), 'l:p:0a1b2c:0', { kind: 'list_page', ctx: '0a1b2c', offset: 0 }],
    [encodeListBack(), 'l:b', { kind: 'list_back' }],
    [encodeListSearch(), 'l:f', { kind: 'list_search' }],
    [encodeListAll(), 'l:a', { kind: 'list_all' }],
    [encodeNoop(), 'l:n', { kind: 'noop' }],
    [encodeCardView(5), 'c:v:5', { kind: 'card_view', cardId: 5 }],
    [encodeCardEdit('foreign', 5), 'c:f:5', { kind: 'card_edit', side: 'foreign', cardId: 5 }],
    [encodeCardEdit('native', 5), 'c:n:5', { kind: 'card_edit', side: 'native', cardId: 5 }],
    [encodeCardDelete(5), 'c:d:5', { kind: 'card_delete', cardId: 5 }],
    [encodeCardDeleteConfirmed(5), 'c:y:5', { kind: 'card_delete_confirmed', cardId: 5 }],
    [encodePendingBack(5), 'p:x:5', { kind: 'pending_back', cardId: 5 }],
    [encodePendingBack(0), 'p:x:0', { kind: 'pending_back', cardId: 0 }],
    [encodePendingDismiss(), 'p:d', { kind: 'pending_dismiss' }],
    [encodeMode('random'), 'm:r', { kind: 'mode', mode: 'random' }],
    [encodeMode('foreign_to_native'), 'm:f', { kind: 'mode', mode: 'foreign_to_native' }],
    [encodeMode('native_to_foreign'), 'm:n', { kind: 'mode', mode: 'native_to_foreign' }],
  ])('%s is encoded as %s and parsed back', (encoded, literal, parsed) => {
    expect(encoded).toBe(literal);
    expect(parse(encoded)).toEqual(parsed);
  });

  it.each([
    '',
    't',
    't:x',
    't:go:1',
    't:i:',
    't:i:Q000000001',
    't:i:q1;drop',
    'a:u:0',
    'a:u:-1',
    'a:u:1.5',
    'a:u:abc',
    `a:u:${MAX}0`,
    'a:u:9007199254740992',
    'l:p:0a1b2c',
    'l:p:XYZXYZ:8',
    'l:p:0a1b2:8',
    'l:p:0a1b2c:-8',
    'c:v:0',
    'c:v:01',
    'c:z:5',
    'c:v:5:6',
    'p:x:',
    'p:x:-1',
    'm:x',
    'm:r:1',
    'toString',
    '__proto__',
    'der Hund --- собака',
  ])('rejects %j', (data) => {
    expect(parse(data)).toBeNull();
  });

  it.each([
    ['clock-face', 'k'], ['set-clock', 'z'], ['register', 'r'], ['timetable', 'b'], ['dialogue', 'd'],
    ['scene', 'h'], ['transform', 'n'], ['three-forms', 'v'], ['note', 'e'], ['word-order', 'o'],
  ] as const)('the exercise %s has the letter %s in every grammar button', (exercise, letter) => {
    const topic = exercise.includes('clock') || ['register', 'timetable', 'dialogue'].includes(exercise) ? 'clock' : 'imperative';
    expect(encodeGrammarExercise(topic, exercise)).toBe(`g:e:${topic}:${letter}`);
    expect(parse(encodeGrammarExercise(topic, exercise))).toEqual({ kind: 'grammar_exercise', topic, exercise });
    expect(parse(encodeGrammarStart(topic, exercise))).toEqual({ kind: 'grammar_start', topic, exercise });
    expect(parse(encodeGrammarWeak(topic, exercise))).toEqual({ kind: 'grammar_weak', topic, exercise });
    expect(parse(`g:m:${topic}:${letter}`)).toEqual({ kind: 'grammar_mistakes', topic, exercise });
    expect(parse(`g:p:${topic}:${letter}`)).toEqual({ kind: 'grammar_resume', topic, exercise });
  });

  it('the variant button of a module: «g:vm:<topic>:<variant>», lower-case letters only', () => {
    expect(encodeGrammarVariant('clock', 'official')).toBe('g:vm:clock:official');
    expect(parse('g:vm:clock:official')).toEqual({ kind: 'grammar_variant', topic: 'clock', variant: 'official' });
    expect(parse('g:vm:clock:informal')).toEqual({ kind: 'grammar_variant', topic: 'clock', variant: 'informal' });
    for (const bad of ['g:vm:clock:', 'g:vm:clock:Official', 'g:vm:clock:off-icial', 'g:vm:clock:off1', 'g:vm:clock', 'g:vm::official', `g:vm:clock:${'a'.repeat(17)}`]) {
      expect(parse(bad), bad).toBeNull();
    }
    // the words button of a topic is not confused with it
    expect(parse('g:v:clock')).toEqual({ kind: 'grammar_words', topic: 'clock' });
    // an unknown exercise letter is refused
    expect(parse('g:e:clock:j')).toBeNull();
  });

  it('ids up to Number.MAX_SAFE_INTEGER survive the round trip', () => {
    expect(parse(encodeCardView(MAX))).toEqual({ kind: 'card_view', cardId: MAX });
    expect(parse(encodeUndo(MAX))).toEqual({ kind: 'undo', batchId: MAX });
    expect(parse(encodePendingBack(MAX))).toEqual({ kind: 'pending_back', cardId: MAX });
  });
});

describe('group add callback_data', () => {
  it('fits Telegram’s 64-byte limit for the longest topic id, and is ASCII', () => {
    const longestTopic = 'a'.repeat(32);
    for (const group of ['verbs', 'phrases', 'words'] as const) {
      const data = encodeGrammarWordsAddGroup(longestTopic, group);
      expect(Buffer.byteLength(data, 'utf8')).toBeLessThanOrEqual(64);
      expect(/^[\x20-\x7e]+$/.test(data)).toBe(true);
    }
  });
});

describe('keyboards', () => {
  it('welcome: train, words and modules; the Mini App row only with a public HTTPS URL', () => {
    expect(rowsOf(kb.welcome(https))).toEqual([
      [
        { text: BTN.train, callback_data: 't:go' },
        { text: BTN.words, callback_data: 'l:o' },
      ],
      [{ text: BTN.modules, callback_data: 'g:o' }],
      [{ text: BTN.openApp, web_app: { url: 'https://words.test/web/' } }],
    ]);
    expect(dataOf(rowsOf(kb.welcome(local)))).toEqual([['t:go', 'l:o'], ['g:o']]);
  });

  it('training, afterStop and resume', () => {
    expect(rowsOf(kb.training('q000000001'))).toEqual([
      [
        { text: BTN.idk, callback_data: 't:i:q000000001' },
        { text: BTN.stop, callback_data: 't:s' },
      ],
    ]);
    expect(rowsOf(kb.afterStop())).toEqual([[{ text: BTN.trainAgain, callback_data: 't:go' }]]);
    expect(rowsOf(kb.resume())).toEqual([[{ text: BTN.train, callback_data: 't:go' }]]);
  });

  it('addReport: undo for a batch, train only without a session', () => {
    expect(dataOf(rowsOf(kb.addReport(3, false)))).toEqual([['a:u:3', 't:go']]);
    expect(dataOf(rowsOf(kb.addReport(3, true)))).toEqual([['a:u:3']]);
    expect(dataOf(rowsOf(kb.addReport(null, false)))).toEqual([['t:go']]);
    expect(kb.addReport(null, true)).toBeUndefined();
  });

  it('list: number buttons four per row, the search row, no pager on a single page', () => {
    const rows = rowsOf(kb.list(pageOf([15, 14, 13, 12, 11], 5, 0), 'abcdef', 8));
    expect(dataOf(rows)).toEqual([['c:v:15', 'c:v:14', 'c:v:13', 'c:v:12'], ['c:v:11'], ['l:f']]);
    expect(rows[0]?.map((b) => b.text)).toEqual(['1', '2', '3', '4']);
    expect(rows[2]?.[0]?.text).toBe(BTN.search);
    // exactly one full page is still a single page
    const full = rowsOf(kb.list(pageOf([8, 7, 6, 5, 4, 3, 2, 1], 8, 0), 'abcdef', 8));
    expect(dataOf(full)).toEqual([['c:v:8', 'c:v:7', 'c:v:6', 'c:v:5'], ['c:v:4', 'c:v:3', 'c:v:2', 'c:v:1'], ['l:f']]);
  });

  it('list: the pager shows the page and is inert at the bounds', () => {
    const ids = [8, 7, 6, 5, 4, 3, 2, 1];
    const first = rowsOf(kb.list(pageOf(ids, 20, 0), 'abcdef', 8));
    expect(first[2]).toEqual([
      { text: BTN.prev, callback_data: 'l:n' },
      { text: '1/3', callback_data: 'l:n' },
      { text: BTN.next, callback_data: 'l:p:abcdef:8' },
    ]);
    const middle = rowsOf(kb.list(pageOf(ids, 20, 8), 'abcdef', 8));
    expect(dataOf(middle)[2]).toEqual(['l:p:abcdef:0', 'l:n', 'l:p:abcdef:16']);
    expect(middle[2]?.[1]?.text).toBe('2/3');
    const last = rowsOf(kb.list(pageOf([4, 3, 2, 1], 20, 16), 'abcdef', 8));
    expect(dataOf(last)).toEqual([['c:v:4', 'c:v:3', 'c:v:2', 'c:v:1'], ['l:p:abcdef:8', 'l:n', 'l:n'], ['l:f']]);
    expect(last[1]?.[1]?.text).toBe('3/3');
    // exactly two full pages: the second one is the last
    expect(dataOf(rowsOf(kb.list(pageOf(ids, 16, 8), 'abcdef', 8)))[2]).toEqual(['l:p:abcdef:0', 'l:n', 'l:n']);
  });

  it('list with a query offers "all words"; an empty search result offers both ways out', () => {
    expect(dataOf(rowsOf(kb.list(pageOf([1], 1, 0, 'hund'), 'abcdef', 8)))).toEqual([['c:v:1'], ['l:f', 'l:a']]);
    expect(rowsOf(kb.emptyList(true))).toEqual([
      [
        { text: BTN.allWords, callback_data: 'l:a' },
        { text: BTN.search, callback_data: 'l:f' },
      ],
    ]);
    expect(kb.emptyList(false)).toBeUndefined();
  });

  it('card, confirmDelete, afterDelete and pending', () => {
    expect(rowsOf(kb.card(5))).toEqual([
      [
        { text: BTN.editForeign, callback_data: 'c:f:5' },
        { text: BTN.editNative, callback_data: 'c:n:5' },
      ],
      [{ text: BTN.remove, callback_data: 'c:d:5' }],
      [{ text: BTN.backToList, callback_data: 'l:b' }],
    ]);
    expect(rowsOf(kb.confirmDelete(5))).toEqual([
      [
        { text: BTN.confirmDelete, callback_data: 'c:y:5' },
        { text: BTN.keep, callback_data: 'c:v:5' },
      ],
    ]);
    expect(rowsOf(kb.afterDelete())).toEqual([[{ text: BTN.backToList, callback_data: 'l:b' }]]);
    expect(rowsOf(kb.pending('p:d'))).toEqual([[{ text: BTN.cancel, callback_data: 'p:d' }]]);
    expect(rowsOf(kb.pending(5))).toEqual([[{ text: BTN.cancel, callback_data: 'p:x:5' }]]);
    expect(rowsOf(kb.pending(0))).toEqual([[{ text: BTN.cancel, callback_data: 'p:x:0' }]]);
  });

  it('mode: three rows in MODE_ORDER, the current one marked', () => {
    const rows = rowsOf(kb.mode('native_to_foreign', user));
    expect(dataOf(rows)).toEqual([['m:r'], ['m:f'], ['m:n']]);
    expect(rows.map((row) => row[0]?.text.charAt(0))).toEqual(['○', '○', '●']);
    expect(MODE_ORDER).toHaveLength(rows.length);
  });

  it('stats: the train button only without a session', () => {
    expect(dataOf(rowsOf(kb.stats(false)))).toEqual([['t:go']]);
    expect(kb.stats(true)).toBeUndefined();
  });

  it('app: Mini App, copy and URL buttons with HTTPS — the copy button above the URL button; only copy without', () => {
    const url = 'https://words.test/web/login#token=abc';
    expect(rowsOf(kb.app(url, https))).toEqual([
      [{ text: BTN.openApp, web_app: { url: 'https://words.test/web/' } }],
      [{ text: BTN.copyLink, copy_text: { text: url } }],
      [{ text: BTN.openBrowser, url }],
    ]);
    const localUrl = 'http://localhost:5173/web/login#token=abc';
    expect(rowsOf(kb.app(localUrl, local))).toEqual([[{ text: BTN.copyLink, copy_text: { text: localUrl } }]]);
  });

  it('every callback_data stays within 64 bytes for ids up to Number.MAX_SAFE_INTEGER and never holds user text', () => {
    const ids = Array.from({ length: 8 }, (_, i) => MAX - i);
    const keyboards = [
      kb.welcome(https),
      kb.training('zzzzzzzzzz'),
      kb.afterStop(),
      kb.resume(),
      kb.addReport(MAX, false),
      kb.list(pageOf(ids, 5000, 4992, 'x'.repeat(100)), 'ffffff', 8),
      kb.list(pageOf(ids, 5000, 2496), 'ffffff', 8),
      kb.emptyList(true),
      kb.card(MAX),
      kb.confirmDelete(MAX),
      kb.afterDelete(),
      kb.pending('p:d'),
      kb.pending(MAX),
      kb.mode('random', user),
      kb.stats(false),
    ];
    const all = keyboards.flatMap((keyboard) => rowsOf(keyboard).flat());
    const data = all.map((button) => button.callback_data).filter((d): d is string => d !== undefined);
    expect(data.length).toBeGreaterThan(30);
    for (const d of data) {
      expect(Buffer.byteLength(d, 'utf8')).toBeLessThanOrEqual(64);
      expect(d).toMatch(/^[a-z0-9:]+$/);
      expect(parse(d)).not.toBeNull();
    }
    // no keyboard has an empty row (Telegram would reject it)
    for (const keyboard of keyboards) for (const row of rowsOf(keyboard)) expect(row.length).toBeGreaterThan(0);
  });
});

describe('KeyedQueue', () => {
  const deferred = (): { promise: Promise<void>; resolve(): void; reject(error: Error): void } => {
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
  const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

  it('runs the tasks of one key strictly one after another, in arrival order', async () => {
    const queue = new KeyedQueue();
    const log: string[] = [];
    const gate = deferred();
    const first = queue.run(1, async () => {
      log.push('a:start');
      await gate.promise;
      log.push('a:end');
    });
    const second = queue.run(1, async () => {
      log.push('b');
    });
    await tick();
    expect(log).toEqual(['a:start']);
    gate.resolve();
    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(log).toEqual(['a:start', 'a:end', 'b']);
  });

  it('different keys run concurrently', async () => {
    const queue = new KeyedQueue();
    const log: string[] = [];
    const gate = deferred();
    const slow = queue.run(1, async () => {
      await gate.promise;
      log.push('slow');
    });
    await queue.run(2, async () => {
      log.push('other');
    });
    expect(log).toEqual(['other']);
    gate.resolve();
    await slow;
    expect(log).toEqual(['other', 'slow']);
  });

  it('a rejected task does not block the tasks behind it; run() passes the rejection on', async () => {
    const queue = new KeyedQueue();
    const log: string[] = [];
    const failing = queue.run(1, async () => {
      throw new Error('boom');
    });
    const next = queue.run(1, async () => {
      log.push('next');
    });
    await expect(failing).rejects.toThrow('boom');
    await expect(next).resolves.toBe(true);
    expect(log).toEqual(['next']);
  });

  it('`limit` tasks may wait behind the running one; a further one resolves false without running', async () => {
    const queue = new KeyedQueue(2);
    const gate = deferred();
    let ran = 0;
    const task = async (): Promise<void> => {
      await gate.promise;
      ran += 1;
    };
    const accepted = [queue.run(1, task), queue.run(1, task), queue.run(1, task)];
    await expect(queue.run(1, task)).resolves.toBe(false);
    // another key is not affected
    await expect(queue.run(2, async () => undefined)).resolves.toBe(true);
    gate.resolve();
    await expect(Promise.all(accepted)).resolves.toEqual([true, true, true]);
    expect(ran).toBe(3);
    // the lane is free again
    await expect(queue.run(1, task)).resolves.toBe(true);
    expect(ran).toBe(4);
  });

  it('the default limit is 20 waiting tasks', async () => {
    const queue = new KeyedQueue();
    const gate = deferred();
    const accepted = Array.from({ length: 21 }, () => queue.run(1, () => gate.promise));
    await expect(queue.run(1, () => gate.promise)).resolves.toBe(false);
    gate.resolve();
    await expect(Promise.all(accepted)).resolves.toEqual(Array.from({ length: 21 }, () => true));
  });

  it('idle() resolves at once when nothing runs, otherwise when the last task has settled', async () => {
    const queue = new KeyedQueue();
    await queue.idle();
    const gate = deferred();
    let idle = false;
    const a = queue.run(1, () => gate.promise);
    const b = queue.run(2, () => gate.promise);
    void queue.idle().then(() => {
      idle = true;
    });
    await tick();
    expect(idle).toBe(false);
    gate.resolve();
    await Promise.all([a, b]);
    await tick();
    expect(idle).toBe(true);
    await queue.idle();
  });

  it('idle() waits for EVERY key: one user finishing does not mean the queue has drained', async () => {
    const queue = new KeyedQueue();
    const first = deferred();
    const second = deferred();
    let idle = false;
    const a = queue.run(1, () => first.promise);
    const b = queue.run(2, () => second.promise);
    void queue.idle().then(() => {
      idle = true;
    });

    first.resolve();
    await a;
    await tick();
    // the task of key 2 is still running
    expect(idle).toBe(false);

    second.resolve();
    await b;
    await tick();
    expect(idle).toBe(true);
  });
});

describe('logBotError', () => {
  const telegramError = (code: number, description: string, payload: Record<string, unknown>): GrammyError =>
    new GrammyError("Call to 'sendMessage' failed!", { ok: false, error_code: code, description }, 'sendMessage', payload);

  it('logs a GrammyError as method, error_code and description — never its payload', () => {
    const memory = createMemoryLogger();
    const error = telegramError(400, 'Bad Request: chat not found', { chat_id: 7, text: 'the secret text of the message' });
    logBotError(memory.logger, 'warn', 'setup', error);
    const [line] = memory.lines();
    expect(line).toMatchObject({
      level: 'warn',
      where: 'setup',
      name: 'GrammyError',
      method: 'sendMessage',
      error_code: 400,
      description: 'Bad Request: chat not found',
    });
    expect(Object.keys(line ?? {}).sort()).toEqual(['description', 'error_code', 'level', 'method', 'msg', 'name', 'where']);
    expect(memory.logs()).not.toContain('the secret text');
  });

  it('unwraps a BotError and never logs its ctx (which holds the bot token)', () => {
    const memory = createMemoryLogger();
    const ctx = { api: { token: TEST_BOT_TOKEN }, update: { update_id: 5, message: { text: 'what the user typed' } } } as unknown as Context;
    const inner = telegramError(500, 'Internal Server Error', { text: `https://words.test/web/login#token=one-time-token` });
    logBotError(memory.logger, 'error', 'handler', new BotError(inner, ctx), 5);
    expect(memory.lines()[0]).toMatchObject({ level: 'error', where: 'handler', update_id: 5, name: 'GrammyError', error_code: 500 });
    const logs = memory.logs();
    expect(logs).not.toContain(TEST_BOT_TOKEN);
    expect(logs).not.toContain('what the user typed');
    expect(logs).not.toContain('one-time-token');
  });

  it('logs an HttpError as name and message, without the wrapped network error', () => {
    const memory = createMemoryLogger();
    const cause = new Error(`request to https://api.telegram.org/bot${TEST_BOT_TOKEN}/sendMessage failed`);
    logBotError(memory.logger, 'warn', 'self-check', new HttpError("Network request for 'sendMessage' failed!", cause));
    expect(memory.lines()[0]).toMatchObject({ level: 'warn', where: 'self-check', name: 'HttpError', message: "Network request for 'sendMessage' failed!" });
    expect(memory.lines()[0]).not.toHaveProperty('stack');
    expect(memory.logs()).not.toContain(TEST_BOT_TOKEN);
  });

  it('logs any other error with its message and stack, and a thrown non-error as text', () => {
    const memory = createMemoryLogger();
    logBotError(memory.logger, 'error', 'handler', new TypeError('x is not a function'), 9);
    logBotError(memory.logger, 'debug', 'handler', 'just a string');
    const [first, second] = memory.lines();
    expect(first).toMatchObject({ level: 'error', where: 'handler', update_id: 9, name: 'TypeError', message: 'x is not a function' });
    expect(String(first?.stack)).toContain('TypeError: x is not a function');
    expect(second).toMatchObject({ level: 'debug', where: 'handler', name: 'string', message: 'just a string' });
  });
});
