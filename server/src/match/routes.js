import express from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { formatScore } from './engine.js';
import { DEMO_MATCH } from './script.js';

const ballsQuerySchema = z.object({
  since: z.preprocess(
    (val) => (val === undefined || val === '' ? 0 : val),
    z.coerce.number().int().min(0),
  ),
});

/**
 * Format a stored/simulated ball for REST API responses.
 * @param {any} b
 */
function formatBallResponse(b) {
  return {
    seq: b.seq,
    loop: b.loopNo,
    loopNo: b.loopNo,
    innings: b.innings,
    over: b.overNo,
    overNo: b.overNo,
    ball: b.ballNo,
    ballNo: b.ballNo,
    legal: b.legal,
    striker: b.striker,
    nonStriker: b.nonStriker,
    bowler: b.bowler,
    runsBat: b.runsBat,
    extras: b.extras,
    extraType: b.extraType,
    wicketType: b.wicketType,
    playerOut: b.playerOut,
    score: formatScore({
      runs: b.scoreRuns,
      wickets: b.scoreWickets,
      legalBalls: b.scoreLegalBalls,
      target: b.target,
    }),
    createdAt: b.createdAt,
  };
}

/**
 * Create Express router for match read endpoints.
 * @param {{ simulator: ReturnType<import('./simulator.js').createMatchSimulator> }} deps
 * @returns {import('express').Router}
 */
export function createMatchRouter({ simulator }) {
  const router = express.Router();

  router.get('/', (_req, res) => {
    const snapshot = simulator.getSnapshot();
    res.status(200).json({
      matches: [
        {
          id: snapshot.match.id,
          title: snapshot.match.title,
          teamA: snapshot.match.teamA,
          teamB: snapshot.match.teamB,
          status: snapshot.match.status,
          score: snapshot.score,
        },
      ],
    });
  });

  router.get('/:id', (req, res, next) => {
    if (req.params.id !== DEMO_MATCH.id) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found'));
    }
    const snapshot = simulator.getSnapshot();
    return res.status(200).json({
      match: snapshot.match,
      score: snapshot.score,
      batters: snapshot.batters,
      bowler: snapshot.bowler,
      openTargets: [],
      lastSeq: snapshot.lastSeq,
    });
  });

  router.get('/:id/balls', (req, res, next) => {
    if (req.params.id !== DEMO_MATCH.id) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found'));
    }
    const parsed = ballsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return next(new AppError(400, 'INVALID_QUERY', 'Query parameter since must be a non-negative integer'));
    }
    const balls = simulator.getBallsSince(parsed.data.since).map(formatBallResponse);
    return res.status(200).json({ balls });
  });

  return router;
}
