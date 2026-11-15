// Module words (decisions «Module words»): the typed vocabulary of module 1, its validation as card lines, and the schemas
// of the words API. Every word must be a card the user could have typed: the same checks as parseCardLine apply.
import { describe, expect, it } from 'vitest';
import {
  missingPlural,
  singularOf,
  GRAMMAR_COPY,
  GRAMMAR_TOPICS,
  MODULE_WORD_SPLIT_LEGACY_UK,
  MODULE_WORD_SPLITS,
  GrammarTopicDetailSchema,
  HABEN_SEIN_WORDS,
  GrammarTopicsResponseSchema,
  MODAL_WORDS,
  ModuleWordsAddRequestSchema,
  ModuleWordsAddResultSchema,
  ModuleWordsResponseSchema,
  compareKey,
  makeDraft,
  parseCardLine,
  validateSide,
} from '../src/index';

const topic = GRAMMAR_TOPICS[0]!;

describe('content: the module words of modal-verbs', () => {
  it('belongs to module 1 and is the topic\'s words, in the content order: 42 old words, 7 new meanings', () => {
    expect(topic.words).toBe(MODAL_WORDS);
    expect(MODAL_WORDS).toHaveLength(49);
  });

  it('keeps the old ids (mv-w-000 … mv-w-041) and gives each new meaning "<first id>-<n>", right after its first meaning', () => {
    const ids = MODAL_WORDS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => /^mv-w-\d{3}$/.test(id))).toStrictEqual(Array.from({ length: 42 }, (_, i) => `mv-w-${String(i).padStart(3, '0')}`));
    ids.forEach((id, i) => {
      const derived = /^(mv-w-\d{3})-\d+$/.exec(id);
      if (derived === null) return;
      const first = ids.indexOf(derived[1]!);
      expect(first, id).toBeGreaterThanOrEqual(0);
      expect(first, id).toBeLessThan(i);
      expect(MODAL_WORDS[i]!.de, id).toBe(MODAL_WORDS[first]!.de);
    });
  });

  it('starts with the modal verbs, then the phrases, then the common words', () => {
    expect(MODAL_WORDS.slice(0, 11).map((w) => w.de)).toStrictEqual([
      'können', 'können', 'wollen', 'müssen', 'müssen', 'sollen', 'dürfen', 'dürfen', 'mögen', 'mögen', 'möchten',
    ]);
    expect(MODAL_WORDS.slice(0, 11).every((w) => w.group === 'verbs')).toBe(true);
    expect(MODAL_WORDS.slice(11, 32).every((w) => w.group === 'phrases')).toBe(true);
    expect(MODAL_WORDS.slice(32).every((w) => w.group === 'words')).toBe(true);
    expect(MODAL_WORDS[32]).toMatchObject({ id: 'mv-w-027', de: 'schwimmen', uk: 'плавати', group: 'words', note: null });
  });

  it('has a German and a Ukrainian side for every word, and the same validation a typed card line gets', () => {
    for (const word of MODAL_WORDS) {
      expect(validateSide(word.de), word.id).toMatchObject({ ok: true, text: word.de });
      expect(validateSide(word.uk), word.id).toMatchObject({ ok: true, text: word.uk });
      expect(makeDraft(word.de, word.uk), word.id).toEqual({ ok: true, draft: { foreign: word.de, native: word.uk, swapped: false } });
      expect(parseCardLine(`${word.de} --- ${word.uk}`), word.id).toEqual({
        ok: true,
        draft: { foreign: word.de, native: word.uk, swapped: false },
      });
    }
  });

  it('gives no two words the same card (the keys of a card are unique per user)', () => {
    const pairs = MODAL_WORDS.map((w) => `${compareKey(w.de)}|${compareKey(w.uk)}`);
    expect(new Set(pairs).size).toBe(pairs.length);
    // the new meanings share the German side of their first meaning: 42 German sides in all
    expect(new Set(MODAL_WORDS.map((w) => compareKey(w.de))).size).toBe(42);
  });

  it('keeps the notes as hints only: a note is null or a non-empty line', () => {
    for (const word of MODAL_WORDS) {
      if (word.note !== null) expect(word.note.trim().length, word.id).toBeGreaterThan(0);
    }
  });
});

describe('schemas of the module words', () => {
  it('the topic page and the topic list carry the word counts', () => {
    const counts = { total: 42, added: 0, learned: 0 };
    const detail = {
      id: 'modal-verbs',
      number: 1,
      title: topic.title,
      subtitle: topic.subtitle,
      exercises: [],
      reference: { pronouns: [...topic.pronounLabels], verbs: [] },
      weakExercise: 'forms',
      weak: [],
      words: counts,
      wordGroupLabels: { verbs: 'Модальні дієслова', phrases: 'Вирази', words: 'Слова' },
      variants: [],
      variant: null,
    };
    expect(GrammarTopicDetailSchema.parse(detail)).toEqual(detail);
    expect(() => GrammarTopicDetailSchema.parse({ ...detail, words: { total: 42, added: 0 } })).toThrow();
    const card = { id: 'modal-verbs', number: 1, title: topic.title, subtitle: topic.subtitle, progress: { answered: 0, total: 0 }, weak: [], words: counts, variant: null };
    expect(GrammarTopicsResponseSchema.parse({ topics: [card] })).toEqual({ topics: [card] });
    expect(() => GrammarTopicsResponseSchema.parse({ topics: [{ ...card, words: undefined }] })).toThrow();
  });

  it('the words list answers each word with its status', () => {
    const words = MODAL_WORDS.map((w) => ({ id: w.id, de: w.de, uk: w.uk, group: w.group, note: w.note, status: 'available' as const }));
    expect(ModuleWordsResponseSchema.parse({ words })).toEqual({ words });
    expect(() => ModuleWordsResponseSchema.parse({ words: [{ ...words[0], status: 'linked' }] })).toThrow();
  });

  it('the add request takes ids, or nothing at all (= every available word); unknown keys are refused', () => {
    expect(ModuleWordsAddRequestSchema.parse({})).toEqual({});
    expect(ModuleWordsAddRequestSchema.parse(undefined)).toEqual({});
    expect(ModuleWordsAddRequestSchema.parse({ ids: ['mv-w-000'] })).toEqual({ ids: ['mv-w-000'] });
    expect(() => ModuleWordsAddRequestSchema.parse({ ids: [''] })).toThrow();
    expect(() => ModuleWordsAddRequestSchema.parse({ ids: Array.from({ length: 101 }, (_, i) => `mv-w-${i}`) })).toThrow();
    expect(() => ModuleWordsAddRequestSchema.parse({ all: true })).toThrow();
  });

  it('the add result has the counts and the whole list', () => {
    const result = { added: 1, alreadyHad: 0, words: [] };
    expect(ModuleWordsAddResultSchema.parse(result)).toEqual(result);
    expect(() => ModuleWordsAddResultSchema.parse({ added: -1, alreadyHad: 0, words: [] })).toThrow();
  });
});

describe('copy of the module words', () => {
  it('declines «слово» for the added count', () => {
    expect(GRAMMAR_COPY.wordsAdded(1)).toBe('Додано 1 слово у твої слова');
    expect(GRAMMAR_COPY.wordsAdded(3)).toBe('Додано 3 слова у твої слова');
    expect(GRAMMAR_COPY.wordsAdded(11)).toBe('Додано 11 слів у твої слова');
  });

  it('shows the count line of the topic and the group headings', () => {
    expect(GRAMMAR_COPY.wordsLine(12, 42, 3)).toBe('12 з 42 додано · 3 вивчено');
    expect(topic.wordGroupLabels).toEqual({ verbs: 'Модальні дієслова', phrases: 'Вирази', words: 'Слова' });
    expect(GRAMMAR_TOPICS[1]!.wordGroupLabels).toEqual({ verbs: 'Дієслова', phrases: 'Вирази', words: 'Слова' });
  });
});

describe('content: the module words of haben-sein', () => {
  const hs = GRAMMAR_TOPICS[1]!;

  it('is the topic\'s words, 35 of them: the 34 old ids, and the second meaning of hs-w-032 right after it', () => {
    expect(hs.words).toBe(HABEN_SEIN_WORDS);
    const original = Array.from({ length: 34 }, (_, i) => `hs-w-${String(i).padStart(3, '0')}`);
    original.splice(33, 0, 'hs-w-032-1');
    expect(HABEN_SEIN_WORDS.map((w) => w.id)).toStrictEqual(original);
  });

  it('starts with the two verbs, then the phrases, then the common words', () => {
    expect(HABEN_SEIN_WORDS.slice(0, 2).map((w) => w.de)).toStrictEqual(['haben', 'sein']);
    expect(HABEN_SEIN_WORDS.slice(0, 2).every((w) => w.group === 'verbs')).toBe(true);
    expect(HABEN_SEIN_WORDS.slice(2).some((w) => w.group === 'verbs')).toBe(false);
    expect(HABEN_SEIN_WORDS.every((w) => w.group !== 'phrases' || w.de.includes(' '))).toBe(true);
  });

  it('has the same card validation for every word as a typed card line', () => {
    for (const word of HABEN_SEIN_WORDS) {
      expect(validateSide(word.de), word.id).toMatchObject({ ok: true, text: word.de });
      expect(validateSide(word.uk), word.id).toMatchObject({ ok: true, text: word.uk });
      expect(parseCardLine(`${word.de} --- ${word.uk}`), word.id).toEqual({ ok: true, draft: { foreign: word.de, native: word.uk, swapped: false } });
    }
  });

  it('keeps the words unique by their texts, like the cards of the user', () => {
    const keys = HABEN_SEIN_WORDS.map((w) => `${compareKey(w.de)}|${compareKey(w.uk)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('content: the split module words (no comma list is left in a module word)', () => {
  const ALL_WORDS = GRAMMAR_TOPICS.flatMap((t) => t.words);

  it('no side of a module word is a comma list: one meaning per word, on the German and the Ukrainian side', () => {
    for (const word of ALL_WORDS) {
      expect(word.uk, word.id).not.toMatch(/[,;]/);
      // the one comma allowed: a noun with its plural, «der Hund, die Hunde»
      if (singularOf(word.de) === null) expect(word.de, word.id).not.toMatch(/[,;]/);
    }
  });

  it('every noun of a module comes with its plural, or is marked (Sg.) / (Pl.)', () => {
    for (const word of ALL_WORDS) expect(missingPlural(word.de), `${word.id} ${word.de}`).toBe(false);
  });

  it('the ids of all modules are unique', () => {
    expect(new Set(ALL_WORDS.map((w) => w.id)).size).toBe(ALL_WORDS.length);
  });

  it('each split is the old comma list again: the meanings joined with ", " are the legacy text, nothing lost or added', () => {
    expect(MODULE_WORD_SPLITS.map((s) => s.first.id)).toStrictEqual(Object.keys(MODULE_WORD_SPLIT_LEGACY_UK));
    for (const split of MODULE_WORD_SPLITS) {
      const meanings = [split.first, ...split.rest];
      expect(meanings.map((m) => m.uk).join(', '), split.first.id).toBe(split.legacyUk);
      for (const rest of split.rest) expect(rest.de, rest.id).toBe(split.first.de);
      expect(split.rest.map((m) => m.id), split.first.id).toStrictEqual(split.rest.map((_, i) => `${split.first.id}-${i + 1}`));
    }
  });

  it('keeps the bracketed notes with their meaning and the hints with the meaning they name', () => {
    const byId = new Map(ALL_WORDS.map((w) => [w.id, w] as const));
    expect(byId.get('mv-w-004-1')).toMatchObject({ de: 'dürfen', uk: 'могти (можна)' });
    expect(byId.get('mv-w-004')).toMatchObject({ uk: 'мати дозвіл', note: 'дозвіл' });
    expect(byId.get('mv-w-000')).toMatchObject({ uk: 'могти', note: 'здатність' });
    expect(byId.get('mv-w-000-1')).toMatchObject({ uk: 'вміти', note: 'уміння' });
    expect(byId.get('hs-w-032-1')).toMatchObject({ de: 'fertig', uk: 'закінчений' });
  });
});
