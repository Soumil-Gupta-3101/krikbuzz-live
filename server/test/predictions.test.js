import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { signAuthToken } from '../src/auth/routes.js';
import { createMatchSimulator } from '../src/match/simulator.js';
import {
  calculatePredictionPoints,
  getBucketForRuns,
  getOpenTargets,
} from '../src/predictions/service.js';

function createMemoryPredictionPool() {
  const balls = [];
  const predictions = [];
  let predId = 1;

  const client = {
    async query(sql, params = []) {
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [] };
      }
      if (sql.includes('SELECT id, bucket') && sql.includes('FROM predictions')) {
        const [match_id, loop_no, innings, over_no] = params;
        return {
          rows: predictions.filter(
            (p) =>
              p.match_id === match_id &&
              p.loop_no === loop_no &&
              p.innings === innings &&
              p.over_no === over_no &&
              p.status === 'open',
          ),
        };
      }
      if (sql.includes('UPDATE predictions') && sql.includes("SET status = 'scored'")) {
        const [points, id] = params;
        const row = predictions.find((p) => p.id === id && p.status === 'open');
        if (!row) return { rowCount: 0 };
        row.status = 'scored';
        row.points = points;
        return { rowCount: 1 };
      }
      throw new Error(`Unexpected client SQL: ${sql}`);
    },
    release() {},
  };

  return {
    predictions,
    async connect() {
      return client;
    },
    async query(sql, params = []) {
      if (sql.startsWith('INSERT INTO matches')) return { rows: [] };
      if (sql.startsWith('SELECT match_id, seq')) {
        const since = Number(params[1] ?? 0);
        return { rows: balls.filter((r) => r.seq > since) };
      }
      if (sql.startsWith('INSERT INTO balls')) {
        const created_at = new Date();
        balls.push({
          match_id: params[0],
          seq: params[1],
          loop_no: params[2],
          script_index: params[3],
          innings: params[4],
          over_no: params[5],
          ball_no: params[6],
          legal: params[7],
          striker: params[8],
          non_striker: params[9],
          bowler: params[10],
          runs_bat: params[11],
          extras: params[12],
          extra_type: params[13],
          wicket_type: params[14],
          player_out: params[15],
          score_runs: params[16],
          score_wickets: params[17],
          score_legal_balls: params[18],
          target: params[19],
          created_at,
        });
        return { rows: [{ created_at }] };
      }
      if (sql.includes('INSERT INTO predictions')) {
        const [user_id, match_id, loop_no, innings, over_no, bucket] = params;
        if (
          predictions.some(
            (p) =>
              p.user_id === user_id &&
              p.match_id === match_id &&
              p.loop_no === loop_no &&
              p.innings === innings &&
              p.over_no === over_no,
          )
        ) {
          throw Object.assign(new Error('duplicate prediction'), { code: '23505' });
        }
        const row = {
          id: predId++,
          user_id,
          match_id,
          loop_no,
          innings,
          over_no,
          bucket,
          status: 'open',
          points: null,
          created_at: new Date(),
        };
        predictions.push(row);
        return { rows: [row] };
      }
      if (sql.includes("status = 'open'") && sql.includes('ORDER BY id ASC')) {
        return {
          rows: predictions.filter((p) => p.match_id === params[0] && p.status === 'open'),
        };
      }
      if (sql.includes('UPDATE predictions') && sql.includes("SET status = 'void'") && params.length === 1) {
        const row = predictions.find((p) => p.id === params[0] && p.status === 'open');
        if (!row) return { rowCount: 0 };
        row.status = 'void';
        row.points = 0;
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE predictions') && sql.includes("SET status = 'void'") && params.length === 4) {
        const [match_id, loop_no, innings, over_no] = params;
        let count = 0;
        for (const p of predictions) {
          if (
            p.match_id === match_id &&
            p.loop_no === loop_no &&
            p.innings === innings &&
            p.over_no === over_no &&
            p.status === 'open'
          ) {
            p.status = 'void';
            p.points = 0;
            count += 1;
          }
        }
        return { rowCount: count };
      }
      if (sql.includes('FROM predictions') && sql.includes('WHERE match_id = $1 AND user_id = $2')) {
        return {
          rows: predictions
            .filter((p) => p.match_id === params[0] && p.user_id === params[1])
            .sort((a, b) => b.id - a.id),
        };
      }
      if (sql.includes('FROM predictions p') && sql.includes('JOIN users u')) {
        const byUser = new Map();
        for (const p of predictions) {
          if (p.match_id !== params[0] || p.status !== 'scored') continue;
          const prev = byUser.get(p.user_id) ?? {
            user_id: p.user_id,
            name: `User ${p.user_id}`,
            points: 0,
            correct: 0,
            total: 0,
          };
          prev.points += p.points ?? 0;
          if (p.points === 10) prev.correct += 1;
          prev.total += 1;
          byUser.set(p.user_id, prev);
        }
        return {
          rows: Array.from(byUser.values()).sort((a, b) => b.points - a.points),
        };
      }
      if (sql.startsWith('DELETE FROM balls')) return { rowCount: 0 };
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

describe('prediction rules and API', () => {
  it('maps bucket boundaries (5/6 and 10/11) and awards 10/3/0 points', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');

    expect(calculatePredictionPoints('0-5', 5)).toBe(10);
    expect(calculatePredictionPoints('0-5', 6)).toBe(3);
    expect(calculatePredictionPoints('0-5', 11)).toBe(0);
    expect(calculatePredictionPoints('6-10', 0)).toBe(3);
    expect(calculatePredictionPoints('6-10', 10)).toBe(10);
    expect(calculatePredictionPoints('6-10', 15)).toBe(3);
    expect(calculatePredictionPoints('11+', 4)).toBe(0);
    expect(calculatePredictionPoints('11+', 10)).toBe(3);
    expect(calculatePredictionPoints('11+', 11)).toBe(10);
  });

  it('opens next innings over 1 during over 20 or 9 wickets down', () => {
    expect(
      getOpenTargets({ seq: 0, loopNo: 1, innings: 1, legalBalls: 0, wickets: 0, inningsComplete: false }),
    ).toEqual([{ loopNo: 1, innings: 1, over: 1 }]);

    // Over 20 in innings 1 -> innings 2 over 1 is open
    expect(
      getOpenTargets({ seq: 115, loopNo: 1, innings: 1, legalBalls: 114, wickets: 4, inningsComplete: false }),
    ).toEqual([{ loopNo: 1, innings: 2, over: 1 }]);

    // Over 20 in innings 2 -> loop 2 innings 1 over 1 is open
    expect(
      getOpenTargets({ seq: 235, loopNo: 1, innings: 2, legalBalls: 114, wickets: 4, inningsComplete: false }),
    ).toEqual([{ loopNo: 2, innings: 1, over: 1 }]);

    // 9 wickets down in over 5 -> both over 6 and next innings over 1 open
    expect(
      getOpenTargets({ seq: 30, loopNo: 1, innings: 1, legalBalls: 25, wickets: 9, inningsComplete: false }),
    ).toEqual([
      { loopNo: 1, innings: 1, over: 6 },
      { loopNo: 1, innings: 2, over: 1 },
    ]);
  });

  it('creates prediction for open over, rejects locked over (409) and duplicate (409)', async () => {
    const jwtSecret = 'test-jwt-secret-at-least-32-chars-long';
    const pool = createMemoryPredictionPool();
    const simulator = createMatchSimulator({ pool, seed: 'pred-test-seed' });
    await simulator.init();
    await simulator.step(); // seq 1 -> over 1 started & locked; over 2 open

    const app = createApp({ pool, simulator, jwtSecret });
    const fanToken = signAuthToken({ id: 'fan-1', role: 'fan' }, jwtSecret);

    // Unauthenticated -> 401
    const unauth = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(unauth.status).toBe(401);

    // Locked over 1 -> 409
    const locked = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('OVER_LOCKED');

    // Valid over 2 -> 201 with server-derived loopNo = 1
    const created = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(created.status).toBe(201);
    expect(created.body.prediction.loopNo).toBe(1);
    expect(created.body.prediction.status).toBe('open');

    // Duplicate for over 2 -> 409
    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '11+' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_PREDICTION');

    // GET /predictions/me returns the user's prediction
    const mine = await request(app)
      .get('/api/matches/demo/predictions/me')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.predictions).toHaveLength(1);
  });

  it('scores completed over once, voids unstarted overs on restart, and handles loop change', async () => {
    const jwtSecret = 'test-jwt-secret-at-least-32-chars-long';
    const pool = createMemoryPredictionPool();
    let scoredEvents = 0;
    const simulator = createMatchSimulator({
      pool,
      seed: 'score-test-seed',
      onPredictionsScored: () => {
        scoredEvents += 1;
      },
    });
    await simulator.init();
    const app = createApp({ pool, simulator, jwtSecret });
    const fanToken = signAuthToken({ id: 'fan-1', role: 'fan' }, jwtSecret);

    // Predict over 1 before any ball is emitted
    const predRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(predRes.status).toBe(201);

    // Step until over 1 finishes (6 legal balls)
    while (simulator.getSnapshot().score.overs !== '1.0') {
      await simulator.step();
    }
    expect(pool.predictions[0].status).toBe('scored');
    expect([0, 3, 10]).toContain(pool.predictions[0].points);
    const firstScoredPoints = pool.predictions[0].points;
    expect(scoredEvents).toBe(1);

    // Insert a stale open prediction for an over in loop 0 (past) with no balls,
    // and another stale open prediction for over 1 (already completed)
    pool.predictions.push(
      {
        id: 99,
        user_id: 'fan-2',
        match_id: 'demo',
        loop_no: 0,
        innings: 1,
        over_no: 5,
        bucket: '0-5',
        status: 'open',
        points: null,
        created_at: new Date(),
      },
      {
        id: 100,
        user_id: 'fan-2',
        match_id: 'demo',
        loop_no: 1,
        innings: 1,
        over_no: 1,
        bucket: '6-10',
        status: 'open',
        points: null,
        created_at: new Date(),
      },
    );

    // Restart simulator -> reconciles stale open rows
    const simRestarted = createMatchSimulator({ pool, seed: 'score-test-seed' });
    await simRestarted.init();

    const voidRow = pool.predictions.find((p) => p.id === 99);
    const scoredRow = pool.predictions.find((p) => p.id === 100);
    expect(voidRow.status).toBe('void');
    expect(voidRow.points).toBe(0);
    expect(scoredRow.status).toBe('scored');
    expect(scoredRow.points).toBe(firstScoredPoints);

    // Public leaderboard endpoint returns ranked scores
    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard.length).toBeGreaterThanOrEqual(2);
    expect(lbRes.body.leaderboard[0].rank).toBe(1);
    expect(lbRes.body.leaderboard[0]).toHaveProperty('points');
  });
});
