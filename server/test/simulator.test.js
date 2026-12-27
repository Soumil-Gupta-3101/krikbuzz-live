import { describe, expect, it, vi } from 'vitest';
import { createMatchSimulator } from '../src/match/simulator.js';

/**
 * Create an in-memory mock Postgres pool for simulator lifecycle tests.
 */
function createMockPool() {
  /** @type {Array<any>} */
  const rows = [];
  let failNextInsert = false;

  return {
    setFailNextInsert(val) {
      failNextInsert = val;
    },
    getStoredCount() {
      return rows.length;
    },
    async query(sql, params = []) {
      if (sql.startsWith('INSERT INTO matches')) {
        return { rows: [] };
      }
      if (sql.startsWith('SELECT match_id, seq')) {
        const since = Number(params[1] ?? 0);
        return {
          rows: rows.filter((r) => r.seq > since),
        };
      }
      if (sql.startsWith('INSERT INTO balls')) {
        if (failNextInsert) {
          failNextInsert = false;
          throw new Error('transient db write failure');
        }
        const [
          match_id,
          seq,
          loop_no,
          script_index,
          innings,
          over_no,
          ball_no,
          legal,
          striker,
          non_striker,
          bowler,
          runs_bat,
          extras,
          extra_type,
          wicket_type,
          player_out,
          score_runs,
          score_wickets,
          score_legal_balls,
          target,
        ] = params;

        if (rows.some((r) => r.match_id === match_id && r.seq === seq)) {
          throw Object.assign(new Error('duplicate key'), { code: '23505' });
        }

        const created_at = new Date();
        rows.push({
          match_id,
          seq,
          loop_no,
          script_index,
          innings,
          over_no,
          ball_no,
          legal,
          striker,
          non_striker,
          bowler,
          runs_bat,
          extras,
          extra_type,
          wicket_type,
          player_out,
          score_runs,
          score_wickets,
          score_legal_balls,
          target,
          created_at,
        });
        return { rows: [{ created_at }] };
      }
      if (sql.startsWith('DELETE FROM balls')) {
        return { rowCount: 0 };
      }
      throw new Error(`Unexpected SQL in mock: ${sql}`);
    },
  };
}

describe('match simulator', () => {
  it('persists balls with rising seq and survives restart recovery', async () => {
    const pool = createMockPool();
    const onBall = vi.fn();

    const sim1 = createMatchSimulator({ pool, seed: 'test-seed', onBall });
    await sim1.init();

    const b1 = await sim1.step();
    const b2 = await sim1.step();
    expect(b1.seq).toBe(1);
    expect(b2.seq).toBe(2);
    expect(onBall).toHaveBeenCalledTimes(2);

    // Simulate server restart with a brand new simulator instance on the same DB
    const sim2 = createMatchSimulator({ pool, seed: 'test-seed' });
    await sim2.init();
    expect(sim2.getSnapshot().lastSeq).toBe(2);

    const b3 = await sim2.step();
    expect(b3.seq).toBe(3);
    expect(b3.scriptIndex).toBe(2);
  });

  it('retries the same script entry without broadcasting when DB write fails', async () => {
    const pool = createMockPool();
    const onBall = vi.fn();
    const sim = createMatchSimulator({ pool, seed: 'test-seed', onBall });
    await sim.init();

    await sim.step(); // seq 1
    pool.setFailNextInsert(true);
    await expect(sim.step()).rejects.toThrow('transient db write failure');
    expect(onBall).toHaveBeenCalledTimes(1);
    expect(sim.getSnapshot().lastSeq).toBe(1);

    // Next step retries seq 2 with scriptIndex 1
    const recovered = await sim.step();
    expect(recovered.seq).toBe(2);
    expect(recovered.scriptIndex).toBe(1);
    expect(onBall).toHaveBeenCalledTimes(2);
  });

  it('rolls over to loop 2 with rising seq after completing a full match script', async () => {
    const pool = createMockPool();
    const sim = createMatchSimulator({ pool, seed: 'test-seed' });
    await sim.init();

    const len = sim.scriptLength;
    for (let i = 0; i < len; i += 1) {
      const b = await sim.step();
      expect(b.loopNo).toBe(1);
      expect(b.seq).toBe(i + 1);
    }

    const firstOfLoop2 = await sim.step();
    expect(firstOfLoop2.loopNo).toBe(2);
    expect(firstOfLoop2.scriptIndex).toBe(0);
    expect(firstOfLoop2.seq).toBe(len + 1);
  });
});
