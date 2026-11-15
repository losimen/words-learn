// The prompt of a grammar item, on the index card of the training: a sentence with its gap, a Ukrainian line to
// translate from, a pronoun with its verb, a picture to name, a drawing of a place or a card of contrasting lines.
// Shows one thing, large; the rest is quiet.
import { useState } from 'react';
import { GRAMMAR_COPY, type GrammarAnswerResult, type GrammarPrompt, gapCount } from '@words/core';
import { keepFocusHandlers } from '../Button';
import { cx } from '../../lib/cx';
import { svgDataUrl } from '../../lib/svg';
import { S } from '../../strings';
import { ClockFacePrompt, RegisterPrompt, SetClockPrompt } from './clock/ClockPrompts';
import { DialoguePrompt } from './clock/DialoguePrompt';
import { TimetablePrompt } from './clock/TimetablePrompt';
import { HintReveal } from './HintReveal';
import { NotePrompt, ScenePrompt, ThreeFormsPrompt, TransformPrompt, WordOrderPrompt } from './imperative/ImperativePrompts';
import { ContrastPrompt, PlacePrompt } from './two-way/TwoWayPrompts';
import styles from './GrammarPromptCard.module.css';

export interface GrammarPromptCardProps {
  prompt: Exclude<GrammarPrompt, { exercise: 'table' }>;
  /** the caps label of the exercise, from the topic's API */
  caption: string;
  /** keyboard layout: tighter card */
  compact: boolean;
  /** the answer was right: the rule of the card pulses once */
  celebrate: boolean;
  /** the verdict of the item on screen (the dial shows the right time, the decisive line lights up); null while asking */
  outcome?: GrammarAnswerResult | null;
  /** «Збери наказ»: a tile was tapped, its word goes into the answer field */
  onInsert?: (text: string) => void;
}

/** Prompt size by its number of code points: a word is set large, a sentence smaller. */
function sizeClass(text: string): string | undefined {
  const length = [...text].length;
  return length <= 16 ? styles.large : length <= 48 ? styles.medium : styles.small;
}

export function GrammarPromptCard({ prompt, caption, compact, celebrate, outcome = null, onInsert }: GrammarPromptCardProps) {
  // a retry is not a verdict: the prompt stays as it was asked
  const verdict = outcome !== null && outcome.verdict !== 'retry' ? outcome : null;
  return (
    <article className={cx(styles.card, compact && styles.compact)}>
      <span className={cx(styles.rule, celebrate && styles.pulse)} aria-hidden="true" />
      <p className="caps">{caption}</p>
      {prompt.exercise === 'sentences' && <SentencePrompt key={prompt.itemId} prompt={prompt} />}
      {prompt.exercise === 'context' && (
        <p className={cx('word', styles.prompt, sizeClass(prompt.uk))} lang="uk">
          {prompt.uk}
        </p>
      )}
      {prompt.exercise === 'forms' && (
        <p className={cx('word', styles.prompt, styles.large)} lang="de" aria-label={`${prompt.pronoun} · ${prompt.verb}`}>
          {prompt.pronoun} · {prompt.verb}
        </p>
      )}
      {prompt.exercise === 'pictures' && <PicturePrompt key={prompt.itemId} prompt={prompt} />}
      {prompt.exercise === 'clock-face' && <ClockFacePrompt key={prompt.itemId} prompt={prompt} outcome={verdict} compact={compact} />}
      {prompt.exercise === 'set-clock' && <SetClockPrompt key={prompt.itemId} prompt={prompt} outcome={verdict} compact={compact} />}
      {prompt.exercise === 'register' && <RegisterPrompt key={prompt.itemId} prompt={prompt} />}
      {prompt.exercise === 'timetable' && <TimetablePrompt key={prompt.itemId} prompt={prompt} outcome={verdict} />}
      {prompt.exercise === 'dialogue' && <DialoguePrompt key={prompt.itemId} prompt={prompt} outcome={verdict} />}
      {prompt.exercise === 'scene' && <ScenePrompt key={prompt.itemId} prompt={prompt} />}
      {prompt.exercise === 'transform' && <TransformPrompt key={prompt.itemId} prompt={prompt} />}
      {prompt.exercise === 'three-forms' && <ThreeFormsPrompt prompt={prompt} />}
      {prompt.exercise === 'note' && <NotePrompt prompt={prompt} />}
      {prompt.exercise === 'word-order' && <WordOrderPrompt prompt={prompt} onInsert={onInsert} />}
      {prompt.exercise === 'contrast' && <ContrastPrompt key={prompt.itemId} prompt={prompt} />}
      {prompt.exercise === 'place' && <PlacePrompt key={prompt.itemId} prompt={prompt} compact={compact} />}
    </article>
  );
}

/** 0: the sentence alone, the translation blurred · 1: the translation shown · 2: the infinitive shown too */
type HintStage = 0 | 1 | 2;

/**
 * The sentence with its gap and a staged hint. Stage 0: the translation is one blurred, tappable area. Stage 1: the
 * translation is open, and «Показати дієслово» shows the infinitive in brackets after the sentence (stage 2); a topic
 * without a paradigm has no infinitive to show. A sentence with two gaps says so under the sentence. Each stage starts
 * again with the next item (the key).
 */
function SentencePrompt({ prompt }: { prompt: Extract<GrammarPrompt, { exercise: 'sentences' }> }) {
  const [stage, setStage] = useState<HintStage>(0);
  const keep = keepFocusHandlers<HTMLButtonElement>();
  const translation = (
    <>
      <span className={styles.uk} lang="uk">
        {prompt.uk}
      </span>
      {prompt.hint !== null && <span className={styles.hint}>{prompt.hint}</span>}
    </>
  );
  return (
    <div className={styles.body}>
      <p className={cx('word', styles.prompt, sizeClass(prompt.de))} lang="de">
        {prompt.de}
        {stage === 2 && prompt.infinitive !== null && (
          <span className={cx(styles.infinitive, styles.fadeIn)}>
            {' '}({prompt.infinitive})
          </span>
        )}
      </p>
      {gapCount(prompt.de) === 2 && <p className={styles.twoGaps}>{GRAMMAR_COPY.twoGapsHint}</p>}
      <HintReveal open={stage >= 1} onOpen={() => setStage(1)}>
        {translation}
      </HintReveal>
      {stage === 1 && prompt.infinitive !== null && (
        <button
          type="button"
          {...keep}
          className={cx(styles.verbButton, styles.fadeIn)}
          aria-label={S.modules.showVerb}
          aria-expanded={false}
          onClick={(event) => {
            event.stopPropagation();
            setStage(2);
          }}
        >
          {S.modules.showVerb}
        </button>
      )}
    </div>
  );
}

/**
 * A drawing of a word, as an image (the SVG is a data URL, never inlined as markup), the caption that asks for the
 * German word, and the Ukrainian translation behind the hint.
 */
function PicturePrompt({ prompt }: { prompt: Extract<GrammarPrompt, { exercise: 'pictures' }> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.body}>
      <img className={styles.picture} src={svgDataUrl(prompt.svg)} alt={prompt.alt} />
      <p className={styles.askCaption}>{GRAMMAR_COPY.picturesAsk}</p>
      <HintReveal open={open} onOpen={() => setOpen(true)}>
        <span className={styles.uk} lang="uk">
          {prompt.uk}
        </span>
      </HintReveal>
    </div>
  );
}
