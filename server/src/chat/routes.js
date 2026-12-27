import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/middleware.js';
import { getChatMessages, insertChatMessage } from '../db/repos.js';
import { AppError } from '../lib/errors.js';
import { createRateLimitMiddleware } from '../lib/rateLimit.js';
import { DEMO_MATCH } from '../match/script.js';

const chatBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(280, 'Message cannot exceed 280 characters'),
});

/**
 * Create Express router for /api/matches/:id/chat.
 * @param {{
 *   pool: import('pg').Pool,
 *   jwtSecret: string | undefined,
 *   moderateMessage?: (text: string) => Promise<{ allowed: boolean, reason?: string }>,
 *   onChatMessage?: (message: any) => void,
 * }} deps
 * @returns {import('express').Router}
 */
export function createChatRouter({ pool, jwtSecret, moderateMessage, onChatMessage }) {
  const router = express.Router({ mergeParams: true });

  const chatLimiter = createRateLimitMiddleware({
    maxRequests: 5,
    windowMs: 10_000,
    keyFn: (req) => req.user?.id || req.ip || 'unknown',
    message: 'Slow down: 5 messages per 10 seconds',
  });

  router.get('/', async (req, res, next) => {
    try {
      if (req.params.id !== DEMO_MATCH.id) {
        return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found'));
      }
      const messages = await getChatMessages(pool, DEMO_MATCH.id, 50);
      return res.status(200).json({ messages });
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/',
    requireAuth({ jwtSecret }),
    chatLimiter,
    async (req, res, next) => {
      try {
        if (req.params.id !== DEMO_MATCH.id) {
          return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found'));
        }

        const parsed = chatBodySchema.safeParse(req.body);
        if (!parsed.success) {
          const message = parsed.error.issues[0]?.message || 'Invalid chat message';
          return next(new AppError(400, 'VALIDATION_ERROR', message));
        }

        if (moderateMessage) {
          const verdict = await moderateMessage(parsed.data.text);
          if (!verdict.allowed) {
            return next(
              new AppError(422, 'CHAT_BLOCKED', 'Message blocked by moderation'),
            );
          }
        }

        const message = await insertChatMessage(pool, {
          matchId: DEMO_MATCH.id,
          userId: req.user.id,
          text: parsed.data.text,
        });

        if (onChatMessage) {
          onChatMessage(message);
        }

        return res.status(201).json({ message });
      } catch (err) {
        return next(err);
      }
    },
  );

  return router;
}
