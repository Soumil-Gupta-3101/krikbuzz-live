import { describe, expect, it, vi } from 'vitest';
import {
  createCommentaryService,
  formatTemplateCommentary,
  isCommentaryGrounded,
} from '../src/ai/commentary.js';
import { createLlmClient } from '../src/ai/llm.js';
import { generateMatchScript } from '../src/match/script.js';
import { createMatchSimulator } from '../src/match/simulator.js';

describe('template commentary and number grounding', () => {
  const sampleBall = {
    seq: 12,
    overNo: 2,
    ballNo: 6,
    striker: 'Aarav Mehta',
    bowler: 'Deepak Nair',
    runsBat: 4,
    extras: 0,
    extraType: null,
    wicketType: null,
    playerOut: null,
    scoreRuns: 18,
    scoreWickets: 1,
    target: null,
  };

  it('generates grounded template lines for boundaries, wickets, and extras', () => {
    const fourLine = formatTemplateCommentary(sampleBall);
    expect(fourLine).toContain('Aarav Mehta');
    expect(fourLine).toContain('18/1');
    expect(isCommentaryGrounded(fourLine, sampleBall)).toBe(true);

    const wicketBall = {
      ...sampleBall,
      runsBat: 0,
      wicketType: 'bowled',
      playerOut: 'Aarav Mehta',
      scoreWickets: 2,
    };
    const wicketLine = formatTemplateCommentary(wicketBall);
    expect(wicketLine).toContain('WICKET');
    expect(isCommentaryGrounded(wicketLine, wicketBall)).toBe(true);

    const wideBall = {
      ...sampleBall,
      runsBat: 0,
      extras: 1,
      extraType: 'wide',
      scoreRuns: 19,
    };
    const wideLine = formatTemplateCommentary(wideBall);
    expect(wideLine).toContain('Wide');
    expect(isCommentaryGrounded(wideLine, wideBall)).toBe(true);
  });

  it('rejects AI commentary lines containing numbers not in ball data', () => {
    expect(isCommentaryGrounded('Cracking 4 by Aarav Mehta, 18/1 now!', sampleBall)).toBe(true);
    expect(isCommentaryGrounded('Aarav Mehta moves to 50 with a 4!', sampleBall)).toBe(false);
    expect(isCommentaryGrounded('100kph yorker!', sampleBall)).toBe(false);
  });

  it('caches grounded batch AI commentary and falls back to templates when AI fails or invents numbers', async () => {
    const script = generateMatchScript('commentary-test-seed');
    const cachedRows = new Map();
    const pool = {
      async query(sql, params) {
        if (sql.includes('SELECT script_index')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO commentary_cache')) {
          cachedRows.set(params[1], params[2]);
          return { rows: [] };
        }
        return { rows: [] };
      },
    };

    const llm = {
      complete: vi.fn().mockResolvedValueOnce({
        text: JSON.stringify({
          lines: [
            { index: 0, text: 'Solid start! Score 0/0.' },
            { index: 1, text: 'Invented 999 speed delivery!' },
          ],
        }),
      }),
    };

    const service = createCommentaryService({ pool, llm, script });
    await service.init();
    const savedCount = await service.fillNextBatch();

    expect(savedCount).toBe(1);
    expect(cachedRows.get(0)).toBe('Solid start! Score 0/0.');
    expect(cachedRows.has(1)).toBe(false);

    // Index 0 returns cached AI line; index 1 falls back to template
    expect(
      service.getCommentary({
        scriptIndex: 0,
        striker: 'Aarav Mehta',
        bowler: 'Deepak Nair',
        runsBat: 0,
        extras: 0,
        extraType: null,
        wicketType: null,
        scoreRuns: 0,
        scoreWickets: 0,
        overNo: 1,
        ballNo: 1,
        target: null,
      }),
    ).toBe('Solid start! Score 0/0.');

    const fallback = service.getCommentary({ ...sampleBall, scriptIndex: 1 });
    expect(fallback).toContain('FOUR!');
  });

  it('normalizes ambiguous "X runs, Y wickets" phrasing into "Team score X/Y" without AI calls', async () => {
    const script = generateMatchScript('wording-test-seed');
    const pool = {
      async query(sql) {
        if (sql.includes('SELECT script_index')) {
          return {
            rows: [{ script_index: 0, text: 'Neeraj Hegde remains on strike, 104 runs, 2 wickets.' }],
          };
        }
        return { rows: [] };
      },
    };
    const service = createCommentaryService({ pool, llm: undefined, script });
    await service.init();
    const line = service.getCommentary({
      ...sampleBall,
      scriptIndex: 0,
      scoreRuns: 104,
      scoreWickets: 2,
    });
    expect(line).toBe('Neeraj Hegde remains on strike — Team score 104/2.');
  });

  it('makes zero new AI calls in loop 2 and after restart/pruning, and falls back to templates on 429', async () => {
    const script = generateMatchScript('two-loop-seed');
    const ballRows = [];
    const cacheRows = new Map();

    const pool = {
      async query(sql, params = []) {
        if (sql.startsWith('INSERT INTO matches')) return { rows: [] };
        if (sql.startsWith('SELECT match_id, seq')) {
          return { rows: ballRows.filter((r) => r.seq > Number(params[1] ?? 0)) };
        }
        if (sql.startsWith('INSERT INTO balls')) {
          const created_at = new Date();
          ballRows.push({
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
        if (sql.includes('SELECT script_index')) {
          return {
            rows: Array.from(cacheRows.entries()).map(([script_index, text]) => ({
              script_index,
              text,
            })),
          };
        }
        if (sql.includes('INSERT INTO commentary_cache')) {
          cacheRows.set(params[1], params[2]);
          return { rows: [] };
        }
        return { rows: [], rowCount: 0 };
      },
    };

    const complete = vi.fn().mockImplementation(async ({ user }) => {
      const batch = JSON.parse(user);
      return {
        text: JSON.stringify({
          lines: batch.map((b) => ({
            index: b.index,
            text: `AI call: ${b.striker} vs ${b.bowler}, score ${b.scoreRuns}/${b.scoreWickets}.`,
          })),
        }),
      };
    });

    const service1 = createCommentaryService({ pool, llm: { complete }, script });
    await service1.init();

    // Fill the entire script cache in loop 1
    while (cacheRows.size < script.entries.length) {
      await service1.fillNextBatch();
    }
    const callsAfterLoop1 = complete.mock.calls.length;
    expect(callsAfterLoop1).toBe(Math.ceil(script.entries.length / 20));

    // Run two full loops through the simulator
    const sim = createMatchSimulator({
      pool,
      seed: 'two-loop-seed',
      getCommentary: (ball) => service1.getCommentary(ball),
    });
    await sim.init();

    for (let i = 0; i < script.entries.length * 2; i += 1) {
      const saved = await sim.step();
      expect(saved.commentary).toContain('AI call:');
    }

    // Attempting fillNextBatch in loop 2 makes zero new AI calls
    await service1.fillNextBatch();
    expect(complete).toHaveBeenCalledTimes(callsAfterLoop1);

    // Simulate restart: new commentary service loads from commentary_cache -> 0 AI calls
    const service2 = createCommentaryService({ pool, llm: { complete }, script });
    await service2.init();
    await service2.fillNextBatch();
    expect(complete).toHaveBeenCalledTimes(callsAfterLoop1);

    // On 429, LLM client backs off for 60s and getCommentary returns template immediately
    let now = 1000;
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 429 });
    const rateLimitedLlm = createLlmClient({
      groqApiKey: 'gsk-test',
      geminiApiKey: undefined,
      fetchFn,
      nowFn: () => now,
    });
    const service429 = createCommentaryService({
      pool: { query: async () => ({ rows: [] }) },
      llm: rateLimitedLlm,
      script,
    });
    await service429.fillNextBatch();
    await service429.fillNextBatch(); // skipped due to 60s cooldown
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(service429.getCommentary(sampleBall)).toContain('FOUR!');
  });
});
