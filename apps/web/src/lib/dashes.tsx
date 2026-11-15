import type { ReactNode } from 'react';

/**
 * Copy that quotes the card separator (`word --- translation`, `----`) must never be broken inside the run of hyphens:
 * a line ending in `word -` would teach the wrong format. Returns the text with every such run kept on one line.
 * The text itself is unchanged (it can still be copied), but it is split into several nodes — a test should compare
 * `element.textContent`, not look the whole sentence up with `getByText`.
 */
export function keepDashes(text: string): ReactNode {
  const parts = text.split(/(-{2,})/);
  if (parts.length === 1) return text;
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} style={{ whiteSpace: 'nowrap' }}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}
