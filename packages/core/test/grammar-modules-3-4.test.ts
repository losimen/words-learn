// Modules 3 («Відокремлювані дієслова») and 4 («Емоції та стани»): the content, the strict check of the prefix and of the
// lexicon, the pictures and their SVG safety.
import { describe, expect, it } from 'vitest';
import { buildRound } from '../src/grammar/round';
import { checkForm, gapCount, sameGrammarAnswer } from '../src/grammar/check';
import { formOf, formOfTopic, expectationOf, getGrammarItem, getGrammarTopic, GRAMMAR_TOPICS, listGrammarItems } from '../src/grammar/topics';
import { grammarOtherFormHint, GRAMMAR_COPY } from '../src/grammar/copy';
import { EMOTION_LEXICON, EMOTION_PICTURES, EMOTION_SENTENCES } from '../src/grammar/content/emotions';
import { EMOTION_WORDS } from '../src/grammar/content/emotions-words';
import { SEPARABLE_VERBS } from '../src/grammar/content/separable-verbs';
import { SEPARABLE_WORDS } from '../src/grammar/content/separable-words';
import { GrammarPromptSchema, GrammarTopicDetailSchema } from '../src/api';
import type { GrammarItem, GrammarTopic } from '../src/grammar/types';

const sep = getGrammarTopic('separable-verbs')!;
const emo = getGrammarTopic('emotions')!;
const rng = () => 0.5;

describe('module 3: separable verbs', () => {
  it('is module 3 with the four paradigm exercises and 20 verbs (stattfinden is a word card only)', () => {
    expect(sep).toMatchObject({ number: 3, title: 'Відокремлювані дієслова', paradigm: true, weakExercise: 'forms' });
    expect(sep.exercises.map((e) => e.kind)).toStrictEqual(['sentences', 'context', 'table', 'forms']);
    expect(SEPARABLE_VERBS).toHaveLength(20);
    expect(SEPARABLE_VERBS.map((v) => v.inf)).not.toContain('stattfinden');
    expect(SEPARABLE_WORDS.some((w) => w.de === 'stattfinden' && w.uk === 'відбуватися')).toBe(true);
  });

  it('has the nine verbs added in the second part of module 3, each with its own card and its forms', () => {
    const added = ['beibringen', 'festhalten', 'herkommen', 'hingehen', 'losfahren', 'nachfragen', 'weggehen', 'weitermachen', 'zusammenarbeiten'];
    for (const inf of added) {
      expect(SEPARABLE_VERBS.map((v) => v.inf), inf).toContain(inf);
      expect(sep.items.some((i) => i.verb === inf && i.exercise === 'table'), inf).toBe(true);
      expect(sep.items.some((i) => i.verb === inf && i.exercise === 'forms'), inf).toBe(true);
    }
    expect(SEPARABLE_WORDS.filter((w) => added.includes(w.de)).length).toBeGreaterThanOrEqual(added.length);
  });

  it('gives the du-form of festhalten as «hältst fest» and the er-form of losfahren as «fährt los»', () => {
    expect(formOf(sep.verbs, 'festhalten', 1)).toBe('hältst fest');
    expect(formOf(sep.verbs, 'losfahren', 2)).toBe('fährt los');
    expect(checkForm('hältst fest', { verb: 'festhalten', p: 1 }, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('faehrt los', { verb: 'losfahren', p: 2 }, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: true });
  });

  it('has, for every verb, seven two-word forms that end with the prefix', () => {
    for (const row of SEPARABLE_VERBS) {
      expect(row.forms, row.inf).toHaveLength(7);
      const prefix = row.forms[0]!.split(' ')[1]!;
      for (const form of row.forms) {
        const tokens = form.split(' ');
        expect(tokens, `${row.inf}: ${form}`).toHaveLength(2);
        expect(tokens[1], `${row.inf}: ${form}`).toBe(prefix);
      }
    }
  });

  it('gives every sentence and context two gaps, and every expected answer is the table form', () => {
    for (const item of sep.items) {
      if (item.exercise === 'sentences' || item.exercise === 'context') {
        expect(gapCount(item.de), item.id).toBe(2);
      }
      expect(item.answer, item.id).toBe(formOf(sep.verbs, item.verb, item.p));
    }
  });

  it('has unique item ids, and every explanation fits 90 characters', () => {
    const ids = sep.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const row of SEPARABLE_VERBS) expect(row.why.length, row.inf).toBeLessThanOrEqual(90);
  });

  it('accepts every spelling of a two-part answer: spaces, gaps and folding', () => {
    const expected = { verb: 'aufstehen', p: 0 };
    for (const typed of ['stehe auf', 'Stehe  auf', 'stehe ... auf', 'stehe … auf', 'stehe ___ auf']) {
      expect(checkForm(typed, expected, SEPARABLE_VERBS), typed).toStrictEqual({ verdict: 'correct', transliterated: false });
    }
    expect(checkForm('faehrst ab', { verb: 'abfahren', p: 1 }, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'correct', transliterated: true });
    expect(checkForm('faengst an', { verb: 'anrufen', p: 1, answers: ['fängst an'] }, SEPARABLE_VERBS)).toMatchObject({ verdict: 'correct' });
  });

  it('names the person of another form, the prefix mistakes, and the rest as plain wrong', () => {
    const expected = { verb: 'aufstehen', p: 0 };
    expect(checkForm('stehst auf', expected, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false, otherForm: { kind: 'person', p: [1] } });
    expect(checkForm('aufstehe', expected, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false, otherForm: { kind: 'prefix', prefix: 'auf' } });
    expect(checkForm('stehe', expected, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false, otherForm: { kind: 'prefix', prefix: 'auf' } });
    expect(checkForm('auf stehe', expected, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false });
    expect(checkForm('', expected, SEPARABLE_VERBS)).toStrictEqual({ verdict: 'wrong', transliterated: false });
  });

  it('writes the prefix hint with the form', () => {
    const labels = sep.pronounLabels;
    expect(grammarOtherFormHint({ kind: 'prefix', prefix: 'auf' }, 0, 'stehe auf', labels)).toBe('Префікс auf іде в кінець речення: stehe auf.');
  });

  it('never shows a stattfinden item', () => {
    expect(sep.items.some((i) => i.verb === 'stattfinden')).toBe(false);
    expect(listGrammarItems(sep, 'forms')).toHaveLength(140);
  });
});

describe('module 4: emotions (a lexicon topic)', () => {
  it('has no paradigm: the exercises are the sentences and the pictures, the weak forms are the sentences', () => {
    expect(emo).toMatchObject({ number: 4, title: 'Емоції та стани', paradigm: false, weakExercise: 'sentences', verbs: [] });
    expect(emo.exercises.map((e) => e.kind)).toStrictEqual(['sentences', 'pictures']);
    expect(emo.pronounLabels).toStrictEqual([]);
  });

  it('has a lexicon entry for every word of its items, and nine pictures of the nine adjectives', () => {
    const lexicon = new Set(EMOTION_LEXICON.map((l) => l.word));
    for (const item of emo.items) expect(lexicon.has(item.verb), item.id).toBe(true);
    expect(EMOTION_PICTURES.map((p) => p.word).sort()).toStrictEqual(['durstig', 'glücklich', 'hungrig', 'lustig', 'müde', 'nervös', 'traurig', 'wütend', 'zufrieden'].sort());
    expect(EMOTION_LEXICON.map((l) => l.why.length).every((n) => n <= 90)).toBe(true);
  });

  it('has one gap in every sentence, and the word of the sentence is its answer', () => {
    for (const s of EMOTION_SENTENCES) {
      expect(gapCount(s.de), s.de).toBe(1);
      expect(s.answer).toBe(s.word);
    }
    for (const item of listGrammarItems(emo, 'sentences')) {
      expect(item.p).toBe(0);
      expect(item.formKey).toBe(`${item.verb}:0`);
    }
  });

  it('shares the form key of a word between its sentences and its pictures, the weak key being the bare word', () => {
    const picture = getGrammarItem('em-p-000')!;
    const sameWord = listGrammarItems(emo, 'sentences').find((i) => i.verb === picture.verb)!;
    expect(sameWord.formKey).toBe(picture.formKey);
    expect(formOfTopic(emo, picture.verb, 0)).toBe(picture.verb);
    expect(expectationOf(picture).answers).toStrictEqual([picture.answer, ...picture.alternatives]);
  });

  it('checks the answer as the word, with folding and no person or verb hints', () => {
    const item = (verb: string) => emo.items.find((i) => i.exercise === 'pictures' && i.verb === verb)!;
    expect(checkForm('wuetend', expectationOf(item('wütend')), [])).toStrictEqual({ verdict: 'correct', transliterated: true });
    expect(checkForm('Wütend', expectationOf(item('wütend')), [])).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('lustig', expectationOf(item('nervös')), [])).toStrictEqual({ verdict: 'wrong', transliterated: false });
    expect(checkForm('Durst', expectationOf(item('durstig')), [])).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('Durst haben', expectationOf(item('durstig')), [])).toStrictEqual({ verdict: 'correct', transliterated: false });
    expect(checkForm('Hunger', expectationOf(item('durstig')), [])).toStrictEqual({ verdict: 'wrong', transliterated: false });
  });

  it('keeps the picture alternatives: durst and hunger', () => {
    expect(EMOTION_PICTURES.find((p) => p.word === 'durstig')!.alternatives).toStrictEqual(['Durst', 'Durst haben']);
    expect(EMOTION_PICTURES.find((p) => p.word === 'hungrig')!.alternatives).toStrictEqual(['Hunger', 'Hunger haben']);
  });

  it('builds the word cards with stable ids and two groups', () => {
    expect(EMOTION_WORDS.map((w) => w.id)).toStrictEqual(EMOTION_WORDS.map((_, i) => `em-w-${String(i).padStart(3, '0')}`));
    expect(new Set(EMOTION_WORDS.map((w) => w.group))).toStrictEqual(new Set(['words', 'phrases']));
  });
});

describe('SVG safety of the pictures', () => {
  const items = emo.items.filter((i): i is Extract<GrammarItem, { exercise: 'pictures' }> => i.exercise === 'pictures');
  it('every picture is one svg element with a viewBox, within 16 KB, with no script, handler, link or foreign content', () => {
    for (const item of items) {
      expect(item.svg.startsWith('<svg'), item.id).toBe(true);
      expect(item.svg, item.id).toMatch(/viewBox="[^"]+"/);
      // the UTF-8 byte count (the core package has no TextEncoder type)
      expect(unescape(encodeURIComponent(item.svg)).length, item.id).toBeLessThanOrEqual(16 * 1024);
      expect(item.svg, item.id).not.toMatch(/<script/i);
      expect(item.svg, item.id).not.toMatch(/\son\w+=/i);
      expect(item.svg, item.id).not.toMatch(/href|<foreignObject|<image|@import|url\(/i);
    }
  });

  it('the alt and the translation of a picture never contain the word', () => {
    for (const item of items) {
      expect(item.alt.toLowerCase(), item.id).not.toContain(item.answer.toLowerCase());
      expect(item.uk.toLowerCase(), item.id).not.toContain(item.answer.toLowerCase());
      expect(item.emoji.length, item.id).toBeGreaterThan(0);
    }
  });
});

describe('round of the pictures', () => {
  it('builds a continue round of the pictures, and a weak round of the weak word', () => {
    const round = buildRound({
      topic: emo, exercise: 'pictures', mode: 'continue', weakFormKeys: [], seenItemIds: new Set(), recentTableVerbs: [], rng,
    });
    expect(round.queue).toHaveLength(items(emo).length);
    const weak = buildRound({
      topic: emo, exercise: 'pictures', mode: 'weak', weakFormKeys: ['müde:0'], seenItemIds: new Set(), recentTableVerbs: [], rng,
    });
    const picture = emo.items.find((i) => i.exercise === 'pictures' && i.verb === 'müde')!;
    expect(weak.queue).toStrictEqual([picture.id]);
  });
});

function items(topic: GrammarTopic): GrammarItem[] {
  return listGrammarItems(topic, 'pictures');
}

describe('shared helpers', () => {
  it('sameGrammarAnswer folds the German letters and the gaps', () => {
    expect(sameGrammarAnswer('Stehe ... auf', 'stehe auf')).toBe(true);
    expect(sameGrammarAnswer('wütend', 'wuetend')).toBe(true);
    expect(sameGrammarAnswer('stehe', 'stehe auf')).toBe(false);
  });

  it('formOf is the verb itself for a topic without a paradigm', () => {
    expect(formOfTopic(sep, 'aufstehen', 0)).toBe('stehe auf');
    expect(GRAMMAR_COPY.formLabel('glücklich', '')).toBe('glücklich');
    expect(GRAMMAR_COPY.weakLine('glücklich', '')).toBe('Слабке: glücklich');
  });
});

describe('API schemas of modules 3 and 4', () => {
  it('take the pictures prompt, a sentence without an infinitive, and a topic without a reference table', () => {
    const picture = { exercise: 'pictures', itemId: 'em-p-000', svg: '<svg viewBox="0 0 1 1"></svg>', alt: 'a', emoji: '😬', uk: 'нервовий', answerLang: 'de' };
    expect(GrammarPromptSchema.safeParse(picture).success).toBe(true);
    expect(GrammarPromptSchema.safeParse({ ...picture, svg: 'x'.repeat(16001) }).success).toBe(false);
    const sentence = { exercise: 'sentences', itemId: 'em-s-000', de: 'Ich bin ___.', infinitive: null, uk: 'Я ...', hint: null, answerLang: 'de' };
    expect(GrammarPromptSchema.safeParse(sentence).success).toBe(true);
    const detail = {
      id: 'emotions', number: 4, title: 'Емоції та стани', subtitle: 'x', exercises: [], reference: null, weakExercise: 'sentences', weak: [],
      words: { total: 13, added: 0, learned: 0 }, wordGroupLabels: { verbs: 'Дієслова', phrases: 'Вирази', words: 'Прикметники' },
      variants: [], variant: null,
    };
    expect(GrammarTopicDetailSchema.safeParse(detail).success).toBe(true);
    expect(GrammarTopicDetailSchema.safeParse({ ...detail, weakExercise: 'table-ish' }).success).toBe(false);
  });
});
