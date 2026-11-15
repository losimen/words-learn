// The items of «Години», built from the fixed times (times.ts) and the hand-written content (content/clock.ts).
// Ids (all [a-z0-9-], ≤ 32): clock-face 'uz-k-HHMM-i|o', set-clock 'uz-z-HHMM-i|o', register 'uz-r-HHMM-i|o',
// timetable 'uz-t-DD-Q-i|o' (document, question), dialogue 'uz-d-NNN'. Every item knows its accepted answers and its
// traps (checkItem compares, nothing is computed at answer time except the dynamic why of «Постав годинник»).
import { CLOCK_DIALOGUES, CLOCK_SET_FRAMES, CLOCK_TIMETABLES } from '../content/clock';
import type {
  ClockFaceItem, ClockVariant, DayPart, DialogueItem, GrammarItem, RegisterItem, SetClockItem, TimetableItem,
} from '../types';
import { dayPartOf } from './daypart';
import { clockPatternKey, clockWhy, kurzRangeOf } from './patterns';
import { clockPhrases, clockSentence, digitalOf } from './phrases';
import { CLOCK_FACE_TIMES, REGISTER_TIMES, SET_CLOCK_TIMES, parseHHMM } from './times';
import { clockTraps } from './traps';

const VARIANTS: readonly ClockVariant[] = ['informal', 'official'];
const SUFFIX: Readonly<Record<ClockVariant, string>> = { informal: 'i', official: 'o' };

/** 'HH:MM' → {h, m}; throws on anything else (content errors fail at module load). */
function timeOf(time: string, where: string): { h: number; m: number } {
  const parsed = parseHHMM(time);
  if (parsed === null) throw new Error(`${where}: '${time}' is not a valid HH:MM time`);
  return parsed;
}

/** The fields every clock item shares: the pattern key as `verb`, answers and traps of the time in the variant. */
function base(h: number, m: number, variant: ClockVariant, where: string) {
  const phrases = clockPhrases(h, m, variant);
  const key = clockPatternKey(h, m, variant);
  if (phrases === null || key === null) throw new Error(`${where}: ${digitalOf(h, m)} has no ${variant} phrase`);
  return {
    verb: key,
    p: 0,
    formKey: `${key}:0`,
    answer: phrases.main,
    alternatives: phrases.accepted,
    variant,
    h,
    m,
    check: 'clock-words' as const,
    traps: clockTraps(h, m, variant),
    why: clockWhy(h, m, variant),
  };
}

const hhmm = (time: string): string => time.replace(':', '');
const truncate = (text: string, max: number): string => ([...text].length <= max ? text : `${[...text].slice(0, max - 1).join('')}…`);

/** The answers of «Постав годинник»: one 24-hour time, both 12-hour readings without a tag, every minute of a kurz range. */
function setClockAnswers(h: number, m: number, variant: ClockVariant, tagged: boolean): string[] {
  const minutes = variant === 'informal' && kurzRangeOf(m) !== null
    ? Array.from({ length: kurzRangeOf(m)!.to - kurzRangeOf(m)!.from + 1 }, (_, i) => kurzRangeOf(m)!.from + i)
    : [m];
  const hours = variant === 'official' || tagged ? [h] : [h, (h + 12) % 24];
  const own = digitalOf(h, m);
  const all = hours.flatMap((hh) => minutes.map((mm) => digitalOf(hh, mm)));
  return [own, ...all.filter((t) => t !== own)];
}

export function buildClockItems(): GrammarItem[] {
  const items: GrammarItem[] = [];

  for (const variant of VARIANTS) {
    for (const time of CLOCK_FACE_TIMES[variant]) {
      const { h, m } = timeOf(time, 'clock-face');
      const item: ClockFaceItem = {
        id: `uz-k-${hhmm(time)}-${SUFFIX[variant]}`, exercise: 'clock-face', ...base(h, m, variant, 'clock-face'), dayPart: dayPartOf(h),
      };
      items.push(item);
    }
  }

  for (const variant of VARIANTS) {
    SET_CLOCK_TIMES[variant].forEach((time, i) => {
      const { h, m } = timeOf(time, 'set-clock');
      const phrases = base(h, m, variant, 'set-clock');
      // informal: a tag on every other item (then one reading is right); official is unambiguous, no tag
      const dayPart: DayPart | null = variant === 'informal' && i % 2 === 0 ? dayPartOf(h) : null;
      const frames = CLOCK_SET_FRAMES;
      const frame = i % 4 === 0 || frames.length < 2 ? frames[0]! : frames[1 + (i % (frames.length - 1))]!;
      const answers = setClockAnswers(h, m, variant, dayPart !== null);
      const item: SetClockItem = {
        ...phrases,
        id: `uz-z-${hhmm(time)}-${SUFFIX[variant]}`,
        exercise: 'set-clock',
        de: frame.replace('___', phrases.answer),
        dayPart,
        answer: answers[0]!,
        alternatives: answers.slice(1),
        check: 'clock-digits',
        traps: [],
      };
      items.push(item);
    });
  }

  for (const variant of VARIANTS) {
    for (const time of REGISTER_TIMES) {
      const { h, m } = timeOf(time, 'register');
      const other: ClockVariant = variant === 'informal' ? 'official' : 'informal';
      const given = clockPhrases(h, m, other);
      if (given === null) throw new Error(`register: ${time} has no ${other} phrase`);
      const item: RegisterItem = {
        id: `uz-r-${hhmm(time)}-${SUFFIX[variant]}`,
        exercise: 'register',
        ...base(h, m, variant, 'register'),
        given: clockSentence(given.main),
        // the informal sentence is ambiguous without its part of the day
        dayPart: variant === 'official' ? dayPartOf(h) : null,
      };
      items.push(item);
    }
  }

  CLOCK_TIMETABLES.forEach((doc, d) => {
    doc.questions.forEach((q, qi) => {
      const where = `timetable ${d} question ${qi}`;
      const { h, m } = timeOf(q.time, where);
      const row = doc.rows[q.row];
      if (row === undefined) throw new Error(`${where}: row ${q.row} does not exist`);
      if (!row.some((cell) => cell.split('–').includes(q.time))) throw new Error(`${where}: row ${q.row} has no ${q.time}`);
      if (q.gap.informal !== null && clockPhrases(h, m, 'informal') === null) throw new Error(`${where}: ${q.time} has no informal phrase`);
      for (const variant of VARIANTS) {
        const gap = q.gap[variant];
        if (gap === null || clockPhrases(h, m, variant) === null) continue;
        const fields = base(h, m, variant, where);
        const item: TimetableItem = {
          ...fields,
          id: `uz-t-${String(d).padStart(2, '0')}-${qi}-${SUFFIX[variant]}`,
          exercise: 'timetable',
          doc: d,
          row: q.row,
          question: q.ask,
          gap,
          why: `${truncate(q.why, 90)} · ${fields.why}`,
        };
        items.push(item);
      }
    });
  });

  CLOCK_DIALOGUES.forEach((dialogue, i) => {
    const where = `dialogue ${i}`;
    const { h, m } = timeOf(dialogue.time, where);
    if (dialogue.decisive < 0 || dialogue.decisive >= dialogue.lines.length) throw new Error(`${where}: decisive line out of range`);
    for (const t of dialogue.distractors) {
      timeOf(t, where);
      if (t === dialogue.time) throw new Error(`${where}: a distractor equals the answer ${t}`);
    }
    const fields = base(h, m, dialogue.variant, where);
    const item: DialogueItem = {
      ...fields,
      id: `uz-d-${String(i).padStart(3, '0')}`,
      exercise: 'dialogue',
      dialogue: i,
      lines: dialogue.lines,
      question: dialogue.question,
      decisive: dialogue.decisive,
      distractors: dialogue.distractors,
      why: `${truncate(dialogue.why, 90)} · ${fields.why}`,
    };
    items.push(item);
  });

  return items;
}
