import { describe, expect, it } from 'vitest';
import {
  applyDelivery,
  calcRunRate,
  computeActiveFigures,
  computeInningsStats,
  createInitialMatchState,
  formatOvers,
  rebuildStateFromBalls,
  selectBowler,
} from '../src/match/engine.js';
import { SQUADS } from '../src/match/script.js';

describe('match rules and scoreboard', () => {
  it('formats overs and run rate correctly', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(14)).toBe('2.2');
    expect(formatOvers(120)).toBe('20.0');
    expect(calcRunRate(0, 0)).toBe(0);
    expect(calcRunRate(27, 14)).toBe(11.57);
  });

  it('wides and no-balls add runs without advancing legal balls', () => {
    let state = createInitialMatchState();
    const wide = applyDelivery(
      state,
      { runsBat: 0, extras: 1, extraType: 'wide', wicketType: null },
      { matchId: 'demo', scriptIndex: 0 },
    );
    expect(wide.ball.legal).toBe(false);
    expect(wide.ball.scoreRuns).toBe(1);
    expect(wide.ball.scoreLegalBalls).toBe(0);
    expect(wide.ball.ballNo).toBe(0);

    const noball = applyDelivery(
      wide.nextState,
      { runsBat: 4, extras: 1, extraType: 'noball', wicketType: null },
      { matchId: 'demo', scriptIndex: 1 },
    );
    expect(noball.ball.legal).toBe(false);
    expect(noball.ball.scoreRuns).toBe(6);
    expect(noball.ball.scoreLegalBalls).toBe(0);
    expect(noball.ball.ballNo).toBe(0);
  });

  it('rotates strike on odd runs and at over end', () => {
    let state = createInitialMatchState();
    const opener1 = state.striker;
    const opener2 = state.nonStriker;

    // Ball 1: 1 run -> strike rotates
    let res = applyDelivery(
      state,
      { runsBat: 1, extras: 0, extraType: null, wicketType: null },
      { matchId: 'demo', scriptIndex: 0 },
    );
    expect(res.nextState.striker).toBe(opener2);
    expect(res.nextState.nonStriker).toBe(opener1);

    // Balls 2..6: 0 runs each -> over ends after ball 6, strike rotates back
    state = res.nextState;
    for (let i = 1; i < 6; i += 1) {
      res = applyDelivery(
        state,
        { runsBat: 0, extras: 0, extraType: null, wicketType: null },
        { matchId: 'demo', scriptIndex: i },
      );
      state = res.nextState;
    }
    expect(state.legalBalls).toBe(6);
    expect(state.striker).toBe(opener1);
    expect(state.nonStriker).toBe(opener2);
  });

  it('enforces no consecutive overs by one bowler and max 4 overs each', () => {
    const counts = new Map();
    let prev = null;
    for (let over = 1; over <= 20; over += 1) {
      const bowler = selectBowler(SQUADS.teamB.bowlers, over);
      expect(bowler).not.toBe(prev);
      counts.set(bowler, (counts.get(bowler) ?? 0) + 1);
      prev = bowler;
    }
    for (const count of counts.values()) {
      expect(count).toBeLessThanOrEqual(4);
    }
  });

  it('ends innings at 10 wickets (all out) and starts innings 2 on next ball', () => {
    let state = createInitialMatchState();
    const balls = [];
    for (let i = 0; i < 10; i += 1) {
      const res = applyDelivery(
        state,
        { runsBat: 0, extras: 0, extraType: null, wicketType: 'bowled' },
        { matchId: 'demo', scriptIndex: i },
      );
      balls.push(res.ball);
      state = res.nextState;
    }
    expect(state.wickets).toBe(10);
    expect(state.inningsComplete).toBe(true);

    // Next delivery starts innings 2 with target = 1
    const nextInnings = applyDelivery(
      state,
      { runsBat: 4, extras: 0, extraType: null, wicketType: null },
      { matchId: 'demo', scriptIndex: 10 },
    );
    expect(nextInnings.ball.innings).toBe(2);
    expect(nextInnings.ball.target).toBe(1);
    expect(nextInnings.ball.seq).toBe(11);
    expect(nextInnings.nextState.inningsComplete).toBe(true); // Target 1 reached!

    // Next delivery rolls over to loop 2, innings 1
    const loop2 = applyDelivery(
      nextInnings.nextState,
      { runsBat: 1, extras: 0, extraType: null, wicketType: null },
      { matchId: 'demo', scriptIndex: 0 },
    );
    expect(loop2.ball.loopNo).toBe(2);
    expect(loop2.ball.innings).toBe(1);
    expect(loop2.ball.target).toBeNull();
    expect(loop2.ball.seq).toBe(12);
  });

  it('rebuilds state and recounts score identically from stored balls', () => {
    let state = createInitialMatchState();
    const balls = [];
    const outcomes = [
      { runsBat: 4, extras: 0, extraType: null, wicketType: null },
      { runsBat: 0, extras: 1, extraType: 'wide', wicketType: null },
      { runsBat: 1, extras: 0, extraType: null, wicketType: null },
      { runsBat: 0, extras: 0, extraType: null, wicketType: 'caught' },
      { runsBat: 6, extras: 0, extraType: null, wicketType: null },
    ];
    outcomes.forEach((o, idx) => {
      const res = applyDelivery(state, o, { matchId: 'demo', scriptIndex: idx });
      balls.push(res.ball);
      state = res.nextState;
    });

    const rebuilt = rebuildStateFromBalls(balls);
    expect(rebuilt).toEqual(state);

    const recount = computeInningsStats(balls);
    expect(recount.score.runs).toBe(state.runs);
    expect(recount.score.wickets).toBe(state.wickets);
    expect(recount.score.overs).toBe(formatOvers(state.legalBalls));
  });

  it('computes active batters and bowler figures including maidens, strikeRate, economy, and onStrike', () => {
    let state = createInitialMatchState();
    const balls = [];
    // 6 dot balls -> 1 maiden over, then over 2 starts with a 4 off a no-ball + 1 wide
    for (let i = 0; i < 6; i += 1) {
      const res = applyDelivery(
        state,
        { runsBat: 0, extras: 0, extraType: null, wicketType: null },
        { matchId: 'demo', scriptIndex: i },
      );
      balls.push(res.ball);
      state = res.nextState;
    }

    const over1Bowler = balls[0].bowler;
    const figsOver1 = computeActiveFigures(balls, state);
    expect(figsOver1.batters.map((b) => b.onStrike)).toEqual([true, false]);
    // After over 1, bowler switched to over 2's bowler; check computeInningsStats for over 1 maiden
    const statsAfter1 = computeInningsStats(balls);
    const over1BowlerStat = statsAfter1.bowlers.find((b) => b.name === over1Bowler);
    expect(over1BowlerStat.maidens).toBe(1);
    expect(over1BowlerStat.economy).toBe(0);

    // Over 2 ball 1: no-ball + 4 runs
    const nb = applyDelivery(
      state,
      { runsBat: 4, extras: 1, extraType: 'noball', wicketType: null },
      { matchId: 'demo', scriptIndex: 6 },
    );
    balls.push(nb.ball);
    state = nb.nextState;

    const figsNb = computeActiveFigures(balls, state);
    expect(figsNb.batters[0].runs).toBe(4);
    expect(figsNb.batters[0].balls).toBe(1);
    expect(figsNb.batters[0].fours).toBe(1);
    expect(figsNb.batters[0].strikeRate).toBe(400);
    expect(figsNb.bowler.runs).toBe(5);
    expect(figsNb.bowler.overs).toBe('0.0');
  });
});
