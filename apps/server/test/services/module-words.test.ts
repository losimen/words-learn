// The words of a module in the user's cards (decisions «Module words»): adding all or some, idempotence, the link to an
// identical card, undo, statuses (added, learned), the isolation between users and the rules that fail atomically.
import { MAX_CARDS_PER_USER, MODAL_WORDS, type ModuleWordDto, type ModuleWordStatus } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Harness } from '../helpers/harness';
import { createHarness, seedCards, seedUser } from '../helpers/harness';
import { expectAppError, rowCount, setProgress } from './support';

const TOPIC = 'modal-verbs';
const ALICE = 7;
const BOB = 8;
const TOTAL = MODAL_WORDS.length;

let h: Harness;

beforeEach(() => {
  h = createHarness({ config: { devAuth: true, devUserId: 99 } });
  seedUser(h, ALICE);
  seedUser(h, BOB);
});
afterEach(() => h.close());

/** The status of every word of the topic, by id. */
function statusesOf(userId: number): Record<string, ModuleWordStatus> {
  return Object.fromEntries(h.services.grammar.words(userId, TOPIC).words.map((w: ModuleWordDto) => [w.id, w.status]));
}

function countsOf(userId: number): { total: number; added: number; learned: number } {
  return h.services.grammar.topic(userId, TOPIC).words;
}

describe('adding the words of a module', () => {
  it('adds every word as a card, in one batch, and every word is then added', () => {
    const result = h.services.grammar.addWords(ALICE, TOPIC, {});

    expect(result.added).toBe(TOTAL);
    expect(result.alreadyHad).toBe(0);
    expect(result.words).toHaveLength(TOTAL);
    expect(result.words.every((w) => w.status === 'added')).toBe(true);
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(TOTAL);
    expect(h.services.cards.getLastAdd(ALICE)).toMatchObject({ count: TOTAL });
    expect(rowCount(h, 'cards', 'module_word_id IS NOT NULL')).toBe(TOTAL);
    // the card carries the German and the Ukrainian side as they are in the content
    const cards = h.services.cards.list(ALICE, { query: 'können', limit: 50 }).items;
    expect(cards.map((c) => c.native).sort()).toEqual(['вміти', 'могти']);
    expect(cards.find((c) => c.native === 'могти')).toMatchObject({ foreign: 'können', native: 'могти' });
  });

  it('adds only the given words, each once, in list order, and reports the rest as available', () => {
    const result = h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-027', 'mv-w-000', 'mv-w-000'] });

    expect(result).toMatchObject({ added: 2, alreadyHad: 0 });
    expect(h.services.cards.list(ALICE, { limit: 50 }).items.map((c) => c.foreign).sort()).toEqual(['können', 'schwimmen']);
    expect(statusesOf(ALICE)['mv-w-000']).toBe('added');
    expect(statusesOf(ALICE)['mv-w-027']).toBe('added');
    expect(statusesOf(ALICE)['mv-w-001']).toBe('available');
    expect(countsOf(ALICE)).toEqual({ total: TOTAL, added: 2, learned: 0 });
  });

  it('adding again is idempotent: the words are the user\'s already, nothing is written, no second batch appears', () => {
    const first = h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000', 'mv-w-001'] });
    const batch = h.services.cards.getLastAdd(ALICE)!.batchId;

    const again = h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000', 'mv-w-001'] });
    expect(again).toMatchObject({ added: 0, alreadyHad: 2 });
    expect(first.added).toBe(2);
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(2);
    expect(h.services.cards.getLastAdd(ALICE)!.batchId).toBe(batch);

    // «Додати всі» after that adds only what is left, and an empty rest adds nothing
    expect(h.services.grammar.addWords(ALICE, TOPIC, {}).added).toBe(TOTAL - 2);
    expect(h.services.grammar.addWords(ALICE, TOPIC, {})).toMatchObject({ added: 0, alreadyHad: 0 });
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(TOTAL);
  });

  it('an identical card the user typed is linked to its word, not duplicated, and counts as already there', () => {
    const [typed] = seedCards(h, ALICE, ['ich darf --- мені можна']);

    const result = h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-007'] });

    expect(result).toMatchObject({ added: 0, alreadyHad: 1 });
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(1);
    expect(h.db.prepare<[number], { module_word_id: string | null }>('SELECT module_word_id FROM cards WHERE id = ?').get(typed!.id)).toEqual({
      module_word_id: 'mv-w-007',
    });
    expect(rowCount(h, 'add_batches')).toBe(1); // the batch of the typed card only: nothing was inserted
  });

  it('«Додати всі» skips a word the user has as a typed card: it shows as added at once and is not duplicated', () => {
    seedCards(h, ALICE, ['ich darf --- мені можна']);
    expect(countsOf(ALICE)).toEqual({ total: TOTAL, added: 1, learned: 0 });

    const result = h.services.grammar.addWords(ALICE, TOPIC, {});

    expect(result).toMatchObject({ added: TOTAL - 1, alreadyHad: 0 });
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(TOTAL);
    expect(countsOf(ALICE)).toEqual({ total: TOTAL, added: TOTAL, learned: 0 });
  });

  it('the cards of the module are the user\'s own: undo removes exactly the cards this add inserted', () => {
    h.services.grammar.addWords(ALICE, TOPIC, {});
    const batch = h.services.cards.getLastAdd(ALICE)!;
    expect(batch.count).toBe(TOTAL);

    expect(h.services.cards.undoAdd(ALICE, batch.batchId)).toEqual({ removed: TOTAL });
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(0);
    expect(countsOf(ALICE)).toEqual({ total: TOTAL, added: 0, learned: 0 });
    expect(h.services.cards.getLastAdd(ALICE)).toBeNull();
  });

  it('undo keeps a card the user had before, even when this add linked it', () => {
    const [before] = seedCards(h, ALICE, ['ich darf --- мені можна']);

    const result = h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-007', 'mv-w-000'] });
    expect(result).toMatchObject({ added: 1, alreadyHad: 1 });
    const batch = h.services.cards.getLastAdd(ALICE)!.batchId;

    expect(h.services.cards.undoAdd(ALICE, batch)).toEqual({ removed: 1 });
    expect(h.services.cards.get(ALICE, before!.id)).toMatchObject({ foreign: 'ich darf', native: 'мені можна' });
    expect(statusesOf(ALICE)['mv-w-007']).toBe('added');
    expect(statusesOf(ALICE)['mv-w-000']).toBe('available');
  });

  it('deleting a module card removes the link: the word is available again', () => {
    h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000'] });
    h.services.cards.remove(ALICE, h.services.cards.list(ALICE).items[0]!.id);
    expect(statusesOf(ALICE)['mv-w-000']).toBe('available');
    expect(h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000'] })).toMatchObject({ added: 1, alreadyHad: 0 });
  });

  it('a word is linked to at most one card per user: the link is unique (migration 3)', () => {
    h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000'] });
    const insert = h.db.prepare(
      "INSERT INTO cards (user_id, foreign_text, native_text, foreign_key, native_key, module_word_id, created_at, updated_at) VALUES (?, 'x', 'y', ?, ?, 'mv-w-000', 1, 1)",
    );
    expect(() => insert.run(ALICE, 'x', 'y')).toThrow(/UNIQUE constraint failed/);
    // another user may have the same word
    expect(() => insert.run(BOB, 'x', 'y')).not.toThrow();
  });
});

describe('module 2 (haben-sein) has its own words in the same cards', () => {
  const HS = 'haben-sein';
  const HS_TOTAL = 35;

  it('adds the words of module 2 as the user\'s cards; module 1 is not touched', () => {
    const added = h.services.grammar.addWords(ALICE, HS, { ids: ['hs-w-000', 'hs-w-001'] });
    expect(added).toMatchObject({ added: 2, alreadyHad: 0 });
    expect(added.words).toHaveLength(HS_TOTAL);
    expect(added.words.slice(0, 2).map((w) => [w.de, w.status])).toStrictEqual([['haben', 'added'], ['sein', 'added']]);
    expect(h.services.grammar.topic(ALICE, HS).words).toStrictEqual({ total: HS_TOTAL, added: 2, learned: 0 });
    expect(h.services.grammar.topic(ALICE, TOPIC).words).toStrictEqual({ total: TOTAL, added: 0, learned: 0 });
    expect(rowCount(h, 'cards', 'module_word_id IS NOT NULL')).toBe(2);
  });

  it('«Додати всі» adds every word of module 2 that the user does not have, and a typed card of the same words is linked, not doubled', () => {
    seedCards(h, ALICE, ['haben --- мати']);
    const result = h.services.grammar.addWords(ALICE, HS, {});
    expect(result).toMatchObject({ added: HS_TOTAL - 1, alreadyHad: 0 }); // the typed haben shows as added, so «Додати всі» skips it
    expect(h.services.grammar.topic(ALICE, HS).words).toStrictEqual({ total: HS_TOTAL, added: HS_TOTAL, learned: 0 });
    expect(rowCount(h, 'cards')).toBe(HS_TOTAL);
  });

  it('an id of module 1 is not a word of module 2: validation error, nothing added', () => {
    expectAppError(() => h.services.grammar.addWords(ALICE, HS, { ids: ['mv-w-000'] }), 'validation');
    expect(h.services.grammar.topic(ALICE, HS).words.added).toBe(0);
  });
});

describe('statuses of the words', () => {
  it('a learned card is learned, and counts as added too; a card that is only learned in one direction is not', () => {
    h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000', 'mv-w-001'] });
    const [kann, will] = h.services.cards.list(ALICE, { limit: 50 }).items.sort((a, b) => a.foreign.localeCompare(b.foreign));
    // können: both directions learned (random mode trains both)
    setProgress(h, kann!.id, 'foreign_to_native', 4, h.clock.now() + 1);
    setProgress(h, kann!.id, 'native_to_foreign', 5, h.clock.now() + 1);
    // wollen: only one direction
    setProgress(h, will!.id, 'foreign_to_native', 5, h.clock.now() + 1);

    expect(statusesOf(ALICE)).toMatchObject({ 'mv-w-000': 'learned', 'mv-w-001': 'added' });
    expect(countsOf(ALICE)).toEqual({ total: TOTAL, added: 2, learned: 1 });
    expect(h.services.grammar.topics(ALICE).topics[0]!.words).toEqual({ total: TOTAL, added: 2, learned: 1 });
  });

  it('the topic list and the topic page carry the same counts; nothing is added before the first add', () => {
    expect(h.services.grammar.topics(ALICE).topics[0]!.words).toEqual({ total: TOTAL, added: 0, learned: 0 });
    expect(h.services.grammar.topic(ALICE, TOPIC).words).toEqual({ total: TOTAL, added: 0, learned: 0 });
    h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-010'] });
    expect(h.services.grammar.topics(ALICE).topics[0]!.words).toEqual({ total: TOTAL, added: 1, learned: 0 });
  });

  it('the words list is the content in list order, with its group, note and the status', () => {
    const words = h.services.grammar.words(ALICE, TOPIC).words;
    expect(words.map((w) => w.id)).toEqual(MODAL_WORDS.map((w) => w.id));
    expect(words[0]).toEqual({ id: 'mv-w-000', de: 'können', uk: 'могти', group: 'verbs', note: 'здатність', status: 'available' });
    expect(words[32]).toMatchObject({ de: 'schwimmen', group: 'words', note: null, status: 'available' });
  });
});

describe('isolation between users', () => {
  it('Bob sees none of Alice\'s words, and both can have the same word as their own card', () => {
    h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000'] });
    expect(statusesOf(BOB)['mv-w-000']).toBe('available');
    expect(h.services.cards.list(BOB).total).toBe(0);

    expect(h.services.grammar.addWords(BOB, TOPIC, { ids: ['mv-w-000'] })).toMatchObject({ added: 1, alreadyHad: 0 });
    expect(h.services.cards.list(ALICE).total).toBe(1);
    expect(h.services.cards.list(BOB).total).toBe(1);
  });

  it('Bob cannot undo Alice\'s add, and an identical card of Bob is not Alice\'s word', () => {
    h.services.grammar.addWords(ALICE, TOPIC, {});
    const batch = h.services.cards.getLastAdd(ALICE)!.batchId;
    expectAppError(() => h.services.cards.undoAdd(BOB, batch), 'undo_unavailable');
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(TOTAL);

    // Bob's own identical card is linked for Bob only
    seedCards(h, BOB, ['ich darf --- мені можна']);
    expect(h.services.grammar.addWords(BOB, TOPIC, { ids: ['mv-w-007'] })).toMatchObject({ added: 0, alreadyHad: 1 });
    expect(h.db.prepare<[number], { n: number }>("SELECT COUNT(*) AS n FROM cards WHERE user_id = ? AND module_word_id = 'mv-w-007'").get(ALICE)).toEqual({
      n: 1,
    });
  });
});

describe('refusals are all or nothing', () => {
  it('an unknown topic is not_found for the list, the words and the add', () => {
    expectAppError(() => h.services.grammar.words(ALICE, 'nope'), 'not_found');
    expectAppError(() => h.services.grammar.addWords(ALICE, 'nope', {}), 'not_found');
    expectAppError(() => h.services.grammar.topic(ALICE, 'nope'), 'not_found');
    expect(h.services.cards.list(ALICE).total).toBe(0);
  });

  it('an id that is not a word of the topic is a validation error, and nothing is added', () => {
    expectAppError(() => h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000', 'mv-w-999'] }), 'validation');
    expect(h.services.cards.list(ALICE).total).toBe(0);
  });

  it('an unknown user is not_found', () => {
    expectAppError(() => h.services.grammar.addWords(404, TOPIC, {}), 'not_found');
    expectAppError(() => h.services.grammar.words(404, TOPIC), 'not_found');
  });

  it('the cards limit stops the add as a whole: the cards that fit are not kept either', () => {
    // 4999 cards of the user, filled in SQL to keep the test fast
    const insert = h.db.prepare(
      'INSERT INTO cards (user_id, foreign_text, native_text, foreign_key, native_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1)',
    );
    h.db.transaction(() => {
      for (let i = 0; i < MAX_CARDS_PER_USER - 1 - 1; i++) insert.run(ALICE, `w${i}`, `ü${i}`, `w${i}`, `ü${i}`);
    })();
    expect(rowCount(h, 'cards', 'user_id = 7')).toBe(MAX_CARDS_PER_USER - 2);

    expectAppError(() => h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-000', 'mv-w-001', 'mv-w-002'] }), 'validation');
    expect(rowCount(h, 'cards', 'user_id = 7')).toBe(MAX_CARDS_PER_USER - 2);
    expect(rowCount(h, 'add_batches')).toBe(0);
  });
});
