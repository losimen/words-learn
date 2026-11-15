// Static files of the web build and the SPA fallback (7.5). The web app owns `/web/` and nothing outside it.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { WEB_BASE_PATH } from '../config';

/**
 * Policy of the HTML shell. `https://telegram.org` is the only foreign script origin (the Mini App SDK);
 * 'unsafe-inline' is for `style` attributes only. No `frame-ancestors`: Telegram Web shows Mini Apps inside an iframe.
 */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

/** Vite's hashed output never changes under the same name. */
const CACHE_IMMUTABLE = 'public, max-age=31536000, immutable';
/** Every other file and the shell: always revalidated. */
const CACHE_REVALIDATE = 'no-cache';

const SHELL_FILE = 'index.html';
/** Vite's hashed output. */
const ASSETS_PATH = `${WEB_BASE_PATH}assets/`;
/** The base path as people type it, without its trailing slash. */
const WEB_BASE_BARE = WEB_BASE_PATH.slice(0, -1);

/** The path of a request URL, without its query. */
export function pathOf(url: string): string {
  const query = url.indexOf('?');
  return query === -1 ? url : url.slice(0, query);
}

/**
 * True when a request that matched no route is a page of the SPA. Decided by the method and the path alone, never by
 * the `Accept` header: a GET/HEAD under `/web/`, outside `/web/assets/`, whose last path segment has no dot.
 */
export function isShellRequest(method: string, url: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  const path = pathOf(url);
  if (!path.startsWith(WEB_BASE_PATH) || path.startsWith(ASSETS_PATH)) return false;
  return !path.slice(path.lastIndexOf('/') + 1).includes('.');
}

/**
 * True for the two addresses that only lead to the web app: the bare origin and `/web` without its slash. They are
 * answered with a redirect to `/web/`, so that every relative URL of the shell resolves under the base path.
 */
export function isEntryRequest(method: string, url: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  const path = pathOf(url);
  return path === '/' || path === WEB_BASE_BARE;
}

/**
 * Answers a page request with the shell, an entry request with a redirect to the base path, and returns true;
 * returns false (nothing sent) for any other request.
 */
export type SpaFallback = (request: FastifyRequest, reply: FastifyReply) => boolean;

/**
 * Registers one route per file of the web build under `/web/`. Returns the fallback for the not-found handler, or null
 * when static serving is off: no directory was given or it holds no `index.html` (the dev setup uses Vite instead).
 */
export async function registerStatic(app: FastifyInstance, webDist: string | null): Promise<SpaFallback | null> {
  const root = webDist === null ? null : resolve(webDist);
  if (root === null || !existsSync(join(root, SHELL_FILE))) {
    app.log.warn('web build not found, serving API only');
    return null;
  }

  await app.register(fastifyStatic, {
    root,
    prefix: WEB_BASE_PATH,
    wildcard: false,
    index: false,
    cacheControl: false,
    setHeaders(reply) {
      const immutable = pathOf(reply.request.url).startsWith(ASSETS_PATH);
      reply.header('Cache-Control', immutable ? CACHE_IMMUTABLE : CACHE_REVALIDATE);
    },
  });

  return (request, reply) => {
    if (isEntryRequest(request.method, request.url)) {
      // The query travels along; a fragment (Telegram's launch data) is kept by the browser itself.
      reply.header('Cache-Control', CACHE_REVALIDATE).redirect(`${WEB_BASE_PATH}${request.url.slice(pathOf(request.url).length)}`, 302);
      return true;
    }
    if (!isShellRequest(request.method, request.url)) return false;
    reply.code(200).sendFile(SHELL_FILE);
    return true;
  };
}
