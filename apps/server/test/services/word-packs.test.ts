// The startup step that puts the word packs into the cards of every user (CardsService.reconcileWordPacks), and what the
// trainer does with their genders: the article has to be typed, and neither a level nor an alternative card goes around it.
import { MAX_CARDS_PER_USER, WORD_PACKS, compareKey } from '@words/core';
import type { WordPack } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Harness } from '../helpers/harness';
import { createHarness, seedCards, seedUser } from '../helpers/harness';
import { DAY, ask, expectAppError, progressRow, setProgress } from './support';

const ALICE = 7;
const BOB = 8;
const PLACES = WORD_PACKS[0]!;
const PACK: WordPack = { id: 'test', words: [{ de: 'die Bank', uk: 'банк' }, { de: 'das Kino', uk: 'кінотеатр' }] };

let h: Harness;

beforeEach(() => {
  h = createHarness({ config: { devAuth: true, devUserId: 99 } });
  seedUser(h, ALICE);
  seedUser(h, BOB);
});
afterEach(() => h.close());

const reconcile = (packs: readonly WordPack[] = [PACK]) => h.services.cards.reconcileWordPacks(packs);
const pairs = (userId: number): string[] =>
  h.services.cards.list(userId, { limit: 100 }).items.map((c) => `${c.foreign} --- ${c.native}`).reverse();

describe('the words reach every user', () => {
  it('adds the whole places pack to everyone, with the articles, in one batch per user', () => {
    const outcome = reconcile(WORD_PACKS);

    expect(outcome).toEqual({ visits: 2, added: PLACES.words.length * 2, corrected: 0, alreadyHad: 0 });
    for (const user of [ALICE, BOB]) {
      expect(pairs(user)).toEqual(PLACES.words.map((w) => `${w.de} --- ${w.uk}`));
      const batches = h.db.prepare<[number], { card_count: number }>('SELECT card_count FROM add_batches WHERE user_id = ?').all(user);
      expect(batches).toEqual([{ card_count: PLACES.words.length }]);
    }
  });

  it('runs once per user: a second run changes nothing and a deleted card stays deleted', () => {
    reconcile();
    const [kino] = h.services.cards.list(ALICE).items;
    h.services.cards.remove(ALICE, kino!.id);

    expect(reconcile()).toEqual({ visits: 0, added: 0, corrected: 0, alreadyHad: 0 });
    expect(pairs(ALICE)).toEqual(['die Bank --- банк']);
  });

  it('a user who signed up after the first run gets the pack at the next one, the others are not visited', () => {
    reconcile();
    seedUser(h, 9);
    expect(reconcile()).toMatchObject({ visits: 1, added: 2 });
    expect(pairs(9)).toHaveLength(2);
  });

  it('a new pack reaches the users who already had another one', () => {
    reconcile();
    const next: WordPack = { id: 'next', words: [{ de: 'der Tisch', uk: 'стіл' }] };
    expect(reconcile([PACK, next])).toEqual({ visits: 2, added: 2, corrected: 0, alreadyHad: 0 });
  });

  it('new cards are new questions, asked before the older new cards', () => {
    h.services.settings.setMode(ALICE, 'native_to_foreign');
    seedCards(h, ALICE, ['der Tisch --- стіл']);
    reconcile();
    expect(ask(h, ALICE).prompt).toBe('банк');
  });
});

describe('what the user already has', () => {
  it('an identical card stays as it is, with its progress, and no twin comes', () => {
    const [card] = seedCards(h, ALICE, ['die Bank --- банк']);
    setProgress(h, card!.id, 'native_to_foreign', 3, h.clock.now() + DAY);
    const before = progressRow(h, card!.id, 'native_to_foreign');

    expect(reconcile()).toMatchObject({ added: 1 + 2, alreadyHad: 1 });
    expect(pairs(ALICE)).toEqual(['die Bank --- банк', 'das Kino --- кінотеатр']);
    expect(progressRow(h, card!.id, 'native_to_foreign')).toEqual(before);
  });

  it.each(['Bank', 'der Bank', 'das Bank'])('the card «%s --- банк» takes the right article: same card, same progress', (written) => {
    const [card] = seedCards(h, ALICE, [`${written} --- банк`]);
    setProgress(h, card!.id, 'native_to_foreign', 3, h.clock.now() + DAY);
    const before = progressRow(h, card!.id, 'native_to_foreign');

    expect(reconcile()).toMatchObject({ corrected: 1 });
    expect(h.services.cards.get(ALICE, card!.id)).toMatchObject({ foreign: 'die Bank', native: 'банк' });
    expect(pairs(ALICE)).toEqual(['die Bank --- банк', 'das Kino --- кінотеатр']);
    expect(progressRow(h, card!.id, 'native_to_foreign')).toEqual(before);
    expect(h.db.prepare<[number], { foreign_key: string }>('SELECT foreign_key FROM cards WHERE id = ?').get(card!.id)).toEqual({
      foreign_key: compareKey('die Bank'),
    });
  });

  it('another meaning of the word is another card: it is left alone', () => {
    seedCards(h, ALICE, ['Bank --- лавка', 'die Bank --- лавочка']);
    expect(reconcile()).toMatchObject({ added: 2 + 2, corrected: 0 });
    expect(pairs(ALICE)).toEqual(['Bank --- лавка', 'die Bank --- лавочка', 'die Bank --- банк', 'das Kino --- кінотеатр']);
  });

  it('at the cards limit the rest of the pack is left out, the user is marked and the others still get it', () => {
    const insert = h.db.prepare(
      `INSERT INTO cards (user_id, foreign_text, native_text, foreign_key, native_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, 0)`,
    );
    for (let i = 0; i < MAX_CARDS_PER_USER; i++) insert.run(ALICE, `w${i}`, `с${i}`, `w${i}`, `c${i}`);

    expect(reconcile()).toEqual({ visits: 2, added: 2, corrected: 0, alreadyHad: 0 });
    expect(h.services.cards.list(ALICE, { query: 'банк' }).total).toBe(0);
    expect(pairs(BOB)).toHaveLength(2);
  });
});

describe('the gender is trained', () => {
  const answer = (text: string) => {
    const question = ask(h, ALICE);
    return h.services.training.answer(ALICE, 'web', { questionId: question.id, answer: text });
  };
  /** The only card of Alice is 'die Bank --- банк', asked towards German. */
  function bankCard(): number {
    h.services.settings.setMode(ALICE, 'native_to_foreign');
    reconcile([{ id: 'one', words: [PACK.words[0]!] }]);
    return h.services.cards.list(ALICE).items[0]!.id;
  }

  it('the right article is correct and raises the level', () => {
    bankCard();
    expect(answer('die Bank').outcome).toMatchObject({ verdict: 'correct', boxBefore: 0, boxAfter: 1 });
  });

  it('another article is wrong', () => {
    bankCard();
    expect(answer('der Bank').outcome).toMatchObject({ verdict: 'wrong', articleMismatch: true, boxAfter: 0 });
  });

  it('a missing article on a new card: no level, and the card is asked again at once', () => {
    const id = bankCard();
    const result = answer('Bank');

    expect(result.outcome).toMatchObject({ verdict: 'almost', reason: 'article_missing', boxBefore: 0, boxAfter: 0 });
    expect(progressRow(h, id, 'native_to_foreign')).toMatchObject({ box: 0, due_at: h.clock.now(), almost_count: 1 });
    expect(result.state).toMatchObject({ status: 'asking', question: { cardId: id, tier: 'due' } });
  });

  it('a learned card loses a level on a missing article and wins it back when the article is typed', () => {
    const id = bankCard();
    setProgress(h, id, 'native_to_foreign', 4, h.clock.now() - 1);

    expect(answer('Bank').outcome).toMatchObject({ verdict: 'almost', boxBefore: 4, boxAfter: 3 });
    expect(answer('die Bank').outcome).toMatchObject({ verdict: 'correct', boxBefore: 3, boxAfter: 4 });
  });

  it('a typo is still the old almost: the level stays and the card waits for its interval', () => {
    h.services.settings.setMode(ALICE, 'native_to_foreign');
    reconcile([{ id: 'one', words: [{ de: 'die Apotheke', uk: 'аптека' }] }]);
    const id = h.services.cards.list(ALICE).items[0]!.id;
    setProgress(h, id, 'native_to_foreign', 3, h.clock.now() - 1);

    expect(answer('die Apoteke').outcome).toMatchObject({ verdict: 'almost', reason: 'typo', boxAfter: 3 });
    expect(progressRow(h, id, 'native_to_foreign')!.due_at).toBeGreaterThan(h.clock.now());
  });

  it.each(['Bank', 'der Bank'])('«%s» cannot be overruled into an alternative card', (typed) => {
    bankCard();
    const { outcome } = answer(typed);

    expectAppError(() => h.services.training.accept(ALICE, 'web', { questionId: outcome.questionId }), 'stale_question');
    expect(pairs(ALICE)).toEqual(['die Bank --- банк']);
  });

  it('a translation can still be overruled', () => {
    h.services.settings.setMode(ALICE, 'foreign_to_native');
    reconcile([{ id: 'one', words: [PACK.words[1]!] }]);
    const { outcome } = answer('кіно');

    const accepted = h.services.training.accept(ALICE, 'web', { questionId: outcome.questionId });
    expect(accepted.outcome).toMatchObject({ verdict: 'correct', accepted: true });
    expect(pairs(ALICE)).toEqual(['das Kino --- кінотеатр', 'das Kino --- кіно']);
  });
});
