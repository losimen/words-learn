// The dial of «Години»: hand angles, the numerals as stroked paths (no fonts: the same drawing in the browser and in
// the bot's PNG renderer), the standalone SVG of a time (the bot), and the text description of the hands (the bot's
// fallback when no image can be rendered). The web draws its own React SVG from the same geometry.

/** The angles of the hands in degrees, clockwise from 12. */
export function clockHandAngles(h: number, m: number): { hour: number; minute: number } {
  return { hour: ((h % 12) + m / 60) * 30, minute: m * 6 };
}

type Point = readonly [number, number];

/** Digits 0–9 as polylines in a 6×10 box (top left 0,0): a simple seven-segment-like hand. */
const DIGITS: Readonly<Record<string, readonly (readonly Point[])[]>> = {
  '0': [[[0, 0], [6, 0], [6, 10], [0, 10], [0, 0]]],
  '1': [[[1.5, 1.5], [3.5, 0], [3.5, 10]]],
  '2': [[[0, 0], [6, 0], [6, 5], [0, 5], [0, 10], [6, 10]]],
  '3': [[[0, 0], [6, 0], [6, 10], [0, 10]], [[0.5, 5], [6, 5]]],
  '4': [[[0, 0], [0, 6], [6, 6]], [[5, 0], [5, 10]]],
  '5': [[[6, 0], [0, 0], [0, 5], [6, 5], [6, 10], [0, 10]]],
  '6': [[[6, 0], [0, 0], [0, 10], [6, 10], [6, 5], [0, 5]]],
  '7': [[[0, 0], [6, 0], [2, 10]]],
  '8': [[[0, 0], [6, 0], [6, 10], [0, 10], [0, 0]], [[0, 5], [6, 5]]],
  '9': [[[6, 5], [0, 5], [0, 0], [6, 0], [6, 10], [0, 10]]],
};

/** Width of a digit and the gap between two digits, in the digit's units. */
const DIGIT_W = 6;
const DIGIT_GAP = 3;
const DIGIT_H = 10;

const num = (x: number): string => String(Math.round(x * 100) / 100);

/** The path of a numeral, centred on 0,0, in digit units (scale it with a transform). */
function numeralPath(label: string): string {
  const chars = [...label];
  const width = chars.length * DIGIT_W + (chars.length - 1) * DIGIT_GAP;
  return chars
    .flatMap((char, i) => {
      const dx = i * (DIGIT_W + DIGIT_GAP) - width / 2;
      return (DIGITS[char] ?? []).map(
        (line) => line.map(([x, y], j) => `${j === 0 ? 'M' : 'L'}${num(x + dx)} ${num(y - DIGIT_H / 2)}`).join(''),
      );
    })
    .join('');
}

/** The numerals 1..12 as stroked paths, each centred on 0,0 in digit units (6×10 per digit). */
export const CLOCK_NUMERAL_PATHS: Readonly<Record<string, string>> = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => String(i + 1)).map((label) => [label, numeralPath(label)]),
);

/** The scale of a numeral path on the 200×200 dial (a numeral is 14 units high). */
export const CLOCK_NUMERAL_SCALE = 1.4;
/** The radius the numerals sit on, in the 200×200 viewBox. */
const NUMERAL_RADIUS = 70;

/** Where each numeral goes on the 200×200 dial: its label and centre. */
export function clockNumeralLayout(): Array<{ label: string; x: number; y: number }> {
  return Array.from({ length: 12 }, (_, i) => {
    const n = i + 1;
    const angle = (n * 30 * Math.PI) / 180;
    return { label: String(n), x: Math.round((100 + NUMERAL_RADIUS * Math.sin(angle)) * 100) / 100, y: Math.round((100 - NUMERAL_RADIUS * Math.cos(angle)) * 100) / 100 };
  });
}

const FACE = '#fffdf8';
const INK = '#1f2430';

/**
 * A standalone SVG of the dial at h:mm (viewBox 0 0 200 200): white face, minute ticks, numerals as stroked paths,
 * a short thick hour hand, a long thin minute hand, a centre dot. No text, no scripts, no external references.
 */
export function clockSvg(h: number, m: number, opts: { size?: number } = {}): string {
  const size = opts.size ?? 200;
  const { hour, minute } = clockHandAngles(h, m);
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const major = i % 5 === 0;
    const a = (i * 6 * Math.PI) / 180;
    const r1 = major ? 82 : 86;
    const r2 = 91;
    const p = (r: number): string => `${num(100 + r * Math.sin(a))} ${num(100 - r * Math.cos(a))}`;
    return `<path d="M${p(r1)}L${p(r2)}" stroke-width="${major ? 2.6 : 1.2}"/>`;
  }).join('');
  const numerals = clockNumeralLayout()
    .map(({ label, x, y }) => `<path d="${CLOCK_NUMERAL_PATHS[label]}" transform="translate(${x} ${y}) scale(${CLOCK_NUMERAL_SCALE})" stroke-width="1.5"/>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}">` +
    `<circle cx="100" cy="100" r="96" fill="${FACE}" stroke="${INK}" stroke-width="4"/>` +
    `<g stroke="${INK}" stroke-linecap="round" stroke-linejoin="round" fill="none">${ticks}${numerals}</g>` +
    `<g stroke="${INK}" stroke-linecap="round">` +
    `<path d="M100 100L100 54" stroke-width="7" transform="rotate(${num(hour)} 100 100)"/>` +
    `<path d="M100 100L100 26" stroke-width="3.5" transform="rotate(${num(minute)} 100 100)"/>` +
    `</g>` +
    `<circle cx="100" cy="100" r="5.5" fill="${INK}"/>` +
    `</svg>`
  );
}

/**
 * The hands in words, for the bot when no image can be sent: «Годинна стрілка: між 11 і 12, ближче до 12. Хвилинна: на 9.»
 * The minute hand is named by the 5-minute mark it points at (or the two it is between).
 */
export function clockDescriptionUk(h: number, m: number): string {
  const dial = h % 12 || 12;
  const next = (dial % 12) + 1;
  const hourText =
    m === 0 ? `на ${dial}` : m === 30 ? `посередині між ${dial} і ${next}` : `між ${dial} і ${next}, ближче до ${m < 30 ? dial : next}`;
  const mark = (x: number): number => x % 12 || 12;
  const minuteText = m % 5 === 0 ? `на ${mark(m / 5)}` : `між ${mark(Math.floor(m / 5))} і ${mark(Math.floor(m / 5) + 1)}`;
  return `Годинна стрілка: ${hourText}. Хвилинна: ${minuteText}.`;
}
