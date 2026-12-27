import { describe, expect, it, vi } from 'vitest';
import {
  ensureDemoMatch,
  getMatchById,
  getRetainedBalls,
  insertBall,
  listMatches,
  pruneOldLoops,
} from '../src/db/repos.js';

describe('database repositories', () => {
  it('ensures demo match and maps match rows', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'demo',
            title: 'Mumbai Mavericks vs Bengaluru Blazers',
            team_a: 'Mumbai Mavericks',
            team_b: 'Bengaluru Blazers',
            status: 'live',
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });
    const pool = { query };

    await ensureDemoMatch(pool);
    expect(query.mock.calls[0][1][0]).toBe('demo');

    const matches = await listMatches(pool);
    expect(matches).toEqual([
      {
        id: 'demo',
        title: 'Mumbai Mavericks vs Bengaluru Blazers',
        teamA: 'Mumbai Mavericks',
        teamB: 'Bengaluru Blazers',
        status: 'live',
      },
    ]);

    expect(await getMatchById(pool, 'unknown')).toBeNull();
  });

  it('handles duplicate key (23505) on insertBall without throwing', async () => {
    const dupErr = Object.assign(new Error('duplicate key'), { code: '23505' });
    const pool = {
      query: vi.fn().mockRejectedValueOnce(dupErr),
    };

    const res = await insertBall(pool, {
      matchId: 'demo',
      seq: 1,
      loopNo: 1,
      scriptIndex: 0,
      innings: 1,
      overNo: 1,
      ballNo: 1,
      legal: true,
      striker: 'A',
      nonStriker: 'B',
      bowler: 'C',
      runsBat: 1,
      extras: 0,
      extraType: null,
      wicketType: null,
      playerOut: null,
      scoreRuns: 1,
      scoreWickets: 0,
      scoreLegalBalls: 1,
      target: null,
    });
    expect(res).toEqual({ inserted: false, duplicate: true });
  });

  it('maps retained balls and computes pruneOldLoops cutoff', async () => {
    const now = new Date('2026-12-27T08:00:00.000Z');
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            match_id: 'demo',
            seq: 5,
            loop_no: 1,
            script_index: 4,
            innings: 1,
            over_no: 1,
            ball_no: 5,
            legal: true,
            striker: 'A',
            non_striker: 'B',
            bowler: 'C',
            runs_bat: 4,
            extras: 0,
            extra_type: null,
            wicket_type: null,
            player_out: null,
            score_runs: 10,
            score_wickets: 0,
            score_legal_balls: 5,
            target: null,
            created_at: now,
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 120 });
    const pool = { query };

    const balls = await getRetainedBalls(pool, 'demo', 4);
    expect(balls).toHaveLength(1);
    expect(balls[0].seq).toBe(5);
    expect(balls[0].createdAt).toBe(now.toISOString());

    expect(await pruneOldLoops(pool, 'demo', 5)).toBe(0);
    expect(await pruneOldLoops(pool, 'demo', 12)).toBe(120);
    expect(query.mock.calls[1][1]).toEqual(['demo', 2]);
  });
});
