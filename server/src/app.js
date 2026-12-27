import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { createAuthRouter } from './auth/routes.js';
import { createAskRouter } from './ai/ask.js';
import { createLlmClient } from './ai/llm.js';
import { createModerator } from './chat/moderation.js';
import { createChatRouter } from './chat/routes.js';
import { AppError } from './lib/errors.js';
import { log } from './lib/log.js';
import { createRateLimitMiddleware } from './lib/rateLimit.js';
import { createMatchRouter } from './match/routes.js';
import { createLeaderboardRouter, createPredictionRouter } from './predictions/routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

/**
 * Create and configure the Express application.
 * @param {{
 *   simulator?: ReturnType<import('./match/simulator.js').createMatchSimulator>,
 *   pool?: import('pg').Pool,
 *   jwtSecret?: string,
 *   authLimiter?: import('express').RequestHandler,
 *   moderateMessage?: (text: string) => Promise<{ allowed: boolean, reason?: string }>,
 *   onChatMessage?: (message: any) => void,
 *   llm?: { complete: Function },
 * }} [deps]
 * @returns {import('express').Express}
 */
export function createApp({
  simulator,
  pool,
  jwtSecret = config.JWT_SECRET,
  authLimiter,
  moderateMessage,
  onChatMessage,
  llm,
} = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  if (pool) {
    const limiter =
      authLimiter ??
      createRateLimitMiddleware({
        maxRequests: 30,
        windowMs: 60_000,
        keyFn: (req) => req.ip || 'unknown',
        message: 'Too many authentication attempts, please wait a minute',
      });
    app.use('/api/auth', createAuthRouter({ pool, jwtSecret, authLimiter: limiter }));
  }

  const sharedLlm = llm ?? createLlmClient();

  if (simulator) {
    app.use('/api/matches', createMatchRouter({ simulator, pool, jwtSecret }));
    app.use(
      '/api/matches/:id/ask',
      createAskRouter({ simulator, jwtSecret, llm: sharedLlm }),
    );
    if (pool) {
      app.use(
        '/api/matches/:id/predictions',
        createPredictionRouter({ pool, simulator, jwtSecret }),
      );
      app.use('/api/matches/:id/leaderboard', createLeaderboardRouter({ pool }));
      const moderator = moderateMessage ?? createModerator({ llm: sharedLlm });
      app.use(
        '/api/matches/:id/chat',
        createChatRouter({ pool, jwtSecret, moderateMessage: moderator, onChatMessage }),
      );
    }
  }

  // Unknown /api routes must always return JSON 404, never the React page.
  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'API route not found'));
  });

  if (config.NODE_ENV === 'production' && fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      return res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  app.use((_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Resource not found'));
  });

  // Central error handler: never expose stack traces to clients.
  app.use((err, req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.status).json({
        error: { code: err.code, message: err.message },
      });
    }

    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds 10 kB limit' },
      });
    }

    if (err instanceof SyntaxError && err?.status === 400) {
      return res.status(400).json({
        error: { code: 'INVALID_JSON', message: 'Malformed JSON request body' },
      });
    }

    log('error', 'unhandled_error', {
      method: req.method,
      path: req.path,
      message: err?.message ?? 'Unknown error',
    });

    return res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  });

  return app;
}
