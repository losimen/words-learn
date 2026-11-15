// The dial of «Години» as inline React SVG (viewBox 0 0 200 200), from the same geometry as the bot's PNG
// (clockHandAngles, the numerals as stroked paths): theme colours through CSS, the hands rotate with a transition.
// Its accessible name is Ukrainian and never says the time (the time is the answer).
import { CLOCK_NUMERAL_PATHS, CLOCK_NUMERAL_SCALE, clockHandAngles, clockNumeralLayout } from '@words/core';
import type { CSSProperties } from 'react';
import { cx } from '../../../lib/cx';
import styles from './ClockFace.module.css';

const NUMERALS = clockNumeralLayout();
const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i * 6 * Math.PI) / 180;
  const major = i % 5 === 0;
  const r1 = major ? 82 : 86;
  const at = (r: number) => ({ x: 100 + r * Math.sin(a), y: 100 - r * Math.cos(a) });
  return { major, from: at(r1), to: at(91) };
});

export interface ClockTime {
  h: number;
  m: number;
}

export interface ClockFaceProps {
  /** the time the hands show; null = the hands at 12:00, greyed (the time is still to be set) */
  time: ClockTime | null;
  /** a second, faint pair of hands: the learner's wrong time */
  ghost?: ClockTime | null;
  /** the hands turn to a new time instead of jumping (decoration only: it never moves the round on) */
  animate?: boolean;
  /** the accessible name, Ukrainian, without the time */
  label: string;
  className?: string;
}

/** A pair of hands at a time: a short thick hour hand and a long thin minute hand. */
function Hands({ time, animate, className }: { time: ClockTime; animate: boolean; className?: string }) {
  const { hour, minute } = clockHandAngles(time.h, time.m);
  const turn = (deg: number): CSSProperties => ({ transform: `rotate(${deg}deg)`, transformOrigin: '100px 100px' });
  return (
    <g className={cx(styles.hands, animate && styles.animate, className)}>
      <g style={turn(hour)}>
        <line x1="100" y1="100" x2="100" y2="54" className={styles.hour} />
      </g>
      <g style={turn(minute)}>
        <line x1="100" y1="100" x2="100" y2="26" className={styles.minute} />
      </g>
    </g>
  );
}

export function ClockFace({ time, ghost = null, animate = false, label, className }: ClockFaceProps) {
  return (
    <svg className={cx(styles.clock, className)} viewBox="0 0 200 200" role="img" aria-label={label}>
      <circle cx="100" cy="100" r="96" className={styles.face} />
      <g className={styles.ink}>
        {TICKS.map((tick, i) => (
          <line key={i} x1={tick.from.x} y1={tick.from.y} x2={tick.to.x} y2={tick.to.y} strokeWidth={tick.major ? 2.6 : 1.2} />
        ))}
        {NUMERALS.map(({ label: numeral, x, y }) => (
          <path key={numeral} d={CLOCK_NUMERAL_PATHS[numeral]} transform={`translate(${x} ${y}) scale(${CLOCK_NUMERAL_SCALE})`} strokeWidth={1.5} />
        ))}
      </g>
      {ghost !== null && <Hands time={ghost} animate={false} className={styles.ghost} />}
      <Hands time={time ?? { h: 0, m: 0 }} animate={animate} className={time === null ? styles.unset : undefined} />
      <circle cx="100" cy="100" r="5.5" className={styles.pin} />
    </svg>
  );
}
