// Pure domain types (no zod, no I/O).

export type Direction = 'foreign_to_native' | 'native_to_foreign';
export type Mode = 'random' | Direction;
export type Verdict = 'correct' | 'almost' | 'wrong';
export type AlmostReason = 'typo' | 'spacing' | 'article_missing' | 'article_extra' | 'verb_form' | 'plural_missing';
export type Tier = 'due' | 'new' | 'practice';
export type Stage = 'new' | 'learning' | 'learned';
export type Script = 'latin' | 'cyrillic' | 'other';
/** The two faces of the product; each has its own training session. */
export type Surface = 'bot' | 'web';

// ── parsing ──
export type ParseErrorCode = 'no_separator' | 'multiple_separators' | 'empty_side' | 'too_long' | 'too_many_lines' | 'plural_missing';
/** The subset of parse errors that concern a single side. */
export type SideErrorCode = 'empty_side' | 'multiple_separators' | 'too_long' | 'plural_missing';
export type SideResult = { ok: true; text: string } | { ok: false; error: SideErrorCode };

export interface CardDraft {
  /** cleanText() form of the side in the language being learned. */
  foreign: string;
  /** cleanText() form of the Ukrainian side. */
  native: string;
  /** true when the input had Cyrillic on the left and Latin on the right and the sides were exchanged. */
  swapped: boolean;
}

export type DraftResult = { ok: true; draft: CardDraft } | { ok: false; error: ParseErrorCode };

/** `line` is the 1-based line number in the original text; `raw` is cleanText(line). */
export type LineResult = { line: number; raw: string } & DraftResult;

// ── answer checking ──
export interface CheckInput {
  /** Raw text typed by the user. */
  answer: string;
  /** Accepted texts; index 0 is the asked card's expected side, the rest come from synonym cards. */
  accepted: readonly string[];
  /** Language of the expected side. 'de' enables umlaut folding, article rules and protected determiners. */
  lang: string;
}

export interface CheckResult {
  verdict: Verdict;
  /** Index into `accepted` of the best match; null when verdict is 'wrong'. */
  matchedIndex: number | null;
  /** true iff verdict is 'correct' and the user typed ae/oe/ue/ss where the matched text has ä/ö/ü/ß. */
  transliterated: boolean;
  /** Set iff verdict is 'almost'. */
  reason: AlmostReason | null;
  /** true iff verdict is 'wrong' and some accepted text differs from the answer only by its leading article. */
  articleMismatch: boolean;
  /** true iff verdict is not 'correct' and the answer equals some accepted text except for bare a/o/u/ss typed instead of ä/ö/ü/ß. */
  umlautMissing: boolean;
  /** Set iff reason is 'verb_form': the accepted text the answer is a form of (brackets left out): the entry to type. */
  dictionaryForm?: string;
}

// ── scheduling ──
export interface ProgressState {
  /** 0..5 */
  box: number;
  dueAt: number;
  seenCount: number;
  correctCount: number;
  almostCount: number;
  wrongCount: number;
  lastSeenAt: number;
}

export interface ScheduleItem {
  cardId: number;
  direction: Direction;
  /** 0 for a never-seen item. */
  box: number;
  /** null = never seen (new). */
  dueAt: number | null;
  /** cards.batch_id of the card (0 when it has none): among new items the most recently added batch is asked first. */
  batchId: number;
}

export interface PickContext {
  /** Unix ms. */
  now: number;
  /** Returns a float in [0, 1). */
  rng: () => number;
  /** Recently asked card ids, most recent first; at most RECENT_LIMIT entries. */
  recentCardIds: readonly number[];
}

export interface Pick {
  cardId: number;
  direction: Direction;
  tier: Tier;
}

export interface DirectionProgress {
  box: number;
  seen: number;
  dueAt: number;
}

/** null = that direction was never asked. */
export interface CardProgress {
  foreign_to_native: DirectionProgress | null;
  native_to_foreign: DirectionProgress | null;
}
