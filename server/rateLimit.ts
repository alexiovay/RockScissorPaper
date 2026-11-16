import type { RequestHandler } from 'express';
import { AppError } from './errors';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  now?: () => number;
}

/** Fixed-window limit per client IP. Enough to stop a script from spamming joins. */
export function rateLimit({ windowMs, max, now = Date.now }: RateLimitOptions): RequestHandler {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return (req, _res, next) => {
    const time = now();
    const key = req.ip ?? 'unknown';
    let window = windows.get(key);
    if (!window || window.resetAt <= time) {
      window = { count: 0, resetAt: time + windowMs };
      windows.set(key, window);
    }
    window.count += 1;

    if (windows.size > 10_000) {
      for (const [ip, entry] of windows) if (entry.resetAt <= time) windows.delete(ip);
    }

    next(window.count > max ? new AppError('too_many_requests', 'Too many attempts. Try again in a minute.') : undefined);
  };
}
