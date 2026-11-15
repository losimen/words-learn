// createTestApp() wraps app.inject(): every 2xx answer of the API, in every HTTP test, is parsed with the schema of its
// endpoint. These tests prove that the check bites — a helper that silently checked nothing would prove nothing.
import type { Stats } from '@words/core';
import { afterEach, describe, expect, it } from 'vitest';
import type { Services } from '../../src/contracts';
import { createTestApp, login, type TestApp } from './support';

let t: TestApp;
afterEach(() => t.close());

function withStats(change: (stats: Stats) => unknown): (services: Services) => Services {
  return (services) => ({ ...services, stats: { get: (userId) => change(services.stats.get(userId)) as Stats } });
}

describe('contract check of the HTTP tests', () => {
  it('passes a response that matches its schema', async () => {
    t = await createTestApp({ services: withStats((stats) => stats) });
    const res = await t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers });
    expect(res.statusCode).toBe(200);
  });

  it('fails a 200 body that carries a field the schema does not know', async () => {
    t = await createTestApp({ services: withStats((stats) => ({ ...stats, internalNote: 'x' })) });
    await expect(t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers })).rejects.toThrow();
  });

  it('fails a 200 body that violates the schema', async () => {
    t = await createTestApp({ services: withStats((stats) => ({ ...stats, week: stats.week.slice(1) })) });
    await expect(t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers })).rejects.toThrow();
  });

  it('fails a 200 body with a missing field', async () => {
    t = await createTestApp({ services: withStats(({ accuracy: _accuracy, ...rest }) => rest) });
    await expect(t.app.inject({ method: 'GET', url: '/api/stats', headers: login(t.h).headers })).rejects.toThrow();
  });

  it('does not judge error responses: they have their own envelope', async () => {
    t = await createTestApp();
    const res = await t.app.inject({ method: 'GET', url: '/api/stats' });
    expect(res.statusCode).toBe(401);
  });
});
