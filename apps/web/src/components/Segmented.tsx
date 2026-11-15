// Underlined text tabs (the two tabs of the add sheet). No pills.
import type { KeyboardEvent } from 'react';
import { haptic } from '../env/telegram';
import { cx } from '../lib/cx';
import styles from './Segmented.module.css';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string> {
  /**
   * Prefix of the element ids: the tab of `value` gets the id `${id}-${value}` and points at the panel
   * `${id}-${value}-panel` — give that id (and `role="tabpanel"`, `aria-labelledby`) to the panel it switches.
   */
  id: string;
  /** `T` is taken from `value`, so the options are checked against the state's type */
  options: ReadonlyArray<SegmentedOption<NoInfer<T>>>;
  value: T;
  /** a property, not a method: `T` must not be inferred from the setter passed here */
  onChange: (value: T) => void;
  'aria-label'?: string;
  className?: string;
}

export function Segmented<T extends string>({ id, options, value, onChange, className, ...aria }: SegmentedProps<T>) {
  const select = (next: T): void => {
    if (next === value) return;
    haptic('selection');
    onChange(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + step + options.length) % options.length];
    if (!next) return;
    select(next.value);
    document.getElementById(`${id}-${next.value}`)?.focus();
  };

  return (
    <div role="tablist" className={cx(styles.tabs, className)} onKeyDown={onKeyDown} {...aria}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            id={`${id}-${option.value}`}
            aria-selected={selected}
            aria-controls={`${id}-${option.value}-panel`}
            tabIndex={selected ? 0 : -1}
            className={cx(styles.tab, selected && styles.selected)}
            onClick={() => select(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
