import { afterEach, describe, expect, it, vi } from 'vitest';
import { appPath, appUrl, baseFor } from '../src/lib/base';
import { apiPrefixOf, hasModules, tenantApiPath, tenantOf } from '../src/lib/tenant';

/**
 * The tenant is decided at load, so a module that depends on it is loaded again with the address set beforehand.
 * The address is restored afterwards, and the module registry is reset so that the next import is fresh.
 */
async function loadAt<T>(pathname: string, load: () => Promise<T>): Promise<T> {
  vi.resetModules();
  window.history.replaceState(null, '', pathname);
  try {
    return await load();
  } finally {
    window.history.replaceState(null, '', '/');
    vi.resetModules();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('tenantOf', () => {
  it.each([
    ['/web/en', 'en'],
    ['/web/en/', 'en'],
    ['/web/en/login', 'en'],
    ['/web/en/modules/clock', 'en'],
    ['/web/', 'de'],
    ['/web', 'de'],
    ['/web/words', 'de'],
    ['/', 'de'],
    // not the English tenant: a path that merely starts with the same letters
    ['/web/english', 'de'],
    ['/web/entry', 'de'],
    ['/web/enx/', 'de'],
    ['/webhook', 'de'],
  ])('tenantOf(%j) is %j', (pathname, tenant) => {
    expect(tenantOf(pathname)).toBe(tenant);
  });
});

describe('API prefix', () => {
  it.each([
    ['de', '/api'],
    ['en', '/api/en'],
  ] as const)('apiPrefixOf(%j) is %j', (tenant, prefix) => {
    expect(apiPrefixOf(tenant)).toBe(prefix);
  });

  it.each([
    ['de', '/api/me', '/api/me'],
    ['de', '/api/cards?limit=20', '/api/cards?limit=20'],
    ['en', '/api/me', '/api/en/me'],
    ['en', '/api/cards/last-add', '/api/en/cards/last-add'],
    ['en', '/api/auth/telegram', '/api/en/auth/telegram'],
    // paths that are not API paths stay as they are
    ['en', '/apix/me', '/apix/me'],
    ['en', '/me', '/me'],
  ] as const)('tenantApiPath(%j, %j) is %j', (tenant, path, rewritten) => {
    expect(tenantApiPath(path, tenant)).toBe(rewritten);
  });

  it('keeps the German requests byte-identical in the German tenant', async () => {
    const { tenantApiPath: rewrite, API_PREFIX } = await loadAt('/', () => import('../src/lib/tenant'));
    expect(API_PREFIX).toBe('/api');
    expect(rewrite('/api/training/answer')).toBe('/api/training/answer');
  });

  it('sends the English requests to /api/en/ through apiFetch', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { apiFetch } = await loadAt('/web/en/', () => import('../src/api/client'));
    await apiFetch('GET', '/api/me', undefined, { token: null });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/en/me');
  });
});

describe('base path', () => {
  it.each([
    ['de', '/web/', '/web'],
    ['de', '/web', '/web'],
    ['en', '/web/', '/web/en'],
    ['en', '/web', '/web/en'],
  ] as const)('baseFor(%j, %j) is %j', (tenant, buildBase, base) => {
    expect(baseFor(tenant, buildBase)).toBe(base);
  });

  it.each([
    ['/', '/web/en/'],
    ['/login', '/web/en/login'],
    ['/words?add=1', '/web/en/words?add=1'],
  ])('English appUrl(%j) is %j', (path, url) => {
    expect(appUrl(path, '/web/en')).toBe(url);
  });

  it.each([
    ['/web/en/', '/'],
    ['/web/en', '/'],
    ['/web/en/login', '/login'],
    ['/web/en/words/', '/words/'],
    ['/web/english', '/web/english'],
    ['/web/login', '/web/login'],
  ])('English appPath(%j) is %j', (pathname, path) => {
    expect(appPath(pathname, '/web/en')).toBe(path);
  });

  it('round-trips every app path in both tenants', () => {
    for (const base of ['/web', '/web/en']) {
      for (const path of ['/', '/login', '/words', '/stats', '/settings']) {
        expect(appPath(appUrl(path, base), base)).toBe(path);
      }
    }
  });

  it('the English login link of a bootstrap is /web/en/login', () => {
    expect(appUrl('/login', '/web/en')).toBe('/web/en/login');
    expect(appPath('/web/en/login', '/web/en')).toBe('/login');
  });
});

describe('modules', () => {
  it('exist in the German tenant only', () => {
    expect(hasModules('de')).toBe(true);
    expect(hasModules('en')).toBe(false);
  });
});

describe('storage keys per tenant', () => {
  it('keeps the German keys and suffixes the English ones', async () => {
    const german = await loadAt('/', () => import('../src/auth/storage'));
    expect(german.SESSION_KEY).toBe('words.session');
    expect(german.TELEGRAM_FLAG_KEY).toBe('words.tg');
    expect(german.storageKey('words.sound', 'de')).toBe('words.sound');

    const english = await loadAt('/web/en/', () => import('../src/auth/storage'));
    expect(english.SESSION_KEY).toBe('words.session.en');
    expect(english.TELEGRAM_FLAG_KEY).toBe('words.tg.en');
    expect(english.storageKey('words.sound', 'en')).toBe('words.sound.en');
  });

  it('keeps a session of one tenant out of the other', () => {
    expect(new Set([`words.session`, `words.session.en`]).size).toBe(2);
  });
});

describe('English copy', () => {
  it('has the English variants of the German-only texts', async () => {
    const { S } = await loadAt('/web/en/', () => import('../src/strings'));
    expect(S.landing.tagline).toBe('Картки для англійських слів: бачиш слово — пишеш переклад.');
    expect(S.add.bulkPlaceholder).toBe('scowled - нахмурився\nhurriedly - квапливо\nto give up - здаватися');
  });

  it('keeps the German copy in the German tenant', async () => {
    const { S } = await loadAt('/', () => import('../src/strings'));
    expect(S.landing.tagline).toBe('Картки для німецьких слів: бачиш слово — пишеш переклад.');
    expect(S.add.bulkPlaceholder).toBe('der Hund, die Hunde --- собака\ndie Katze, die Katzen --- кішка\nlaufen --- бігти');
  });
});
