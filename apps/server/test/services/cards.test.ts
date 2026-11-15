import { MAX_CARDS_PER_USER, UNDO_WINDOW_MS } from '@words/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, seedCards, seedUser, TEST_NOW } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { MINUTE, answerRight, ask, expectAppError, progressRow, rowCount, sessionRow, setProgress } from './support';

const NO_PROGRESS = { foreign_to_native: null, native_to_foreign: null };

describe('cards', () => {
  let h: Harness;
  beforeEach(() => {
    h = createHarness();
    seedUser(h, 7);
    seedUser(h, 8);
  });
  afterEach(() => h.close());

  const addText = (text: string, userId = 7) => h.services.cards.add(userId, { kind: 'text', text });
  const addPair = (foreign: string, native: string, userId = 7) => h.services.cards.add(userId, { kind: 'pair', foreign, native });
  const stored = (cardId: number) =>
    h.db
      .prepare<[number], { user_id: number; foreign_text: string; native_text: string; foreign_key: string; native_key: string; batch_id: number | null }>(
        'SELECT user_id, foreign_text, native_text, foreign_key, native_key, batch_id FROM cards WHERE id = ?',
      )
      .get(cardId);

  /** Fills the user's deck up to `total` cards with direct SQL (no batch). */
  function fillDeck(userId: number, total: number): void {
    const insert = h.db.prepare(
      'INSERT INTO cards (user_id, foreign_text, native_text, foreign_key, native_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    h.db.transaction(() => {
      for (let i = rowCount(h, 'cards', `user_id = ${userId}`); i < total; i++) {
        insert.run(userId, `wort${i}`, `слово${i}`, `wort${i}`, `cлoвo${i}`, TEST_NOW, TEST_NOW);
      }
    })();
  }

  describe('add (text)', () => {
    it('a single line becomes one card in a new batch that can be undone for 15 minutes', () => {
      const result = addText('der Hund --- собака');
      expect(result.duplicates).toEqual([]);
      expect(result.errors).toEqual([]);
      expect(result.added).toEqual([
        { id: expect.any(Number), foreign: 'der Hund', native: 'собака', createdAt: TEST_NOW, updatedAt: TEST_NOW, progress: NO_PROGRESS, stage: 'new' },
      ]);
      expect(result.batchId).toEqual(expect.any(Number));
      expect(result.undoableUntil).toBe(TEST_NOW + 900_000);

      const card = result.added[0]!;
      expect(h.services.cards.get(7, card.id)).toEqual(card);
      expect(stored(card.id)).toEqual({
        user_id: 7,
        foreign_text: 'der Hund',
        native_text: 'собака',
        foreign_key: 'der hund',
        native_key: 'coбaкa', // look-alike letters folded to Latin: never displayed
        batch_id: result.batchId,
      });
      expect(h.db.prepare('SELECT user_id, card_count, created_at, undone_at FROM add_batches WHERE id = ?').get(result.batchId)).toEqual({
        user_id: 7,
        card_count: 1,
        created_at: TEST_NOW,
        undone_at: null,
      });
    });

    it('stores a swapped line with the Latin side as foreign', () => {
      const [card] = addText('собака --- der Hund').added;
      expect(card).toMatchObject({ foreign: 'der Hund', native: 'собака' });
    });

    it('cleans the texts that are stored', () => {
      const [card] = addText('  der   Hund\u{00AD}  ---   собака \u{200B} ').added;
      expect(card).toMatchObject({ foreign: 'der Hund', native: 'собака' });
    });

    it('reports added cards, duplicates and errors of a multi-line text with their line numbers and raw lines', () => {
      const [hund] = seedCards(h, 7, ['der Hund --- собака']);
      const text = [
        'der Hund --- собака', // 1: duplicate of an existing card
        'die Katze --- кішка', // 2: added
        '', // 3: skipped
        'Die Katze!   --- Кішка', // 4: duplicate of line 2 of this very text
        'просто слово', // 5: no separator
        'das Haus ---', // 6: empty side
        'der Baum --- дерево', // 7: added
      ].join('\n');

      const result = addText(text);

      expect(result.added.map((c) => [c.foreign, c.native])).toEqual([
        ['die Katze', 'кішка'],
        ['der Baum', 'дерево'],
      ]);
      const katze = result.added[0]!;
      expect(result.duplicates).toEqual([
        { line: 1, raw: 'der Hund --- собака', existing: hund },
        { line: 4, raw: 'Die Katze! --- Кішка', existing: katze },
      ]);
      expect(result.errors).toEqual([
        { line: 5, raw: 'просто слово', error: 'no_separator' },
        { line: 6, raw: 'das Haus ---', error: 'empty_side' },
      ]);
      expect(result.batchId).not.toBeNull();
      expect(rowCount(h, 'cards', 'user_id = 7')).toBe(3);
    });

    it.each([
      ['case and punctuation', 'der Hund --- собака', 'Der Hund! --- «СОБАКА».'],
      ['a typographic apostrophe', "fünf --- п'ять", 'fünf --- п\u{2019}ять'],
      ['a missing apostrophe', "fünf --- п'ять", 'fünf --- пять'],
      ['a Latin look-alike letter', 'die Katze --- кіт', 'die Katze --- кiт'],
      ['the spelling variant ґ/г', 'die Veranda --- ґанок', 'die Veranda --- ганок'],
      ['a combining accent', 'das Schloss --- замок', 'das Schloss --- за\u{0301}мок'],
    ])('detects a duplicate through normalisation: %s', (_name, first, second) => {
      const [existing] = seedCards(h, 7, [first]);
      const result = addText(second);
      expect(result.added).toEqual([]);
      expect(result.duplicates).toEqual([{ line: 1, raw: second, existing }]);
      expect(result.batchId).toBeNull();
      expect(rowCount(h, 'cards')).toBe(1);
    });

    it('adds the same foreign text with another translation (a synonym card, not a duplicate)', () => {
      seedCards(h, 7, ['der Hund --- собака']);
      const result = addText('der Hund --- пес');
      expect(result.added).toHaveLength(1);
      expect(result.duplicates).toEqual([]);
    });

    it('the existing card of a duplicate carries its progress and stage', () => {
      seedCards(h, 7, ['der Hund --- собака']);
      answerRight(h, 7);
      const { duplicates } = addText('der Hund --- собака');
      expect(duplicates[0]!.existing.stage).toBe('learning');
      expect(duplicates[0]!.existing.progress.foreign_to_native).toMatchObject({ box: 1, seen: 1 });
    });

    it('nothing added means no batch: batchId and undoableUntil are null and no add_batches row exists', () => {
      seedCards(h, 7, ['der Hund --- собака']);
      const batches = rowCount(h, 'add_batches');
      const result = addText('der Hund --- собака\nno separator here');
      expect(result).toMatchObject({ added: [], batchId: null, undoableUntil: null });
      expect(rowCount(h, 'add_batches')).toBe(batches);
    });

    it('never throws for bad input', () => {
      expect(addText('')).toEqual({ added: [], duplicates: [], errors: [], batchId: null, undoableUntil: null });
      expect(addText('   \n\n  ').errors).toEqual([]);
      expect(addText('a --- b --- c').errors).toEqual([{ line: 1, raw: 'a --- b --- c', error: 'multiple_separators' }]);
      expect(addText(`${'x'.repeat(301)} --- слово`).errors).toEqual([{ line: 1, raw: `${'x'.repeat(301)} --- слово`, error: 'too_long' }]);
    });

    it('does not see the cards of another user as duplicates', () => {
      seedCards(h, 8, ['der Hund --- собака']);
      expect(addText('der Hund --- собака', 7).added).toHaveLength(1);
      expect(h.services.cards.list(8).total).toBe(1);
    });

    it('gives the cards of one call one batch and each call its own', () => {
      const first = addText('eins --- один\nzwei --- два');
      const second = addText('drei --- три');
      expect(first.batchId).not.toBe(second.batchId);
      expect(first.added.map((c) => stored(c.id)?.batch_id)).toEqual([first.batchId, first.batchId]);
      expect(stored(second.added[0]!.id)?.batch_id).toBe(second.batchId);
    });

    it('throws not_found for a user that does not exist', () => {
      expectAppError(() => addText('der Hund --- собака', 404), 'not_found');
    });
  });

  describe('add (pair)', () => {
    it('adds the pair', () => {
      const result = addPair('der Tisch', 'стіл');
      expect(result.added).toEqual([
        { id: expect.any(Number), foreign: 'der Tisch', native: 'стіл', createdAt: TEST_NOW, updatedAt: TEST_NOW, progress: NO_PROGRESS, stage: 'new' },
      ]);
      expect(result.batchId).not.toBeNull();
      expect(result.undoableUntil).toBe(TEST_NOW + UNDO_WINDOW_MS);
    });

    it('applies the swap rule', () => {
      expect(addPair('стіл', 'der Tisch').added[0]).toMatchObject({ foreign: 'der Tisch', native: 'стіл' });
    });

    it('reports an empty side as empty_side with the raw line `foreign --- native`', () => {
      const result = addPair('', 'x');
      expect(result.added).toEqual([]);
      expect(result.errors).toEqual([{ line: 1, raw: ' --- x', error: 'empty_side' }]);
      expect(result.batchId).toBeNull();
    });

    it('reports a side that contains --- as multiple_separators', () => {
      expect(addPair('a --- b', 'слово').errors).toEqual([{ line: 1, raw: 'a --- b --- слово', error: 'multiple_separators' }]);
      expect(addPair('das Wort', 'а \u{2014}- б').errors).toEqual([{ line: 1, raw: 'das Wort --- а \u{2014}- б', error: 'multiple_separators' }]);
    });

    it('reports a too long side', () => {
      expect(addPair('x'.repeat(301), 'слово').errors).toEqual([{ line: 1, raw: `${'x'.repeat(301)} --- слово`, error: 'too_long' }]);
      expect(addPair('x'.repeat(300), 'слово').added).toHaveLength(1);
    });

    it('reports a duplicate with the cleaned raw line', () => {
      const [existing] = addPair('der Tisch', 'стіл').added;
      const result = addPair('  der   Tisch ', 'Стіл!');
      expect(result.duplicates).toEqual([{ line: 1, raw: 'der Tisch --- Стіл!', existing }]);
      expect(result.added).toEqual([]);
    });

    it('is the same pipeline as a text line: a pair duplicates a line and the other way round', () => {
      seedCards(h, 7, ['der Hund --- собака']);
      expect(addPair('Der Hund', 'Собака').duplicates).toHaveLength(1);
      addPair('die Katze', 'кішка');
      expect(addText('die Katze --- кішка').duplicates).toHaveLength(1);
    });
  });

  describe('limits', () => {
    it('with 4999 cards a 3-line add inserts one card and reports card_limit twice', () => {
      fillDeck(7, MAX_CARDS_PER_USER - 1);
      const result = addText('eins --- один\nzwei --- два\ndrei --- три');
      expect(result.added.map((c) => c.foreign)).toEqual(['eins']);
      expect(result.errors).toEqual([
        { line: 2, raw: 'zwei --- два', error: 'card_limit' },
        { line: 3, raw: 'drei --- три', error: 'card_limit' },
      ]);
      expect(rowCount(h, 'cards', 'user_id = 7')).toBe(MAX_CARDS_PER_USER);
      expect(h.db.prepare('SELECT card_count FROM add_batches WHERE id = ?').get(result.batchId)).toEqual({ card_count: 1 });
    });

    it('at the limit a duplicate is still reported as a duplicate and nothing creates a batch', () => {
      seedCards(h, 7, ['der Hund --- собака']);
      fillDeck(7, MAX_CARDS_PER_USER);
      const result = addText('der Hund --- собака\nneu --- нове');
      expect(result.duplicates.map((d) => d.line)).toEqual([1]);
      expect(result.errors).toEqual([{ line: 2, raw: 'neu --- нове', error: 'card_limit' }]);
      expect(result.batchId).toBeNull();
    });

    it('the limit is per user', () => {
      fillDeck(7, MAX_CARDS_PER_USER);
      expect(addText('neu --- нове', 8).added).toHaveLength(1);
    });

    it('of 201 lines the last one is too_many_lines', () => {
      const lines = Array.from({ length: 201 }, (_, i) => `wort${i} --- слово${i}`);
      const result = addText(lines.join('\n'));
      expect(result.added).toHaveLength(200);
      expect(result.errors).toEqual([{ line: 201, raw: 'wort200 --- слово200', error: 'too_many_lines' }]);
    });
  });

  describe('undo', () => {
    it('getLastAdd describes the latest batch', () => {
      expect(h.services.cards.getLastAdd(7)).toBeNull();
      const result = addText('eins --- один\nzwei --- два\ndrei --- три');
      expect(h.services.cards.getLastAdd(7)).toEqual({ batchId: result.batchId, count: 3, createdAt: TEST_NOW, undoableUntil: TEST_NOW + 900_000 });
      expect(h.db.prepare('SELECT card_count FROM add_batches WHERE id = ?').get(result.batchId)).toEqual({ card_count: 3 });
    });

    it("undo removes exactly the batch's cards and their progress", () => {
      const kept = seedCards(h, 7, ['eins --- один', 'zwei --- два']);
      const batch = addText('drei --- три\nvier --- чотири');
      for (const card of [...kept, ...batch.added]) setProgress(h, card.id, 'foreign_to_native', 2, TEST_NOW + 1000);
      h.clock.advance(MINUTE);

      expect(h.services.cards.undoAdd(7, batch.batchId!)).toEqual({ removed: 2 });

      expect(h.services.cards.list(7).items.map((c) => c.foreign)).toEqual(['zwei', 'eins']);
      expect(progressRow(h, kept[0]!.id, 'foreign_to_native')).toMatchObject({ box: 2 });
      expect(progressRow(h, kept[1]!.id, 'foreign_to_native')).toMatchObject({ box: 2 });
      expect(rowCount(h, 'progress')).toBe(2);
      expect(h.db.prepare('SELECT undone_at FROM add_batches WHERE id = ?').get(batch.batchId)).toEqual({ undone_at: TEST_NOW + MINUTE });
    });

    it('a second undo of the same batch is undo_unavailable', () => {
      const batch = addText('eins --- один');
      h.services.cards.undoAdd(7, batch.batchId!);
      expectAppError(() => h.services.cards.undoAdd(7, batch.batchId!), 'undo_unavailable');
    });

    it('an older batch can still be undone after a newer add, while getLastAdd reports the newer one', () => {
      const older = addText('eins --- один\nzwei --- два');
      h.clock.advance(5 * MINUTE);
      const newer = addText('drei --- три');

      expect(h.services.cards.getLastAdd(7)).toMatchObject({ batchId: newer.batchId, count: 1 });
      expect(h.services.cards.undoAdd(7, older.batchId!)).toEqual({ removed: 2 });
      expect(h.services.cards.list(7).items.map((c) => c.foreign)).toEqual(['drei']);
      expect(h.services.cards.getLastAdd(7)).toMatchObject({ batchId: newer.batchId });
    });

    it('once the last add is undone getLastAdd offers nothing, even while an older batch is inside its window', () => {
      const older = addText('eins --- один');
      const newer = addText('zwei --- два');
      h.services.cards.undoAdd(7, newer.batchId!);
      expect(h.services.cards.getLastAdd(7)).toBeNull();
      expect(h.services.cards.undoAdd(7, older.batchId!)).toEqual({ removed: 1 });
    });

    it('the window is 15 minutes: at the limit it still works, one millisecond later it does not', () => {
      const batch = addText('eins --- один');
      h.clock.advance(15 * MINUTE);
      expect(h.services.cards.getLastAdd(7)).not.toBeNull();
      h.clock.advance(1);
      expect(h.services.cards.getLastAdd(7)).toBeNull();
      expectAppError(() => h.services.cards.undoAdd(7, batch.batchId!), 'undo_unavailable');
      expect(h.services.cards.list(7).total).toBe(1);

      h.clock.set(TEST_NOW);
      addText('zwei --- два');
      h.clock.advance(15 * MINUTE);
      expect(h.services.cards.undoAdd(7, h.services.cards.getLastAdd(7)!.batchId)).toEqual({ removed: 1 });
    });

    it('a batch whose cards were all deleted by hand cannot be undone', () => {
      const batch = addText('eins --- один\nzwei --- два');
      h.services.cards.remove(7, batch.added[0]!.id);
      expect(h.services.cards.getLastAdd(7)).toMatchObject({ batchId: batch.batchId, count: 1 });
      h.services.cards.remove(7, batch.added[1]!.id);
      expect(h.services.cards.getLastAdd(7)).toBeNull();
      expectAppError(() => h.services.cards.undoAdd(7, batch.batchId!), 'undo_unavailable');
    });

    it("undo removes only the cards that are left in the batch", () => {
      const batch = addText('eins --- один\nzwei --- два\ndrei --- три');
      h.services.cards.remove(7, batch.added[1]!.id);
      expect(h.services.cards.undoAdd(7, batch.batchId!)).toEqual({ removed: 2 });
    });

    it("another user's batch id is undo_unavailable and their cards stay (IDOR)", () => {
      const foreignBatch = addText('eins --- один', 8);
      expectAppError(() => h.services.cards.undoAdd(7, foreignBatch.batchId!), 'undo_unavailable');
      expect(h.services.cards.list(8).total).toBe(1);
      expect(h.services.cards.getLastAdd(7)).toBeNull();
      expect(h.services.cards.getLastAdd(8)).toMatchObject({ batchId: foreignBatch.batchId });
    });

    it('deletes by owner as well as by batch: a foreign card that carries the batch id survives', () => {
      const batch = addText('eins --- один');
      const [foreign] = seedCards(h, 8, ['zwei --- два']);
      // Cannot happen through the services; the statements are scoped by user id all the same (defence in depth).
      h.db.prepare('UPDATE cards SET batch_id = ? WHERE id = ?').run(batch.batchId, foreign!.id);

      expect(h.services.cards.getLastAdd(7)).toMatchObject({ batchId: batch.batchId, count: 1 });
      expect(h.services.cards.undoAdd(7, batch.batchId!)).toEqual({ removed: 1 });
      expect(h.services.cards.list(7).total).toBe(0);
      expect(h.services.cards.list(8).items.map((c) => c.foreign)).toEqual(['zwei']);
    });

    it('an unknown batch id is undo_unavailable', () => {
      addText('eins --- один');
      expectAppError(() => h.services.cards.undoAdd(7, 999_999), 'undo_unavailable');
      expect(h.services.cards.list(7).total).toBe(1);
    });

    it('undoing the batch of the asked card leaves the session without a card', () => {
      const batch = addText('eins --- один');
      ask(h, 7, 'bot');
      h.services.cards.undoAdd(7, batch.batchId!);
      expect(sessionRow(h, 7, 'bot')).toMatchObject({ card_id: null });
    });
  });

  describe('list', () => {
    const foreigns = (query?: string) => h.services.cards.list(7, query === undefined ? undefined : { query }).items.map((c) => c.foreign);

    it('returns the newest card first with paging and the total', () => {
      seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три', 'vier --- чотири', 'fünf --- пʼять']);
      seedCards(h, 8, ['fremd --- чуже']);

      const all = h.services.cards.list(7);
      expect(all).toMatchObject({ total: 5, offset: 0, limit: 30, query: '' });
      expect(all.items.map((c) => c.foreign)).toEqual(['fünf', 'vier', 'drei', 'zwei', 'eins']);

      const page = h.services.cards.list(7, { limit: 2, offset: 1 });
      expect(page).toMatchObject({ total: 5, offset: 1, limit: 2 });
      expect(page.items.map((c) => c.foreign)).toEqual(['vier', 'drei']);

      expect(h.services.cards.list(7, { limit: 2, offset: 4 }).items.map((c) => c.foreign)).toEqual(['eins']);
      expect(h.services.cards.list(7, { limit: 2, offset: 10 })).toMatchObject({ items: [], total: 5, offset: 10 });
    });

    it('clamps the limit to 1..50 and the offset to >= 0', () => {
      seedCards(h, 7, Array.from({ length: 60 }, (_, i) => `wort${i} --- слово${i}`));
      expect(h.services.cards.list(7, { limit: 500 })).toMatchObject({ limit: 50, total: 60 });
      expect(h.services.cards.list(7, { limit: 500 }).items).toHaveLength(50);
      expect(h.services.cards.list(7, { limit: 0 }).items).toHaveLength(1);
      expect(h.services.cards.list(7, { limit: -3 }).limit).toBe(1);
      expect(h.services.cards.list(7, { offset: -5 }).offset).toBe(0);
      expect(h.services.cards.list(7).items).toHaveLength(30);
    });

    it('searches by a substring of the foreign or the native side, ignoring case and punctuation', () => {
      seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка', 'Guten Morgen! --- Доброго ранку!', "fünf --- п'ять"]);
      expect(foreigns('hund')).toEqual(['der Hund']);
      expect(foreigns('HUN')).toEqual(['der Hund']);
      expect(foreigns('Кішк')).toEqual(['die Katze']);
      expect(foreigns('guten, morgen')).toEqual(['Guten Morgen!']);
      expect(foreigns('доброго ранку?')).toEqual(['Guten Morgen!']);
      expect(foreigns('пять')).toEqual(['fünf']);
      expect(foreigns('d')).toEqual(['die Katze', 'der Hund']);
      expect(foreigns('жираф')).toEqual([]);
      expect(h.services.cards.list(7, { query: '  Hund ' })).toMatchObject({ total: 1, query: 'Hund' });
    });

    it('finds umlauts by their ae/oe/ue/ss spelling', () => {
      seedCards(h, 7, ['schön --- гарний', 'die Straße --- вулиця']);
      expect(foreigns('schoen')).toEqual(['schön']);
      expect(foreigns('strasse')).toEqual(['die Straße']);
      expect(foreigns('schön')).toEqual(['schön']);
      expect(foreigns('Straße')).toEqual(['die Straße']);
    });

    it('finds umlauts by bare vowels', () => {
      seedCards(h, 7, ['schön --- гарний', 'schon --- вже', 'das Mädchen --- дівчина', 'für --- для']);
      expect(foreigns('schon')).toEqual(['schon', 'schön']);
      expect(foreigns('madchen')).toEqual(['das Mädchen']);
      expect(foreigns('fur')).toEqual(['für']);
    });

    it('a query typed with a Latin i finds a word written with the Cyrillic і', () => {
      seedCards(h, 7, ['die Katze --- кіт', 'der Hund --- собака']);
      expect(foreigns('кiт')).toEqual(['die Katze']);
      expect(foreigns('кіт')).toEqual(['die Katze']);
    });

    it('a query without letters or digits gives an empty page and is echoed', () => {
      seedCards(h, 7, ['der Hund --- собака']);
      expect(h.services.cards.list(7, { query: '?!', limit: 8, offset: 3 })).toEqual({ items: [], total: 0, offset: 3, limit: 8, query: '?!' });
    });

    it('the wildcards of LIKE are ordinary punctuation in a query: they never widen the search', () => {
      seedCards(h, 7, ['eins --- один', 'zwei --- два', 'drei --- три']);
      // Alone they are a query without letters: nothing, not everything.
      expect(h.services.cards.list(7, { query: '%' })).toMatchObject({ items: [], total: 0, query: '%' });
      expect(h.services.cards.list(7, { query: '_' })).toMatchObject({ items: [], total: 0, query: '_' });
      // Between letters they separate words, as any punctuation does: `e_n` is "e n", which is not in `eins`.
      expect(foreigns('e_n')).toEqual([]);
      expect(foreigns('e%s')).toEqual([]);
      expect(foreigns('%ei%')).toEqual(['drei', 'zwei', 'eins']);
    });

    it('truncates a query to 100 characters', () => {
      seedCards(h, 7, [`${'a'.repeat(100)} --- довге слово`]);
      const page = h.services.cards.list(7, { query: `${'a'.repeat(100)}zzz` });
      expect(page.query).toBe('a'.repeat(100));
      expect(page.total).toBe(1);
    });

    it('items carry their progress and the stage under the mode of the user', () => {
      const [hund, katze] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      setProgress(h, hund!.id, 'foreign_to_native', 4, TEST_NOW + 5000, 6);

      const byId = () => new Map(h.services.cards.list(7).items.map((c) => [c.id, c]));
      expect(byId().get(hund!.id)).toMatchObject({
        progress: { foreign_to_native: { box: 4, seen: 6, dueAt: TEST_NOW + 5000 }, native_to_foreign: null },
        stage: 'learning',
      });
      expect(byId().get(katze!.id)).toMatchObject({ progress: NO_PROGRESS, stage: 'new' });

      h.services.settings.setMode(7, 'foreign_to_native');
      expect(byId().get(hund!.id)?.stage).toBe('learned');
      h.services.settings.setMode(7, 'native_to_foreign');
      expect(byId().get(hund!.id)?.stage).toBe('new');
    });

    it("never lists another user's cards, with or without a query (IDOR)", () => {
      seedCards(h, 8, ['der Hund --- собака']);
      expect(h.services.cards.list(7)).toMatchObject({ items: [], total: 0 });
      expect(h.services.cards.list(7, { query: 'hund' })).toMatchObject({ items: [], total: 0 });
    });
  });

  describe('get / update / remove', () => {
    it('get returns the card', () => {
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      expect(h.services.cards.get(7, card!.id)).toEqual(card);
    });

    it('a missing id is not_found', () => {
      expectAppError(() => h.services.cards.get(7, 12_345), 'not_found');
      expectAppError(() => h.services.cards.update(7, 12_345, { foreign: 'x' }), 'not_found');
      expectAppError(() => h.services.cards.remove(7, 12_345), 'not_found');
    });

    it("another user's card is not_found and stays untouched (IDOR)", () => {
      const [card] = seedCards(h, 8, ['der Hund --- собака']);
      setProgress(h, card!.id, 'foreign_to_native', 3, TEST_NOW + 1000);

      expectAppError(() => h.services.cards.get(7, card!.id), 'not_found');
      expectAppError(() => h.services.cards.update(7, card!.id, { foreign: 'gestohlen' }), 'not_found');
      // not_found comes before any validation: an invalid patch does not reveal that the id exists
      expectAppError(() => h.services.cards.update(7, card!.id, {}), 'not_found');
      expectAppError(() => h.services.cards.update(7, card!.id, { foreign: '' }), 'not_found');
      expectAppError(() => h.services.cards.remove(7, card!.id), 'not_found');

      expect(h.services.cards.get(8, card!.id)).toMatchObject({ foreign: 'der Hund', native: 'собака', updatedAt: TEST_NOW });
      expect(progressRow(h, card!.id, 'foreign_to_native')).toMatchObject({ box: 3 });
    });

    it('updating one side keeps the other side and the progress', () => {
      const [card] = seedCards(h, 7, ['der Hunt --- собака']);
      setProgress(h, card!.id, 'foreign_to_native', 3, TEST_NOW + 1000, 4);
      setProgress(h, card!.id, 'native_to_foreign', 1, TEST_NOW + 2000, 2);
      h.clock.advance(MINUTE);

      const updated = h.services.cards.update(7, card!.id, { foreign: '  der   Hund ' });

      expect(updated).toEqual({
        id: card!.id,
        foreign: 'der Hund',
        native: 'собака',
        createdAt: TEST_NOW,
        updatedAt: TEST_NOW + MINUTE,
        progress: {
          foreign_to_native: { box: 3, seen: 4, dueAt: TEST_NOW + 1000 },
          native_to_foreign: { box: 1, seen: 2, dueAt: TEST_NOW + 2000 },
        },
        stage: 'learning',
      });
      expect(h.services.cards.get(7, card!.id)).toEqual(updated);
      expect(stored(card!.id)).toMatchObject({ foreign_text: 'der Hund', foreign_key: 'der hund', native_text: 'собака' });

      const native = h.services.cards.update(7, card!.id, { native: 'пес' });
      expect(native).toMatchObject({ foreign: 'der Hund', native: 'пес' });
      expect(stored(card!.id)).toMatchObject({ native_text: 'пес', native_key: 'пec' });
      expect(rowCount(h, 'progress')).toBe(2);
    });

    it('updates both sides at once', () => {
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      expect(h.services.cards.update(7, card!.id, { foreign: 'die Katze', native: 'кішка' })).toMatchObject({ foreign: 'die Katze', native: 'кішка' });
    });

    it('an unchanged update writes nothing', () => {
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      h.clock.advance(MINUTE);
      expect(h.services.cards.update(7, card!.id, { foreign: 'der Hund' })).toEqual(card);
      expect(h.services.cards.update(7, card!.id, { foreign: ' der  Hund ', native: 'собака' })).toEqual(card);
      expect(h.services.cards.get(7, card!.id).updatedAt).toBe(TEST_NOW);
    });

    it.each([
      ['foreign', { foreign: '   ' }, 'empty_side'],
      ['foreign', { foreign: '?!' }, 'empty_side'],
      ['foreign', { foreign: 'x'.repeat(301) }, 'too_long'],
      ['foreign', { foreign: 'der Hund --- собака' }, 'multiple_separators'],
      ['native', { native: '' }, 'empty_side'],
      ['native', { native: 'я'.repeat(301) }, 'too_long'],
      ['native', { native: 'а \u{2014}- б' }, 'multiple_separators'],
      ['foreign', { foreign: '', native: '' }, 'empty_side'],
      ['native', { foreign: 'gut', native: 'a --- b' }, 'multiple_separators'],
    ] as const)('an invalid %s side is a validation error with details: %j -> %s', (field, patch, reason) => {
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      const error = expectAppError(() => h.services.cards.update(7, card!.id, patch), 'validation');
      expect(error.details).toEqual({ field, reason });
      expect(error.message).toBe(`${field}: ${reason}`);
      expect(h.services.cards.get(7, card!.id)).toEqual(card);
    });

    it('a patch without any side is a validation error', () => {
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      expectAppError(() => h.services.cards.update(7, card!.id, {}), 'validation');
    });

    it('accepts a side of exactly 300 characters', () => {
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      expect(h.services.cards.update(7, card!.id, { foreign: 'x'.repeat(300) }).foreign).toHaveLength(300);
    });

    it('an edit that would duplicate another card is rejected with its id', () => {
      const [hund, katze] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- собака']);
      const error = expectAppError(() => h.services.cards.update(7, katze!.id, { foreign: 'Der HUND!' }), 'duplicate');
      expect(error.details).toEqual({ existingId: hund!.id });
      expect(h.services.cards.get(7, katze!.id)).toEqual(katze);
    });

    it("another user's identical card is not a duplicate", () => {
      seedCards(h, 8, ['der Hund --- собака']);
      const [card] = seedCards(h, 7, ['der Hunt --- собака']);
      expect(h.services.cards.update(7, card!.id, { foreign: 'der Hund' }).foreign).toBe('der Hund');
    });

    it('editing to the same key in another spelling is allowed: it is the same card', () => {
      const [card] = seedCards(h, 7, ['der hund --- собака']);
      h.clock.advance(MINUTE);
      const updated = h.services.cards.update(7, card!.id, { foreign: 'Der Hund!' });
      expect(updated).toMatchObject({ foreign: 'Der Hund!', updatedAt: TEST_NOW + MINUTE });
      expect(stored(card!.id)?.foreign_key).toBe('der hund');
    });

    it('does not swap or detect scripts on edit', () => {
      const [card] = seedCards(h, 7, ['der Hund --- собака']);
      expect(h.services.cards.update(7, card!.id, { foreign: 'пес', native: 'dog' })).toMatchObject({ foreign: 'пес', native: 'dog' });
    });

    it('the new keys are what search and duplicate detection use afterwards', () => {
      const [card] = seedCards(h, 7, ['der Hunt --- собака']);
      h.services.cards.update(7, card!.id, { foreign: 'der Hund' });
      expect(h.services.cards.list(7, { query: 'hund' }).total).toBe(1);
      expect(h.services.cards.list(7, { query: 'hunt' }).total).toBe(0);
      expect(addText('der Hund --- собака').duplicates).toHaveLength(1);
      expect(addText('der Hunt --- собака').added).toHaveLength(1);
    });

    it('remove returns the card as it was and cascades to its progress', () => {
      const [hund, katze] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      setProgress(h, hund!.id, 'foreign_to_native', 2, TEST_NOW + 1000, 3);
      setProgress(h, katze!.id, 'foreign_to_native', 1, TEST_NOW + 1000);

      const removed = h.services.cards.remove(7, hund!.id);

      expect(removed).toEqual({
        ...hund,
        progress: { foreign_to_native: { box: 2, seen: 3, dueAt: TEST_NOW + 1000 }, native_to_foreign: null },
        stage: 'learning',
      });
      expectAppError(() => h.services.cards.get(7, hund!.id), 'not_found');
      expect(progressRow(h, hund!.id, 'foreign_to_native')).toBeUndefined();
      expect(progressRow(h, katze!.id, 'foreign_to_native')).toBeDefined();
      expect(h.services.cards.list(7).total).toBe(1);
    });

    it("removing the asked card nulls the session's card_id", () => {
      const [card] = seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
      const question = ask(h, 7, 'web');
      expect(question.cardId).toBe(card!.id);
      expect(sessionRow(h, 7, 'web')).toMatchObject({ card_id: card!.id });

      h.services.cards.remove(7, card!.id);

      expect(sessionRow(h, 7, 'web')).toMatchObject({ card_id: null, question_id: question.id });
    });
  });
});
