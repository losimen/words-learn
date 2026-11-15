// A stand-in for the HTTP API of spec 7: `fetch` is stubbed and answered from a route table.
import { vi } from 'vitest';

export interface RecordedRequest {
  method: string;
  /** path without the query string */
  path: string;
  /** the query string without '?' ('' when there is none) */
  query: string;
  body: unknown;
  /** the bearer token the request carried, or null */
  token: string | null;
}

export type Reply = Response | Promise<Response>;
export type Handler = (request: RecordedRequest) => Reply;

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

/** An error response in the server's envelope. */
export const apiError = (status: number, code: string, details?: unknown): Response =>
  json(status, { error: { code, message: code, ...(details === undefined ? {} : { details }) } });

export const noContent = (): Response => new Response(null, { status: 204 });

export interface FakeApi {
  /** every request so far, in order */
  requests: RecordedRequest[];
  /** `route` = 'GET /api/me'. A plain value is answered as 200 JSON; a function decides per request. */
  on(route: string, reply: Handler | object): FakeApi;
  /** the requests of one route */
  of(route: string): RecordedRequest[];
}

/** Stubs the global `fetch` (undo with vi.unstubAllGlobals()). Unknown routes answer 404 `not_found`. */
export function stubApi(): FakeApi {
  const handlers = new Map<string, Handler>();
  const fake: FakeApi = {
    requests: [],
    on(route, reply) {
      handlers.set(route, typeof reply === 'function' ? (reply as Handler) : () => json(200, reply));
      return fake;
    },
    of(route) {
      return fake.requests.filter((request) => `${request.method} ${request.path}` === route);
    },
  };

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const [path = '', query = ''] = String(input).split('?');
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const authorization = headers.Authorization;
      const request: RecordedRequest = {
        method: init?.method ?? 'GET',
        path,
        query,
        body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
        token: authorization?.startsWith('Bearer ') ? authorization.slice(7) : null,
      };
      fake.requests.push(request);
      const handler = handlers.get(`${request.method} ${request.path}`);
      return handler ? handler(request) : apiError(404, 'not_found');
    }),
  );
  return fake;
}
