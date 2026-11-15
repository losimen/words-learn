// The part of the day of a 24-hour time. Every part is shorter than 12 hours, so a 12-hour reading plus its part
// names exactly one 24-hour time (fromDialAndPart): that is what the day-part tag of an informal time is for.
import type { DayPart } from '../types';

/** The parts in day order, with the hour each one starts at (nachts appears twice: after midnight and late evening). */
const BOUNDS: ReadonlyArray<readonly [number, DayPart]> = [
  [0, 'nachts'], [5, 'morgens'], [10, 'vormittags'], [12, 'mittags'], [14, 'nachmittags'], [18, 'abends'], [22, 'nachts'],
];

/** [0,5) nachts · [5,10) morgens · [10,12) vormittags · [12,14) mittags · [14,18) nachmittags · [18,22) abends · [22,24) nachts. */
export function dayPartOf(h24: number): DayPart {
  let part: DayPart = 'nachts';
  for (const [start, name] of BOUNDS) if (h24 >= start) part = name;
  return part;
}

/** The 24-hour hour of a dial hour (1..12) in a part of the day; null when the part has no such hour. */
export function fromDialAndPart(dialHour: number, part: DayPart): number | null {
  const candidates = [dialHour % 12, (dialHour % 12) + 12].filter((h) => dayPartOf(h) === part);
  return candidates.length === 1 ? candidates[0]! : null;
}
