import { describe, expect, it } from 'vitest';
import {
  formatTemplateCommentary,
  isCommentaryGrounded,
} from '../src/ai/commentary.js';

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
});
