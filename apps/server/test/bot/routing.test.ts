// Routing precedence for text messages (spec 9.3): commands > pending input > card lines > an ambiguous dash > answer > hint.
import { describe, expect, it } from 'vitest';
import { M } from '../../src/bot/messages';
import { USER_ID, answersOf, createBotHarness, createSeededHarness, dataOf, sessionOf, stateOf } from './support';

const EM_DASH = '—';
const cards = (bh: ReturnType<typeof createBotHarness>) => bh.h.services.cards.list(USER_ID).items;

describe('routing precedence', () => {
  it('[P1] a card line in the middle of a training session is added; the session survives and the question is re-sent, not answered', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    const question = stateOf(bh).promptQuestionId;
    bh.clearCalls();

    await bh.text('die Katze --- кішка');

    expect(cards(bh).map((card) => card.foreign)).toEqual(['die Katze', 'der Hund']);
    expect(answersOf(bh)).toBe(0);
    const session = sessionOf(bh);
    expect(session.status === 'asking' && session.question.id).toBe(question);
    // the report, then the same question again as the newest message
    expect(bh.sent()).toHaveLength(2);
    expect(bh.sent()[0]).toContain('➕ Додав: <b>die Katze</b> — кішка');
    expect(bh.sent()[1]).toBe('🇩🇪 → 🇺🇦\n<b>der Hund</b>');
    expect(dataOf(bh.lastKeyboard())).toEqual([[`t:i:${question}`, 't:s']]);
  });

  it('with a pending edit a card line is NOT added: it is rejected as the new text and the step stays', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('words');
    await bh.press('c:v:1');
    await bh.press('c:f:1');
    bh.clearCalls();

    await bh.text('die Katze --- кішка');

    expect(bh.sent()).toEqual([M.editHasSeparator]);
    expect(cards(bh).map((card) => card.foreign)).toEqual(['der Hund']);
    expect(stateOf(bh).pending).toMatchObject({ kind: 'edit_foreign', cardId: 1 });
  });

  it('with a pending search any text is the query — also one that looks like a card line', async () => {
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка']);
    await bh.command('find');
    expect(bh.sent()).toEqual([M.searchPrompt]);
    bh.clearCalls();

    await bh.text('Hund --- собака');

    expect(cards(bh)).toHaveLength(2);
    expect(stateOf(bh).pending).toBeNull();
    // it was searched for (a substring of neither side), not added as the card "Hund / собака"
    expect(bh.sent()).toEqual(['🔎 «Hund --- собака» — нічого не знайшов.']);
    expect(stateOf(bh).list.query).toBe('Hund --- собака');

    await bh.command('find');
    await bh.text('катц');
    expect(bh.lastSent()).toBe('🔎 «катц» — нічого не знайшов.');
    await bh.command('find');
    await bh.text('Katze');
    expect(bh.lastSent()).toBe('🔎 «Katze» · знайдено: 1\n\n1. ⚪️ die Katze — кішка');
  });

  it('a command cancels the pending step and runs', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('words');
    await bh.press('c:v:1');
    await bh.press('c:n:1');
    const promptId = stateOf(bh).pending?.messageId;
    bh.clearCalls();

    await bh.command('help');

    expect(stateOf(bh).pending).toBeNull();
    expect(bh.calls.map((call) => call.method)).toEqual(['deleteMessage', 'sendMessage']);
    expect(bh.calls[0]?.payload.message_id).toBe(promptId);
    expect(bh.sent()).toEqual([M.help()]);
    // the next text is no longer the new translation
    await bh.text('пес');
    expect(cards(bh)[0]?.native).toBe('собака');
    expect(bh.lastSent()).toBe(M.hint);
  });

  it('an unknown command cancels the pending step as well', async () => {
    const bh = createSeededHarness(['der Hund --- собака']);
    await bh.command('find');
    await bh.command('nonsense');
    expect(stateOf(bh).pending).toBeNull();
    expect(bh.lastSent()).toBe(M.unknownCommand);
  });

  it('[P12] a text in a session is an answer to the delivered question', async () => {
    const bh = createSeededHarness(['der Hund --- собака', 'die Katze --- кішка'], { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();

    await bh.text('собака');

    expect(answersOf(bh)).toBe(1);
    expect(bh.sent()).toHaveLength(1);
    expect(bh.lastSent()).toContain('✅ <b>Правильно!</b> der Hund — <b>собака</b>');
    expect(bh.h.services.cards.get(USER_ID, 1).progress.foreign_to_native).toMatchObject({ box: 1, seen: 1 });
  });

  it('a sentence with a spaced dash in a session is neither added nor graded: the bot asks, and re-sends the question', async () => {
    const bh = createSeededHarness(['Wissen ist Macht --- Знання — сила'], { mode: 'foreign_to_native' });
    await bh.command('train');
    const question = stateOf(bh).promptQuestionId;
    const statsBefore = bh.h.services.stats.get(USER_ID);
    bh.clearCalls();

    await bh.text(`Знання ${EM_DASH} сила`);

    expect(bh.sent()).toEqual([M.dashAmbiguous, '🇩🇪 → 🇺🇦\n<b>Wissen ist Macht</b>']);
    expect(cards(bh)).toHaveLength(1);
    expect(bh.h.services.stats.get(USER_ID)).toEqual(statsBefore);
    expect(bh.h.services.cards.get(USER_ID, 1).progress).toEqual({ foreign_to_native: null, native_to_foreign: null });
    const session = sessionOf(bh);
    expect(session.status === 'asking' && session.question.id).toBe(question);
    expect(session.status === 'asking' && session.session.answered).toBe(0);
  });

  it('the same sentence without a session gets the dash explanation, not the generic hint', async () => {
    const bh = createBotHarness();
    await bh.text(`Знання ${EM_DASH} сила`);
    expect(bh.sent()).toEqual([M.dashAmbiguous]);
    expect(cards(bh)).toHaveLength(0);
  });

  it('the iOS form of a same-script card line is neither added nor graded; four hyphens (em dash + hyphen) add it', async () => {
    const bh = createSeededHarness(['der Kater --- кіт'], { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();

    await bh.text(`кіт ${EM_DASH} кішка`);
    expect(bh.sent()[0]).toBe(M.dashAmbiguous);
    expect(cards(bh)).toHaveLength(1);
    expect(answersOf(bh)).toBe(0);

    await bh.text(`кіт ${EM_DASH}- кішка`);
    expect(cards(bh).map((card) => [card.foreign, card.native])).toEqual([
      ['кіт', 'кішка'],
      ['der Kater', 'кіт'],
    ]);
    expect(answersOf(bh)).toBe(0);
  });

  it('a different-script line with a lone dash is a card line (weak separator)', async () => {
    const bh = createBotHarness();
    await bh.text(`der Hund ${EM_DASH} собака`);
    expect(cards(bh).map((card) => [card.foreign, card.native])).toEqual([['der Hund', 'собака']]);
  });

  it('a malformed line with an explicit separator is a failed add, not an answer', async () => {
    const bh = createSeededHarness(['der Hund --- собака'], { mode: 'foreign_to_native' });
    await bh.command('train');
    bh.clearCalls();
    await bh.text('--- собака');
    expect(bh.sent()[0]).toBe('⚠️ Не вийшло додати: одна з частин порожня.\nФормат: <code>слово --- переклад</code>');
    expect(answersOf(bh)).toBe(0);
  });
});
