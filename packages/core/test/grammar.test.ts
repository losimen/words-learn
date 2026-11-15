// Grammar content and strict form check (packages/core/src/grammar): the content invariants of decisions «Content» and «Checking».
import { describe, expect, it } from 'vitest';
import {
  GRAMMAR_COPY, GRAMMAR_TOPICS, HABEN_SEIN_CONTEXT, HABEN_SEIN_SENTENCES, HABEN_SEIN_VERBS, MODAL_CONTEXT, MODAL_SENTENCES, MODAL_VERBS,
  checkForm, expectationOf, expectedAnswers, formKeyOf, formOf, formTranslationOf, getGrammarItem, getGrammarTopic, grammarOtherFormHint, listGrammarItems,
  GrammarPromptSchema, GrammarRoundStateSchema, GrammarAnswerResultSchema, GrammarTopicDetailSchema, GrammarTopicsResponseSchema,
  type GrammarItem,
} from '../src/index';

const topic = GRAMMAR_TOPICS[0]!;
const allForms = new Set(MODAL_VERBS.flatMap((v) => v.forms));
const verbs = new Set(MODAL_VERBS.map((v) => v.inf));

describe('content: the modal-verbs topic', () => {
  it('is module 1 with the four exercises in order', () => {
    expect(GRAMMAR_TOPICS.map((t) => t.id)).toStrictEqual([
      'modal-verbs', 'haben-sein', 'separable-verbs', 'emotions', 'clock', 'imperative', 'prepositions', 'comparison', 'cases', 'two-way',
    ]);
    expect(topic).toMatchObject({ id: 'modal-verbs', number: 1, title: 'Модальні дієслова' });
    expect(topic.exercises.map((e) => e.kind)).toStrictEqual(['sentences', 'context', 'table', 'forms']);
    expect(getGrammarTopic('modal-verbs')).toBe(topic);
    expect(getGrammarTopic('nope')).toBeNull();
  });

  it('has the source counts: 196 sentences, 125 context items, 7 x 7 table cells and 7 x 7 forms', () => {
    expect(MODAL_SENTENCES).toHaveLength(196);
    expect(MODAL_CONTEXT).toHaveLength(125);
    expect(listGrammarItems(topic, 'sentences')).toHaveLength(196);
    expect(listGrammarItems(topic, 'context')).toHaveLength(125);
    expect(listGrammarItems(topic, 'table')).toHaveLength(49);
    expect(listGrammarItems(topic, 'forms')).toHaveLength(49);
  });

  it('keeps the conjugation table as 7 verbs with 7 forms each', () => {
    expect(MODAL_VERBS.map((v) => v.inf)).toStrictEqual(['können', 'wollen', 'müssen', 'sollen', 'dürfen', 'mögen', 'möchten']);
    for (const v of MODAL_VERBS) expect(v.forms).toHaveLength(7);
    expect(topic.pronounLabels).toStrictEqual(['ich', 'du', 'er / sie / es', 'wir', 'ihr', 'sie', 'Sie']);
  });

  it('gives every expected answer as a valid form of the table', () => {
    for (const item of topic.items) {
      const { form, acceptedForms } = expectedAnswers(item);
      expect(allForms.has(form), item.id).toBe(true);
      expect(form).toBe(MODAL_VERBS.find((v) => v.inf === item.verb)!.forms[item.p]);
      for (const f of acceptedForms) expect(allForms.has(f), item.id).toBe(true);
    }
  });

  it('keeps every accept verb a known infinitive', () => {
    for (const c of MODAL_CONTEXT) for (const v of c.accept) expect(verbs.has(v), c.verb).toBe(true);
  });

  it('keeps ids unique and stable', () => {
    const ids = topic.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(getGrammarItem('mv-s-000')).toMatchObject({ exercise: 'sentences', verb: 'können', p: 0 });
    expect(getGrammarItem('mv-s-195')).not.toBeNull();
    expect(getGrammarItem('mv-c-000')).toMatchObject({ exercise: 'context', verb: 'dürfen', p: 2 });
    expect(getGrammarItem('mv-c-124')).not.toBeNull();
    expect(getGrammarItem('mv-f-2-1')).toMatchObject({ exercise: 'forms', verb: 'müssen', p: 1 });
    expect(getGrammarItem('mv-t-2-1')).toMatchObject({ exercise: 'table', verb: 'müssen', p: 1 });
    expect(getGrammarItem('mv-s-196')).toBeNull();
    expect(getGrammarItem('')).toBeNull();
  });

  it('gives every item a «Чому» line, context lines within 90 characters', () => {
    for (const item of topic.items) expect(item.why.trim().length, item.id).toBeGreaterThan(0);
    for (const c of MODAL_CONTEXT) expect([...c.why].length, c.why).toBeLessThanOrEqual(90);
  });

  it('has exactly one gap in every German text, and the sentence infinitive is not left in the text', () => {
    for (const s of MODAL_SENTENCES) {
      expect(s.de.split('___')).toHaveLength(2);
      expect(s.de).not.toMatch(/[()]/);
    }
    for (const c of MODAL_CONTEXT) expect(c.de.split('___')).toHaveLength(2);
  });

  it('keys forms as verb:p', () => {
    expect(formKeyOf('müssen', 1)).toBe('müssen:1');
    expect(getGrammarItem('mv-c-000')!.formKey).toBe('dürfen:2');
  });

  it('formOf throws on a verb that is not in the table or a pronoun index out of range', () => {
    expect(formOf(MODAL_VERBS, 'dürfen', 2)).toBe('darf');
    expect(() => formOf(MODAL_VERBS, 'gehen', 0)).toThrow();
    expect(() => formOf(MODAL_VERBS, 'dürfen', 7)).toThrow();
  });

  it('builds the expectation of an item with its accepted verbs', () => {
    const item = topic.items.find((i): i is GrammarItem & { accept: readonly string[] } => i.exercise === 'context' && i.accept.length > 0)!;
    expect(item.accept).toStrictEqual(['möchten']);
    expect(expectationOf(item)).toStrictEqual({
      verb: 'wollen', p: item.p, accept: ['möchten'], answers: [formOf(MODAL_VERBS, 'wollen', item.p), formOf(MODAL_VERBS, 'möchten', item.p)],
    });
    const sentence = getGrammarItem('mv-s-000')!;
    expect(expectedAnswers(sentence)).toStrictEqual({ form: 'kann', acceptedForms: [] });
  });
});

describe('checkForm (strict)', () => {
  const ich = { verb: 'können', p: 0 };
  const du = { verb: 'können', p: 1 };

  it('accepts the expected form, case and surrounding spaces ignored', () => {
    expect(checkForm('kann', ich, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('  Kann ', ich, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('kannst', du, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
  });

  it('is strict: kann and kannst differ by one letter and nothing is typo-tolerant', () => {
    expect(checkForm('kann', du, MODAL_VERBS)).toMatchObject({ verdict: 'wrong', otherForm: { kind: 'person', p: [0, 2] } });
    expect(checkForm('kannst', ich, MODAL_VERBS)).toMatchObject({ verdict: 'wrong', otherForm: { kind: 'person', p: [1] } });
    expect(checkForm('kanst', du, MODAL_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false });
    expect(checkForm('kan', ich, MODAL_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false });
    expect(checkForm('', ich, MODAL_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false });
  });

  it('accepts ue for ü and ae for ä only as transliteration', () => {
    expect(checkForm('muesst', { verb: 'müssen', p: 4 }, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: true });
    expect(checkForm('müsst', { verb: 'müssen', p: 4 }, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('moegen', { verb: 'mögen', p: 3 }, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: true });
    expect(checkForm('mogen', { verb: 'mögen', p: 3 }, MODAL_VERBS)).toMatchObject({ verdict: 'wrong' });
  });

  it('names another form of the same paradigm', () => {
    expect(checkForm('muss', { verb: 'müssen', p: 1 }, MODAL_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false, otherForm: { kind: 'person', p: [0, 2] } });
    expect(checkForm('muss', { verb: 'müssen', p: 0 }, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
  });

  it('names the right form of another modal verb', () => {
    expect(checkForm('darf', { verb: 'können', p: 0 }, MODAL_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false, otherForm: { kind: 'verb', verb: 'dürfen' } });
  });

  it('accepts the forms of the accepted verbs for the same pronoun', () => {
    expect(checkForm('möchte', { verb: 'wollen', p: 0 }, MODAL_VERBS)).toMatchObject({ verdict: 'wrong' });
    expect(checkForm('möchte', { verb: 'wollen', p: 0, accept: ['möchten'] }, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('möchten', { verb: 'wollen', p: 3, accept: ['möchten'] }, MODAL_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('möchten', { verb: 'wollen', p: 0, accept: ['möchten'] }, MODAL_VERBS)).toMatchObject({ verdict: 'wrong' });
  });

  it('builds the hint copy for a person and for a verb', () => {
    const labels = topic.pronounLabels;
    expect(grammarOtherFormHint({ kind: 'person', p: [0, 2] }, 1, 'musst', labels)).toBe('Це форма для ich / er / sie / es. Для du — musst.');
    expect(grammarOtherFormHint({ kind: 'verb', verb: 'können' }, 1, 'musst', labels)).toBe('Це форма дієслова können. Для du — musst.');
    expect(GRAMMAR_COPY.weakLine('dürfen', 'ihr')).toBe('Слабке: dürfen (ihr)');
  });
});

describe('API schemas accept the grammar DTOs', () => {
  it('parses prompts of every exercise and the round states', () => {
    const table = {
      exercise: 'table', itemId: 'mv-t-2-1', verb: 'müssen', uk: 'мусити', pronouns: topic.pronounLabels, pronoun: 'du', answerLang: 'de',
      cells: [{ itemId: 'mv-t-2-1', pronoun: 'du', done: false }],
    };
    expect(GrammarPromptSchema.safeParse(table).success).toBe(true);
    expect(GrammarPromptSchema.safeParse({ exercise: 'forms', itemId: 'mv-f-2-1', pronoun: 'du', verb: 'müssen', answerLang: 'de' }).success).toBe(true);
    expect(GrammarPromptSchema.safeParse({ exercise: 'nope' }).success).toBe(false);
    expect(GrammarRoundStateSchema.safeParse({ status: 'idle' }).success).toBe(true);
  });

  it('parses the topic overview, the detail and an answer result', () => {
    const card = { id: 'modal-verbs', number: 1, title: 'Модальні дієслова', subtitle: 'x', progress: { answered: 0, total: 419 }, weak: [], words: { total: 42, added: 0, learned: 0 }, variant: null };
    expect(GrammarTopicsResponseSchema.safeParse({ topics: [card] }).success).toBe(true);
    expect(GrammarTopicsResponseSchema.safeParse({ topics: [{ ...card, number: 0 }] }).success).toBe(false);
    const detail = {
      id: 'modal-verbs', number: 1, title: 'Модальні дієслова', subtitle: 'x', exercises: [],
      reference: { pronouns: topic.pronounLabels, verbs: MODAL_VERBS.map((v) => ({ verb: v.inf, uk: v.uk, forms: v.forms })) }, weakExercise: 'forms', weak: [],
      words: { total: 42, added: 0, learned: 0 },
      wordGroupLabels: { verbs: 'Модальні дієслова', phrases: 'Вирази', words: 'Слова' },
      variants: [], variant: null,
    };
    expect(GrammarTopicDetailSchema.safeParse(detail).success).toBe(true);
    expect(GrammarTopicDetailSchema.safeParse({ ...detail, wordGroupLabels: { verbs: 'x' } }).success).toBe(false);
    const result = {
      itemId: 'mv-f-2-1', verdict: 'wrong', revealed: false, expected: 'musst', why: 'müssen — мусити.', transliterated: false,
      otherFormHint: 'Це форма для ich / er / sie / es. Для du — musst.', formTranslation: 'du musst — ти мусиш', note: null, detail: null,
      state: { status: 'idle' },
    };
    expect(GrammarAnswerResultSchema.safeParse(result).success).toBe(true);
  });
});


const hs = GRAMMAR_TOPICS[1]!;

describe('content: the haben-sein topic (module 2)', () => {
  it('is module 2 with the same four exercises, and its own forms hint', () => {
    expect(hs).toMatchObject({ id: 'haben-sein', number: 2, title: 'haben і sein', subtitle: 'Haben · sein' });
    expect(hs.exercises.map((e) => e.kind)).toStrictEqual(['sentences', 'context', 'table', 'forms']);
    expect(hs.exercises.find((e) => e.kind === 'forms')!.description).toBe('Швидко: du + haben → hast');
    expect(getGrammarTopic('haben-sein')).toBe(hs);
    expect(hs.pronounLabels).toStrictEqual(['ich', 'du', 'er / sie / es', 'wir', 'ihr', 'sie', 'Sie']);
  });

  it('has the source counts: 84 sentences (42 haben, 42 sein), 40 context items, 2 x 7 table cells and 2 x 7 forms', () => {
    expect(HABEN_SEIN_SENTENCES).toHaveLength(84);
    expect(HABEN_SEIN_SENTENCES.filter((s) => s.verb === 'haben')).toHaveLength(42);
    expect(HABEN_SEIN_CONTEXT).toHaveLength(40);
    expect(listGrammarItems(hs, 'sentences')).toHaveLength(84);
    expect(listGrammarItems(hs, 'context')).toHaveLength(40);
    expect(listGrammarItems(hs, 'table')).toHaveLength(14);
    expect(listGrammarItems(hs, 'forms')).toHaveLength(14);
  });

  it('keeps the conjugation table of haben and sein with their meanings and «Чому» lines', () => {
    expect(HABEN_SEIN_VERBS.map((v) => [v.inf, v.uk, [...v.forms]])).toStrictEqual([
      ['haben', 'мати', ['habe', 'hast', 'hat', 'haben', 'habt', 'haben', 'haben']],
      ['sein', 'бути', ['bin', 'bist', 'ist', 'sind', 'seid', 'sind', 'sind']],
    ]);
    expect(hs.verbs.find((v) => v.inf === 'haben')!.why).toBe('haben — мати; також голод, час, страх, температура.');
    expect(hs.verbs.find((v) => v.inf === 'sein')!.why).toBe('sein — бути; стан, вік, професія, місце, походження.');
  });

  it('gives every expected answer as a form of its own table, and no accept verbs', () => {
    const own = new Set(HABEN_SEIN_VERBS.flatMap((v) => v.forms));
    for (const item of hs.items) {
      const { form, acceptedForms } = expectedAnswers(item);
      expect(own.has(form), item.id).toBe(true);
      expect(form).toBe(HABEN_SEIN_VERBS.find((v) => v.inf === item.verb)!.forms[item.p]);
      expect(acceptedForms, item.id).toStrictEqual([]);
    }
  });

  it('keeps ids unique across all topics, with the hs- prefix, and stable', () => {
    const ids = GRAMMAR_TOPICS.flatMap((t) => t.items.map((i) => i.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(hs.items.every((i) => i.id.startsWith('hs-'))).toBe(true);
    expect(getGrammarItem('hs-s-000')).toMatchObject({ exercise: 'sentences', verb: 'haben', p: 0, formKey: 'haben:0' });
    expect(getGrammarItem('hs-s-083')).toMatchObject({ exercise: 'sentences', verb: 'sein', p: 6 });
    expect(getGrammarItem('hs-s-084')).toBeNull();
    expect(getGrammarItem('hs-c-000')).toMatchObject({ exercise: 'context', verb: 'sein', p: 0 });
    expect(getGrammarItem('hs-c-039')).not.toBeNull();
    expect(getGrammarItem('hs-f-0-1')).toMatchObject({ exercise: 'forms', verb: 'haben', p: 1, formKey: 'haben:1' });
    expect(getGrammarItem('hs-t-1-2')).toMatchObject({ exercise: 'table', verb: 'sein', p: 2 });
    expect(getGrammarItem('mv-s-000')).toMatchObject({ verb: 'können' });
  });

  it('gives every item a «Чому» line, context lines within 90 characters', () => {
    for (const item of hs.items) expect(item.why.trim().length, item.id).toBeGreaterThan(0);
    for (const c of HABEN_SEIN_CONTEXT) expect([...c.why].length, c.why).toBeLessThanOrEqual(90);
  });

  it('has exactly one gap in every German text and the Sie hints exactly where Module 1 has them', () => {
    for (const s of HABEN_SEIN_SENTENCES) {
      expect(s.de.split('___')).toHaveLength(2);
      expect(s.de).not.toMatch(/[()]/);
    }
    for (const c of HABEN_SEIN_CONTEXT) expect(c.de.split('___')).toHaveLength(2);
    const hintFor = (s: (typeof HABEN_SEIN_SENTENCES)[number]) => {
      if (!s.de.startsWith('Sie ')) return undefined;
      return { 2: 'sie — вона', 5: 'sie — вони', 6: 'Sie — Ви' }[s.p];
    };
    for (const s of HABEN_SEIN_SENTENCES) expect(s.hint, s.de).toBe(hintFor(s));
  });
});

describe('checkForm for haben and sein', () => {
  const labels = hs.pronounLabels;

  it('accepts the forms of both verbs and names the other verb', () => {
    expect(checkForm('bin', { verb: 'sein', p: 0 }, HABEN_SEIN_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('sind', { verb: 'sein', p: 3 }, HABEN_SEIN_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('hast', { verb: 'haben', p: 1 }, HABEN_SEIN_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('bist', { verb: 'haben', p: 1 }, HABEN_SEIN_VERBS)).toStrictEqual({
      verdict: 'wrong', transliterated: false, otherForm: { kind: 'verb', verb: 'sein' },
    });
    expect(grammarOtherFormHint({ kind: 'verb', verb: 'sein' }, 1, 'hast', labels)).toBe('Це форма дієслова sein. Для du — hast.');
  });

  it('names another person of the same paradigm: «Це форма для ich. Для du — bist.»', () => {
    const result = checkForm('bin', { verb: 'sein', p: 1 }, HABEN_SEIN_VERBS);
    expect(result).toStrictEqual({ verdict: 'wrong', transliterated: false, otherForm: { kind: 'person', p: [0] } });
    expect(grammarOtherFormHint({ kind: 'person', p: [0] }, 1, 'bist', labels)).toBe('Це форма для ich. Для du — bist.');
    expect(checkForm('sind', { verb: 'sein', p: 0 }, HABEN_SEIN_VERBS)).toMatchObject({ verdict: 'wrong', otherForm: { kind: 'person', p: [3, 5, 6] } });
  });

  it('is strict for haben too: habe and hat are one letter and one person apart', () => {
    expect(checkForm('hat', { verb: 'haben', p: 0 }, HABEN_SEIN_VERBS)).toMatchObject({ verdict: 'wrong', otherForm: { kind: 'person', p: [2] } });
    expect(checkForm('habe', { verb: 'haben', p: 1 }, HABEN_SEIN_VERBS)).toMatchObject({ verdict: 'wrong' });
    expect(checkForm('Habt', { verb: 'haben', p: 4 }, HABEN_SEIN_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
  });
});

describe('form translations (formUk of every verb row, both topics)', () => {
  it('has a Ukrainian translation for every verb and every person of the paradigm topics (7 persons, 3 in the imperative)', () => {
    for (const t of GRAMMAR_TOPICS.filter((topic) => topic.paradigm)) {
      expect(t.verbs.length).toBeGreaterThan(0);
      for (const row of t.verbs) {
        expect(row.formUk, `${t.id} ${row.inf}`).toHaveLength(t.pronounLabels.length);
        row.formUk.forEach((uk, p) => expect(uk.trim(), `${t.id} ${row.inf} ${p}`).not.toBe(''));
      }
    }
  });

  it('covers the verbs of the three paradigm modules: 9 of modules 1 and 2, 20 separable verbs (module 3)', () => {
    const verbsOf = GRAMMAR_TOPICS.filter((t) => t.id !== 'imperative').flatMap((t) => t.verbs.map((v) => v.inf));
    expect(verbsOf.sort()).toStrictEqual([
      'abfahren', 'anrufen', 'aufstehen', 'beibringen', 'ausgehen', 'dürfen', 'einkaufen', 'fernsehen', 'festhalten', 'haben', 'herkommen',
      'hingehen', 'können', 'losfahren', 'mitkommen', 'möchten', 'mögen', 'müssen', 'nachfragen', 'sein', 'sollen', 'teilnehmen',
      'vorbereiten', 'weggehen', 'weitermachen', 'wollen', 'zumachen', 'zurückkommen', 'zusammenarbeiten',
    ].sort());
  });

  it('gives «pronoun + form — translation» for the forms and table items, and null for the others', () => {
    const modal = GRAMMAR_TOPICS[0]!;
    expect(formTranslationOf(modal, getGrammarItem('mv-f-6-4')!)).toBe('ihr möchtet — ви хотіли б');
    expect(formTranslationOf(modal, getGrammarItem('mv-t-2-1')!)).toBe('du musst — ти мусиш');
    const hs = GRAMMAR_TOPICS[1]!;
    expect(formTranslationOf(hs, getGrammarItem('hs-f-0-2')!)).toBe('er / sie / es hat — він / вона / воно має');
    expect(formTranslationOf(modal, getGrammarItem('mv-s-000')!)).toBeNull();
    expect(formTranslationOf(modal, getGrammarItem(listGrammarItems(modal, 'context')[0]!.id)!)).toBeNull();
  });
});
