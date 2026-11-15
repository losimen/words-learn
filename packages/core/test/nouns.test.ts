// The plural rule (nouns.ts) and its effect on the check: «der Hund, die Hunde» is one card, both forms are typed.
import { describe, expect, it } from 'vitest';
import { canOverrule, checkAnswer, missingPlural, singularOf, validateForeignSide, verdictCopy, PLURAL_COPY } from '../src/index';

describe('missingPlural', () => {
  it.each(['der Hund', 'die Haltestelle', ' das  Kino ', 'die E-Mail'])('%s is a bare noun', (text) => expect(missingPlural(text)).toBe(true));
  it.each(['der Hund, die Hunde', 'die Musik (Sg.)', 'die Eltern (Pl.)', 'der Hund (die Hunde)', 'laufen', 'auf jeden Fall', 'Ich habe Hunger.', 'der rote Hund', 'Hund'])(
    '%s passes',
    (text) => expect(missingPlural(text)).toBe(false),
  );
  it('validateForeignSide refuses a bare noun', () => {
    expect(validateForeignSide('der Hund')).toEqual({ ok: false, error: 'plural_missing' });
    expect(validateForeignSide('der Hund, die Hunde')).toEqual({ ok: true, text: 'der Hund, die Hunde' });
  });
});

describe('singularOf', () => {
  it('names the singular of «singular, plural»', () => {
    expect(singularOf('der Hund, die Hunde')).toBe('der Hund');
    expect(singularOf('das Fenster,die Fenster')).toBe('das Fenster');
    expect(singularOf('die Musik (Sg.)')).toBeNull();
    expect(singularOf('gut, schön')).toBeNull();
  });
});

describe('checking a noun with its plural', () => {
  const accepted = ['der Hund, die Hunde'];
  const check = (answer: string) => checkAnswer({ answer, accepted, lang: 'de' });

  it('both forms are right, with or without the comma', () => {
    expect(check('der Hund, die Hunde').verdict).toBe('correct');
    expect(check('der Hund die Hunde').verdict).toBe('correct');
  });

  it('the singular alone is almost: the plural is missing, and it cannot be overruled', () => {
    const result = check('der Hund');
    expect(result).toMatchObject({ verdict: 'almost', reason: 'plural_missing' });
    const o = { ...result, revealed: false, answer: 'der Hund' };
    expect(verdictCopy(o).note).toBe(PLURAL_COPY.note);
    expect(canOverrule(o)).toBe(false);
  });

  it('another article is wrong, as before', () => {
    expect(check('das Hund, die Hunde')).toMatchObject({ verdict: 'wrong', articleMismatch: true });
    expect(check('die Katze').verdict).toBe('wrong');
  });
});
