import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, PointerEvent, Ref } from 'react';
import { haptic } from '../env/telegram';
import { cx } from '../lib/cx';
import styles from './Button.module.css';

/** primary: the one filled action of a view · secondary: a text button · destructive: a text button in the danger colour */
export type ButtonVariant = 'primary' | 'secondary' | 'destructive';

interface CommonProps {
  variant?: ButtonVariant;
  /** stretch to the width of the container */
  block?: boolean;
}

export interface ButtonProps extends CommonProps, ButtonHTMLAttributes<HTMLButtonElement> {
  /** a request triggered by this button is in flight: shows the busy line and disables the button */
  busy?: boolean;
  /**
   * Do not take focus when pressed. Used next to a text field that must keep the focus (and with it the on-screen
   * keyboard): the answer form, the helper keys.
   */
  keepFocus?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

const classes = (variant: ButtonVariant, block: boolean | undefined, extra: string | undefined): string =>
  cx(styles.button, styles[variant], block && styles.block, extra);

/** Pressing a control must not move the focus away from the field that owns the keyboard. */
export function keepFocusHandlers<T extends HTMLElement>(): {
  onPointerDown: (event: PointerEvent<T>) => void;
  onMouseDown: (event: MouseEvent<T>) => void;
} {
  return { onPointerDown: (event) => event.preventDefault(), onMouseDown: (event) => event.preventDefault() };
}

export function Button({ variant = 'secondary', block, busy = false, keepFocus = false, className, children, onClick, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...(keepFocus ? keepFocusHandlers<HTMLButtonElement>() : null)}
      {...rest}
      className={classes(variant, block, cx(busy && styles.busy, className))}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={(event) => {
        if (variant === 'primary') haptic('light');
        onClick?.(event);
      }}
    >
      {children}
    </button>
  );
}

export interface ButtonLinkProps extends CommonProps, AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
}

/** A link that looks like a button (the Landing's "open the bot", the bot link of Settings). */
export function ButtonLink({ variant = 'secondary', block, className, children, ...rest }: ButtonLinkProps) {
  return (
    <a {...rest} className={classes(variant, block, className)}>
      {children}
    </a>
  );
}
