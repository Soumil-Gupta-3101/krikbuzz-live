import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { requireAdmin, requireAuth } from '../src/auth/middleware.js';
import { signAuthToken } from '../src/auth/routes.js';
import { AppError } from '../src/lib/errors.js';
import { createRateLimitMiddleware, createSlidingWindowLimiter } from '../src/lib/rateLimit.js';

function buildTestApp({ pool, jwtSecret, maxAuth = 30 }) {
  const app = express();
  app.use(express.json());
  const limiter = createRateLimitMiddleware({
    maxRequests: maxAuth,
    windowMs: 60_000,
    keyFn: (req) => req.ip,
  });
  app.get('/limited', limiter, (_req, res) => res.json({ ok: true }));
  app.get('/protected', requireAuth({ jwtSecret }), (req, res) => res.json({ user: req.user }));
  app.post(
    '/admin-only',
    requireAuth({ jwtSecret }),
    requireAdmin({ pool }),
    (_req, res) => res.json({ ok: true }),
  );
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    }
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Error' } });
  });
  return app;
}

describe('auth middleware and rate limiting', () => {
  const jwtSecret = 'test-jwt-secret-at-least-32-chars-long';

  it('rejects missing or invalid token with 401', async () => {
    const app = buildTestApp({ pool: { query: async () => ({ rows: [] }) }, jwtSecret });
    const noAuth = await request(app).get('/protected');
    expect(noAuth.status).toBe(401);

    const badAuth = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer not-a-valid-jwt');
    expect(badAuth.status).toBe(401);
  });

  it('checks admin role against the database (403 for fan, 200 for admin)', async () => {
    const users = new Map([
      ['fan-1', { id: 'fan-1', email: 'fan@example.com', name: 'Fan', role: 'fan' }],
      ['admin-1', { id: 'admin-1', email: 'admin@example.com', name: 'Admin', role: 'admin' }],
    ]);
    const pool = {
      async query(_sql, params) {
        const user = users.get(params[0]);
        return { rows: user ? [user] : [] };
      },
    };
    const app = buildTestApp({ pool, jwtSecret });

    // Even if a token claims role='admin', DB role is authoritative!
    const forgedFanToken = signAuthToken({ id: 'fan-1', role: 'admin' }, jwtSecret);
    const fanRes = await request(app)
      .post('/admin-only')
      .set('Authorization', `Bearer ${forgedFanToken}`);
    expect(fanRes.status).toBe(403);
    expect(fanRes.body.error.code).toBe('FORBIDDEN');

    const adminToken = signAuthToken({ id: 'admin-1', role: 'admin' }, jwtSecret);
    const adminRes = await request(app)
      .post('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
  });

  it('enforces sliding window rate limits', async () => {
    const limiter = createSlidingWindowLimiter({ maxRequests: 2, windowMs: 1000 });
    expect(limiter.consume('ip1', 100).allowed).toBe(true);
    expect(limiter.consume('ip1', 200).allowed).toBe(true);
    expect(limiter.consume('ip1', 300).allowed).toBe(false);
    expect(limiter.consume('ip1', 1101).allowed).toBe(true);

    const app = buildTestApp({ pool: { query: async () => ({ rows: [] }) }, jwtSecret, maxAuth: 2 });
    expect((await request(app).get('/limited')).status).toBe(200);
    expect((await request(app).get('/limited')).status).toBe(200);
    const blocked = await request(app).get('/limited');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
