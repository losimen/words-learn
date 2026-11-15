// Weak forms: computed from the first attempts of the user (decisions «Round», 4.1 «Слабке місце»).
import { GRAMMAR_WEAK_MIN_ATTEMPTS, GRAMMAR_WEAK_WINDOW, GRAMMAR_WEAK_WRONG_SHARE } from './constants';
import { parseFormKey } from './topics';
import type { FormAttempt, WeakForm } from './types';

/**
 * A form is weak when it has at least GRAMMAR_WEAK_MIN_ATTEMPTS attempts and either its last attempt was wrong or at
 * least 1/3 of its last GRAMMAR_WEAK_WINDOW attempts were wrong. Result: weakest first; ties by last-wrong, then key.
 * `attempts` may come in any order; they are sorted by `askedAt` (stable).
 */
export function computeWeakForms(attempts: readonly FormAttempt[]): WeakForm[] {
  const byForm = new Map<string, FormAttempt[]>();
  for (const a of [...attempts].sort((x, y) => x.askedAt - y.askedAt)) {
    const list = byForm.get(a.formKey) ?? [];
    list.push(a);
    byForm.set(a.formKey, list);
  }
  const weak: WeakForm[] = [];
  for (const [formKey, list] of byForm) {
    if (list.length < GRAMMAR_WEAK_MIN_ATTEMPTS) continue;
    const window = list.slice(-GRAMMAR_WEAK_WINDOW);
    const wrong = window.filter((a) => a.wrong).length;
    const lastWrong = list[list.length - 1]!.wrong;
    if (!lastWrong && wrong < GRAMMAR_WEAK_WRONG_SHARE * window.length) continue;
    const { verb, p } = parseFormKey(formKey);
    weak.push({ formKey, verb, p, attempts: list.length, wrong, windowSize: window.length, lastWrong });
  }
  const share = (w: WeakForm) => w.wrong / w.windowSize;
  return weak.sort((x, y) => share(y) - share(x) || Number(y.lastWrong) - Number(x.lastWrong) || (x.formKey < y.formKey ? -1 : x.formKey > y.formKey ? 1 : 0));
}
