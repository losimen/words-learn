// Modules 5 («Години») and 6 («Імператив») in the shared grammar framework: the registry, the variants, the rounds of
// cards (three forms, notes) and the API schemas of the new kinds.
import { describe, expect, it } from 'vitest';
import {
  GrammarAnswerResultSchema, GrammarExerciseKindSchema, GrammarPromptSchema, GrammarRoundStateSchema, GrammarTopicDetailSchema,
  GrammarVariantRequestSchema,
} from '../src/api';
import { GRAMMAR_ROUND_SIZE } from '../src/grammar/constants';
import { GRAMMAR_ALWAYS_WHY, GRAMMAR_EXERCISE_KINDS, GRAMMAR_REQUEUE_AT_END, isGrammarExerciseKind } from '../src/grammar/kinds';
import { applyRoundAnswer, buildRound, type BuildRoundInput } from '../src/grammar/round';
import { GRAMMAR_TOPICS, getGrammarTopic, itemsOfVariant, listGrammarItems } from '../src/grammar/topics';
import type { GrammarRound, GrammarTopic } from '../src/grammar/types';

const clock = getGrammarTopic('clock')!;
const imperative = getGrammarTopic('imperative')!;
const fixedRng = (): number => 0.42;

const input = (topic: GrammarTopic, over: Partial<BuildRoundInput>): BuildRoundInput => ({
  topic, exercise: topic.weakExercise, mode: 'continue', weakFormKeys: [], seenItemIds: new Set(), recentTableVerbs: [], rng: fixedRng, ...over,
});

describe('the registry', () => {
  it('has the modules in order; 5 and 6 with their exercises, titles and settings', () => {
    expect(GRAMMAR_TOPICS.map((t) => [t.id, t.number])).toEqual([
      ['modal-verbs', 1], ['haben-sein', 2], ['separable-verbs', 3], ['emotions', 4], ['clock', 5], ['imperative', 6],
      ['prepositions', 7], ['comparison', 8], ['cases', 9], ['two-way', 10],
    ]);
    expect(clock).toMatchObject({ title: 'Години', paradigm: false, reference: false, weakExercise: 'clock-face' });
    expect(clock.exercises.map((e) => [e.kind, e.title])).toEqual([
      ['clock-face', 'Годинник'], ['set-clock', 'Постав годинник'], ['register', 'Офіційно ↔ розмовно'], ['timetable', 'Розклад'],
      ['dialogue', 'Діалог з пасткою'],
    ]);
    expect(clock.variants.map((v) => [v.id, v.label, v.emoji])).toEqual([['informal', 'Розмовний', '💬'], ['official', 'Офіційний', '🕐']]);
    expect(imperative).toMatchObject({ title: 'Імператив', paradigm: true, reference: false, weakExercise: 'three-forms', variants: [] });
    expect(imperative.pronounLabels).toEqual(['du', 'ihr', 'Sie']);
    expect(imperative.exercises.map((e) => e.title)).toEqual(['Хто перед тобою?', 'Скажи як наказ', 'Три форми', 'Записка', 'Збери наказ']);
    // the imperative has a paradigm but no table and no forms exercise: none of their items is built
    expect(imperative.items.some((i) => i.exercise === 'table' || i.exercise === 'forms')).toBe(false);
  });

  it('modules 1–4 keep their reference, variants and weak exercise', () => {
    for (const id of ['modal-verbs', 'haben-sein', 'separable-verbs']) {
      expect(getGrammarTopic(id), id).toMatchObject({ reference: true, variants: [], weakExercise: 'forms' });
    }
    expect(getGrammarTopic('emotions')).toMatchObject({ reference: false, variants: [], weakExercise: 'sentences' });
  });

  it('describes the weak forms of modules 1–4 as before, and the clock patterns by name', () => {
    const modal = getGrammarTopic('modal-verbs')!;
    expect(modal.describeForm('dürfen', 4)).toEqual({ pronoun: 'ihr', label: 'dürfen · ihr', form: 'dürft' });
    expect(getGrammarTopic('haben-sein')!.describeForm('haben', 2)).toEqual({ pronoun: 'er / sie / es', label: 'haben · er / sie / es', form: 'hat' });
    expect(getGrammarTopic('separable-verbs')!.describeForm('aufstehen', 1)).toMatchObject({ pronoun: 'du', label: 'aufstehen · du' });
    expect(getGrammarTopic('emotions')!.describeForm('müde', 0)).toEqual({ pronoun: '', label: 'müde', form: 'müde' });
    expect(clock.describeForm('i:halb', 0)).toEqual({ pronoun: '', label: 'halb · пів на наступну', form: 'halb zwölf = 11:30' });
    expect(clock.describeForm('o:h:17', 0)).toEqual({ pronoun: '', label: '17 Uhr', form: 'siebzehn' });
    const verb = imperative.verbs[0]!;
    expect(imperative.describeForm(verb.inf, 2)).toEqual({ pronoun: 'Sie', label: `${verb.inf} · Sie`, form: verb.forms[2] });
  });

  it('lists the items of a variant, and the items of every variant', () => {
    const informal = listGrammarItems(clock, 'clock-face', 'informal');
    expect(informal.every((i) => i.variant === 'informal')).toBe(true);
    expect(listGrammarItems(clock, 'clock-face')).toHaveLength(96);
    expect(listGrammarItems(clock, 'clock-face', null)).toHaveLength(96);
    expect(itemsOfVariant(clock, 'official').every((i) => i.variant === 'official')).toBe(true);
    expect(itemsOfVariant(imperative, null)).toHaveLength(imperative.items.length);
    // items without a variant belong to every variant
    expect(listGrammarItems(imperative, 'scene', 'official')).toEqual(listGrammarItems(imperative, 'scene'));
  });
});

describe('the kinds', () => {
  it('one list: the zod enum is it, the sets are subsets of it', () => {
    expect(GrammarExerciseKindSchema.options).toEqual([...GRAMMAR_EXERCISE_KINDS]);
    for (const kind of [...GRAMMAR_ALWAYS_WHY, ...GRAMMAR_REQUEUE_AT_END]) expect(GRAMMAR_EXERCISE_KINDS).toContain(kind);
    expect(isGrammarExerciseKind('three-forms')).toBe(true);
    expect(isGrammarExerciseKind('nope')).toBe(false);
  });
});

describe('rounds', () => {
  it('a round is built from the items of its variant and remembers it', () => {
    const round = buildRound(input(clock, { exercise: 'clock-face', variant: 'official' }));
    expect(round.variant).toBe('official');
    expect(round.queue).toHaveLength(GRAMMAR_ROUND_SIZE);
    for (const id of round.queue) expect(id).toMatch(/-o$/);
    expect(buildRound(input(clock, { exercise: 'clock-face', variant: 'informal' })).queue.every((id) => id.endsWith('-i'))).toBe(true);
    // without a variant every item is a candidate (and the round says null)
    expect(buildRound(input(clock, { exercise: 'clock-face' })).variant).toBeNull();
  });

  it('a weak round of the variant takes the weak pattern only', () => {
    const round = buildRound(input(clock, { exercise: 'clock-face', mode: 'weak', variant: 'informal', weakFormKeys: ['i:halb:0'] }));
    expect(round.queue.sort()).toEqual(['uz-k-0030-i', 'uz-k-1130-i', 'uz-k-1830-i']);
  });

  it('three forms: whole cards in cell order, at most a round of cells', () => {
    const round = buildRound(input(imperative, { exercise: 'three-forms' }));
    expect(round.queue.length).toBeLessThanOrEqual(GRAMMAR_ROUND_SIZE);
    expect(round.queue.length % 3).toBe(0);
    for (let i = 0; i < round.queue.length; i += 3) {
      const [a, b, c] = round.queue.slice(i, i + 3);
      const verb = a!.replace(/-\d$/, '');
      expect([a, b, c]).toEqual([`${verb}-0`, `${verb}-1`, `${verb}-2`]);
    }
  });

  it('continue takes only the unseen cells of a card; mistakes the wrong ones; weak the weak ones', () => {
    const cards = listGrammarItems(imperative, 'three-forms');
    const first = cards.slice(0, 3);
    const seen = new Set(cards.filter((c) => !first.slice(1).includes(c)).map((c) => c.id));
    expect(buildRound(input(imperative, { exercise: 'three-forms', seenItemIds: seen })).queue).toEqual(first.slice(1).map((c) => c.id));
    const mistakes = buildRound(input(imperative, { exercise: 'three-forms', mode: 'mistakes', wrongItemIds: new Set([first[2]!.id]) }));
    expect(mistakes.queue).toEqual([first[2]!.id]);
    const weak = buildRound(input(imperative, { exercise: 'three-forms', mode: 'weak', weakFormKeys: [first[1]!.formKey] }));
    expect(weak.queue).toEqual([first[1]!.id]);
  });

  it('once every cell is seen, the card answered longest ago comes first', () => {
    const cards = listGrammarItems(imperative, 'three-forms');
    const seen = new Set(cards.map((c) => c.id));
    const lastAskedAt = new Map(cards.map((c, i) => [c.id, 1000 - i] as const));
    const round = buildRound(input(imperative, { exercise: 'three-forms', seenItemIds: seen, lastAskedAt }));
    const lastCard = cards.slice(-3).map((c) => c.id);
    expect(round.queue.slice(0, 3)).toEqual(lastCard);
  });

  it('a wrong cell of a card is asked again at the end of the round', () => {
    const round = buildRound(input(imperative, { exercise: 'three-forms' }));
    const head = round.queue[0]!;
    const after = applyRoundAnswer(round, head, false, () => 0);
    expect(after.ok && after.round.queue.at(-1)).toBe(head);
    expect(GRAMMAR_REQUEUE_AT_END.has('note')).toBe(true);
  });

  it('a round stored before the variants existed still answers', () => {
    const { variant: _variant, ...old } = buildRound(input(clock, { exercise: 'dialogue' }));
    const stored = JSON.parse(JSON.stringify(old)) as GrammarRound;
    expect(stored.variant).toBeUndefined();
    const result = applyRoundAnswer(stored, stored.queue[0]!, true, fixedRng);
    expect(result.ok).toBe(true);
  });
});

describe('API schemas of the new kinds', () => {
  const prompts = [
    { exercise: 'clock-face', itemId: 'uz-k-1130-i', h: 11, m: 30, dayPart: 'vormittags', variant: 'informal', hint: '11:30', answerLang: 'de' },
    { exercise: 'set-clock', itemId: 'uz-z-0825-i', de: 'Es ist fünf vor halb neun.', dayPart: null, variant: 'informal', answerLang: 'time' },
    {
      exercise: 'register', itemId: 'uz-r-1740-o', given: 'Es ist zwanzig vor sechs.', givenVariant: 'informal', dayPart: 'nachmittags',
      variant: 'official', hint: '17:40', answerLang: 'de',
    },
    {
      exercise: 'timetable', itemId: 'uz-t-00-0-o', doc: { kind: 'fahrplan', title: 'Köln Hbf', columns: ['Abfahrt'], rows: [['08:10']] },
      question: 'Wann?', gap: 'um ___.', variant: 'official', answerLang: 'de',
    },
    { exercise: 'dialogue', itemId: 'uz-d-000', lines: [{ who: '👩', de: 'Um sieben?' }], question: 'Wann?', variant: 'informal', answerLang: 'de' },
    {
      exercise: 'scene', itemId: 'im-s-000', addressee: 'boy', label: 'Максу', emoji: '👦', uk: 'Візьми воду!', svg: '<svg viewBox="0 0 1 1"></svg>',
      alt: 'Хлопчик', hint: 'nehmen · du', answerLang: 'de',
    },
    { exercise: 'transform', itemId: 'im-t-000', statement: 'Du nimmst das Wasser.', particle: null, ask: null, uk: null, answerLang: 'de' },
    {
      exercise: 'three-forms', itemId: 'im-f-0-1', verb: 'nehmen', uk: 'візьми', cue: 'nehmen · das Wasser', pronoun: 'ihr',
      cells: [
        { itemId: 'im-f-0-0', pronoun: 'du', done: true, answer: 'Nimm das Wasser!' },
        { itemId: 'im-f-0-1', pronoun: 'ihr', done: false, answer: null },
        { itemId: 'im-f-0-2', pronoun: 'Sie', done: false, answer: null },
      ],
      persons: true,
      answerLang: 'de',
    },
    {
      exercise: 'note', itemId: 'im-n-000-0', greeting: 'Liebe Kinder,', signature: 'Mama',
      parts: [
        { kind: 'text', text: 'Bitte ' },
        { kind: 'gap', itemId: 'im-n-000-0', infinitive: 'nehmen', state: 'current', text: null },
        { kind: 'gap', itemId: 'im-n-000-1', infinitive: null, state: 'done', text: 'auf' },
      ],
      answerLang: 'de',
    },
    { exercise: 'word-order', itemId: 'im-o-000', tiles: ['auf', 'Räumt'], uk: 'Приберіть!', answerLang: 'de' },
  ];

  it('every new prompt parses; set-clock carries no time, three-forms exactly three cells', () => {
    for (const prompt of prompts) expect(GrammarPromptSchema.safeParse(prompt).success, prompt.exercise).toBe(true);
    const threeForms = prompts.find((p) => p.exercise === 'three-forms')!;
    expect(GrammarPromptSchema.safeParse({ ...threeForms, cells: [] }).success).toBe(false);
    const setClock = GrammarPromptSchema.parse(prompts[1]);
    expect(setClock).not.toHaveProperty('h');
    expect(GrammarPromptSchema.safeParse({ ...prompts[0], h: 24 }).success).toBe(false);
  });

  it('the round state carries its variant; the topic page its variants', () => {
    const state = {
      status: 'active', topic: 'clock', exercise: 'clock-face', mode: 'continue', variant: 'official',
      progress: { total: 1, answered: 0, correct: 0, wrong: 0 }, current: prompts[0],
    };
    expect(GrammarRoundStateSchema.safeParse(state).success).toBe(true);
    expect(GrammarRoundStateSchema.safeParse({ ...state, variant: undefined }).success).toBe(false);
    const detail = {
      id: 'clock', number: 5, title: 'Години', subtitle: 'x', exercises: [], reference: null, weakExercise: 'clock-face', weak: [],
      words: { total: 3, added: 0, learned: 0 }, wordGroupLabels: { verbs: 'a', phrases: 'b', words: 'c' },
      variants: clock.variants, variant: 'informal',
    };
    expect(GrammarTopicDetailSchema.safeParse(detail).success).toBe(true);
    expect(GrammarVariantRequestSchema.safeParse({ variant: 'official' }).success).toBe(true);
    expect(GrammarVariantRequestSchema.safeParse({ variant: '' }).success).toBe(false);
  });

  it('an answer result with a retry, and one with the detail of a time', () => {
    const idle = { status: 'idle' };
    const retry = {
      itemId: 'uz-k-1130-i', verdict: 'retry', revealed: false, expected: '', why: 'Напиши словами — цифри тут не рахуються.', transliterated: false,
      otherFormHint: null, formTranslation: null, note: null, detail: null, state: idle,
    };
    expect(GrammarAnswerResultSchema.safeParse(retry).success).toBe(true);
    const detail = {
      time: { digital: '08:25', h: 8, m: 25, informal: 'fünf vor halb neun', official: 'acht Uhr fünfundzwanzig', variant: 'informal', typed: { h: 9, m: 30 } },
      row: null, decisive: 2, distractors: ['19:00'],
    };
    expect(GrammarAnswerResultSchema.safeParse({ ...retry, verdict: 'wrong', expected: '08:25', detail }).success).toBe(true);
    expect(GrammarAnswerResultSchema.safeParse({ ...retry, verdict: 'maybe' }).success).toBe(false);
  });
});
