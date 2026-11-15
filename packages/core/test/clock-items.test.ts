// «Години»: the generated items (ids, counts, variants, pattern keys, traps) and the dial geometry.
import { describe, expect, it } from 'vitest';
import { CLOCK_DIALOGUES, CLOCK_SET_FRAMES, CLOCK_TIMETABLES } from '../src/grammar/content/clock';
import { buildClockItems } from '../src/grammar/clock/items';
import { kurzRangeOf } from '../src/grammar/clock/patterns';
import { clockPhrases } from '../src/grammar/clock/phrases';
import { CLOCK_FACE_TIMES, REGISTER_TIMES, SET_CLOCK_TIMES } from '../src/grammar/clock/times';
import { CLOCK_NUMERAL_PATHS, clockDescriptionUk, clockHandAngles, clockNumeralLayout, clockSvg } from '../src/grammar/clock/svg';
import { checkItem } from '../src/grammar/check-item';
import { normalizeItemAnswer } from '../src/grammar/normalize';
import { getGrammarTopic, listGrammarItems } from '../src/grammar/topics';
import type { GrammarItem } from '../src/grammar/types';

const clock = getGrammarTopic('clock')!;
const items = clock.items;
const clockItems = items as Array<Extract<GrammarItem, { h: number }>>;

describe('the clock items', () => {
  it('counts per variant and exercise follow the time tables and the content', () => {
    const count = (exercise: Parameters<typeof listGrammarItems>[1], variant: string) => listGrammarItems(clock, exercise, variant).length;
    expect(count('clock-face', 'informal')).toBe(48);
    expect(count('clock-face', 'official')).toBe(48);
    expect(count('set-clock', 'informal')).toBe(40);
    expect(count('set-clock', 'official')).toBe(48);
    expect(count('register', 'informal')).toBe(36);
    expect(count('register', 'official')).toBe(36);
    const questions = CLOCK_TIMETABLES.flatMap((d) => d.questions);
    expect(count('timetable', 'official')).toBe(questions.length);
    expect(count('timetable', 'informal')).toBe(questions.filter((q) => q.gap.informal !== null).length);
    expect(count('dialogue', 'informal')).toBe(CLOCK_DIALOGUES.filter((d) => d.variant === 'informal').length);
    expect(count('dialogue', 'official')).toBe(CLOCK_DIALOGUES.filter((d) => d.variant === 'official').length);
    expect(CLOCK_FACE_TIMES.informal).toHaveLength(48);
    expect(SET_CLOCK_TIMES.informal).toHaveLength(40);
    expect(REGISTER_TIMES).toHaveLength(36);
    // every item belongs to one variant: none is shown in both
    for (const item of items) expect(['informal', 'official']).toContain(item.variant);
  });

  it('ids are unique, positional, ≤ 32 characters', () => {
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^uz-(k-\d{4}-[io]|z-\d{4}-[io]|r-\d{4}-[io]|t-\d{2}-\d+-[io]|d-\d{3})$/);
      expect(id.length).toBeLessThanOrEqual(32);
    }
    expect(items.find((i) => i.id === 'uz-k-1130-i')).toMatchObject({ exercise: 'clock-face', h: 11, m: 30, variant: 'informal' });
  });

  it('informal items are five-minute or kurz times only; their keys are the pattern keys', () => {
    for (const item of clockItems.filter((i) => i.variant === 'informal')) {
      expect(item.m % 5 === 0 || kurzRangeOf(item.m) !== null, item.id).toBe(true);
      expect(item.verb, item.id).toMatch(/^i:[a-z-]+$/);
    }
    for (const item of clockItems.filter((i) => i.variant === 'official')) expect(item.verb, item.id).toBe(`o:h:${item.h}`);
    for (const item of items) {
      expect(item.formKey).toBe(`${item.verb}:0`);
      expect(item.p).toBe(0);
    }
  });

  it('every item takes its own answers, and no trap equals an accepted answer', () => {
    for (const item of clockItems) {
      for (const answer of [item.answer, ...item.alternatives]) {
        expect(checkItem(item, answer, clock).verdict, `${item.id} ${answer}`).toBe('correct');
      }
      const mode = item.check!;
      const accepted = new Set([item.answer, ...item.alternatives].map((a) => normalizeItemAnswer(mode, a, item.variant)));
      for (const trap of item.traps ?? []) {
        expect(accepted.has(normalizeItemAnswer(mode, trap.text, item.variant)), `${item.id}: ${trap.text}`).toBe(false);
        expect(trap.why.length).toBeGreaterThan(0);
      }
    }
  });

  it('every trap is reached by its own text (no earlier trap or answer masks it)', () => {
    for (const item of clockItems.filter((i) => i.check === 'clock-words')) {
      for (const trap of item.traps ?? []) {
        const result = checkItem(item, trap.text, clock);
        if (trap.accept === true) expect(result, `${item.id}: ${trap.text}`).toMatchObject({ verdict: 'correct', note: trap.why });
        else expect(result, `${item.id}: ${trap.text}`).toMatchObject({ verdict: 'wrong', trapWhy: trap.why });
      }
    }
  });

  it('the words items explain in at most 140 characters; the main answer is the phrase of the variant', () => {
    for (const item of clockItems.filter((i) => i.check === 'clock-words')) {
      expect([...item.why].length, item.id).toBeLessThanOrEqual(140);
      expect(item.answer).toBe(clockPhrases(item.h, item.m, item.variant)!.main);
    }
  });

  it('set-clock: the sentence carries the phrase of the variant, the answer is the time in digits', () => {
    const set = clockItems.filter((i): i is Extract<GrammarItem, { exercise: 'set-clock' }> => i.exercise === 'set-clock');
    for (const item of set) {
      expect(item.answer).toBe(`${String(item.h).padStart(2, '0')}:${String(item.m).padStart(2, '0')}`);
      expect(item.de).toContain(clockPhrases(item.h, item.m, item.variant)!.main);
      expect(item.de).not.toMatch(/\d/);
      if (item.variant === 'official') expect(item.dayPart).toBeNull();
    }
    expect(set.filter((i) => i.variant === 'informal' && i.dayPart !== null)).toHaveLength(20);
    // frame 0 for every fourth item
    expect(set.find((i) => i.id === 'uz-z-0100-i')!.de).toBe(CLOCK_SET_FRAMES[0]!.replace('___', 'eins'));
    expect(CLOCK_SET_FRAMES[0]).toBe('Es ist ___.');
  });

  it('register: the given sentence is the other register; the official target carries the part of the day', () => {
    const r = items.find((i) => i.id === 'uz-r-2040-i');
    expect(r).toBeUndefined();
    const informal = items.find((i) => i.id === 'uz-r-1740-i')!;
    expect(informal).toMatchObject({ given: 'Es ist siebzehn Uhr vierzig.', dayPart: null, answer: 'zwanzig vor sechs' });
    const official = items.find((i) => i.id === 'uz-r-1740-o')!;
    expect(official).toMatchObject({ given: 'Es ist zwanzig vor sechs.', dayPart: 'nachmittags', answer: 'siebzehn Uhr vierzig' });
  });

  it('timetable rows contain their times; dialogue decisive lines exist and traps differ from the answer', () => {
    for (const item of clockItems) {
      if (item.exercise === 'timetable') {
        const row = CLOCK_TIMETABLES[item.doc]!.rows[item.row]!;
        const time = `${String(item.h).padStart(2, '0')}:${String(item.m).padStart(2, '0')}`;
        expect(row.some((cell) => cell.split('–').includes(time)), item.id).toBe(true);
        expect(item.gap.split('___')).toHaveLength(2);
      }
      if (item.exercise === 'dialogue') {
        expect(item.lines[item.decisive], item.id).toBeDefined();
        const time = `${String(item.h).padStart(2, '0')}:${String(item.m).padStart(2, '0')}`;
        expect(item.distractors).not.toContain(time);
      }
    }
  });

  it('is deterministic: two builds are equal', () => {
    expect(buildClockItems()).toStrictEqual(buildClockItems());
  });
});

describe('the dial', () => {
  it('turns the hands clockwise from 12', () => {
    expect(clockHandAngles(3, 0)).toEqual({ hour: 90, minute: 0 });
    expect(clockHandAngles(11, 45)).toEqual({ hour: 352.5, minute: 270 });
    expect(clockHandAngles(23, 45)).toEqual({ hour: 352.5, minute: 270 });
    expect(clockHandAngles(12, 30)).toEqual({ hour: 15, minute: 180 });
  });

  it('is one safe <svg>: a viewBox, no script, no text, no link', () => {
    const svg = clockSvg(11, 45);
    expect(svg.match(/<svg/g)).toHaveLength(1);
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 200 200"/);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).not.toMatch(/<script|<text|href|<image|<foreignObject/i);
    expect(clockSvg(1, 2, { size: 512 })).toContain('width="512"');
  });

  it('has a numeral path for 1..12, laid out around the centre', () => {
    const layout = clockNumeralLayout();
    expect(layout.map((n) => n.label)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    for (const { label, x, y } of layout) {
      expect(CLOCK_NUMERAL_PATHS[label]).toMatch(/^M[-\d. ML]+$/);
      expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(70, 0);
    }
    expect(layout[11]).toEqual({ label: '12', x: 100, y: 30 });
  });

  it('describes the hands in Ukrainian for the text-only bot', () => {
    expect(clockDescriptionUk(11, 45)).toBe('Годинна стрілка: між 11 і 12, ближче до 12. Хвилинна: на 9.');
    expect(clockDescriptionUk(14, 0)).toBe('Годинна стрілка: на 2. Хвилинна: на 12.');
    expect(clockDescriptionUk(0, 30)).toBe('Годинна стрілка: посередині між 12 і 1. Хвилинна: на 6.');
    expect(clockDescriptionUk(8, 27)).toBe('Годинна стрілка: між 8 і 9, ближче до 8. Хвилинна: між 5 і 6.');
  });
});
