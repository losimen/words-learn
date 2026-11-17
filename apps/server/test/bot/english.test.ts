// The bot of the English tenant: English examples and help, no grammar modules, the Mini App under /web/en/, and the
// training of English cards (no German folding, articles or plurals).
import { describe, expect, it } from 'vitest';
import { BTN, M, botDescription, commandsFor } from '../../src/bot/messages';
import { USER_ID, createBotHarness } from './support';
import type { BotHarness } from './support';

const english = (): BotHarness => createBotHarness({ config: { foreignLang: 'en', grammar: false, webBasePath: '/web/en/' } });

describe('English tenant bot', () => {
  it('/start greets with an English example and has no Modules row; the Mini App opens /web/en/', async () => {
    const bh = english();
    await bh.command('start');
    expect(bh.lastSent()).toBe(M.start('Тест', 'en'));
    expect(bh.lastSent()).toContain('англійські слова');
    expect(bh.lastSent()).toContain('<code>scowled - нахмурився</code>');
    expect(bh.lastSent()).not.toContain('der Hund');
    expect(bh.lastKeyboard()).toEqual([
      [
        { text: BTN.train, callback_data: 't:go' },
        { text: BTN.words, callback_data: 'l:o' },
      ],
      [{ text: BTN.openApp, web_app: { url: 'https://words.test/web/en/' } }],
    ]);
  });

  it('/help and /add speak about English, not about articles, umlauts or modules', async () => {
    const bh = english();
    await bh.command('help');
    const help = bh.lastSent();
    expect(help).toContain('англійську й українську');
    expect(help).not.toMatch(/der, die, das|Німецькі|ä, ö|\/modules/u);
    await bh.command('add');
    expect(bh.lastSent()).toContain('scowled - нахмурився');
    expect(bh.lastSent()).not.toContain('Wie geht');
  });

  it('/modules does not exist', async () => {
    const bh = english();
    await bh.command('modules');
    expect(bh.lastSent()).toBe(M.unknownCommand);
  });

  it('the command list and the description of the English bot', () => {
    expect(commandsFor(false).map((c) => c.command)).not.toContain('modules');
    expect(commandsFor(true).map((c) => c.command)).toContain('modules');
    expect(botDescription('en')).toContain('«слово - переклад»');
  });

  it('a card «scowled - нахмурився» is added in any mode, and new users learn English', async () => {
    const bh = english();
    await bh.text('scowled - нахмурився');
    expect(bh.h.services.cards.list(USER_ID).items).toMatchObject([{ foreign: 'scowled', native: 'нахмурився' }]);
    const row = bh.h.db.prepare('SELECT foreign_lang FROM users WHERE id = ?').get(USER_ID) as { foreign_lang: string };
    expect(row.foreign_lang).toBe('en');
  });

  it('the empty list and training without cards show the English example', async () => {
    const bh = english();
    await bh.command('words');
    expect(bh.lastSent()).toContain('scowled - нахмурився');
    await bh.command('train');
    expect(bh.lastSent()).toContain('scowled - нахмурився');
  });
});
