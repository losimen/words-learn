/** Joins class names, skipping the falsy ones: cx(styles.row, active && styles.active). */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
