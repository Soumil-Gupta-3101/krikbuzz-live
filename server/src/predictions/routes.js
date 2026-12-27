import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/middleware.js';
import { createPrediction, getLeaderboard, getUserPredictions } from '../db/repos.js';
import { AppError } from '../lib/errors.js';
import { DEMO_MATCH } from '../match/script.js';
import { PREDICTION_BUCKETS, resolveOpenTarget } from './service.js';

const createPredictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(PREDICTION_BUCKETS),
});

/**
 * Create Express router for /api/matches/:id/predictions.
 * @param {{
 *   pool: import('pg').Pool,
 *   simulator: ReturnType<import('../match/simulator.js').createMatchSimulator>,
 *   jwtSecret: string | undefined,
 * }} deps
 * @returns {import('express').Router}
 */
export function createPredictionRouter({ pool, simulator, jwtSecret }) {
  const router = express.Router({ mergeParams: true });

  router.post('/', requireAuth({ jwtSecret }), async (req, res, next) => {
    try {
      if (req.params.id !== DEMO_MATCH.id) {
        return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found'));
      }

      const parsed = createPredictionSchema.safeParse(req.body);
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message || 'Invalid prediction payload';
        return next(new AppError(400, 'VALIDATION_ERROR', message));
      }

      const openTargets = simulator.getOpenTargets();
      const target = resolveOpenTarget(openTargets, parsed.data.innings, parsed.data.over);
      if (!target) {
        return next(
          new AppError(
            409,
            'OVER_LOCKED',
            'Predictions for this over are locked or not currently open',
          ),
        );
      }

      const prediction = await createPrediction(pool, {
        userId: req.user.id,
        matchId: DEMO_MATCH.id,
        loopNo: target.loopNo,
        innings: target.innings,
        overNo: target.over,
        bucket: parsed.data.bucket,
      });

      if (!prediction) {
        return next(
          new AppError(409, 'DUPLICATE_PREDICTION', 'You have already predicted this over'),
        );
      }

      return res.status(201).json({ prediction });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireAuth({ jwtSecret }), async (req, res, next) => {
    try {
      if (req.params.id !== DEMO_MATCH.id) {
        return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found'));
      }
      const predictions = await getUserPredictions(pool, DEMO_MATCH.id, req.user.id);
      return res.status(200).json({ predictions });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

/**
 * Create Express router for public GET /api/matches/:id/leaderboard.
 * @param {{ pool: import('pg').Pool }} deps
 * @returns {import('express').Router}
 */
export function createLeaderboardRouter({ pool }) {
  const router = express.Router({ mergeParams: true });

  router.get('/', async (req, res, next) => {
    try {
      if (req.params.id !== DEMO_MATCH.id) {
        return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found'));
      }
      const leaderboard = await getLeaderboard(pool, DEMO_MATCH.id);
      return res.status(200).json({ leaderboard });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
