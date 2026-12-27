import { describe, expect, it, vi } from 'vitest';
import {
  createCommentaryService,
  formatTemplateCommentary,
  isCommentaryGrounded,
} from '../src/ai/commentary.js';
import { generateMatchScript } from '../src/match/script.js';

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
});
