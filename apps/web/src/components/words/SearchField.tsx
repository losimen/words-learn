import { MAX_SEARCH_QUERY_LENGTH } from '@words/core';
import { useEffect, useRef, useState } from 'react';
import { S } from '../../strings';
import { TextField } from '../TextField';
import { IconClose, IconSearch } from '../icons';
import styles from './SearchField.module.css';

/** The list is asked again this long after the last keystroke. */
export const SEARCH_DEBOUNCE_MS = 250;

export interface SearchFieldProps {
  /** Called with the trimmed text once typing has paused — and at once on Enter and when the field is cleared. */
  onQuery(query: string): void;
}

/** The search of the word list: the ink-line input with a glyph in front and a clear button behind. */
export function SearchField({ onQuery }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const emit = useRef(onQuery);
  const [text, setText] = useState('');

  useEffect(() => {
    emit.current = onQuery;
  });

  useEffect(() => {
    const timer = window.setTimeout(() => emit.current(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  const clear = (): void => {
    setText('');
    emit.current('');
    input.current?.focus();
  };

  return (
    <div role="search" className={styles.search}>
      <TextField
        ref={input}
        aria-label={S.words.searchPlaceholder}
        placeholder={S.words.searchPlaceholder}
        maxLength={MAX_SEARCH_QUERY_LENGTH}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          // The answer is the list below: show it at once and take the keyboard out of its way.
          emit.current(text.trim());
          event.currentTarget.blur();
        }}
        leading={
          <span className={styles.glyph}>
            <IconSearch />
          </span>
        }
        trailing={
          text !== '' && (
            <button type="button" className={styles.clear} aria-label={S.words.searchClear} onClick={clear}>
              <IconClose />
            </button>
          )
        }
      />
    </div>
  );
}
