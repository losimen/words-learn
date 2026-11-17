// The one place that talks HTTP. Responses are trusted to match the DTO types of @words/core (the server's tests
// validate them against the schemas); the client does no runtime validation.
import type { ErrorCode } from '@words/core';
import { tenantApiPath } from '../lib/tenant';

export class ApiError extends Error {
  constructor(
    readonly status: number, // 0 for network failures
    readonly code: ErrorCode | 'network',
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  /**
   * Whose request this is. Omitted: the current session's — a 401 goes to the unauthorized handler.
   * A string: that token instead (ending a session a link login replaced). `null`: nobody's (the public auth and
   * config routes). In both explicit cases a 401 is simply the answer.
   */
  token?: string | null;
}

let currentToken: string | null = null;
let unauthorizedHandler: (() => Promise<boolean>) | null = null;
let renewal: Promise<boolean> | null = null;

export function setToken(token: string | null): void {
  currentToken = token;
}

/** Called on a 401 of an authenticated request; resolves true when a new token was obtained and the request should be retried once. */
export function setUnauthorizedHandler(handler: (() => Promise<boolean>) | null): void {
  unauthorizedHandler = handler;
}

async function send(method: HttpMethod, path: string, body: unknown, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {};
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  // A request without a body must not announce JSON: the server rejects an empty JSON body.
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    // the one place that knows the API prefix of the tenant: every endpoint is written as '/api/…'
    return await fetch(tenantApiPath(path), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'network', 'Network request failed');
  }
}

async function toError(response: Response): Promise<ApiError> {
  try {
    const parsed = (await response.json()) as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null;
    const error = parsed?.error;
    if (error && typeof error.code === 'string') {
      return new ApiError(response.status, error.code as ErrorCode, typeof error.message === 'string' ? error.message : error.code, error.details);
    }
  } catch {
    // not JSON
  }
  return new ApiError(response.status, 'internal', `HTTP ${response.status}`);
}

async function read<T>(response: Response): Promise<T> {
  if (!response.ok) throw await toError(response);
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(response.status, 'internal', 'Unreadable response');
  }
}

/** Concurrent 401s share one renewal, so the provider re-authenticates once. */
function renewSession(handler: () => Promise<boolean>): Promise<boolean> {
  renewal ??= handler()
    .catch(() => false)
    .finally(() => {
      renewal = null;
    });
  return renewal;
}

export async function apiFetch<T>(method: HttpMethod, path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  const explicit = options?.token;
  const token = explicit === undefined ? currentToken : explicit;
  const response = await send(method, path, body, token);
  if (response.status === 401 && explicit === undefined && token !== null) {
    // While this request was on its way the session may have been renewed (the 401 is about the old token: the new
    // one is tried at once, without a second renewal) or ended (the 401 is final, and reported only once).
    const retry = currentToken === token ? unauthorizedHandler !== null && (await renewSession(unauthorizedHandler)) : currentToken !== null;
    if (retry) return read<T>(await send(method, path, body, currentToken));
  }
  return read<T>(response);
}
