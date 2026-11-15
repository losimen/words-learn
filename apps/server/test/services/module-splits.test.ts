// The startup step that splits the module words of comma lists into one card per meaning (CardsService.reconcileModuleSplits,
// MODULE_WORD_SPLITS): a card of the old combined text is renamed to the first meaning, the other meanings come as linked
// cards, an identical card of the user takes the link, a second run changes nothing, and the users stay apart.
import { MODULE_WORD_SPLITS, compareKey } from '@words/core';
import type { ModuleWordSplit, ModuleWordStatus } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Harness } from '../helpers/harness';
import { createHarness, seedUser } from '../helpers/harness';
import { DAY, ask, progressRow, questionOf, setProgress } from './support';

const ALICE = 7;
const BOB = 8;
const TOPIC = 'modal-verbs';

let h: Harness;

beforeEach(() => {
  h = createHarness({ config: { devAuth: true, devUserId: 99 } });
  seedUser(h, ALICE);
  seedUser(h, BOB);
});
afterEach(() => h.close());

/** The split of the word with that id (its first meaning). */
function splitOf(id: string): ModuleWordSplit {
  const split = MODULE_WORD_SPLITS.find((s) => s.first.id === id);
  if (!split) throw new Error(`no split of ${id}`);
  return split;
}

/** A card as the app stored it before the split: one batch, the given sides and link. Returns its id. */
function insertCard(userId: number, foreign: string, native: string, moduleWordId: string | null): number {
  const now = h.clock.now();
  const batch = Number(h.db.prepare('INSERT INTO add_batches (user_id, card_count, created_at) VALUES (?, 1, ?)').run(userId, now).lastInsertRowid);
  const sql =
    'INSERT INTO cards (user_id, foreign_text, native_text, foreign_key, native_key, batch_id, module_word_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
  return Number(
    h.db
      .prepare(sql)
      .run(userId, foreign, native, compareKey(foreign), compareKey(native), batch, moduleWordId, now, now).lastInsertRowid,
  );
}

/** The card a user had for a split word before the split: the old combined text, linked to the first meaning. */
function legacyCard(userId: number, id: string): number {
  const split = splitOf(id);
  return insertCard(userId, split.first.de, split.legacyUk, id);
}

interface Row {
  id: number;
  foreign_text: string;
  native_text: string;
  module_word_id: string | null;
}
function cardsOf(userId: number): Row[] {
  return h.db.prepare<[number], Row>('SELECT id, foreign_text, native_text, module_word_id FROM cards WHERE user_id = ? ORDER BY id').all(userId);
}
function linkedTo(userId: number, moduleWordId: string): Row | undefined {
  return cardsOf(userId).find((row) => row.module_word_id === moduleWordId);
}
function statusOf(userId: number, wordId: string): ModuleWordStatus {
  return h.services.grammar.words(userId, TOPIC).words.find((w) => w.id === wordId)!.status;
}
const reconcile = () => h.services.cards.reconcileModuleSplits(MODULE_WORD_SPLITS);
const NOTHING = { users: 0, renamed: 0, merged: 0, added: 0, linked: 0 };

describe('the old combined card becomes the first meaning', () => {
  it('renames the card of the old text, keeps its id and progress, and adds the other meanings as linked cards', () => {
    const id = legacyCard(ALICE, 'mv-w-000');
    setProgress(h, id, 'foreign_to_native', 3, h.clock.now() + DAY);
    setProgress(h, id, 'native_to_foreign', 1, h.clock.now() + DAY);
    const before = { foreign: progressRow(h, id, 'foreign_to_native'), native: progressRow(h, id, 'native_to_foreign') };

    const outcome = reconcile();

    expect(outcome).toEqual({ users: 2, renamed: 1, merged: 0, added: 1, linked: 0 });
    expect(h.services.cards.get(ALICE, id)).toMatchObject({ id, foreign: 'können', native: 'могти' });
    expect(progressRow(h, id, 'foreign_to_native')).toEqual(before.foreign);
    expect(progressRow(h, id, 'native_to_foreign')).toEqual(before.native);
    expect(linkedTo(ALICE, 'mv-w-000')?.id).toBe(id);
    expect(linkedTo(ALICE, 'mv-w-000-1')).toMatchObject({ foreign_text: 'können', native_text: 'вміти' });
    expect(statusOf(ALICE, 'mv-w-000')).toBe('added');
    expect(statusOf(ALICE, 'mv-w-000-1')).toBe('added');
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(2);
  });

  it('the keys of the renamed card are the keys of the new text, the way the app computes them', () => {
    const id = legacyCard(ALICE, 'mv-w-004');
    reconcile();
    // the key is the one the app computes for the text (compareKey folds the Cyrillic look-alikes of Latin letters)
    const stored = h.db.prepare<[number], { native_key: string; native_text: string }>('SELECT native_text, native_key FROM cards WHERE id = ?').get(id);
    expect(stored).toEqual({ native_text: 'мати дозвіл', native_key: compareKey('мати дозвіл') });
    expect(h.services.cards.list(ALICE, { query: 'мати дозвіл', limit: 10 }).total).toBe(1);
    expect(linkedTo(ALICE, 'mv-w-004-1')).toMatchObject({ foreign_text: 'dürfen', native_text: 'могти (можна)' });
  });

  it('several split words of one user: each is renamed and each new meaning comes once', () => {
    const ids = ['mv-w-002', 'mv-w-010', 'hs-w-032'];
    const legacy = ids.map((id) => legacyCard(ALICE, id));

    expect(reconcile()).toEqual({ users: 2, renamed: 3, merged: 0, added: 3, linked: 0 });
    expect(legacy.map((id) => h.services.cards.get(ALICE, id).native)).toEqual(['мусити', 'я можу', 'готовий']);
    expect(linkedTo(ALICE, 'mv-w-002-1')?.native_text).toBe('бути змушеним');
    expect(linkedTo(ALICE, 'mv-w-010-1')?.native_text).toBe('я вмію');
    expect(linkedTo(ALICE, 'hs-w-032-1')?.native_text).toBe('закінчений');
  });

  it('a card the user edited is theirs: it is left alone and no other meaning comes for it', () => {
    const id = insertCard(ALICE, 'können', 'могти, вміти (рідко)', 'mv-w-000');

    expect(reconcile()).toEqual({ users: 2, renamed: 0, merged: 0, added: 0, linked: 0 });
    expect(h.services.cards.get(ALICE, id)).toMatchObject({ native: 'могти, вміти (рідко)' });
    expect(cardsOf(ALICE)).toHaveLength(1);
  });
});

describe('the step is idempotent', () => {
  it('a second run changes nothing', () => {
    legacyCard(ALICE, 'mv-w-000');
    reconcile();
    const before = cardsOf(ALICE);

    expect(reconcile()).toEqual(NOTHING);
    expect(cardsOf(ALICE)).toEqual(before);
  });

  it('a meaning the user deleted after the step is not added again: the step ran for that user', () => {
    legacyCard(ALICE, 'mv-w-000');
    reconcile();
    h.services.cards.remove(ALICE, linkedTo(ALICE, 'mv-w-000-1')!.id);

    expect(reconcile()).toEqual(NOTHING);
    expect(linkedTo(ALICE, 'mv-w-000-1')).toBeUndefined();
    expect(statusOf(ALICE, 'mv-w-000-1')).toBe('available');
  });

  it('the batch of the added meanings is undoable like any add of the module', () => {
    legacyCard(ALICE, 'mv-w-000');
    reconcile();
    const last = h.services.cards.getLastAdd(ALICE)!;
    expect(last.count).toBe(1);

    expect(h.services.cards.undoAdd(ALICE, last.batchId)).toEqual({ removed: 1 });
    expect(linkedTo(ALICE, 'mv-w-000-1')).toBeUndefined();
    expect(linkedTo(ALICE, 'mv-w-000')).toBeDefined();
  });

  it('a user without any split card is only marked: no card is made for them', () => {
    expect(reconcile()).toEqual({ users: 2, renamed: 0, merged: 0, added: 0, linked: 0 });
    expect(cardsOf(ALICE)).toEqual([]);
    expect(h.db.prepare<[], { n: number }>('SELECT COUNT(*) AS n FROM module_reconciles').get()?.n).toBe(2);
  });
});

describe('an identical card of the user is used, not duplicated', () => {
  it('the typed card of the first meaning takes the link; the old card stays as the user\'s own card with its progress', () => {
    const typed = insertCard(ALICE, 'können', 'могти', null);
    const old = legacyCard(ALICE, 'mv-w-000');
    setProgress(h, old, 'foreign_to_native', 4, h.clock.now() + DAY);
    const progress = progressRow(h, old, 'foreign_to_native');

    expect(reconcile()).toEqual({ users: 2, renamed: 0, merged: 1, added: 1, linked: 1 });

    expect(linkedTo(ALICE, 'mv-w-000')?.id).toBe(typed);
    expect(h.services.cards.get(ALICE, old)).toMatchObject({ foreign: 'können', native: 'могти, вміти' });
    expect(h.db.prepare<[number], { module_word_id: string | null }>('SELECT module_word_id FROM cards WHERE id = ?').get(old)).toEqual({
      module_word_id: null,
    });
    expect(progressRow(h, old, 'foreign_to_native')).toEqual(progress);
    // the other meaning is still added as a linked card of its own
    expect(linkedTo(ALICE, 'mv-w-000-1')).toMatchObject({ native_text: 'вміти' });
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(3);
  });

  it('an identical typed card of a later meaning is linked, not doubled', () => {
    const typed = insertCard(ALICE, 'können', 'вміти', null);
    legacyCard(ALICE, 'mv-w-000');

    expect(reconcile()).toEqual({ users: 2, renamed: 1, merged: 0, added: 0, linked: 1 });
    expect(linkedTo(ALICE, 'mv-w-000-1')?.id).toBe(typed);
    expect(h.services.cards.list(ALICE, { limit: 50 }).total).toBe(2);
  });
});

describe('the users stay apart', () => {
  it('a card of another user with the same texts is neither renamed nor linked', () => {
    const bobTyped = insertCard(BOB, 'können', 'могти', null);
    legacyCard(ALICE, 'mv-w-000');

    expect(reconcile()).toEqual({ users: 2, renamed: 1, merged: 0, added: 1, linked: 0 });
    expect(h.db.prepare<[number], Row>('SELECT id, foreign_text, native_text, module_word_id FROM cards WHERE id = ?').get(bobTyped)).toEqual({
      id: bobTyped,
      foreign_text: 'können',
      native_text: 'могти',
      module_word_id: null,
    });
    expect(cardsOf(BOB)).toHaveLength(1);
    // Bob's typed card has the text of the first meaning: it shows as added, as any typed card with the words' texts does
    expect(statusOf(BOB, 'mv-w-000')).toBe('added');
    expect(statusOf(BOB, 'mv-w-000-1')).toBe('available');
  });

  it('both users with the old card: each is renamed on their own, with their own progress and their own new meanings', () => {
    const alice = legacyCard(ALICE, 'mv-w-000');
    const bob = legacyCard(BOB, 'mv-w-000');
    setProgress(h, alice, 'foreign_to_native', 5, h.clock.now() + DAY);

    expect(reconcile()).toEqual({ users: 2, renamed: 2, merged: 0, added: 2, linked: 0 });
    expect(h.services.cards.get(BOB, bob).native).toBe('могти');
    expect(progressRow(h, bob, 'foreign_to_native')).toBeUndefined();
    expect(progressRow(h, alice, 'foreign_to_native')).toMatchObject({ box: 5 });
    expect(cardsOf(ALICE).map((c) => c.module_word_id)).toEqual(['mv-w-000', 'mv-w-000-1']);
    expect(cardsOf(BOB).map((c) => c.module_word_id)).toEqual(['mv-w-000', 'mv-w-000-1']);
  });
});

describe('training with the split words', () => {
  it('the German side of a split word has one card per meaning: «мусити» is correct and «бути змушеним» is listed as also accepted', () => {
    h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-002', 'mv-w-002-1'] });
    h.services.settings.setMode(ALICE, 'foreign_to_native');
    const cards = h.services.cards.list(ALICE, { query: 'müssen', limit: 10 }).items;
    expect(cards.map((c) => c.native).sort()).toEqual(['бути змушеним', 'мусити']);

    const question = ask(h, ALICE);
    const asked = h.services.cards.get(ALICE, question.cardId);
    const other = cards.find((c) => c.id !== asked.id)!;
    const result = h.services.training.answer(ALICE, 'web', { questionId: question.id, answer: 'мусити' });

    expect(result.outcome).toMatchObject({ verdict: 'correct', answer: 'мусити', alsoAccepted: [other.native] });
  });

  it('the whole comma text is no longer accepted, and a form of the verb names the single entry «мусити»', () => {
    h.services.grammar.addWords(ALICE, TOPIC, { ids: ['mv-w-002', 'mv-w-002-1'] });
    h.services.settings.setMode(ALICE, 'foreign_to_native');
    const first = ask(h, ALICE);

    const whole = h.services.training.answer(ALICE, 'web', { questionId: first.id, answer: 'мусити, бути змушеним' });
    expect(whole.outcome).toMatchObject({ verdict: 'wrong' });

    const form = h.services.training.answer(ALICE, 'web', { questionId: questionOf(whole.state).id, answer: 'мушу' });
    expect(form.outcome).toMatchObject({ verdict: 'almost', reason: 'verb_form', dictionaryForm: 'мусити' });
  });
});
