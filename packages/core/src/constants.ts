// Shared limits and tunables. The single source of truth for both surfaces and the server.

/** Languages (ISO 639-1) used when a user row is created. */
export const DEFAULT_FOREIGN_LANG = 'de';
export const DEFAULT_NATIVE_LANG = 'uk';
export const DEFAULT_TIMEZONE = 'Europe/Kyiv';

// ── cards ──
/** Max code points of one card side after cleanText(). */
export const MAX_SIDE_LENGTH = 300;
/** Max non-empty lines processed by one add operation; further lines are reported as 'too_many_lines'. */
export const MAX_BULK_LINES = 200;
/** Max characters of the text of one add request on the web (one bot message carries at most 4096). */
export const MAX_BULK_TEXT_LENGTH = 20_000;
export const MAX_CARDS_PER_USER = 5000;
/** An add batch can be undone for this long. */
export const UNDO_WINDOW_MS = 15 * 60_000;
/** Max code points of a search query (longer queries are truncated by the service). */
export const MAX_SEARCH_QUERY_LENGTH = 100;
export const LIST_PAGE_SIZE_BOT = 8;
export const LIST_PAGE_SIZE_WEB = 30;
export const MAX_LIST_LIMIT = 50;
/** Add report: how many added pairs / duplicate lines / problem lines are listed before "…and N more" (both surfaces). */
export const REPORT_ADDED_MAX = 10;
export const REPORT_DUPLICATES_MAX = 5;
export const REPORT_PROBLEMS_MAX = 15;

// ── answers ──
/** Answers longer than this (code points) are 'wrong' without being compared. */
export const MAX_ANSWER_LENGTH = 1000;
/** Max summed edit distance over all tokens of one answer. */
export const MAX_TOTAL_TYPOS = 3;
/** Max synonym cards whose expected side is accepted besides the asked card's own (bounds the work of one check). */
export const MAX_SYNONYMS = 20;
/** Max synonym texts returned in AnswerOutcome.alsoAccepted. */
export const ALSO_ACCEPTED_LIMIT = 5;

// ── scheduling ──
export const MAX_BOX = 5;
/** A direction counts as learned from this box on. */
export const LEARNED_BOX = 4;
export const DAY_MS = 86_400_000;
/** Review intervals in days, indexed by box (box 0 = due immediately). */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30] as const;
/** Subtracted from every interval so "tomorrow evening" also works a little earlier than 24h later. */
export const DUE_SLACK_MS = 4 * 3_600_000;
/** Free-practice weights, indexed by box. */
export const PRACTICE_WEIGHTS = [32, 16, 8, 4, 2, 1] as const;
/** How many recently asked cards are kept out of the next pick. */
export const RECENT_LIMIT = 3;
/** A training session whose current question was asked longer ago than this has ended by itself. */
export const TRAINING_IDLE_MS = 4 * 3_600_000;

// ── auth ──
export const LOGIN_TOKEN_TTL_MS = 10 * 60_000;
export const INIT_DATA_MAX_AGE_MS = 24 * 3_600_000;
/** Tolerated clock skew for an initData auth_date that lies in the future. */
export const INIT_DATA_FUTURE_SKEW_MS = 5 * 60_000;
export const SESSION_TTL_MS = { miniapp: 7 * DAY_MS, browser: 30 * DAY_MS, dev: 30 * DAY_MS } as const;
/** A session's expiry is pushed forward at most this often. */
export const SESSION_TOUCH_INTERVAL_MS = 3_600_000;
/** Absolute lifetime of a session, however actively it is used. */
export const SESSION_MAX_AGE_MS = 180 * DAY_MS;
/** Sessions kept per user and kind; creating one more deletes the least recently used. */
export const MAX_SESSIONS_PER_USER = 10;

// ── bot ──
/** A pending "send me the text" step expires after this long. */
export const PENDING_TTL_MS = 10 * 60_000;
/** The record mode (режим запису) ends after this long without a recorded message. */
export const RECORD_TTL_MS = 6 * 3_600_000;
