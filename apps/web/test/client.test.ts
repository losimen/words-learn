import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, setToken, setUnauthorizedHandler } from '../src/api/client';
import { authTelegram, getConfig, logout } from '../src/api/endpoints';

const fetchMock = vi.fn<typeof fetch>();

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const errorBody = (code: string, details?: unknown) => ({ error: { code, message: `${code} happened`, details } });

/** The headers of the n-th request (1-based) as a plain object. */
function headersOf(call: number): Record<string, string> {
  const init = fetchMock.mock.calls[call - 1]?.[1];
  return (init?.headers ?? {}) as Record<string, string>;
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('expected the request to fail');
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setToken(null);
  setUnauthorizedHandler(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiFetch', () => {
  it('sends the bearer header only when a token is set', async () => {
    fetchMock.mockImplementation(async () => json(200, { ok: true }));
    await apiFetch('GET', '/api/health');
    expect(headersOf(1).Authorization).toBeUndefined();

    setToken('abc_DEF-0123456789xyz');
    await apiFetch('GET', '/api/me');
    expect(headersOf(2).Authorization).toBe('Bearer abc_DEF-0123456789xyz');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/me');
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('GET');
  });

  it('sends no Content-Type and no body without a body', async () => {
    fetchMock.mockImplementation(async () => json(200, { status: 'idle' }));
    await apiFetch('POST', '/api/training/start');
    expect(headersOf(1)['Content-Type']).toBeUndefined();
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBeUndefined();
  });

  it('sends JSON with a body', async () => {
    fetchMock.mockImplementation(async () => json(200, { removed: 2 }));
    await expect(apiFetch('POST', '/api/cards/undo', { batchId: 12 })).resolves.toEqual({ removed: 2 });
    expect(headersOf(1)['Content-Type']).toBe('application/json');
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"batchId":12}');
  });

  it('resolves undefined for 204', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 204 }));
    await expect(apiFetch('DELETE', '/api/cards/41')).resolves.toBeUndefined();
  });

  it('turns an error body into an ApiError with status, code and details', async () => {
    fetchMock.mockImplementation(async () => json(400, errorBody('validation', { field: 'foreign', reason: 'empty_side' })));
    const error = await failure(apiFetch('PATCH', '/api/cards/41', { foreign: '   ' }));
    expect(error.status).toBe(400);
    expect(error.code).toBe('validation');
    expect(error.message).toBe('validation happened');
    expect(error.details).toEqual({ field: 'foreign', reason: 'empty_side' });
  });

  it('reports an unparsable error body as "internal"', async () => {
    fetchMock.mockImplementation(async () => new Response('<html>Bad Gateway</html>', { status: 502 }));
    const error = await failure(apiFetch('GET', '/api/stats'));
    expect(error.status).toBe(502);
    expect(error.code).toBe('internal');
  });

  it('reports a rejected fetch as a network error with status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await failure(apiFetch('GET', '/api/training'));
    expect(error.status).toBe(0);
    expect(error.code).toBe('network');
  });

  it('reports a 429 as rate_limited', async () => {
    fetchMock.mockImplementation(async () => json(429, errorBody('rate_limited')));
    const error = await failure(apiFetch('GET', '/api/cards'));
    expect(error.status).toBe(429);
    expect(error.code).toBe('rate_limited');
  });
});

describe('401 handling', () => {
  it('calls the handler once and retries the request once with the new token', async () => {
    setToken('old-token-0123456789abc');
    const handler = vi.fn(async () => {
      setToken('new-token-0123456789abc');
      return true;
    });
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementationOnce(async () => json(401, errorBody('unauthorized'))).mockImplementationOnce(async () => json(200, { removed: 1 }));

    await expect(apiFetch('POST', '/api/cards/undo', { batchId: 3 })).resolves.toEqual({ removed: 1 });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(headersOf(1).Authorization).toBe('Bearer old-token-0123456789abc');
    expect(headersOf(2).Authorization).toBe('Bearer new-token-0123456789abc');
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe('{"batchId":3}');
  });

  it('does not retry a second time when the retried request is rejected too', async () => {
    setToken('old-token-0123456789abc');
    const handler = vi.fn(async () => true);
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementation(async () => json(401, errorBody('unauthorized')));

    const error = await failure(apiFetch('GET', '/api/me'));
    expect(error.code).toBe('unauthorized');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fails with the 401 when the handler could not renew the session', async () => {
    setToken('old-token-0123456789abc');
    const handler = vi.fn(async () => false);
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementation(async () => json(401, errorBody('unauthorized')));

    const error = await failure(apiFetch('GET', '/api/me'));
    expect(error.status).toBe(401);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shares one renewal between concurrent 401s', async () => {
    setToken('old-token-0123456789abc');
    const handler = vi.fn(async () => {
      setToken('new-token-0123456789abc');
      return true;
    });
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementation(async (_url, init) =>
      (init?.headers as Record<string, string>).Authorization === 'Bearer new-token-0123456789abc'
        ? json(200, { ok: true })
        : json(401, errorBody('unauthorized')),
    );

    await Promise.all([apiFetch('GET', '/api/stats'), apiFetch('GET', '/api/training'), apiFetch('GET', '/api/cards')]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not call the handler for a request without a session', async () => {
    const handler = vi.fn(async () => true);
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementation(async () => json(401, errorBody('unauthorized')));
    await failure(apiFetch('GET', '/api/me'));
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('endpoints that are not the current session\'s', () => {
  it('sends the public routes without the bearer token and never asks for a renewal', async () => {
    setToken('session-token-0123456789');
    const handler = vi.fn(async () => true);
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementationOnce(async () => json(200, { botUsername: 'words_bot', devAuth: false }));
    await getConfig();
    expect(headersOf(1).Authorization).toBeUndefined();

    fetchMock.mockImplementationOnce(async () => json(401, errorBody('unauthorized')));
    const error = await failure(authTelegram({ initData: 'x' }));
    expect(error.code).toBe('unauthorized');
    expect(headersOf(2).Authorization).toBeUndefined();
    expect(handler).not.toHaveBeenCalled();
  });

  it('logout(token) names that token and treats its 401 as final', async () => {
    setToken('session-token-0123456789');
    const handler = vi.fn(async () => true);
    setUnauthorizedHandler(handler);
    fetchMock.mockImplementation(async () => json(401, errorBody('unauthorized')));
    await failure(logout('replaced-token-0123456789'));
    expect(headersOf(1).Authorization).toBe('Bearer replaced-token-0123456789');
    expect(headersOf(1)['Content-Type']).toBeUndefined();
    expect(handler).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
