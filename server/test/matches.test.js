import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { signAuthToken } from '../src/auth/routes.js';
import { createApp } from '../src/app.js';
import { createMatchSimulator } from '../src/match/simulator.js';

function createMemoryPool() {
  const rows = [];
  const users = new Map([
    ['fan-1', { id: 'fan-1', email: 'fan@example.com', name: 'Fan', role: 'fan' }],
    ['admin-1', { id: 'admin-1', email: 'admin@example.com', name: 'Admin', role: 'admin' }],
  ]);
  return {
    async query(sql, params = []) {
      if (sql.includes('FROM users') && sql.includes('WHERE id = $1')) {
        const user = users.get(params[0]);
        return { rows: user ? [user] : [] };
      }
      if (sql.startsWith('INSERT INTO matches')) return { rows: [] };
      if (sql.startsWith('SELECT match_id, seq')) {
        const since = Number(params[1] ?? 0);
        return { rows: rows.filter((r) => r.seq > since) };
      }
      if (sql.startsWith('INSERT INTO balls')) {
        const created_at = new Date();
        rows.push({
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
      if (sql.startsWith('DELETE FROM balls')) return { rowCount: 0 };
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

describe('match read endpoints', () => {
  it('serves matches, match details, and balls?since= in ascending order', async () => {
    const pool = createMemoryPool();
    const simulator = createMatchSimulator({ pool, seed: 'api-test-seed' });
    await simulator.init();
    await simulator.step();
    await simulator.step();
    await simulator.step();

    const app = createApp({ simulator });

    const listRes = await request(app).get('/api/matches');
    expect(listRes.status).toBe(200);
    expect(listRes.body.matches).toHaveLength(1);
    expect(listRes.body.matches[0].id).toBe('demo');
    expect(listRes.body.matches[0].score).toHaveProperty('overs');

    const detailRes = await request(app).get('/api/matches/demo');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.lastSeq).toBe(3);
    expect(detailRes.body.batters).toHaveLength(2);
    expect(detailRes.body.bowler).toHaveProperty('name');
    expect(detailRes.body.openTargets).toEqual([{ innings: 1, over: 2 }]);

    const ballsAll = await request(app).get('/api/matches/demo/balls');
    expect(ballsAll.status).toBe(200);
    expect(ballsAll.body.balls.map((b) => b.seq)).toEqual([1, 2, 3]);

    const ballsSince = await request(app).get('/api/matches/demo/balls?since=1');
    expect(ballsSince.status).toBe(200);
    expect(ballsSince.body.balls.map((b) => b.seq)).toEqual([2, 3]);
  });

  it('returns 404 for unknown match and 400 for invalid since query', async () => {
    const pool = createMemoryPool();
    const simulator = createMatchSimulator({ pool, seed: 'api-test-seed' });
    await simulator.init();
    const app = createApp({ simulator });

    const missing = await request(app).get('/api/matches/unknown');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('MATCH_NOT_FOUND');

    const missingBalls = await request(app).get('/api/matches/unknown/balls');
    expect(missingBalls.status).toBe(404);

    const badSince = await request(app).get('/api/matches/demo/balls?since=-5');
    expect(badSince.status).toBe(400);
    expect(badSince.body.error.code).toBe('INVALID_QUERY');
  });

  it('enforces auth and admin role on POST /api/matches/:id/simulate', async () => {
    const jwtSecret = 'test-jwt-secret-at-least-32-chars-long';
    const pool = createMemoryPool();
    const simulator = createMatchSimulator({ pool, seed: 'sim-test-seed' });
    await simulator.init();
    const app = createApp({ simulator, pool, jwtSecret });

    // Unauthenticated -> 401
    const unauth = await request(app).post('/api/matches/demo/simulate').send({ count: 2 });
    expect(unauth.status).toBe(401);

    // Fan -> 403
    const fanToken = signAuthToken({ id: 'fan-1', role: 'fan' }, jwtSecret);
    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ count: 2 });
    expect(fanRes.status).toBe(403);

    // Admin -> 200 with 2 simulated balls
    const adminToken = signAuthToken({ id: 'admin-1', role: 'admin' }, jwtSecret);
    const adminRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 2 });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.balls).toHaveLength(2);
    expect(adminRes.body.balls.map((b) => b.seq)).toEqual([1, 2]);
  });
});
