import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { GrammarExerciseKindSchema } from '@words/core';
import type { Db } from '../../src/contracts';
import { migrate, openDatabase } from '../../src/db/database';
import { MIGRATIONS } from '../../src/db/migrations';
import { createServices, systemDeps } from '../../src/services';
import { createHarness, seedCards, seedUser } from '../helpers/harness';
import type { Harness } from '../helpers/harness';
import { ask, answerRight, questionOf, rowCount } from './support';

const TABLES = [
  'add_batches',
  'auth_sessions',
  'bot_state',
  'cards',
  'daily_stats',
  'grammar_attempts',
  'grammar_rounds',
  'grammar_settings',
  'login_tokens',
  'module_reconciles',
  'progress',
  'training_sessions',
  'users',
];

/** Recreates `users` the way a later migration would widen its CHECK: create new -> copy -> drop -> rename. */
const REBUILD_USERS = `
  CREATE TABLE users_new (
    id            INTEGER PRIMARY KEY,
    first_name    TEXT    NOT NULL DEFAULT '',
    username      TEXT,
    language_code TEXT,
    foreign_lang  TEXT    NOT NULL DEFAULT 'de',
    native_lang   TEXT    NOT NULL DEFAULT 'uk',
    mode          TEXT    NOT NULL DEFAULT 'random'
                  CHECK (mode IN ('random', 'foreign_to_native', 'native_to_foreign', 'listening')),
    timezone      TEXT    NOT NULL,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL
  ) STRICT;
  INSERT INTO users_new SELECT * FROM users;
  DROP TABLE users;
  ALTER TABLE users_new RENAME TO users;
`;

const userVersion = (db: Db): number => db.pragma('user_version', { simple: true }) as number;
const foreignKeys = (db: Db): number => db.pragma('foreign_keys', { simple: true }) as number;
const tableNames = (db: Db): string[] =>
  db
    .prepare<[], { name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);

/** A harness whose user 7 owns two cards, one of them with progress, plus a running session. */
function seeded(): Harness {
  const h = createHarness();
  seedUser(h);
  seedCards(h, 7, ['der Hund --- собака', 'die Katze --- кішка']);
  answerRight(h, 7);
  return h;
}

describe('database', () => {
  const cleanup: Array<() => void> = [];
  afterEach(() => {
    for (const fn of cleanup.splice(0)) fn();
  });

  function tempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'words-db-'));
    cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
  }

  it('migrations bring a fresh database to user_version 8 with every table of the schema', () => {
    const db = openDatabase(':memory:');
    cleanup.push(() => db.close());
    expect(MIGRATIONS).toHaveLength(8);
    expect(userVersion(db)).toBe(8);
    expect(tableNames(db)).toEqual(TABLES);
  });

  it('applies the pragmas of 5.1 and creates the directory of a file database', () => {
    const path = join(tempDir(), 'nested', 'deeper', 'words.db');
    const db = openDatabase(path);
    cleanup.push(() => db.close());
    expect(existsSync(path)).toBe(true);
    expect(db.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(db.pragma('busy_timeout', { simple: true })).toBe(5000);
    expect(db.pragma('synchronous', { simple: true })).toBe(1); // NORMAL
    expect(foreignKeys(db)).toBe(1);
  });

  it('running the migrations a second time is a no-op', () => {
    const h = seeded();
    cleanup.push(() => h.close());
    migrate(h.db, MIGRATIONS);
    expect(userVersion(h.db)).toBe(8);
    expect(foreignKeys(h.db)).toBe(1);
    expect(rowCount(h, 'cards')).toBe(2);
    expect(rowCount(h, 'progress')).toBe(1);
  });

  it('opening an existing database file again keeps its data and its version', () => {
    const path = join(tempDir(), 'words.db');
    const first = openDatabase(path);
    first.prepare("INSERT INTO users (id, timezone, created_at, updated_at) VALUES (7, 'Europe/Kyiv', 1, 1)").run();
    first.close();

    const second = openDatabase(path);
    cleanup.push(() => second.close());
    expect(userVersion(second)).toBe(8);
    expect(second.prepare('SELECT id FROM users').all()).toEqual([{ id: 7 }]);
  });

  it('a database file carries everything over a restart: cards, progress, the running session, the web session (production dependencies)', () => {
    const path = join(tempDir(), 'words.db');
    const defaults = createHarness();
    const config = { ...defaults.config, databasePath: path };
    defaults.close();

    const before = openDatabase(path);
    let s = createServices(systemDeps(before, config));
    s.users.upsertFromTelegram({ id: 7, firstName: 'Тест' });
    s.settings.setMode(7, 'foreign_to_native');
    s.cards.add(7, { kind: 'text', text: 'der Hund, die Hunde --- собака\ndie Katze, die Katzen --- кішка' });
    const first = questionOf(s.training.start(7, 'web'));
    expect(first.id).toMatch(/^[a-z0-9]{10}$/);
    const answered = s.training.answer(7, 'web', { questionId: first.id, answer: 'собака' });
    const current = questionOf(answered.state);
    const login = s.auth.loginWithLinkToken(s.auth.issueLoginLink(7).token);
    s.botState.setPrompt(7, 10, current.id);
    before.close();

    const after = openDatabase(path);
    cleanup.push(() => after.close());
    s = createServices(systemDeps(after, config));
    expect(s.cards.list(7).items.map((c) => c.foreign)).toEqual(['die Katze, die Katzen', 'der Hund, die Hunde']);
    expect(questionOf(s.training.getState(7, 'web'))).toEqual(current);
    // The answer recorded before the restart is still known: a repeated submission is replayed, not graded again.
    expect(s.training.answer(7, 'web', { questionId: first.id, answer: 'щось інше' })).toMatchObject({ replayed: true, outcome: answered.outcome });
    expect(s.stats.get(7).allTime).toEqual({ answers: 1, correct: 1, almost: 0, wrong: 0 });
    expect(s.auth.authenticate(login.token)).toMatchObject({ userId: 7, kind: 'browser' });
    expect(s.botState.get(7)).toMatchObject({ promptMessageId: 10, promptQuestionId: current.id, promptFirstMessageId: 10 });
    // ... and the session simply goes on.
    expect(s.training.answer(7, 'web', { questionId: current.id, answer: 'кішка' })).toMatchObject({ replayed: false, outcome: { verdict: 'correct' } });
  });

  it('refuses a database that is newer than the code', () => {
    const db = new Database(':memory:');
    cleanup.push(() => db.close());
    db.pragma('user_version = 9');
    expect(() => migrate(db, MIGRATIONS)).toThrow('Database schema version 9 is newer than this build (8)');
    expect(tableNames(db)).toEqual([]);

    const path = join(tempDir(), 'words.db');
    const file = openDatabase(path);
    file.pragma('user_version = 9');
    file.close();
    expect(() => openDatabase(path)).toThrow(/newer than this build/);
  });

  it('leaves foreign keys on: deleting a card deletes its progress', () => {
    const h = seeded();
    cleanup.push(() => h.close());
    expect(foreignKeys(h.db)).toBe(1);
    expect(rowCount(h, 'progress')).toBe(1);
    h.db.prepare('DELETE FROM cards').run();
    expect(rowCount(h, 'progress')).toBe(0);
  });

  it('leaves foreign keys on: deleting a user cascades to every table', () => {
    const h = seeded();
    cleanup.push(() => h.close());
    const link = h.services.auth.issueLoginLink(7);
    h.services.auth.loginWithLinkToken(link.token);
    h.services.auth.issueLoginLink(7);
    h.services.botState.setList(7, { ctx: 'abc123', query: '', offset: 0 });
    ask(h, 7, 'bot');
    // A grammar round on the web (its answer is an attempt) and a grammar prompt of the bot.
    const round = h.services.grammar.start(7, 'web', { topic: 'modal-verbs', exercise: 'sentences' });
    if (round.status !== 'active') throw new Error('expected an active grammar round');
    h.services.grammar.answer(7, 'web', { itemId: round.current.itemId, answer: 'zzz' });
    h.services.botState.setGrammarPrompt(7, 'mv-s-000', 1);
    h.services.grammar.setVariant(7, 'clock', 'official');
    h.services.cards.reconcileModuleSplits([]); // marks the user: the one table only the startup step writes
    for (const table of TABLES) expect(rowCount(h, table), table).toBeGreaterThan(0);

    h.db.prepare('DELETE FROM users WHERE id = 7').run();
    for (const table of TABLES) expect(rowCount(h, table), table).toBe(0);
  });

  it('a failing migration leaves user_version and the schema unchanged', () => {
    const h = seeded();
    cleanup.push(() => h.close());
    const broken = 'CREATE TABLE extra (id INTEGER PRIMARY KEY) STRICT; INSERT INTO no_such_table VALUES (1);';
    expect(() => migrate(h.db, [...MIGRATIONS, broken])).toThrow(/no_such_table/);
    expect(userVersion(h.db)).toBe(8);
    expect(tableNames(h.db)).toEqual(TABLES);
    expect(foreignKeys(h.db)).toBe(1);
    expect(rowCount(h, 'cards')).toBe(2);
  });

  it('runs migrations with foreign keys off: rebuilding `users` keeps the cards and their progress', () => {
    const h = seeded();
    cleanup.push(() => h.close());

    migrate(h.db, [...MIGRATIONS, REBUILD_USERS]);

    expect(userVersion(h.db)).toBe(9);
    expect(foreignKeys(h.db)).toBe(1);
    expect(rowCount(h, 'users')).toBe(1);
    expect(rowCount(h, 'cards')).toBe(2);
    expect(rowCount(h, 'progress')).toBe(1);
    expect(rowCount(h, 'training_sessions')).toBe(1);
    expect(h.db.pragma('foreign_key_check')).toEqual([]);
    // The references of the child tables now point at the rebuilt table: the cascade still works.
    expect(h.services.cards.list(7).total).toBe(2);
    h.db.prepare('DELETE FROM users WHERE id = 7').run();
    expect(rowCount(h, 'cards')).toBe(0);
  });

  it('the same rebuild with foreign keys ON would silently empty the child tables (why the runner switches them off)', () => {
    const h = seeded();
    cleanup.push(() => h.close());
    expect(foreignKeys(h.db)).toBe(1);
    h.db.exec(REBUILD_USERS);
    expect(rowCount(h, 'users')).toBe(1);
    expect(rowCount(h, 'cards')).toBe(0);
    expect(rowCount(h, 'progress')).toBe(0);
  });

  it('a migration that leaves orphans throws, changes neither user_version nor the data, and leaves foreign keys on', () => {
    const h = seeded();
    cleanup.push(() => h.close());
    migrate(h.db, [...MIGRATIONS, REBUILD_USERS]);

    const orphaning = 'DELETE FROM users;';
    expect(() => migrate(h.db, [...MIGRATIONS, REBUILD_USERS, orphaning])).toThrow(/Migration 10 leaves \d+ broken foreign key reference\(s\)/);

    expect(userVersion(h.db)).toBe(9);
    expect(foreignKeys(h.db)).toBe(1);
    expect(rowCount(h, 'users')).toBe(1);
    expect(rowCount(h, 'cards')).toBe(2);
    expect(rowCount(h, 'progress')).toBe(1);
  });

  it('migration 5 keeps the grammar rows and their ids, and accepts the pictures exercise', () => {
    const db = new Database(':memory:');
    cleanup.push(() => db.close());
    migrate(db, MIGRATIONS.slice(0, 4));
    db.prepare("INSERT INTO users (id, timezone, created_at, updated_at) VALUES (7, 'UTC', 0, 0)").run();
    db.prepare(
      "INSERT INTO grammar_rounds (user_id, surface, topic, exercise, weak_only, state_json, started_at, updated_at) VALUES (7, 'web', 'modal-verbs', 'table', 0, '{}', 1, 2)",
    ).run();
    db.prepare(
      "INSERT INTO grammar_attempts (id, user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at) VALUES (41, 7, 'bot', 'modal-verbs', 'sentences', 'mv-s-000', 'können:0', 'wrong', 0, 3)",
    ).run();

    migrate(db, MIGRATIONS.slice(0, 5));

    expect(userVersion(db)).toBe(5);
    expect(db.prepare('SELECT exercise, updated_at FROM grammar_rounds').all()).toEqual([{ exercise: 'table', updated_at: 2 }]);
    expect(db.prepare('SELECT id, item_id FROM grammar_attempts').all()).toEqual([{ id: 41, item_id: 'mv-s-000' }]);
    db.prepare(
      "INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at) VALUES (7, 'web', 'emotions', 'pictures', 'em-p-000', 'nervös:0', 'correct', 0, 4)",
    ).run();
    expect(() =>
      db.prepare(
        "INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at) VALUES (7, 'web', 'emotions', 'nope', 'x', 'x:0', 'correct', 0, 4)",
      ).run(),
    ).toThrow(/CHECK/);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });

  it('migration 7 keeps the grammar rows and their ids, accepts any exercise kind, rejects \'\'', () => {
    const db = new Database(':memory:');
    cleanup.push(() => db.close());
    migrate(db, MIGRATIONS.slice(0, 6));
    db.prepare("INSERT INTO users (id, timezone, created_at, updated_at) VALUES (7, 'UTC', 0, 0)").run();
    db.prepare(
      "INSERT INTO grammar_rounds (user_id, surface, topic, exercise, weak_only, state_json, started_at, updated_at) VALUES (7, 'web', 'emotions', 'pictures', 1, '{}', 1, 2)",
    ).run();
    db.prepare(
      "INSERT INTO grammar_attempts (id, user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at) VALUES (41, 7, 'bot', 'modal-verbs', 'sentences', 'mv-s-000', 'können:0', 'wrong', 1, 3)",
    ).run();

    migrate(db, MIGRATIONS);

    expect(userVersion(db)).toBe(8);
    expect(db.prepare('SELECT exercise, weak_only, updated_at FROM grammar_rounds').all()).toEqual([{ exercise: 'pictures', weak_only: 1, updated_at: 2 }]);
    expect(db.prepare('SELECT id, item_id, revealed FROM grammar_attempts').all()).toEqual([{ id: 41, item_id: 'mv-s-000', revealed: 1 }]);
    const insert = (exercise: string) =>
      db.prepare(
        "INSERT INTO grammar_attempts (user_id, surface, topic, exercise, item_id, form_key, verdict, revealed, asked_at) VALUES (7, 'web', 'clock', ?, 'uz-k-1115-i', 'i:viertel-nach:0', 'correct', 0, 4)",
      ).run(exercise);
    // every kind of the API is accepted (the code checks them), an empty one is not
    for (const kind of GrammarExerciseKindSchema.options) insert(kind);
    expect(() => insert('')).toThrow(/CHECK/);
    // the ids go on after the kept ones; the indexes are back
    expect((db.prepare('SELECT max(id) AS id FROM grammar_attempts').get() as { id: number }).id).toBe(41 + GrammarExerciseKindSchema.options.length);
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'grammar_attempts' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    expect(indexes).toEqual([{ name: 'grammar_attempts_form' }, { name: 'grammar_attempts_item' }]);
    // the variant setting: one row per user and topic, never empty
    db.prepare("INSERT INTO grammar_settings (user_id, topic, variant, updated_at) VALUES (7, 'clock', 'official', 5)").run();
    expect(() => db.prepare("INSERT INTO grammar_settings (user_id, topic, variant, updated_at) VALUES (7, 'clock', 'informal', 6)").run()).toThrow(/UNIQUE|PRIMARY/);
    expect(() => db.prepare("INSERT INTO grammar_settings (user_id, topic, variant, updated_at) VALUES (7, 'imperative', '', 6)").run()).toThrow(/CHECK/);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });
});
