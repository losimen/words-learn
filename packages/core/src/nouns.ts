// German nouns are learned with their plural: «der Hund, die Hunde». A card with a bare «article + noun» is refused when
// it is added or edited (bot and web alike); a noun without a plural is marked «(Sg.)», a plural-only noun «(Pl.)».
import { cleanText } from './text';

/** «der Hund», «die Haltestelle», «das E-Mail-Postfach»: an article and one capitalised word, nothing else. */
const BARE_NOUN = /^(der|die|das) \p{Lu}[\p{L}-]*$/u;
/** «der Hund, die Hunde»: the singular, a comma, the plural with its article. */
const WITH_PLURAL = /^((?:der|die|das) \p{Lu}[\p{L}-]*)\s*,\s*(die \p{Lu}[\p{L}-]*)$/u;

/** true when the German side is a noun written without its plural (and without a (Sg.) / (Pl.) mark). */
export function missingPlural(foreign: string): boolean {
  return BARE_NOUN.test(cleanText(foreign));
}

/** The singular part of «der Hund, die Hunde»; null for any other text. */
export function singularOf(foreign: string): string | null {
  return WITH_PLURAL.exec(cleanText(foreign))?.[1] ?? null;
}

export const PLURAL_COPY = {
  /** an added or edited German side with a bare noun */
  missing: 'іменник без множини — допиши її через кому: der Hund, die Hunde. Немає множини — допиши (Sg.), лише множина — (Pl.)',
  /** the almost note: the singular alone was typed */
  note: 'Допиши й множину.',
} as const;
