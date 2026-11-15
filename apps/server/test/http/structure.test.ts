// The HTTP layer is an adapter: parse -> the service call of 7.3 -> return. These checks read the sources of src/http
// and pin the rules that no request can show: what the layer imports, and what it must never contain.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const HTTP_DIR = join(import.meta.dirname, '../../src/http');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : [path];
  });
}

const FILES = sourceFiles(HTTP_DIR).map((path) => ({
  name: relative(HTTP_DIR, path),
  source: readFileSync(path, 'utf8'),
}));
const ROUTES = FILES.filter((file) => file.name.startsWith('routes/'));

/** The source without comments, so that prose about a rule is not mistaken for a breach of it. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('layout', () => {
  it('consists of the files of section 2', () => {
    expect(FILES.map((file) => file.name).sort()).toEqual([
      'app.ts',
      'auth.ts',
      'rate-limit.ts',
      'routes/auth.ts',
      'routes/cards.ts',
      'routes/grammar.ts',
      'routes/meta.ts',
      'routes/settings.ts',
      'routes/stats.ts',
      'routes/training.ts',
      'static.ts',
      'validate.ts',
    ]);
  });
});

describe.each(FILES)('src/http/$name', ({ source }) => {
  it('imports nothing from bot/, services/ or db/', () => {
    expect(source).not.toMatch(/from '\.\.\/(\.\.\/)?(bot|services|db)\//);
    expect(source).not.toMatch(/from '\.\.\/(\.\.\/)?(bot|services|db)'/);
    expect(source).not.toMatch(/better-sqlite3|grammy/);
  });

  it('contains no SQL and opens no transaction', () => {
    expect(code(source)).not.toMatch(/\.prepare\(|\.transaction\(|\.pragma\(|\bSELECT\b|\bINSERT\b|\bUPDATE\b|\bDELETE FROM\b/);
  });

  it('calls no rule function of @words/core', () => {
    expect(code(source)).not.toMatch(
      /\b(parseCardText|parseCardLine|makeDraft|validateSide|looksLikeCardInput|hasWeakDash|checkAnswer|applyReview|pickNext|compareKey|tokenize|cleanText|cardStage|dayKey|computeStreak)\(/,
    );
  });

  it('has English text only, writes to no console and reads no environment', () => {
    expect(source).not.toMatch(/[а-яА-ЯіІїЇєЄґҐ]/);
    expect(code(source)).not.toMatch(/\bconsole\.|process\.env/);
  });

  it('sets no cookie, no CORS header, no X-Frame-Options and no frame-ancestors', () => {
    expect(code(source)).not.toMatch(/set-cookie|access-control-|x-frame-options|frame-ancestors/i);
  });

  it('uses extensionless relative imports', () => {
    expect(source).not.toMatch(/from '\.{1,2}\/[^']*\.(js|ts)'/);
  });
});

describe.each(ROUTES)('src/http/$name', ({ name, source }) => {
  it('takes the user id from the session and from nowhere else', () => {
    const calls = [...code(source).matchAll(/\b(cards|training|settings|users|stats|grammar)\.(\w+)\(\s*([^,)]+)/g)];
    if (name !== 'routes/meta.ts') expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect(call[3]?.trim(), call[0]).toBe('request.auth.userId');
    expect(code(source)).not.toMatch(/userId\s*[:=]\s*(request\.)?(body|query|params|headers)/);
  });

  it('validates every body, query and params through http/validate.ts', () => {
    const reads = [...code(source).matchAll(/request\.(body|query|params)\b/g)];
    const parsed = [...code(source).matchAll(/parse\(\w+, request\.(body|query|params)\)/g)];
    // The webhook hands the update over as it came (7.6): the one read that is not parsed.
    const unparsed = name === 'routes/meta.ts' ? 1 : 0;
    expect(reads.length - parsed.length).toBe(unparsed);
  });
});

describe('route handlers', () => {
  /** Routes registered in a file, and the calls it makes on a service (or on the bot runtime). */
  function countsOf(name: string): { routes: number; calls: number } {
    const source = code(ROUTES.find((file) => file.name === name)?.source ?? '');
    return {
      routes: [...source.matchAll(/\bapp\.(get|post|patch|delete)\(/g)].length,
      calls: [...source.matchAll(/\b(auth|users|settings|cards|training|grammar|stats|bot)\??\.(?!mode\b)\w+\(/g)].length,
    };
  }

  it('register the 24 endpoints of 7.3 and the 10 grammar endpoints of the modules', () => {
    const total = ROUTES.reduce((sum, file) => sum + countsOf(file.name).routes, 0);
    expect(total).toBe(34);
  });

  it.each(['routes/settings.ts', 'routes/cards.ts', 'routes/training.ts', 'routes/grammar.ts', 'routes/stats.ts'])('%s: one service call per route', (name) => {
    const { routes, calls } = countsOf(name);
    expect(routes).toBeGreaterThan(0);
    expect(calls).toBe(routes);
  });

  it('routes/auth.ts: one service call per route, and only GET /api/me makes two reads', () => {
    expect(countsOf('routes/auth.ts')).toEqual({ routes: 6, calls: 7 });
  });

  it('routes/meta.ts: health calls nothing, config asks the bot its name, the webhook verifies and hands over', () => {
    expect(countsOf('routes/meta.ts')).toEqual({ routes: 3, calls: 3 });
  });
});
