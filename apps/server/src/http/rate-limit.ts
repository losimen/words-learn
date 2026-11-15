// A deliberately small in-process limiter (7.7): fixed windows of 60 s in a Map, no dependency. Its only job is to keep
// one client from filling the disk or the event loop.
import type { FastifyReply } from 'fastify';
import { AppError } from '../errors';

export const RATE_WINDOW_MS = 60_000;
export const RATE_LIMITS = { auth: 20, user: 240 } as const;

export interface RateLimiter {
  /** Counts one request of `key` in `bucket`. `retryAfterSec` = seconds until the window of that key ends (≥ 1). */
  hit(bucket: keyof typeof RATE_LIMITS, key: string): { allowed: boolean; retryAfterSec: number };
  /** Stops the sweep timer. */
  close(): void;
}

interface Window {
  /** Unix ms at which this window ends and the next request of the key opens a new one. */
  endsAt: number;
  count: number;
}

export function createRateLimiter(now: () => number = Date.now): RateLimiter {
  const windows = new Map<string, Window>();

  // Entries of finished windows are dropped, so the map holds only the clients of the last minute.
  const sweep = setInterval(() => {
    const at = now();
    for (const [id, window] of windows) {
      if (window.endsAt <= at) windows.delete(id);
    }
  }, RATE_WINDOW_MS);
  sweep.unref();

  return {
    hit(bucket, key) {
      const at = now();
      const id = `${bucket}:${key}`;
      let window = windows.get(id);
      if (window === undefined || window.endsAt <= at) {
        window = { endsAt: at + RATE_WINDOW_MS, count: 0 };
        windows.set(id, window);
      }
      window.count += 1;
      // The window is still open here (endsAt > at), so the rounded-up remainder is never less than one second.
      return { allowed: window.count <= RATE_LIMITS[bucket], retryAfterSec: Math.ceil((window.endsAt - at) / 1000) };
    },
    close() {
      clearInterval(sweep);
    },
  };
}

/** Counts the request; over the limit it sets `Retry-After` and throws AppError('rate_limited') (-> 429). */
export function enforceRateLimit(limiter: RateLimiter, bucket: keyof typeof RATE_LIMITS, key: string, reply: FastifyReply): void {
  const { allowed, retryAfterSec } = limiter.hit(bucket, key);
  if (allowed) return;
  reply.header('Retry-After', String(retryAfterSec));
  throw new AppError('rate_limited', 'Too many requests');
}
