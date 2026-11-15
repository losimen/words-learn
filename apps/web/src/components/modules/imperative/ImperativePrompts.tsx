// The prompts of «Імператив»: the scene (who is in front of you), the statement to turn into a command, the card of
// the three forms (du / ihr / Sie), the note with its gaps, and the tiles of a command to put in order. The answer is
// always typed in the one shared field; a tapped tile only inserts its word there.
import { GRAMMAR_COPY, type GrammarPrompt } from '@words/core';
import { useState } from 'react';
import { keepFocusHandlers } from '../../Button';
import { cx } from '../../../lib/cx';
import { svgDataUrl } from '../../../lib/svg';
import { S } from '../../../strings';
import { HintReveal } from '../HintReveal';
import styles from './ImperativePrompts.module.css';

type Prompt<K extends GrammarPrompt['exercise']> = Extract<GrammarPrompt, { exercise: K }>;

/** «Хто перед тобою?»: the drawing (an image, never inlined markup), the addressee, the Ukrainian command, the hint. */
export function ScenePrompt({ prompt }: { prompt: Prompt<'scene'> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.body}>
      <img className={styles.scene} src={svgDataUrl(prompt.svg)} alt={prompt.alt} />
      <p className={styles.who}>
        <span aria-hidden="true">{prompt.emoji}</span> {prompt.label}
      </p>
      <p className={styles.say}>
        <span className={styles.sayLabel}>{GRAMMAR_COPY.sceneAsk}</span>
        <span className={cx('word', styles.bubble)} lang="uk">
          {prompt.uk}
        </span>
      </p>
      <HintReveal open={open} onOpen={() => setOpen(true)}>
        <span lang="de">{prompt.hint}</span>
      </HintReveal>
    </div>
  );
}

/**
 * «Скажи як наказ»: the statement, and the particle to put in. A topic with its own task («Виправ помилку») gives the
 * task line and the translation, behind the hint.
 */
export function TransformPrompt({ prompt }: { prompt: Prompt<'transform'> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.body}>
      <p className={styles.sayLabel}>{prompt.ask ?? GRAMMAR_COPY.transformAsk}</p>
      <p className={cx('word', styles.statement)} lang="de">
        {prompt.statement}
      </p>
      {prompt.particle !== null && (
        <p className={styles.particle} lang="de">
          + {prompt.particle}
        </p>
      )}
      {prompt.uk !== null && (
        <HintReveal open={open} onOpen={() => setOpen(true)}>
          <span lang="uk">{prompt.uk}</span>
        </HintReveal>
      )}
    </div>
  );
}

/** The person icons of the card: one figure (du), a group (ihr), a figure with a tie (Sie). */
function PersonIcon({ p }: { p: number }) {
  const head = (x: number, r = 3.2) => <circle cx={x} cy="7" r={r} />;
  const body = (x: number) => <path d={`M${x - 4.5} 20v-4a4.5 4.5 0 0 1 9 0v4`} />;
  return (
    <svg className={styles.personIcon} viewBox="0 0 24 22" width="22" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {p === 0 && (
        <>
          {head(12)}
          {body(12)}
        </>
      )}
      {p === 1 && (
        <>
          {head(7, 2.6)}
          {body(7)}
          {head(17, 2.6)}
          {body(17)}
        </>
      )}
      {p === 2 && (
        <>
          {head(12)}
          {body(12)}
          <path d="M12 12.5l-1.2 2 1.2 4 1.2-4z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

const PERSON_NAMES = [S.modules.personDu, S.modules.personIhr, S.modules.personSie] as const;

/**
 * «Три форми»: the cue of the card and its cells; the done ones show their answer, the current one is marked. The cells
 * of the imperative are persons (with their icons); «Порівняння» has two cells, Komparativ and Superlativ; «Відмінки» has
 * four (der, ein, kein, mein), which take two columns (cellsFour) so that a long form fits a phone.
 */
export function ThreeFormsPrompt({ prompt }: { prompt: Prompt<'three-forms'> }) {
  return (
    <div className={styles.body}>
      <p className={cx('word', styles.cue)} lang="de">
        {prompt.cue}
      </p>
      <p className={styles.cueUk}>{prompt.uk}</p>
      <ul className={cx(styles.cells, prompt.cells.length === 4 && styles.cellsFour)}>
        {prompt.cells.map((cell, p) => {
          const current = cell.itemId === prompt.itemId;
          return (
            <li key={cell.itemId} className={cx(styles.cell, cell.done && styles.done, current && styles.current)} aria-current={current ? 'step' : undefined}>
              <span className={styles.person} title={prompt.persons ? PERSON_NAMES[p] : undefined}>
                {prompt.persons && <PersonIcon p={p} />}
                <span lang="de">{cell.pronoun}</span>
              </span>
              <span className={cx('word', styles.cellAnswer)} lang="de">
                {cell.done ? cell.answer : current ? '___' : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** «Записка»: a sticky note; the greeting and the signature decide the person, the current gap is lit. */
export function NotePrompt({ prompt }: { prompt: Prompt<'note'> }) {
  return (
    <div className={styles.body}>
      <p className={styles.sayLabel}>{GRAMMAR_COPY.noteAsk}</p>
      <div className={styles.note} lang="de">
        <p className={styles.greeting}>{prompt.greeting}</p>
        <p className={styles.noteBody}>
          {prompt.parts.map((part, i) => {
            if (part.kind === 'text') return <span key={i}>{part.text}</span>;
            if (part.state === 'done') return <strong key={i} className={styles.filled}>{part.text}</strong>;
            return (
              <span key={i} className={cx(styles.gap, part.state === 'current' && styles.gapCurrent)}>
                ___{part.infinitive === null ? '' : ` (${part.infinitive})`}
              </span>
            );
          })}
        </p>
        <p className={styles.signature}>{prompt.signature}</p>
      </div>
    </div>
  );
}

/** «Збери наказ»: the tiles as chips; a tap appends the word to the field (the field keeps the focus). */
export function WordOrderPrompt({ prompt, onInsert }: { prompt: Prompt<'word-order'>; onInsert?: (text: string) => void }) {
  const keep = keepFocusHandlers<HTMLButtonElement>();
  return (
    <div className={styles.body}>
      <p className={styles.sayLabel}>{GRAMMAR_COPY.wordOrderAsk}</p>
      <ul className={styles.tiles} aria-label={S.modules.tilesHint}>
        {prompt.tiles.map((tile, i) => (
          <li key={`${tile}-${i}`}>
            <button
              type="button"
              {...keep}
              className={styles.tile}
              lang="de"
              disabled={onInsert === undefined}
              onClick={(event) => {
                event.stopPropagation();
                onInsert?.(`${tile} `);
              }}
            >
              {tile}
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.cueUk}>{prompt.uk}</p>
    </div>
  );
}
