// SPEC 4.5 - answer checking (check.ts).
// Tables T8, T8b, T9 and T10: every row of the document is one test, numbered like the row; a trailing comment is the
// row's note. Then the PROTECTED_DE and length-limit assertions of 4.5 and the cost guard of 12.1.
import { describe, expect, it } from 'vitest';
import {
  LEADING_ARTICLES_DE, MAX_ANSWER_LENGTH, MAX_SIDE_LENGTH, MAX_SYNONYMS, PROTECTED_DE, checkAnswer, osaDistance, typoAllowance,
  type AlmostReason, type CheckResult, type Verdict,
} from '../src/index';

describe('T8: osaDistance', () => {
  // #, a, b, osaDistance(a, b)
  const rows: Array<[number, string, string, number]> = [
    [1, 'abc', 'abc', 0],
    [2, 'hund', 'hunt', 1],
    [3, 'abc', 'acb', 1],
    [4, 'abc', 'ab', 1],
    [5, '', 'abc', 3],
    [6, 'kitten', 'sitting', 3],
    [7, 'ca', 'abc', 3],
    [8, 'schmetterling', 'schmetterlnig', 1],
    [9, 'schmetterling', 'shmeterling', 2],
    [10, 'schmetterling', 'schmetrlink', 3],
    [11, 'доброго', 'добрий', 3],
  ];

  it.each(rows)('#%i osaDistance(%j, %j) -> %i', (_n, a, b, expected) => {
    expect(osaDistance(a, b)).toBe(expected);
  });

  it('counts code points, not UTF-16 code units', () => {
    // Two astral letters swapped: one transposition of code points, but two substitutions of code units.
    expect(osaDistance('\u{1D41A}\u{1D41B}', '\u{1D41B}\u{1D41A}')).toBe(1);
  });
});

describe('T8b: typoAllowance', () => {
  // #, minLen, typoAllowance(minLen)
  const rows: Array<[number, number, number]> = [
    [1, 1, 0],
    [2, 4, 0],
    [3, 5, 1],
    [4, 8, 1],
    [5, 9, 2],
    [6, 30, 2],
  ];

  it.each(rows)('#%i typoAllowance(%i) -> %i', (_n, minLen, expected) => {
    expect(typoAllowance(minLen)).toBe(expected);
  });
});

// #, answer, accepted, verdict, reason, transliterated, matchedIndex, articleMismatch, umlautMissing
type CheckRow = [number, string, string[], Verdict, AlmostReason | null, boolean, number | null, boolean, boolean];

/** One test per row: the whole CheckResult must be exactly what the row says. */
function checkTable(lang: string, rows: CheckRow[]): void {
  it.each(rows)('#%i %j against %j -> %s', (_n, answer, accepted, verdict, reason, transliterated, matchedIndex, articleMismatch, umlautMissing) => {
    const expected: CheckResult = { verdict, matchedIndex, transliterated, reason, articleMismatch, umlautMissing };
    expect(checkAnswer({ answer, accepted, lang })).toStrictEqual(expected);
  });
}

describe("T9: checkAnswer with lang 'de'", () => {
  checkTable('de', [
    [1, 'der Hund', ['der Hund'], 'correct', null, false, 0, false, false], // exact
    [2, 'Der hund', ['der Hund'], 'correct', null, false, 0, false, false], // case-insensitive
    [3, '  der   Hund!! ', ['der Hund'], 'correct', null, false, 0, false, false], // whitespace + punctuation
    [4, 'd\u{0435}r Hund', ['der Hund'], 'correct', null, false, 0, false, false], // Cyrillic е typed inside "der"
    [5, 'Hund', ['der Hund'], 'almost', 'article_missing', false, 0, false, false], // article omitted: accepted but never promoted
    [6, 'die Hund', ['der Hund'], 'wrong', null, false, null, true, false], // wrong article is never forgiven
    [7, 'das Hund', ['der Hund'], 'wrong', null, false, null, true, false],
    [8, 'ein Hund', ['der Hund'], 'wrong', null, false, null, true, false], // ein vs der: both articles, different
    [9, 'der Hunt', ['der Hund'], 'wrong', null, false, null, false, false], // "hund" has 4 letters: exact match required
    [10, 'der Hund', ['Hund'], 'almost', 'article_extra', false, 0, false, false], // card has no article, answer adds one
    [11, 'den Hund', ['der Hund'], 'wrong', null, false, null, false, false], // "den" is not a leading article form; 3-letter token mismatch
    [12, 'schoen', ['schön'], 'correct', null, true, 0, false, false], // oe for ö
    [13, 'Strasse', ['Straße'], 'correct', null, true, 0, false, false], // ss for ß
    [14, 'Straße', ['Strasse'], 'correct', null, false, 0, false, false], // folding is symmetric; the card itself has no ß, so there is nothing to remind of
    [15, 'fuer', ['für'], 'correct', null, true, 0, false, false], // ue for ü
    [16, 'fur', ['für'], 'wrong', null, false, null, false, true], // bare vowel for an umlaut in a short token: wrong, with the umlaut hint
    [17, 'Maedchen', ['Mädchen'], 'correct', null, true, 0, false, false],
    [18, 'Madchen', ['Mädchen'], 'almost', 'typo', false, 0, false, true], // bare vowel in a 7-letter token = 1 edit after folding
    [19, 'schon', ['schön'], 'almost', 'typo', false, 0, false, true], // 5 letters, 1 edit after folding (schon vs schoen)
    [20, 'die Tuer', ['die Tür'], 'correct', null, true, 0, false, false],
    [21, 'Tür', ['die Tür'], 'almost', 'article_missing', false, 0, false, false],
    [22, 'Tuer', ['die Tür'], 'almost', 'article_missing', false, 0, false, false], // remainder matches by folding
    [23, 'Schmetterlnig', ['Schmetterling'], 'almost', 'typo', false, 0, false, false], // adjacent transposition = 1 edit
    [24, 'Shmeterling', ['Schmetterling'], 'almost', 'typo', false, 0, false, false], // 2 edits, min length 11 -> allowance 2
    [25, 'Schmetrlink', ['Schmetterling'], 'wrong', null, false, null, false, false], // 3 edits
    [26, 'Guten Morgan', ['Guten Morgen'], 'almost', 'typo', false, 0, false, false],
    [27, 'Morgen Guten', ['Guten Morgen'], 'wrong', null, false, null, false, false], // word order matters
    [28, 'gud', ['gut'], 'wrong', null, false, null, false, false], // short token
    [29, 'ich habe einen Hund', ['Ich habe einen Hund.'], 'correct', null, false, 0, false, false], // sentence
    [30, 'ich habe einem Hund', ['Ich habe einen Hund.'], 'wrong', null, false, null, false, false], // einem/einen: protected determiners match exactly
    [31, 'Ich habe Hund', ['Ich habe einen Hund.'], 'wrong', null, false, null, false, false], // missing word (only a LEADING article may be omitted)
    [32, 'einen Hund habe ich', ['Ich habe einen Hund.'], 'wrong', null, false, null, false, false], // word order
    [33, 'ich habe einen kleinen Hund', ['Ich habe einen kleinen Hund.'], 'correct', null, false, 0, false, false],
    [34, 'ich habe einen kleinem Hund', ['Ich habe einen kleinen Hund.'], 'almost', 'typo', false, 0, false, false], // documented limitation: a 1-letter slip in a long non-determiner token is "almost"
    [35, 'meiner Mutter', ['meine Mutter'], 'wrong', null, false, null, false, false], // meiner/meine protected
    [36, 'Haus Aufgabe', ['Hausaufgabe'], 'almost', 'spacing', false, 0, false, false], // same letters, wrong word boundary
    [37, 'E Mail', ['E-Mail'], 'correct', null, false, 0, false, false], // hyphen equals space
    [38, 'Email', ['E-Mail'], 'almost', 'spacing', false, 0, false, false],
    [39, 'Wie gehts', ["Wie geht's?"], 'correct', null, false, 0, false, false],
    [40, 'Entschuldigun', ['Entschuldigung'], 'almost', 'typo', false, 0, false, false],
    [41, 'Maedchen', ['Mädel', 'Mädchen'], 'correct', null, true, 1, false, false], // synonym card matched (index 1)
    [42, '', ['der Hund'], 'wrong', null, false, null, false, false], // empty answer
    [43, '?!', ['der Hund'], 'wrong', null, false, null, false, false], // no tokens
    [44, 'собака', ['der Hund'], 'wrong', null, false, null, false, false], // answered in the wrong language
    [45, 'Mädchen', ['Maedchen'], 'correct', null, false, 0, false, false], // card stored with a digraph, answer has the umlaut: plain correct
    [46, 'ich bin mude', ['Ich bin müde.'], 'wrong', null, false, null, false, true], // sentence, bare vowel in a 4-letter token
    [47, 'glücklich', ['unglücklich'], 'wrong', null, false, null, false, false], // a missing prefix makes another word, not a typo
    [48, 'unzufrieden', ['zufrieden'], 'wrong', null, false, null, false, false], // an added prefix likewise
    [49, 'die Hund', ['der Hund', 'Hund'], 'wrong', null, false, null, true, false], // a synonym card without an article does not excuse a wrong article
    [50, 'der Hund', ['der Hund (die Hunde)'], 'correct', null, false, 0, false, false], // the bracketed part of a card is optional
    [51, 'der Hund die Hunde', ['der Hund (die Hunde)'], 'correct', null, false, 0, false, false], // typing it is fine too
    [52, 'Hund', ['der Hund (die Hunde)'], 'almost', 'article_missing', false, 0, false, false],
    [53, 'sich erinnern', ['sich erinnern (an + Akk.)'], 'correct', null, false, 0, false, false],
    [54, '(ugs.)', ['(ugs.)'], 'correct', null, false, 0, false, false], // a side that is only a bracket keeps its text
    [55, 'freuen', ['sich freuen'], 'wrong', null, false, null, false, false], // documented limitation: "sich" is part of the answer
    [56, 'Wie geht es?', ["Wie geht's?"], 'wrong', null, false, null, false, false], // documented limitation: contractions are not expanded
    [57, 'der Hund', ['der Hund, -e'], 'wrong', null, false, null, false, false], // documented limitation: an ending after a comma is part of the text (write it in brackets)
  ]);
});

describe("T10: checkAnswer with lang 'uk'", () => {
  checkTable('uk', [
    [1, 'собака', ['собака'], 'correct', null, false, 0, false, false],
    [2, 'Собака.', ['собака'], 'correct', null, false, 0, false, false],
    [3, 'сабака', ['собака'], 'almost', 'typo', false, 0, false, false], // 6 letters, 1 edit
    [4, 'кит', ['кіт'], 'wrong', null, false, null, false, false], // 3 letters: exact (and it is a different word)
    [5, 'мясо', ["м'ясо"], 'correct', null, false, 0, false, false], // apostrophe is optional
    [6, 'м\u{2019}ясо', ["м'ясо"], 'correct', null, false, 0, false, false],
    [7, 'в\u{0069}кно', ['вікно'], 'correct', null, false, 0, false, false], // Latin i
    [8, 'привіт', ['Привіт!'], 'correct', null, false, 0, false, false],
    [9, 'превіт', ['Привіт!'], 'almost', 'typo', false, 0, false, false],
    [10, 'привт', ['Привіт!'], 'almost', 'typo', false, 0, false, false], // min length 5 -> allowance 1
    [11, 'тек', ['так'], 'wrong', null, false, null, false, false],
    [12, 'доброго ранку', ['Доброго ранку'], 'correct', null, false, 0, false, false],
    [13, 'доброго ранка', ['Доброго ранку'], 'almost', 'typo', false, 0, false, false],
    [14, 'добрий ранок', ['Доброго ранку'], 'wrong', null, false, null, false, false], // too many edits
    [15, 'я тебе кохаю', ['Я тебе кохаю!'], 'correct', null, false, 0, false, false],
    [16, 'тебе я кохаю', ['Я тебе кохаю!'], 'wrong', null, false, null, false, false], // word order
    [17, 'пес', ['собака', 'пес'], 'correct', null, false, 1, false, false], // synonym card matched (index 1)
    [18, 'собака', ['собака', 'пес'], 'correct', null, false, 0, false, false],
    [19, 'песс', ['собака', 'пес'], 'wrong', null, false, null, false, false],
    [20, 'будь який', ['будь-який'], 'correct', null, false, 0, false, false],
    [21, 'будьякий', ['будь-який'], 'almost', 'spacing', false, 0, false, false],
    [22, 'strasse', ['straße'], 'wrong', null, false, null, false, false], // German folding applies only when lang is "de"
    [23, 'Hund', ['der Hund'], 'wrong', null, false, null, false, false], // article rules apply only when lang is "de"
    [24, 'сабака', ['собака', 'сабака'], 'correct', null, false, 1, false, false], // exact match on index 1 outranks "almost" on index 0
    [25, 'правильно', ['неправильно'], 'wrong', null, false, null, false, false], // a missing prefix makes another word, not a typo
    [26, 'безпечний', ['небезпечний'], 'wrong', null, false, null, false, false],
    [27, 'робити', ['зробити'], 'wrong', null, false, null, false, false],
    [28, 'замок', ['замок (на дверях)'], 'correct', null, false, 0, false, false], // the bracketed part of a card is optional
    [29, 'замок на дверях', ['замок (на дверях)'], 'correct', null, false, 0, false, false],
    [30, 'п"ять', ["п'ять"], 'correct', null, false, 0, false, false], // " typed for the apostrophe
    [31, 'гава', ['ґава'], 'correct', null, false, 0, false, false], // ґ and г compare as one letter
    [32, 'собака', ['собака, пес'], 'wrong', null, false, null, false, false], // documented limitation: a comma list is one text (use synonym cards)
  ]);
});

describe('4.5: additional tests', () => {
  const wrong: CheckResult = { verdict: 'wrong', matchedIndex: null, transliterated: false, reason: null, articleMismatch: false, umlautMissing: false };
  const correct: CheckResult = { verdict: 'correct', matchedIndex: 0, transliterated: false, reason: null, articleMismatch: false, umlautMissing: false };

  it.each(['de', 'uk'])('an answer of 1001 x "a" against the same text is wrong, 1000 x "a" is correct (lang %s)', (lang) => {
    expect(MAX_ANSWER_LENGTH).toBe(1000);
    expect(checkAnswer({ answer: 'a'.repeat(1001), accepted: ['a'.repeat(1001)], lang })).toStrictEqual(wrong);
    expect(checkAnswer({ answer: 'a'.repeat(1000), accepted: ['a'.repeat(1000)], lang })).toStrictEqual(correct);
  });

  it('the answer limit counts code points, not UTF-16 code units', () => {
    const text = '\u{1D41A}'.repeat(MAX_ANSWER_LENGTH); // 1000 letters, 2000 code units
    expect(checkAnswer({ answer: text, accepted: [text], lang: 'de' })).toStrictEqual(correct);
  });

  it('PROTECTED_DE has 74 entries', () => {
    expect(PROTECTED_DE.size).toBe(74);
  });

  it.each('einen einem einer eines keine meinem deiner seines ihren ihrer ihnen unsere eurem dieser jedem welche'.split(' '))(
    'PROTECTED_DE contains %s',
    (form) => {
      expect(PROTECTED_DE.has(form)).toBe(true);
    },
  );

  it('PROTECTED_DE does not contain kleinen', () => {
    expect(PROTECTED_DE.has('kleinen')).toBe(false);
  });

  it('PROTECTED_DE is the eight fixed forms plus every stem + ending', () => {
    const stems = 'ein kein mein dein sein ihr unser eur dies jed welch'.split(' ');
    const endings = ['', 'e', 'en', 'em', 'er', 'es'];
    const expected = ['der', 'die', 'das', 'den', 'dem', 'des', 'euer', 'ihnen', ...stems.flatMap((stem) => endings.map((ending) => stem + ending))];

    expect([...PROTECTED_DE].sort()).toStrictEqual([...expected].sort());
  });

  it('LEADING_ARTICLES_DE is der, die, das, ein, eine', () => {
    expect([...LEADING_ARTICLES_DE].sort()).toStrictEqual(['das', 'der', 'die', 'ein', 'eine']);
  });
});

// Rules that 4.5 states in prose and that no table row exercises on its own.
describe('4.5: rules stated in prose', () => {
  it('on equal level the lowest index wins', () => {
    expect(checkAnswer({ answer: 'пес', accepted: ['собака', 'Пес', 'пес'], lang: 'uk' }).matchedIndex).toBe(1);
    expect(checkAnswer({ answer: 'сабака', accepted: ['собака', 'собака!'], lang: 'uk' })).toMatchObject({ verdict: 'almost', matchedIndex: 0 });
  });

  it('a segment in square brackets is optional like one in round brackets', () => {
    for (const answer of ['der Hund', 'der Hund die Hunde']) {
      expect(checkAnswer({ answer, accepted: ['der Hund [die Hunde]'], lang: 'de' })).toMatchObject({ verdict: 'correct', matchedIndex: 0 });
    }
  });

  it("umlautMissing is reported only when lang is 'de'", () => {
    expect(checkAnswer({ answer: 'schon', accepted: ['schön'], lang: 'de' })).toMatchObject({ verdict: 'almost', umlautMissing: true });
    expect(checkAnswer({ answer: 'schon', accepted: ['schön'], lang: 'uk' })).toMatchObject({ verdict: 'almost', reason: 'typo', umlautMissing: false });
  });

  it('umlautMissing needs the umlaut on the expected side', () => {
    // The card says "schon": an answer with an umlaut is an ordinary typo.
    const expected: CheckResult = { verdict: 'almost', matchedIndex: 0, transliterated: false, reason: 'typo', articleMismatch: false, umlautMissing: false };
    expect(checkAnswer({ answer: 'schön', accepted: ['schon'], lang: 'de' })).toStrictEqual(expected);
  });

  it('an answer and an accepted text without tokens do not match each other', () => {
    expect(checkAnswer({ answer: '?!', accepted: ['...'], lang: 'de' }).verdict).toBe('wrong');
  });

  it('the typo allowance comes from the shorter of the two tokens, in their unfolded form', () => {
    // "hund" has 4 letters: nothing is allowed, although "hunde" has 5.
    expect(checkAnswer({ answer: 'Hunde', accepted: ['Hund'], lang: 'de' }).verdict).toBe('wrong');
    // "müde" has 4 letters, although its folded form "muede" has 5.
    expect(checkAnswer({ answer: 'müda', accepted: ['müde'], lang: 'de' }).verdict).toBe('wrong');
  });

  it('a determiner form is protected against every typo, not only against another determiner', () => {
    expect(checkAnswer({ answer: 'ich sehe einan Hund', accepted: ['Ich sehe einen Hund.'], lang: 'de' }).verdict).toBe('wrong');
    // The same slip in an ordinary word of that length is a typo.
    expect(checkAnswer({ answer: 'ich sehe einen Hund im Gartan', accepted: ['Ich sehe einen Hund im Garten.'], lang: 'de' }).verdict).toBe('almost');
  });

  it('at most MAX_TOTAL_TYPOS (3) edits over all tokens of one answer', () => {
    const accepted = ['Entschuldigung Schmetterling'];
    // 1 + 2 edits.
    expect(checkAnswer({ answer: 'Entschuldigun Shmeterling', accepted, lang: 'de' })).toMatchObject({ verdict: 'almost', reason: 'typo' });
    // 2 + 2 edits: each token stays within its own allowance, their sum does not.
    expect(checkAnswer({ answer: 'Entshuldigun Shmeterling', accepted, lang: 'de' }).verdict).toBe('wrong');
  });
});

describe('cost guard: the length pre-check of matchTokens', () => {
  /** Wall-clock milliseconds of the fastest of three calls, so that one stall of a busy machine is not a failure. */
  function fastest(call: () => void): number {
    let best = Number.POSITIVE_INFINITY;
    for (let run = 0; run < 3; run++) {
      const startedAt = Date.now();
      call();
      best = Math.min(best, Date.now() - startedAt);
    }
    return best;
  }

  const answer = 'a'.repeat(MAX_ANSWER_LENGTH); // one 1000-letter token
  /** `count` different texts of one 300-letter token each, none of them a suffix of the answer or the other way round. */
  const acceptedTexts = (count: number): string[] => Array.from({ length: count }, (_, i) => 'b'.repeat(MAX_SIDE_LENGTH - 4) + String(1000 + i));

  it.each(['de', 'uk'])('one 1000-letter token against 21 accepted 300-letter tokens is wrong within 50 ms (lang %s)', (lang) => {
    const accepted = acceptedTexts(1 + MAX_SYNONYMS);
    expect(accepted).toHaveLength(21);
    expect(accepted.every((text) => text.length === 300)).toBe(true);

    expect(checkAnswer({ answer, accepted, lang }).verdict).toBe('wrong');
    expect(fastest(() => checkAnswer({ answer, accepted, lang }))).toBeLessThanOrEqual(50);
  });

  // The case above is the largest one a service can produce, and a fast machine computes even its 21 distances of
  // 1000 x 300 cells in less than 50 ms (about 35 ms where this was written). Twenty times as many accepted texts
  // take a few milliseconds with the pre-check and hundreds without it, so this case fails for certain when the
  // pre-check is lost.
  it.each(['de', 'uk'])('the same against 420 accepted tokens is still wrong within 50 ms (lang %s)', (lang) => {
    const accepted = acceptedTexts(20 * (1 + MAX_SYNONYMS));

    expect(checkAnswer({ answer, accepted, lang }).verdict).toBe('wrong');
    expect(fastest(() => checkAnswer({ answer, accepted, lang }))).toBeLessThanOrEqual(50);
  });
});

describe('verb forms: a conjugated form of the expected verb is almost, and the note names the entry to type', () => {
  // #, answer, accepted (the expected side and synonyms), lang of the expected side, dictionaryForm (the entry named)
  const rows: Array<[number, string, string[], string, string]> = [
    [1, 'мушу', ['мусити'], 'uk', 'мусити'], // 1st person of the expected verb (DE → UK): one meaning per card
    [2, 'мусять', ['мусити'], 'uk', 'мусити'],
    [3, 'можу', ['могти'], 'uk', 'могти'],
    [4, 'умію', ['вміти'], 'uk', 'вміти'], // the card of the second meaning names its own verb
    [5, 'хочеш', ['хотіти'], 'uk', 'хотіти'],
    [6, 'є', ['бути'], 'uk', 'бути'],
    [7, 'буде', ['бути'], 'uk', 'бути'],
    [8, 'muss', ['müssen'], 'de', 'müssen'], // (UK → DE)
    [9, 'musste', ['müssen'], 'de', 'müssen'], // Präteritum
    [10, 'kann', ['können'], 'de', 'können'],
    [11, 'will', ['wollen'], 'de', 'wollen'],
    [12, 'habe', ['haben'], 'de', 'haben'],
    [13, 'ist', ['sein'], 'de', 'sein'],
    [14, 'bin', ['sein'], 'de', 'sein'],
    [15, 'Muss', ['müssen'], 'de', 'müssen'], // case does not matter
    [16, 'mochte', ['mögen'], 'de', 'mögen'], // Präteritum of mögen
    [17, 'muss', ['müssen (мусити)'], 'de', 'müssen'], // a bracketed explanation is not part of the entry
    [20, 'мушу', ['мусити, бути змушеним'], 'uk', 'мусити, бути змушеним'], // a legacy comma list still names the whole entry
    [18, 'muss', ['müssen, dürfen'], 'de', 'müssen, dürfen'], // a comma list names several verbs
    [19, 'kann', ['können', 'dürfen'], 'de', 'können'], // a synonym card: the verb of the second text is not named
  ];

  it.each(rows)('#%i %j against %j (%s) -> almost, dictionaryForm %j', (_n, answer, accepted, lang, dictionaryForm) => {
    expect(checkAnswer({ answer, accepted, lang })).toStrictEqual({
      verdict: 'almost', matchedIndex: 0, transliterated: false, reason: 'verb_form', articleMismatch: false, umlautMissing: false, dictionaryForm,
    });
  });

  it('a form of a synonym text is almost against that synonym (matchedIndex 1), and names that text', () => {
    expect(checkAnswer({ answer: 'умію', accepted: ['могти', 'вміти'], lang: 'uk' })).toStrictEqual({
      verdict: 'almost', matchedIndex: 1, transliterated: false, reason: 'verb_form', articleMismatch: false, umlautMissing: false, dictionaryForm: 'вміти',
    });
  });

  it('an accepted text that is exactly the typed form is correct, not almost', () => {
    expect(checkAnswer({ answer: 'мушу', accepted: ['мусити', 'мушу'], lang: 'uk' })).toMatchObject({ verdict: 'correct', matchedIndex: 1 });
  });

  it('a comma list is typed whole, as before: the headword alone is wrong, the whole list is correct', () => {
    // The note names the whole entry for this reason, so the learner's second try is the one the card accepts.
    expect(checkAnswer({ answer: 'мусити', accepted: ['мусити, бути змушеним'], lang: 'uk' })).toMatchObject({ verdict: 'wrong' });
    expect(checkAnswer({ answer: 'мусити, бути змушеним', accepted: ['мусити, бути змушеним'], lang: 'uk' })).toMatchObject({ verdict: 'correct' });
  });

  it('the dictionary form of a single-word card is correct', () => {
    expect(checkAnswer({ answer: 'müssen', accepted: ['müssen'], lang: 'de' })).toMatchObject({ verdict: 'correct' });
    expect(checkAnswer({ answer: 'мусити', accepted: ['мусити'], lang: 'uk' })).toMatchObject({ verdict: 'correct' });
  });

  // Guards: answers that are not a form of the verb the card names, including look-alikes of the forms above.
  const guards: Array<[number, string, string[], string]> = [
    [20, 'мухи', ['мусити'], 'uk'], // a different word that looks like a form ('мушу' is not 'мухи')
    [21, 'мушка', ['мусити'], 'uk'],
    [22, 'мушу', ['муха'], 'uk'], // the expected side is not a verb of the list
    [24, 'Mus', ['müssen'], 'de'],
    [25, 'seine', ['sein'], 'de'], // a possessive, not a form of sein
    [26, 'muss', ['мусити'], 'uk'], // a German form does not answer a Ukrainian verb
    [27, 'мушу', ['müssen'], 'de'], // and a Ukrainian form does not answer a German one
    [28, 'мусити змушено', ['мусити'], 'uk'], // more than one word is not a form
    [29, 'ich muss', ['müssen'], 'de'], // limitation: a pronoun plus a form is not counted as a form
    [30, 'muss', ['ich muss'], 'de'], // the expected side is a phrase: no verb is named
    [31, 'мусив', ['мати'], 'uk'], // a form of another verb
    [32, 'мат', ['мати'], 'uk'], // a word that differs from a form by one letter
  ];

  it.each(guards)('guard #%i %j against %j (%s) -> wrong, no form', (_n, answer, accepted, lang) => {
    expect(checkAnswer({ answer, accepted, lang })).toMatchObject({ verdict: 'wrong', reason: null });
    expect(checkAnswer({ answer, accepted, lang })).not.toHaveProperty('dictionaryForm');
  });
});
