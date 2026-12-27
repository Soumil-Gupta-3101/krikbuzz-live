import { AppError } from './errors.js';

/**
 * Pure in-memory sliding-window rate limiter.
 * @param {{ maxRequests: number, windowMs: number }} options
 */
export function createSlidingWindowLimiter({ maxRequests, windowMs }) {
  /** @type {Map<string, number[]>} */
  const buckets = new Map();

  /**
   * Check and record a request for key at timestamp nowMs.
   * @param {string} key
   * @param {number} [nowMs]
   * @returns {{ allowed: boolean, remaining: number, retryAfterMs: number }}
   */
  function consume(key, nowMs = Date.now()) {
    const cutoff = nowMs - windowMs;
    const prev = buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= maxRequests) {
      buckets.set(key, active);
      const retryAfterMs = Math.max(0, active[0] + windowMs - nowMs);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    active.push(nowMs);
    buckets.set(key, active);
    return {
      allowed: true,
      remaining: maxRequests - active.length,
      retryAfterMs: 0,
    };
  }

  return { consume };
}

/**
 * Create an Express rate-limiting middleware.
 * @param {{
 *   maxRequests: number,
 *   windowMs: number,
 *   keyFn: (req: import('express').Request) => string,
 *   message?: string,
 * }} options
 * @returns {import('express').RequestHandler}
 */
export function createRateLimitMiddleware({
  maxRequests,
  windowMs,
  keyFn,
  message = 'Too many requests, please try again later',
}) {
  const limiter = createSlidingWindowLimiter({ maxRequests, windowMs });

  return (req, _res, next) => {
    const key = keyFn(req) || 'unknown';
    const result = limiter.consume(key);
    if (!result.allowed) {
      return next(new AppError(429, 'RATE_LIMITED', message));
    }
    return next();
  };
}
