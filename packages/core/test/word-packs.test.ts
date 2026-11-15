// The word packs are checked content: every noun has its article and every word is a clean card of one meaning.
import { describe, expect, it } from 'vitest';
import { WORD_PACKS, applyReview, canOverrule, checkAnswer, cleanText, compareKey, missingPlural, parseCardLine, singularOf } from '../src/index';

const WORDS = WORD_PACKS.flatMap((pack) => pack.words);
const NOW = 1_700_000_000_000;

describe('word packs', () => {
  it('pack ids are unique', () => {
    expect(new Set(WORD_PACKS.map((p) => p.id)).size).toBe(WORD_PACKS.length);
  });

  it.each(WORDS.map((w) => [w.de, w.uk] as const))('%s --- %s is a clean card with the article first', (de, uk) => {
    expect(de).toMatch(/^(der|die|das) \p{Lu}/u);
    expect(cleanText(de)).toBe(de);
    expect(cleanText(uk)).toBe(uk);
    expect(uk).not.toMatch(/[,;/]/u); // one meaning per card: a list would have to be typed whole
    expect(parseCardLine(`${de} --- ${uk}`)).toMatchObject({ ok: true, draft: { foreign: de, native: uk, swapped: false } });
  });

  it('no word comes twice', () => {
    const keys = WORDS.map((w) => `${compareKey(w.de)}|${compareKey(w.uk)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(WORDS.map((w) => w.de))('%s: the article and the plural are what the answer is checked for', (de) => {
    expect(missingPlural(de)).toBe(false);
    const singular = singularOf(de) ?? de.replace(/\s*\([^)]*\)$/u, '');
    const [article, noun] = singular.split(' ') as [string, string];
    const other = article === 'der' ? 'das' : 'der';
    const rest = de.slice(singular.length);
    expect(checkAnswer({ answer: de, accepted: [de], lang: 'de' }).verdict).toBe('correct');
    expect(checkAnswer({ answer: `${other} ${noun}${rest}`, accepted: [de], lang: 'de' })).toMatchObject({ verdict: 'wrong', articleMismatch: true });
    if (singularOf(de) !== null) {
      expect(checkAnswer({ answer: singular, accepted: [de], lang: 'de' })).toMatchObject({ verdict: 'almost', reason: 'plural_missing' });
    } else {
      expect(checkAnswer({ answer: noun, accepted: [de], lang: 'de' })).toMatchObject({ verdict: 'almost', reason: 'article_missing' });
    }
  });
});

describe('a missing article in the schedule', () => {
  const state = (box: number, dueAt: number) => ({ box, dueAt, seenCount: 3, correctCount: 3, almostCount: 0, wrongCount: 0, lastSeenAt: NOW - 1 });

  it('a new card stays on level 0 and is due at once', () => {
    expect(applyReview(null, 'almost', NOW, true)).toMatchObject({ box: 0, dueAt: NOW, almostCount: 1 });
  });

  it.each([
    ['due', 3, NOW - 1, 2],
    ['free practice', 3, NOW + 1, 2],
    ['level 0', 0, NOW - 1, 0],
  ])('%s: one level down and due at once', (_name, box, dueAt, after) => {
    expect(applyReview(state(box, dueAt), 'almost', NOW, true)).toMatchObject({ box: after, dueAt: NOW });
  });

  it('typing the article after it wins the level back and no more, even in free practice', () => {
    const missed = applyReview(state(3, NOW + 1), 'almost', NOW, true);
    expect(applyReview(missed, 'correct', NOW).box).toBe(3);
  });

  it('a verdict of another kind is not touched by the flag', () => {
    expect(applyReview(state(3, NOW - 1), 'correct', NOW, true).box).toBe(4);
    expect(applyReview(state(3, NOW - 1), 'wrong', NOW, true).box).toBe(0);
  });
});

describe('canOverrule', () => {
  const answer = { answer: 'text', verdict: 'wrong', reason: null, articleMismatch: false } as const;

  it('a typed answer that was not right can be overruled', () => {
    expect(canOverrule(answer)).toBe(true);
    expect(canOverrule({ ...answer, verdict: 'almost', reason: 'typo' })).toBe(true);
  });

  it('a right answer and a revealed one cannot', () => {
    expect(canOverrule({ ...answer, verdict: 'correct' })).toBe(false);
    expect(canOverrule({ ...answer, answer: null })).toBe(false);
  });

  it('a missing or a different article cannot: the word would be accepted without its gender from then on', () => {
    expect(canOverrule({ ...answer, verdict: 'almost', reason: 'article_missing' })).toBe(false);
    expect(canOverrule({ ...answer, articleMismatch: true })).toBe(false);
  });
});
