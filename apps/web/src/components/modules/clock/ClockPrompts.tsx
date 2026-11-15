// The prompts of «Години» that are about one time: the dial to read («Годинник»), the sentence to set on the dial
// («Постав годинник») and the time to say in the other register («Офіційно ↔ розмовно»). Nothing here moves the round
// on: the hands turn as decoration only, «Далі» / Enter stay the one way forward.
import { GRAMMAR_COPY, type GrammarAnswerResult, type GrammarPrompt } from '@words/core';
import { useState } from 'react';
import { cx } from '../../../lib/cx';
import { S } from '../../../strings';
import { HintReveal } from '../HintReveal';
import { ClockFace } from './ClockFace';
import styles from './ClockPrompts.module.css';

type Prompt<K extends GrammarPrompt['exercise']> = Extract<GrammarPrompt, { exercise: K }>;

/** The day-part badge: «🌆 вечір · abends». */
function DayPartBadge({ part }: { part: keyof typeof GRAMMAR_COPY.dayPartLabel }) {
  const tag = GRAMMAR_COPY.dayPartLabel[part];
  return (
    <span className={styles.badge}>
      <span aria-hidden="true">{tag.emoji}</span> {tag.uk} · <span lang="de">{part}</span>
    </span>
  );
}

/** «Годинник»: the dial, the part of the day, «Wie spät ist es?», the time in digits behind the hint (and after the verdict). */
export function ClockFacePrompt({ prompt, outcome, compact }: { prompt: Prompt<'clock-face'>; outcome: GrammarAnswerResult | null; compact: boolean }) {
  const [open, setOpen] = useState(false);
  const tag = GRAMMAR_COPY.dayPartLabel[prompt.dayPart];
  return (
    <div className={styles.body}>
      <div className={styles.dialWrap}>
        <DayPartBadge part={prompt.dayPart} />
        <ClockFace
          time={{ h: prompt.h, m: prompt.m }}
          label={`${S.modules.clockLabel} · ${tag.uk}`}
          className={cx(styles.dial, compact && styles.dialCompact)}
        />
      </div>
      <p className={styles.ask} lang="de">{GRAMMAR_COPY.clockAsk}</p>
      {outcome !== null ? (
        <p className={cx(styles.digital, styles.fadeIn)}>{prompt.hint}</p>
      ) : (
        <HintReveal open={open} onOpen={() => setOpen(true)}>
          <span className={styles.digitalHint}>{prompt.hint}</span>
        </HintReveal>
      )}
    </div>
  );
}

/**
 * «Постав годинник»: the sentence on top, the dial under it. While asking, the hands wait at 12 (greyed); after the
 * verdict they turn to the right time, and a wrong time stays as faint hands.
 */
export function SetClockPrompt({ prompt, outcome, compact }: { prompt: Prompt<'set-clock'>; outcome: GrammarAnswerResult | null; compact: boolean }) {
  const time = outcome?.detail?.time ?? null;
  const wrong = outcome !== null && outcome.verdict === 'wrong' && !outcome.revealed;
  return (
    <div className={styles.body}>
      <p className={cx('word', styles.phrase)} lang="de">
        {prompt.de}
      </p>
      {prompt.dayPart !== null && <DayPartBadge part={prompt.dayPart} />}
      <p className={styles.askUk}>{GRAMMAR_COPY.setClockAsk}</p>
      <ClockFace
        time={time === null ? null : { h: time.h, m: time.m }}
        ghost={wrong ? (time?.typed ?? null) : null}
        animate
        label={time === null ? S.modules.clockLabel : S.modules.clockAnswerLabel}
        className={cx(styles.dial, styles.dialSmall, compact && styles.dialCompact)}
      />
    </div>
  );
}

/** «Офіційно ↔ розмовно»: the given register and sentence | arrow | the register to answer in. */
export function RegisterPrompt({ prompt }: { prompt: Prompt<'register'> }) {
  const [open, setOpen] = useState(false);
  const name = (variant: 'informal' | 'official'): string => (variant === 'informal' ? S.modules.informal : S.modules.official);
  return (
    <div className={styles.body}>
      <div className={styles.register}>
        <div className={styles.side}>
          <p className="caps">{name(prompt.givenVariant)}</p>
          <p className={cx('word', styles.phrase)} lang="de">
            {prompt.given}
          </p>
          {prompt.dayPart !== null && <DayPartBadge part={prompt.dayPart} />}
        </div>
        <span className={styles.arrow} aria-hidden="true">
          →
        </span>
        <div className={cx(styles.side, styles.target)}>
          <p className="caps">{name(prompt.variant)}</p>
          <p className={styles.askUk}>{GRAMMAR_COPY.registerAsk(prompt.variant)}</p>
        </div>
      </div>
      <HintReveal open={open} onOpen={() => setOpen(true)}>
        <span className={styles.digitalHint}>{prompt.hint}</span>
      </HintReveal>
    </div>
  );
}
