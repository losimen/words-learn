import { describe, expect, it } from 'vitest';
import { appPath, appUrl, baseOf } from '../src/lib/base';

describe('base path', () => {
  it.each([
    ['/web/', '/web'],
    ['/web', '/web'],
    ['/', ''],
    ['', ''],
    ['/a/b/', '/a/b'],
  ])('baseOf(%j) is %j', (baseUrl, base) => {
    expect(baseOf(baseUrl)).toBe(base);
  });

  it.each([
    ['/', '/web/'],
    ['/login', '/web/login'],
    ['/words?add=1', '/web/words?add=1'],
  ])('appUrl(%j) under /web is %j', (path, url) => {
    expect(appUrl(path, '/web')).toBe(url);
  });

  it.each([
    ['/web/', '/'],
    ['/web', '/'],
    ['/web/login', '/login'],
    ['/web/words/', '/words/'],
    // not ours: another product of the same domain, or a path that merely starts with the same letters
    ['/webhook', '/webhook'],
    ['/login', '/login'],
    ['/', '/'],
  ])('appPath(%j) under /web is %j', (pathname, path) => {
    expect(appPath(pathname, '/web')).toBe(path);
  });

  it('is the identity without a base path (unit tests run at the origin)', () => {
    expect(appUrl('/login', '')).toBe('/login');
    expect(appPath('/login', '')).toBe('/login');
    expect(appPath('/', '')).toBe('/');
  });

  it('round-trips every app path', () => {
    for (const path of ['/', '/login', '/words', '/stats', '/settings']) expect(appPath(appUrl(path, '/web'), '/web')).toBe(path);
  });
});
