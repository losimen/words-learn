// Modules 7 («Прийменники») and 8 («Порівняння»): topics without a paradigm built on the generic kinds (sentences,
// context, transform, three-forms), their content rules and the checker on their items.
import { describe, expect, it } from 'vitest';
import { COMPARISON_ADJECTIVES } from '../src/grammar/content/comparison';
import { FIX_ASK } from '../src/grammar/drills';
import { checkItem } from '../src/grammar/check-item';
import { getGrammarItem, getGrammarTopic, listGrammarItems } from '../src/grammar/topics';

const prepositions = getGrammarTopic('prepositions')!;
const comparison = getGrammarTopic('comparison')!;
const check = (id: string, typed: string) => {
  const item = getGrammarItem(id)!;
  return checkItem(item, typed, getGrammarTopic(id.startsWith('pr-') ? 'prepositions' : 'comparison')!);
};

describe('the registry', () => {
  it('module 7: three exercises named by the topic, no paradigm', () => {
    expect(prepositions).toMatchObject({ number: 7, title: 'Прийменники', paradigm: false, reference: false, weakExercise: 'sentences' });
    expect(prepositions.exercises.map((e) => [e.kind, e.title, e.emoji])).toEqual([
      ['sentences', 'Артикль', '🔤'], ['context', 'Прийменник', '🧭'], ['transform', 'Виправ помилку', '🛠'],
    ]);
  });

  it('module 8: the card of two forms first, the weak forms are its cells', () => {
    expect(comparison).toMatchObject({ number: 8, title: 'Порівняння', paradigm: false, reference: false, weakExercise: 'three-forms' });
    expect(comparison.pronounLabels).toEqual(['Komparativ', 'Superlativ']);
    expect(comparison.exercises.map((e) => e.kind)).toEqual(['three-forms', 'sentences', 'context', 'transform']);
    expect(listGrammarItems(comparison, 'three-forms')).toHaveLength(COMPARISON_ADJECTIVES.length * 2);
    expect(comparison.describeForm('alt', 1)).toEqual({ pronoun: '', label: 'alt · Superlativ', form: 'am ältesten' });
    expect(prepositions.describeForm('mit', 0)).toEqual({ pronoun: '', label: 'mit + Dativ', form: 'mit' });
  });
});

describe('content', () => {
  const items = [...prepositions.items, ...comparison.items];

  it('every «Чому» line fits 90 characters; every gap is single', () => {
    for (const item of items) {
      expect([...item.why].length, item.id).toBeLessThanOrEqual(90);
      if (item.exercise === 'sentences' || item.exercise === 'context') expect(item.de.split('___')).toHaveLength(2);
    }
  });

  it('no trap is an accepted answer', () => {
    for (const item of items) {
      const accepted = [item.answer, ...item.alternatives].map((a) => a.toLowerCase());
      for (const trap of item.traps ?? []) expect(accepted, `${item.id} ${trap.text}`).not.toContain(trap.text.toLowerCase());
    }
  });

  it('«Виправ помилку» carries its own task line and the translation', () => {
    for (const item of [...listGrammarItems(prepositions, 'transform'), ...listGrammarItems(comparison, 'transform')]) {
      expect(item).toMatchObject({ ask: FIX_ASK });
      if (item.exercise === 'transform') expect(item.uk).toBeTruthy();
    }
  });
});

describe('the checker on the new items', () => {
  it('a card cell: the form is right, ae for ä is right after folding, a trap explains', () => {
    const alt = `cp-f-${COMPARISON_ADJECTIVES.findIndex((a) => a.adj === 'alt')}`;
    expect(check(`${alt}-0`, 'älter').verdict).toBe('correct');
    expect(check(`${alt}-0`, 'aelter')).toMatchObject({ verdict: 'correct', transliterated: true });
    expect(check(`${alt}-1`, 'Am ältesten').verdict).toBe('correct');
    expect(check(`${alt}-0`, 'alter')).toMatchObject({ verdict: 'wrong' });
    expect(check(`${alt}-0`, 'alter').trapWhy).toBeTruthy();
  });

  it('a whole corrected sentence: punctuation and case do not count', () => {
    const fix = listGrammarItems(prepositions, 'transform')[0]!;
    expect(check(fix.id, fix.answer.toLowerCase().replace(/[.!?]$/u, '')).verdict).toBe('correct');
    expect(check(fix.id, fix.exercise === 'transform' ? fix.statement : '').verdict).toBe('wrong');
  });
});
