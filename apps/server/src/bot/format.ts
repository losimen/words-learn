import { dayKey } from '@words/core';

/** Escapes text for Telegram HTML parse mode. Every piece of user-provided text must pass through this. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** At most `max` code points; longer text is cut to `max - 1` code points plus an ellipsis (U+2026). */
export function truncate(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join('')}…`;
}

const BARS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'] as const;

/** One block character per value: 0 -> the lowest bar, the maximum -> the full bar. */
export function sparkline(values: readonly number[]): string {
  const max = Math.max(0, ...values);
  return values.map((v) => (max === 0 || v <= 0 ? BARS[0] : BARS[Math.max(1, Math.ceil((v / max) * 7))]!)).join('');
}

/** 'DD.MM.YYYY' of the instant in the given time zone. */
export function formatDate(ms: number, timeZone: string): string {
  const [y, m, d] = dayKey(ms, timeZone).split('-');
  return `${d}.${m}.${y}`;
}
