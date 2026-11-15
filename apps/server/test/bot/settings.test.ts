// /mode, /stats, /app (Mini App button + one-time browser login link), /logout
// (spec 9.8 "Mode", 9.9; parity rows 16-18 and 23).
import { LOGIN_TOKEN_TTL_MS } from '@words/core';
import { describe, expect, it } from 'vitest';
import { BTN, M } from '../../src/bot/messages';
import { AppError } from '../../src/errors';
import { USER_ID, createBotHarness, createSeededHarness, dataOf, sessionOf } from './support';
import type { BotHarness } from './support';

const CARDS = ['der Hund --- собака', 'die Katze --- кішка', 'das Haus --- дім'];
const mode = (bh: BotHarness) => bh.h.services.settings.get(USER_ID).mode;
const user = (bh: BotHarness) => bh.h.services.users.get(USER_ID);
const LOCAL = { publicUrl: 'http://localhost:5173', publicUrlIsHttps: false };

/** The login token inside the link of the last /app message. */
function tokenOf(bh: BotHarness): string {
  const match = /login#token=([A-Za-z0-9_-]+)/.exec(bh.lastSent());
  if (!match?.[1]) throw new Error('the last message has no login link');
  return match[1];
}

describe('mode', () => {
  it('[P17] /mode shows the current mode and marks it among the three options', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('mode');
    expect(bh.sent()).toEqual([
      '⚙️ <b>Режим тренування</b>\n\nЗараз: <b>Випадково</b>\nОбидва напрямки впереміш.\n\nРежим спільний для бота й застосунку.',
    ]);
    expect(bh.lastKeyboard()).toEqual([
      [{ text: '● Випадково', callback_data: 'm:r' }],
      [{ text: '○ Німецька → українська', callback_data: 'm:f' }],
      [{ text: '○ Українська → німецька', callback_data: 'm:n' }],
    ]);
  });

  it('[P17] pressing another mode changes it for both surfaces, refreshes the message and confirms with a toast', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('mode');
    const messageId = bh.idOf('Режим тренування');
    bh.clearCalls();

    await bh.press('m:n', { messageId });

    expect(mode(bh)).toBe('native_to_foreign');
    expect(bh.calls).toEqual([
      {
        method: 'editMessageText',
        payload: {
          chat_id: USER_ID,
          message_id: messageId,
          text: M.mode('native_to_foreign', user(bh)),
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: {
            inline_keyboard: [
              [{ text: '○ Випадково', callback_data: 'm:r' }],
              [{ text: '○ Німецька → українська', callback_data: 'm:f' }],
              [{ text: '● Українська → німецька', callback_data: 'm:n' }],
            ],
          },
        },
      },
      { method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-2', text: 'Режим: Українська → німецька' } },
    ]);
    expect(String(bh.calls[0]?.payload.text)).toContain('Бачиш слово українською — пишеш німецькою.');
  });

  it('pressing the current mode changes nothing', async () => {
    const bh = createSeededHarness(CARDS);
    await bh.command('mode');
    const before = bh.h.db.prepare('SELECT mode, updated_at FROM users WHERE id = ?').get(USER_ID);
    bh.h.clock.advance(1000);
    bh.failNext('editMessageText', 400, 'Bad Request: message is not modified: specified new message content and reply markup are exactly the same');

    await bh.press('m:r');

    expect(mode(bh)).toBe('random');
    expect(bh.h.db.prepare('SELECT mode, updated_at FROM users WHERE id = ?').get(USER_ID)).toEqual(before);
    expect(bh.sent()).toHaveLength(1);
    expect(bh.calls.at(-1)).toEqual({ method: 'answerCallbackQuery', payload: { callback_query_id: 'cb-2', text: 'Режим: Випадково' } });
    expect(bh.logs()).toBe('');
  });

  it('a mode changed elsewhere is what /mode shows', async () => {
    const bh = createSeededHarness(CARDS);
    bh.h.services.settings.setMode(USER_ID, 'foreign_to_native'); // e.g. in the web app
    await bh.command('mode');
    expect(bh.lastSent()).toContain('Зараз: <b>Німецька → українська</b>');
    expect(bh.lastKeyboard().map((row) => row[0]?.text.charAt(0))).toEqual(['○', '●', '○']);
  });

  it('[P16] the questions asked after a mode change follow the new mode — not the one that was already asked', async () => {
    const bh = createSeededHarness(CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    expect(bh.lastSent()).toContain('🇩🇪 → 🇺🇦\n<b>der Hund</b>');
    await bh.command('mode');
    const modeMessage = bh.idOf('Режим тренування');

    await bh.press('m:n', { messageId: modeMessage });

    // the current question stays as it was asked; nothing new is sent for a button that only edits
    const current = sessionOf(bh);
    expect(current.status === 'asking' && current.question.direction).toBe('foreign_to_native');
    await bh.text('собака');
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b> der Hund — <b>собака</b>');
    // from now on: Ukrainian shown, German typed
    expect(bh.lastSent()).toMatch(/🇺🇦 → 🇩🇪\n<b>(кішка|дім)<\/b>$/);
    await bh.text('die Katze');
    expect(bh.lastSent()).toMatch(/🇺🇦 → 🇩🇪\n<b>[^<]+<\/b>$/);

    await bh.press('m:f', { messageId: modeMessage });
    await bh.text('das Haus');
    expect(bh.lastSent()).toMatch(/🇩🇪 → 🇺🇦\n<b>[^<]+<\/b>$/);
    await bh.text('щось');
    expect(bh.lastSent()).toMatch(/🇩🇪 → 🇺🇦\n<b>[^<]+<\/b>$/);
  });

  it('[P16] the random mode trains both directions of a card', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('train');
    expect(bh.lastSent()).toContain('🇩🇪 → 🇺🇦\n<b>der Hund</b>');
    await bh.text('собака');
    expect(bh.lastSent()).toContain('🇺🇦 → 🇩🇪\n<b>собака</b>');
    await bh.text('der Hund');
    expect(bh.h.services.cards.get(USER_ID, 1).progress).toMatchObject({ foreign_to_native: { box: 1 }, native_to_foreign: { box: 1 } });
  });
});

describe('stats', () => {
  it('[P18] /stats renders exactly what the stats service reports — the numbers the web app shows', async () => {
    const bh = createSeededHarness(CARDS, { mode: 'foreign_to_native' });
    await bh.command('train');
    await bh.text('собака');
    await bh.text('пес');
    await bh.command('stop');
    bh.clearCalls();

    await bh.command('stats');

    const stats = bh.h.services.stats.get(USER_ID);
    expect(stats).toMatchObject({ totalCards: 3, today: { answers: 2, correct: 1, wrong: 1 }, streakDays: 1, accuracy: 50 });
    expect(bh.sent()).toEqual([M.stats(stats, 'foreign_to_native', user(bh))]);
    expect(bh.lastSent()).toContain('<b>Сьогодні:</b> 2 відповіді · ✅ 1 · 🟡 0 · ❌ 1');
    expect(bh.lastSent()).toContain('<b>Карток:</b> 3');
    expect(bh.lastSent()).toContain('На зараз: 1 повторення і 1 нове запитання.');
    expect(bh.lastSent()).toContain('<i>Режим: Німецька → українська</i>');
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.train, callback_data: 't:go' }]]);
  });

  it('/stats of a new user', async () => {
    const bh = createBotHarness();
    await bh.command('stats');
    expect(bh.lastSent()).toBe(M.stats(bh.h.services.stats.get(USER_ID), 'random', user(bh)));
    expect(bh.lastSent()).toContain('<b>Серія:</b> ще не почалась');
    expect(bh.lastSent()).toContain('<b>За весь час:</b> 0 відповідей');
  });
});

describe('app and login link', () => {
  it('/app with a public HTTPS URL: the Mini App button, the copy button ABOVE the URL button, and a valid one-time link', async () => {
    const bh = createBotHarness();
    await bh.command('app');

    const url = `https://words.test/web/login#token=${tokenOf(bh)}`;
    expect(bh.sent()).toEqual([M.app(url, true)]);
    expect(bh.lastSent()).toContain(`<code>${url}</code>`);
    expect(bh.lastSent()).toContain(`діє ${LOGIN_TOKEN_TTL_MS / 60_000} хвилин`);
    expect(bh.lastKeyboard()).toEqual([
      [{ text: BTN.openApp, web_app: { url: 'https://words.test/web/' } }],
      [{ text: BTN.copyLink, copy_text: { text: url } }],
      [{ text: BTN.openBrowser, url }],
    ]);
    expect(bh.calls[0]?.payload.link_preview_options).toEqual({ is_disabled: true });

    // the link really signs in — once
    const login = bh.h.services.auth.loginWithLinkToken(tokenOf(bh));
    expect(login.user.id).toBe(USER_ID);
    expect(bh.h.services.auth.authenticate(login.token)).toMatchObject({ userId: USER_ID, kind: 'browser' });
    expect(() => bh.h.services.auth.loginWithLinkToken(tokenOf(bh))).toThrowError(AppError);
  });

  it('/app without HTTPS: only the copy button, and the text says the link is local', async () => {
    const bh = createBotHarness({ config: LOCAL });
    await bh.command('app');
    const url = `http://localhost:5173/web/login#token=${tokenOf(bh)}`;
    expect(bh.lastSent()).toBe(M.app(url, false));
    expect(bh.lastSent()).toContain('Локальний режим');
    expect(bh.lastKeyboard()).toEqual([[{ text: BTN.copyLink, copy_text: { text: url } }]]);
    expect(bh.h.services.auth.loginWithLinkToken(tokenOf(bh)).user.id).toBe(USER_ID);
  });

  it('a second /app invalidates the first link', async () => {
    const bh = createBotHarness();
    await bh.command('app');
    const first = tokenOf(bh);
    await bh.command('app');
    const second = tokenOf(bh);
    expect(second).not.toBe(first);
    expect(() => bh.h.services.auth.loginWithLinkToken(first)).toThrowError(expect.objectContaining({ code: 'unauthorized' }));
    expect(bh.h.services.auth.loginWithLinkToken(second).user.id).toBe(USER_ID);
  });

  it('/start web behaves exactly as /app', async () => {
    const bh = createBotHarness();
    await bh.command('start', 'web');
    const url = `https://words.test/web/login#token=${tokenOf(bh)}`;
    expect(bh.sent()).toEqual([M.app(url, true)]);
    expect(dataOf(bh.lastKeyboard())).toEqual([[undefined], [undefined], [undefined]]);
    expect(bh.buttons().map((button) => Object.keys(button).filter((key) => key !== 'text')[0])).toEqual(['web_app', 'copy_text', 'url']);
    expect(bh.h.services.auth.loginWithLinkToken(tokenOf(bh)).user.id).toBe(USER_ID);
  });

  it('[P23] /logout revokes every web session and unused login link of the user', async () => {
    const bh = createBotHarness();
    await bh.command('app');
    const first = bh.h.services.auth.loginWithLinkToken(tokenOf(bh));
    await bh.command('app');
    const second = bh.h.services.auth.loginWithLinkToken(tokenOf(bh));
    await bh.command('app');
    const unusedLink = tokenOf(bh);
    // another user's session must survive
    await bh.command('app', undefined, { userId: 8 });
    const other = bh.h.services.auth.loginWithLinkToken(tokenOf(bh));
    bh.clearCalls();

    await bh.command('logout');

    expect(bh.sent()).toEqual([M.loggedOutEverywhere(2)]);
    expect(bh.lastSent()).toContain('(2)');
    expect(bh.h.services.auth.authenticate(first.token)).toBeNull();
    expect(bh.h.services.auth.authenticate(second.token)).toBeNull();
    expect(() => bh.h.services.auth.loginWithLinkToken(unusedLink)).toThrowError(expect.objectContaining({ code: 'unauthorized' }));
    expect(bh.h.services.auth.authenticate(other.token)).toMatchObject({ userId: 8 });

    await bh.command('logout');
    expect(bh.lastSent()).toBe(M.loggedOutEverywhere(0));
    expect(bh.lastSent()).not.toContain('(0)');
  });
});
