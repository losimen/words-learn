import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { HealthResponseSchema } from '@words/core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { WEB_BASE_PATH } from '../../src/config';
import { CONTENT_SECURITY_POLICY, isEntryRequest, isShellRequest, pathOf } from '../../src/http/static';
import { createTestApp, fail, ok, type Res, type TestApp } from './support';

const SHELL = '<!doctype html><html lang="uk"><head><title>Слова</title></head><body><div id="root"></div></body></html>';
const SCRIPT = 'console.log("app");';
const NESTED = '<!doctype html><title>nested</title>';

let webDist: string;
let emptyDist: string;

beforeAll(() => {
  webDist = mkdtempSync(join(tmpdir(), 'words-web-dist-'));
  mkdirSync(join(webDist, 'assets'));
  writeFileSync(join(webDist, 'index.html'), SHELL);
  writeFileSync(join(webDist, 'assets', 'app.js'), SCRIPT);
  writeFileSync(join(webDist, 'assets', 'app.css'), 'body{}');
  writeFileSync(join(webDist, 'scheme.js'), 'document.documentElement.dataset.scheme = "light";');
  writeFileSync(join(webDist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  mkdirSync(join(webDist, 'sub'));
  writeFileSync(join(webDist, 'sub', 'index.html'), NESTED);

  emptyDist = mkdtempSync(join(tmpdir(), 'words-web-empty-'));
  mkdirSync(join(emptyDist, 'assets'));
  writeFileSync(join(emptyDist, 'assets', 'app.js'), SCRIPT);
});

afterAll(() => {
  rmSync(webDist, { recursive: true, force: true });
  rmSync(emptyDist, { recursive: true, force: true });
});

let t: TestApp;
afterEach(() => t.close());

function get(url: string, headers: Record<string, string> = {}, method: 'GET' | 'HEAD' | 'POST' = 'GET'): Promise<Res> {
  return t.app.inject({ method, url, headers });
}

function expectShell(res: Res): void {
  expect(res.statusCode).toBe(200);
  expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
  expect(res.headers['cache-control']).toBe('no-cache');
  expect(res.headers['content-security-policy']).toBe(CONTENT_SECURITY_POLICY);
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.headers['referrer-policy']).toBe('no-referrer');
  expect(res.headers['x-frame-options']).toBeUndefined();
  expect(res.body).toBe(SHELL);
}

function expectRedirect(res: Res, location: string): void {
  expect(res.statusCode).toBe(302);
  expect(res.headers.location).toBe(location);
  expect(res.headers['cache-control']).toBe('no-cache');
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.headers['referrer-policy']).toBe('no-referrer');
  expect(res.headers['x-frame-options']).toBeUndefined();
  expect(res.body).toBe('');
}

describe('static files and the SPA fallback', () => {
  it.each(['/web/', '/web/words', '/web/login', '/web/stats', '/web/settings', '/web/words/', '/web/any/deep/path', '/web/api', '/web/tg', '/web/assets'])(
    '%s is the HTML shell: 200, no-cache',
    async (url) => {
      t = await createTestApp({ webDist });
      expectShell(await get(url));
    },
  );

  it.each([
    ['/', '/web/'],
    ['/web', '/web/'],
    ['/?tgWebAppStartParam=web', '/web/?tgWebAppStartParam=web'],
    ['/web?a=1&b=2', '/web/?a=1&b=2'],
  ])('%s leads to the web app: 302 to %s', async (url, location) => {
    t = await createTestApp({ webDist });
    expectRedirect(await get(url), location);
    expectRedirect(await get(url, {}, 'HEAD'), location);
    // Decided by the path alone, like the shell.
    expectRedirect(await get(url, { accept: 'application/json' }), location);
  });

  it.each(['/words', '/login', '/stats', '/settings', '/any/deep/path', '/api', '/tg', '/assets', '/webx', '/website/', '/index.html', '/scheme.js', '/assets/app.js', '/sub/index.html'])(
    '%s is outside /web/: the JSON 404, never the shell or a file',
    async (url) => {
      t = await createTestApp({ webDist });

      const res = await get(url, { accept: 'text/html' });

      fail(res, 404, 'not_found');
      expect(res.headers['content-security-policy']).toBeUndefined();
    },
  );

  it.each(['/web/', '/web/words', '/web/login'])('%s is served identically with Accept: text/html, with Accept: */* and without Accept', async (url) => {
    t = await createTestApp({ webDist });

    const asBrowser = await get(url, { accept: 'text/html,application/xhtml+xml' });
    const asCurl = await get(url, { accept: '*/*' });
    const asJsonClient = await get(url, { accept: 'application/json' });
    const withoutAccept = await get(url);

    expect(withoutAccept.raw.req.headers.accept).toBeUndefined();
    for (const res of [asBrowser, asCurl, asJsonClient, withoutAccept]) expectShell(res);
    const comparable = (res: Res): unknown => ({ status: res.statusCode, body: res.body, headers: { ...res.headers, date: undefined } });
    expect(comparable(asBrowser)).toEqual(comparable(withoutAccept));
    expect(comparable(asCurl)).toEqual(comparable(withoutAccept));
  });

  it('the shell ignores the query and does not depend on it', async () => {
    t = await createTestApp({ webDist });
    expectShell(await get('/web/login?next=/words&v=1.2'));
    expectShell(await get('/web/?tgWebAppStartParam=web'));
  });

  it('the Content-Security-Policy is the one of 7.5: Telegram is the only foreign script origin, no frame-ancestors', async () => {
    t = await createTestApp({ webDist });

    const policy = String((await get('/web/')).headers['content-security-policy']);

    expect(policy).toBe(
      "default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
    );
    expect(policy).toContain("script-src 'self' https://telegram.org");
    expect(policy).not.toContain('frame-ancestors');
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('/web/assets/app.js is 200 and immutable', async () => {
    t = await createTestApp({ webDist });

    const res = await get('/web/assets/app.js');

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/^(application|text)\/javascript; charset=utf-8$/);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-security-policy']).toBeUndefined();
    expect(res.body).toBe(SCRIPT);

    const css = await get('/web/assets/app.css');
    expect(css.headers['content-type']).toBe('text/css; charset=utf-8');
    expect(css.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    // The policy belongs to HTML only, not to every text/* response.
    expect(css.headers['content-security-policy']).toBeUndefined();
  });

  it('a directory is never answered with its own index file: only the root shell is a page', async () => {
    t = await createTestApp({ webDist });

    expectShell(await get('/web/sub'));
    expectShell(await get('/web/sub/'));

    const file = await get('/web/sub/index.html');
    expect(file.statusCode).toBe(200);
    expect(file.body).toBe(NESTED);
    expect(file.headers['cache-control']).toBe('no-cache');
    expect(file.headers['content-security-policy']).toBe(CONTENT_SECURITY_POLICY);
  });

  it('every other file is no-cache', async () => {
    t = await createTestApp({ webDist });

    const script = await get('/web/scheme.js');
    expect(script.statusCode).toBe(200);
    expect(script.headers['cache-control']).toBe('no-cache');
    expect(script.headers['content-type']).toMatch(/javascript/);

    const icon = await get('/web/favicon.svg');
    expect(icon.statusCode).toBe(200);
    expect(icon.headers['cache-control']).toBe('no-cache');
    expect(icon.headers['content-type']).toBe('image/svg+xml');

    expectShell(await get('/web/index.html'));
  });

  it('a file that is still fresh is revalidated with 304', async () => {
    t = await createTestApp({ webDist });
    const first = await get('/web/');
    const etag = String(first.headers.etag);
    expect(etag).not.toBe('undefined');

    const second = await get('/web/', { 'if-none-match': etag });

    expect(second.statusCode).toBe(304);
    expect(second.body).toBe('');
    expect(second.headers['cache-control']).toBe('no-cache');
  });

  it.each([
    '/web/assets/missing.js',
    '/web/robots.txt',
    '/web/favicon.ico',
    '/web/assets/',
    '/web/assets/deep/x',
    '/web/.env',
    '/web/words/file.json',
    '/robots.txt',
    '/favicon.ico',
    '/.env',
    '/api/nope',
    '/api/',
    '/api/tg/webhook',
    '/api/tg/x',
    '/tg/webhook',
  ])(
    '%s is the JSON 404',
    async (url) => {
      t = await createTestApp({ webDist });

      const res = await get(url);

      fail(res, 404, 'not_found');
      expect(res.headers['content-security-policy']).toBeUndefined();
      expect(res.headers['x-frame-options']).toBeUndefined();
    },
  );

  it('the JSON 404 does not depend on the Accept header either', async () => {
    t = await createTestApp({ webDist });
    fail(await get('/api/nope', { accept: 'text/html' }), 404, 'not_found');
    fail(await get('/web/robots.txt', { accept: 'text/html' }), 404, 'not_found');
    fail(await get('/web/assets/missing.js', { accept: 'text/html' }), 404, 'not_found');
  });

  it('HEAD of a page is the shell without a body; other methods are the JSON 404', async () => {
    t = await createTestApp({ webDist });

    const head = await get('/web/words', {}, 'HEAD');
    expect(head.statusCode).toBe(200);
    expect(head.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(head.headers['cache-control']).toBe('no-cache');
    expect(head.headers['content-security-policy']).toBe(CONTENT_SECURITY_POLICY);
    expect(head.body).toBe('');

    fail(await get('/web/words', {}, 'POST'), 404, 'not_found');
    fail(await get('/web/', {}, 'POST'), 404, 'not_found');
    fail(await get('/web', {}, 'POST'), 404, 'not_found');
    fail(await get('/', {}, 'POST'), 404, 'not_found');
  });

  it('the API keeps working next to the static files, with its own cache header', async () => {
    t = await createTestApp({ webDist });

    const res = await get('/api/health');

    ok(res, HealthResponseSchema);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['content-security-policy']).toBeUndefined();
  });

  it('never sends X-Frame-Options, whatever is served', async () => {
    t = await createTestApp({ webDist });
    for (const url of ['/', '/web', '/web/', '/web/words', '/web/index.html', '/web/assets/app.js', '/web/scheme.js', '/web/robots.txt', '/words', '/api/health', '/api/nope', '/api/me']) {
      const res = await get(url);
      expect(res.headers['x-frame-options'], url).toBeUndefined();
      expect(String(res.headers['content-security-policy'] ?? ''), url).not.toContain('frame-ancestors');
    }
  });

  it('serves nothing but the files of the web build and the shell', async () => {
    t = await createTestApp({ webDist });
    const outside = [
      '/../package.json',
      '/%2e%2e/package.json',
      '/..%2fpackage.json',
      '/web/../package.json',
      '/web/assets/../../package.json',
      '/web/%2e%2e/package.json',
      '/web/assets/%2e%2e/%2e%2e/etc/passwd',
      '/web/..%2fpackage.json',
      '/web/..%2f..%2fetc/passwd',
    ];
    for (const url of outside) {
      const res = await get(url);
      // A path without a dot in its last segment is a page of the SPA; everything else is an error.
      if (res.statusCode === 200) expect(res.body, url).toBe(SHELL);
      else expect([400, 403, 404], url).toContain(res.statusCode);
    }
  });

  it('accepts a relative directory', async () => {
    t = await createTestApp({ webDist: relative(process.cwd(), webDist) });
    expectShell(await get('/web/'));
    expect((await get('/web/assets/app.js')).statusCode).toBe(200);
  });
});

describe('without a web build', () => {
  it('webDist: null -> /web/ is the JSON 404, / does not redirect and no file is served', async () => {
    t = await createTestApp({ webDist: null });
    fail(await get('/web/'), 404, 'not_found');
    fail(await get('/'), 404, 'not_found');
    fail(await get('/web'), 404, 'not_found');
    fail(await get('/web/words', { accept: 'text/html' }), 404, 'not_found');
    fail(await get('/web/assets/app.js'), 404, 'not_found');
    ok(await get('/api/health'), HealthResponseSchema);
  });

  it('a directory without index.html -> API only, nothing of it is served', async () => {
    t = await createTestApp({ webDist: emptyDist });
    fail(await get('/web/'), 404, 'not_found');
    fail(await get('/'), 404, 'not_found');
    fail(await get('/web/assets/app.js'), 404, 'not_found');
    ok(await get('/api/health'), HealthResponseSchema);
  });

  it('a directory that does not exist -> API only', async () => {
    t = await createTestApp({ webDist: join(emptyDist, 'missing') });
    fail(await get('/web/'), 404, 'not_found');
    ok(await get('/api/health'), HealthResponseSchema);
  });
});

describe('WEB_BASE_PATH', () => {
  it('is /web/, the `base` of apps/web/vite.config.ts', () => {
    const viteConfig = readFileSync(new URL('../../../web/vite.config.ts', import.meta.url), 'utf8');
    expect(WEB_BASE_PATH).toBe('/web/');
    expect(viteConfig).toContain(`base: '${WEB_BASE_PATH}',`);
  });
});

describe('isShellRequest', () => {
  it.each([
    ['GET', '/web/'],
    ['GET', '/web/words'],
    ['GET', '/web/login'],
    ['HEAD', '/web/words'],
    ['GET', '/web/words/'],
    ['GET', '/web/a/b/c'],
    ['GET', '/web/v1.2/page'],
    ['GET', '/web/login?next=a.b'],
    ['GET', '/web/api'],
    ['GET', '/web/api/cards'],
    ['GET', '/web/assets'],
  ])('%s %s -> shell', (method, url) => {
    expect(isShellRequest(method, url)).toBe(true);
  });

  it.each([
    ['GET', '/'],
    ['GET', '/web'],
    ['GET', '/words'],
    ['GET', '/login'],
    ['GET', '/a/b/c'],
    ['GET', '/webx/y'],
    ['GET', '/website'],
    ['GET', '/api'],
    ['GET', '/api/'],
    ['GET', '/api/cards'],
    ['GET', '/api/nope?x=1'],
    ['GET', '/api/tg/webhook'],
    ['GET', '/tg/webhook'],
    ['GET', '/assets/app.js'],
    ['GET', '/web/assets/missing.js'],
    ['GET', '/web/assets/chunk'],
    ['GET', '/web/robots.txt'],
    ['GET', '/web/favicon.ico'],
    ['GET', '/web/words/export.csv'],
    ['GET', '/web/.well-known'],
    ['GET', '/web/file.'],
    ['POST', '/web/'],
    ['PUT', '/web/words'],
    ['DELETE', '/web/words'],
    ['OPTIONS', '/web/words'],
    ['get', '/web/words'],
  ])('%s %s -> not the shell', (method, url) => {
    expect(isShellRequest(method, url)).toBe(false);
  });
});

describe('isEntryRequest', () => {
  it.each([
    ['GET', '/'],
    ['HEAD', '/'],
    ['GET', '/web'],
    ['HEAD', '/web'],
    ['GET', '/?a=1'],
    ['GET', '/web?a=1'],
  ])('%s %s -> redirected to the web app', (method, url) => {
    expect(isEntryRequest(method, url)).toBe(true);
  });

  it.each([
    ['GET', '/web/'],
    ['GET', '/web/words'],
    ['GET', '/webx'],
    ['GET', '/words'],
    ['GET', '/api'],
    ['GET', '/api/health'],
    ['GET', ''],
    ['POST', '/'],
    ['POST', '/web'],
    ['get', '/'],
  ])('%s %s -> not an entry', (method, url) => {
    expect(isEntryRequest(method, url)).toBe(false);
  });
});

describe('pathOf', () => {
  it.each([
    ['/api/cards?query=secret', '/api/cards'],
    ['/api/cards', '/api/cards'],
    ['/?a=1?b=2', '/'],
    ['/a?', '/a'],
    ['', ''],
  ])('%j -> %j', (url, path) => {
    expect(pathOf(url)).toBe(path);
  });
});
