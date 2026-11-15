// CardsService: add (text or pair), undo of a batch, list/search, get, update, remove. Every statement is scoped by user id.
import {
  LIST_PAGE_SIZE_WEB,
  MAX_CARDS_PER_USER,
  MAX_LIST_LIMIT,
  MAX_SEARCH_QUERY_LENGTH,
  UNDO_WINDOW_MS,
  cleanText,
  compareKey,
  makeDraft,
  missingPlural,
  parseCardText,
  searchKey,
  stripUmlauts,
  validateForeignSide,
  validateSide,
} from '@words/core';
import type { AddCardsResult, CardDto, LineResult, ModuleWordSplit, UndoAddResult, WordPack } from '@words/core';
import type { AddCardsInput, CardsService, ModuleCardsOutcome, ModuleSplitsOutcome, ServiceDeps, WordPacksOutcome } from '../contracts';
import { AppError } from '../errors';
import type { CardFieldErrorDetails, DuplicateCardDetails } from '../errors';
import { CARD_SELECT, bareKeySql, foldedKeySql, toCardDto, toLastAdd } from './rows';
import type { BatchRow, CardRow, SharedQueries } from './rows';

/** The name of the startup step that splits the module words (migration 4 keeps one marker row per user and step). */
const MODULE_SPLITS_RECONCILE = 'module-word-splits';

/** The keys of a noun written without its article or with another one. */
function articleVariants(foreignKey: string): string[] {
  const noun = foreignKey.replace(/^(der|die|das) /u, '');
  return [noun, `der ${noun}`, `die ${noun}`, `das ${noun}`].filter((key) => key !== foreignKey);
}

/** A batch can be undone once, inside its own window, while at least one of its cards still exists. */
function isUndoable(batch: BatchRow | undefined, now: number): batch is BatchRow {
  return batch !== undefined && batch.undone_at === null && now <= batch.created_at + UNDO_WINDOW_MS && batch.remaining > 0;
}

function lineResults(input: AddCardsInput, pluralRequired: boolean): LineResult[] {
  const lines: LineResult[] =
    input.kind === 'text'
      ? parseCardText(input.text)
      : [{ line: 1, raw: `${cleanText(input.foreign)} --- ${cleanText(input.native)}`, ...makeDraft(input.foreign, input.native) }];
  if (!pluralRequired) return lines;
  // the plural rule: a bare «der Hund» is refused, «der Hund, die Hunde» / «die Musik (Sg.)» / «die Eltern (Pl.)» pass
  return lines.map((l): LineResult => (l.ok && missingPlural(l.draft.foreign) ? { line: l.line, raw: l.raw, ok: false, error: 'plural_missing' } : l));
}

/** Whole number clamped to [min, max]; `fallback` when the value is missing (or not a number at all). */
function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  const n = value === undefined || Number.isNaN(value) ? fallback : Math.trunc(value);
  return Math.min(Math.max(n, min), max);
}

export function createCardsService(deps: ServiceDeps, queries: SharedQueries): CardsService {
  const { db, clock } = deps;

  const countCards = db.prepare<{ userId: number }, { n: number }>('SELECT COUNT(*) AS n FROM cards WHERE user_id = @userId');
  const cardByKeys = db.prepare<{ userId: number; foreignKey: string; nativeKey: string }, CardRow>(
    `${CARD_SELECT} AND c.foreign_key = @foreignKey AND c.native_key = @nativeKey`,
  );
  const insertBatch = db.prepare<{ userId: number; now: number }>(
    'INSERT INTO add_batches (user_id, card_count, created_at) VALUES (@userId, 1, @now)',
  );
  const setBatchCount = db.prepare<{ userId: number; batchId: number; count: number }>(
    'UPDATE add_batches SET card_count = @count WHERE id = @batchId AND user_id = @userId',
  );
  // Shared by add (typed cards: no module word) and addModuleWords (the copies of module words).
  const insertCard = db.prepare<{
    userId: number;
    foreign: string;
    native: string;
    foreignKey: string;
    nativeKey: string;
    batchId: number;
    moduleWordId: string | null;
    now: number;
  }>(`
    INSERT INTO cards (user_id, foreign_text, native_text, foreign_key, native_key, batch_id, module_word_id, created_at, updated_at)
    VALUES (@userId, @foreign, @native, @foreignKey, @nativeKey, @batchId, @moduleWordId, @now, @now)`);
  const cardByModuleWord = db.prepare<{ userId: number; moduleWordId: string }, CardRow>(
    `${CARD_SELECT} AND c.module_word_id = @moduleWordId`,
  );
  const linkCard = db.prepare<{ userId: number; cardId: number; moduleWordId: string }>(
    'UPDATE cards SET module_word_id = @moduleWordId WHERE id = @cardId AND user_id = @userId',
  );
  const updateCard = db.prepare<{
    userId: number;
    cardId: number;
    foreign: string;
    native: string;
    foreignKey: string;
    nativeKey: string;
    now: number;
  }>(`
    UPDATE cards
    SET foreign_text = @foreign, native_text = @native, foreign_key = @foreignKey, native_key = @nativeKey, updated_at = @now
    WHERE id = @cardId AND user_id = @userId`);
  const deleteCard = db.prepare<{ userId: number; cardId: number }>('DELETE FROM cards WHERE id = @cardId AND user_id = @userId');
  const unlinkCard = db.prepare<{ userId: number; cardId: number }>(
    'UPDATE cards SET module_word_id = NULL WHERE id = @cardId AND user_id = @userId',
  );
  // The one statement that is not scoped by user: the startup step visits every user once (see reconcileModuleSplits).
  const listUserIds = db.prepare<[], { id: number }>('SELECT id FROM users ORDER BY id');
  const reconcileMark = db.prepare<{ userId: number; reconcile: string }, { done_at: number }>(
    'SELECT done_at FROM module_reconciles WHERE user_id = @userId AND reconcile = @reconcile',
  );
  const insertReconcileMark = db.prepare<{ userId: number; reconcile: string; now: number }>(
    'INSERT INTO module_reconciles (user_id, reconcile, done_at) VALUES (@userId, @reconcile, @now)',
  );

  const batchSelect = `
    SELECT b.id, b.created_at, b.undone_at,
           (SELECT COUNT(*) FROM cards c WHERE c.batch_id = b.id AND c.user_id = b.user_id) AS remaining
    FROM add_batches b
    WHERE b.user_id = @userId`;
  const lastBatch = db.prepare<{ userId: number }, BatchRow>(`${batchSelect} ORDER BY b.id DESC LIMIT 1`);
  const batchById = db.prepare<{ userId: number; batchId: number }, BatchRow>(`${batchSelect} AND b.id = @batchId`);
  const deleteBatchCards = db.prepare<{ userId: number; batchId: number }>(
    'DELETE FROM cards WHERE user_id = @userId AND batch_id = @batchId',
  );
  const markUndone = db.prepare<{ userId: number; batchId: number; now: number }>(
    'UPDATE add_batches SET undone_at = @now WHERE id = @batchId AND user_id = @userId',
  );

  // Keys consist only of letters, digits and single spaces, so LIKE needs no escaping. Each key is matched in two
  // foldings: ae/oe/ue/ss against @q and the bare a/o/u/ss against @qb.
  const searchFilter = `
    AND (@q = ''
         OR ${foldedKeySql('c.foreign_key')} LIKE '%' || @q || '%'
         OR ${foldedKeySql('c.native_key')} LIKE '%' || @q || '%'
         OR ${bareKeySql('c.foreign_key')} LIKE '%' || @qb || '%'
         OR ${bareKeySql('c.native_key')} LIKE '%' || @qb || '%')`;
  const listPage = db.prepare<{ userId: number; q: string; qb: string; limit: number; offset: number }, CardRow>(
    `${CARD_SELECT}${searchFilter} ORDER BY c.id DESC LIMIT @limit OFFSET @offset`,
  );
  const listTotal = db.prepare<{ userId: number; q: string; qb: string }, { n: number }>(
    `SELECT COUNT(*) AS n FROM cards c WHERE c.user_id = @userId${searchFilter}`,
  );

  const cardNotFound = (cardId: number): AppError => new AppError('not_found', `card ${cardId} not found`);

  /** The cleaned text of an edited side. @throws AppError('validation') with the field and the reason. */
  const validatedSide = (field: CardFieldErrorDetails['field'], text: string): string => {
    const side = field === 'foreign' && deps.pluralRequired === true ? validateForeignSide(text) : validateSide(text);
    if (side.ok) return side.text;
    throw new AppError('validation', `${field}: ${side.error}`, { field, reason: side.error } satisfies CardFieldErrorDetails);
  };

  /** The split step for one user; runs inside the transaction of reconcileModuleSplits and opens none. */
  function reconcileSplitsOf(userId: number, splits: readonly ModuleWordSplit[], now: number, outcome: ModuleSplitsOutcome): void {
    let count = countCards.get({ userId })?.n ?? 0;
    let batchId: number | null = null;
    let inBatch = 0;
    for (const split of splits) {
      const old = cardByModuleWord.get({ userId, moduleWordId: split.first.id });
      // Only a card that still has the old combined text is changed: a card the user edited is theirs and is left alone.
      if (!old || old.native_key !== compareKey(split.legacyUk) || old.foreign_key !== compareKey(split.first.de)) continue;

      const native = cleanText(split.first.uk);
      const nativeKey = compareKey(native);
      const twin = cardByKeys.get({ userId, foreignKey: old.foreign_key, nativeKey });
      if (twin && twin.id !== old.id) {
        // The old card lets the word go first: the link is unique per user. It stays as the user's own card, text and progress kept.
        unlinkCard.run({ userId, cardId: old.id });
        outcome.merged += 1;
        if (twin.module_word_id === null) {
          linkCard.run({ userId, cardId: twin.id, moduleWordId: split.first.id });
          outcome.linked += 1;
        }
      } else {
        updateCard.run({ userId, cardId: old.id, foreign: old.foreign_text, native, foreignKey: old.foreign_key, nativeKey, now });
        outcome.renamed += 1;
      }

      for (const word of split.rest) {
        if (cardByModuleWord.get({ userId, moduleWordId: word.id })) continue;
        const foreign = cleanText(word.de);
        const wordNative = cleanText(word.uk);
        const foreignKey = compareKey(foreign);
        const wordNativeKey = compareKey(wordNative);
        const same = cardByKeys.get({ userId, foreignKey, nativeKey: wordNativeKey });
        if (same) {
          if (same.module_word_id === null) {
            linkCard.run({ userId, cardId: same.id, moduleWordId: word.id });
            outcome.linked += 1;
          }
          continue;
        }
        // At the cards limit the meaning is left out; the other users and the rest of this user's words are not affected.
        if (count >= MAX_CARDS_PER_USER) continue;
        batchId ??= Number(insertBatch.run({ userId, now }).lastInsertRowid);
        insertCard.run({ userId, foreign, native: wordNative, foreignKey, nativeKey: wordNativeKey, batchId, moduleWordId: word.id, now });
        count += 1;
        inBatch += 1;
        outcome.added += 1;
      }
    }
    if (batchId !== null) setBatchCount.run({ userId, batchId, count: inBatch });
  }

  /** One pack for one user; runs inside the transaction of reconcileWordPacks and opens none. */
  function reconcilePackOf(userId: number, pack: WordPack, now: number, outcome: WordPacksOutcome): void {
    let count = countCards.get({ userId })?.n ?? 0;
    let batchId: number | null = null;
    let inBatch = 0;
    for (const word of pack.words) {
      const foreign = cleanText(word.de);
      const native = cleanText(word.uk);
      const foreignKey = compareKey(foreign);
      const nativeKey = compareKey(native);
      if (cardByKeys.get({ userId, foreignKey, nativeKey })) {
        outcome.alreadyHad += 1;
        continue;
      }
      const variant = articleVariants(foreignKey)
        .map((key) => cardByKeys.get({ userId, foreignKey: key, nativeKey }))
        .find((card) => card !== undefined);
      if (variant) {
        updateCard.run({ userId, cardId: variant.id, foreign, native: variant.native_text, foreignKey, nativeKey, now });
        outcome.corrected += 1;
        continue;
      }
      // At the cards limit the word is left out; the other users are not affected.
      if (count >= MAX_CARDS_PER_USER) continue;
      batchId ??= Number(insertBatch.run({ userId, now }).lastInsertRowid);
      insertCard.run({ userId, foreign, native, foreignKey, nativeKey, batchId, moduleWordId: null, now });
      count += 1;
      inBatch += 1;
      outcome.added += 1;
    }
    if (batchId !== null) setBatchCount.run({ userId, batchId, count: inBatch });
  }

  return {
    add(userId, input) {
      const now = clock.now();
      const lines = lineResults(input, deps.pluralRequired === true);
      return db
        .transaction((): AddCardsResult => {
          const user = queries.requireUser(userId);
          const result: AddCardsResult = { added: [], duplicates: [], errors: [], batchId: null, undoableUntil: null };
          let count = countCards.get({ userId })?.n ?? 0;
          let batchId: number | null = null;

          for (const item of lines) {
            const { line, raw } = item;
            if (!item.ok) {
              result.errors.push({ line, raw, error: item.error });
              continue;
            }
            const { foreign, native } = item.draft;
            const foreignKey = compareKey(foreign);
            const nativeKey = compareKey(native);
            // Also finds a card inserted earlier in this very call.
            const existing = cardByKeys.get({ userId, foreignKey, nativeKey });
            if (existing) {
              result.duplicates.push({ line, raw, existing: toCardDto(existing, user.mode) });
              continue;
            }
            if (count >= MAX_CARDS_PER_USER) {
              result.errors.push({ line, raw, error: 'card_limit' });
              continue;
            }
            // The batch row is created with card_count = 1 (its CHECK demands > 0) and corrected below.
            batchId ??= Number(insertBatch.run({ userId, now }).lastInsertRowid);
            const cardId = Number(
              insertCard.run({ userId, foreign, native, foreignKey, nativeKey, batchId, moduleWordId: null, now }).lastInsertRowid,
            );
            count += 1;
            result.added.push({
              id: cardId,
              foreign,
              native,
              createdAt: now,
              updatedAt: now,
              progress: { foreign_to_native: null, native_to_foreign: null },
              stage: 'new',
            });
          }

          if (batchId !== null) {
            setBatchCount.run({ userId, batchId, count: result.added.length });
            result.batchId = batchId;
            result.undoableUntil = now + UNDO_WINDOW_MS;
          }
          return result;
        })
        .immediate();
    },

    addModuleWords(userId, words) {
      const now = clock.now();
      return db
        .transaction((): ModuleCardsOutcome => {
          queries.requireUser(userId);
          const outcome: ModuleCardsOutcome = { added: 0, alreadyHad: 0, batchId: null };
          let count = countCards.get({ userId })?.n ?? 0;
          let batchId: number | null = null;

          for (const word of words) {
            // The word is the user's already: its card is linked to it, whatever the card's text is now.
            if (cardByModuleWord.get({ userId, moduleWordId: word.moduleWordId })) {
              outcome.alreadyHad += 1;
              continue;
            }
            // Module words are content that is checked by the core tests: the sides are already clean card texts.
            const foreignKey = compareKey(word.foreign);
            const nativeKey = compareKey(word.native);
            // An identical card of the user is linked to the word instead of being duplicated.
            const twin = cardByKeys.get({ userId, foreignKey, nativeKey });
            if (twin) {
              if (twin.module_word_id === null) linkCard.run({ userId, cardId: twin.id, moduleWordId: word.moduleWordId });
              outcome.alreadyHad += 1;
              continue;
            }
            // All or nothing: the throw rolls the whole call back.
            if (count >= MAX_CARDS_PER_USER) throw new AppError('validation', 'the cards limit is reached');
            batchId ??= Number(insertBatch.run({ userId, now }).lastInsertRowid);
            insertCard.run({
              userId,
              foreign: word.foreign,
              native: word.native,
              foreignKey,
              nativeKey,
              batchId,
              moduleWordId: word.moduleWordId,
              now,
            });
            count += 1;
            outcome.added += 1;
          }

          if (batchId !== null) {
            setBatchCount.run({ userId, batchId, count: outcome.added });
            outcome.batchId = batchId;
          }
          return outcome;
        })
        .immediate();
    },

    reconcileModuleSplits(splits) {
      const now = clock.now();
      return db
        .transaction((): ModuleSplitsOutcome => {
          const outcome: ModuleSplitsOutcome = { users: 0, renamed: 0, merged: 0, added: 0, linked: 0 };
          for (const { id: userId } of listUserIds.all()) {
            if (reconcileMark.get({ userId, reconcile: MODULE_SPLITS_RECONCILE })) continue;
            outcome.users += 1;
            reconcileSplitsOf(userId, splits, now, outcome);
            insertReconcileMark.run({ userId, reconcile: MODULE_SPLITS_RECONCILE, now });
          }
          return outcome;
        })
        .immediate();
    },

    reconcileWordPacks(packs) {
      const now = clock.now();
      return db
        .transaction((): WordPacksOutcome => {
          const outcome: WordPacksOutcome = { visits: 0, added: 0, corrected: 0, alreadyHad: 0 };
          for (const { id: userId } of listUserIds.all()) {
            for (const pack of packs) {
              const reconcile = `word-pack:${pack.id}`;
              if (reconcileMark.get({ userId, reconcile })) continue;
              outcome.visits += 1;
              reconcilePackOf(userId, pack, now, outcome);
              insertReconcileMark.run({ userId, reconcile, now });
            }
          }
          return outcome;
        })
        .immediate();
    },

    getLastAdd(userId) {
      const now = clock.now();
      const batch = lastBatch.get({ userId });
      return isUndoable(batch, now) ? toLastAdd(batch) : null;
    },

    undoAdd(userId, batchId) {
      const now = clock.now();
      return db
        .transaction((): UndoAddResult => {
          if (!isUndoable(batchById.get({ userId, batchId }), now)) {
            throw new AppError('undo_unavailable', `batch ${batchId} cannot be undone`);
          }
          // Progress rows go with their cards (ON DELETE CASCADE); a session asking one of them loses its card_id.
          const removed = deleteBatchCards.run({ userId, batchId }).changes;
          markUndone.run({ userId, batchId, now });
          return { removed };
        })
        .immediate();
    },

    list(userId, params) {
      const user = queries.requireUser(userId);
      const limit = clampInt(params?.limit, LIST_PAGE_SIZE_WEB, 1, MAX_LIST_LIMIT);
      const offset = clampInt(params?.offset, 0, 0, Number.MAX_SAFE_INTEGER);
      const query = [...cleanText(params?.query ?? '')].slice(0, MAX_SEARCH_QUERY_LENGTH).join('');
      const q = searchKey(query);
      const qb = stripUmlauts(compareKey(query));
      // A query without a single letter or digit matches nothing (an empty LIKE pattern would match everything).
      if (query !== '' && q === '') return { items: [], total: 0, offset, limit, query };
      const total = listTotal.get({ userId, q, qb })?.n ?? 0;
      const items = listPage.all({ userId, q, qb, limit, offset }).map((row) => toCardDto(row, user.mode));
      return { items, total, offset, limit, query };
    },

    get(userId, cardId) {
      const user = queries.requireUser(userId);
      const row = queries.findCard(userId, cardId);
      if (!row) throw cardNotFound(cardId);
      return toCardDto(row, user.mode);
    },

    update(userId, cardId, patch) {
      const now = clock.now();
      return db
        .transaction((): CardDto => {
          const user = queries.requireUser(userId);
          const row = queries.findCard(userId, cardId);
          if (!row) throw cardNotFound(cardId);
          if (patch.foreign === undefined && patch.native === undefined) {
            throw new AppError('validation', 'foreign or native is required');
          }
          // No script detection and no swapping on edit: each side is validated on its own, `foreign` first.
          const foreign = patch.foreign === undefined ? row.foreign_text : validatedSide('foreign', patch.foreign);
          const native = patch.native === undefined ? row.native_text : validatedSide('native', patch.native);
          if (foreign === row.foreign_text && native === row.native_text) return toCardDto(row, user.mode);

          const foreignKey = compareKey(foreign);
          const nativeKey = compareKey(native);
          const twin = cardByKeys.get({ userId, foreignKey, nativeKey });
          if (twin && twin.id !== row.id) {
            const details: DuplicateCardDetails = { existingId: twin.id };
            throw new AppError('duplicate', `card ${twin.id} already has these texts`, details);
          }
          // Progress rows are kept: the usual edit is fixing a typo.
          updateCard.run({ userId, cardId, foreign, native, foreignKey, nativeKey, now });
          return toCardDto(
            { ...row, foreign_text: foreign, native_text: native, foreign_key: foreignKey, native_key: nativeKey, updated_at: now },
            user.mode,
          );
        })
        .immediate();
    },

    remove(userId, cardId) {
      return db
        .transaction((): CardDto => {
          const user = queries.requireUser(userId);
          const row = queries.findCard(userId, cardId);
          if (!row) throw cardNotFound(cardId);
          deleteCard.run({ userId, cardId });
          return toCardDto(row, user.mode);
        })
        .immediate();
    },
  };
}
