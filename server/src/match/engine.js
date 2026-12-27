import { SQUADS } from './script.js';

export const MAX_OVERS = 20;
export const MAX_LEGAL_BALLS = MAX_OVERS * 6;
export const MAX_WICKETS = 10;
export const MAX_BOWLER_OVERS = 4;

/**
 * Format legal balls as cricket overs string (e.g., 14 -> "2.2").
 * @param {number} legalBalls
 * @returns {string}
 */
export function formatOvers(legalBalls) {
  const completed = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${completed}.${balls}`;
}

/**
 * Calculate run rate rounded to 2 decimal places (0 when no legal balls).
 * @param {number} runs
 * @param {number} legalBalls
 * @returns {number}
 */
export function calcRunRate(runs, legalBalls) {
  if (legalBalls <= 0) {
    return 0;
  }
  return Math.round(((runs * 6) / legalBalls) * 100) / 100;
}

/**
 * Build a scoreboard summary object matching the API/WebSocket contract.
 * @param {{ runs: number, wickets: number, legalBalls: number, target: number | null }} stats
 * @returns {{ runs: number, wickets: number, overs: string, runRate: number, target: number | null }}
 */
export function formatScore({ runs, wickets, legalBalls, target }) {
  return {
    runs,
    wickets,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
    target,
  };
}

/**
 * Select the bowler for a 1-based over number, ensuring max 4 overs and no consecutive overs.
 * @param {readonly string[]} bowlers
 * @param {number} overNo
 * @returns {string}
 */
export function selectBowler(bowlers, overNo) {
  return bowlers[(overNo - 1) % bowlers.length];
}

/**
 * Create the initial state for an innings.
 * @param {{ loopNo: number, innings: 1 | 2, target: number | null, seq: number, scriptIndex: number }} params
 */
export function createInningsState({ loopNo, innings, target, seq, scriptIndex }) {
  const battingSquad = innings === 1 ? SQUADS.teamA : SQUADS.teamB;
  const bowlingSquad = innings === 1 ? SQUADS.teamB : SQUADS.teamA;
  return {
    loopNo,
    innings,
    seq,
    scriptIndex,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    target,
    striker: battingSquad.batters[0],
    nonStriker: battingSquad.batters[1],
    nextBatterIdx: 2,
    bowler: selectBowler(bowlingSquad.bowlers, 1),
    inningsComplete: false,
  };
}

/**
 * Create the initial state at the very start of a match (before ball seq 1).
 */
export function createInitialMatchState() {
  return createInningsState({
    loopNo: 1,
    innings: 1,
    target: null,
    seq: 0,
    scriptIndex: -1,
  });
}

/**
 * Determine whether an innings has ended.
 * @param {{ wickets: number, legalBalls: number, runs: number, target: number | null }} state
 * @returns {boolean}
 */
export function isInningsOver({ wickets, legalBalls, runs, target }) {
  if (wickets >= MAX_WICKETS) return true;
  if (legalBalls >= MAX_LEGAL_BALLS) return true;
  if (target !== null && runs >= target) return true;
  return false;
}

/**
 * Advance match state by one delivery outcome (pure, no I/O).
 * @param {ReturnType<typeof createInitialMatchState>} prevState
 * @param {{ runsBat: number, extras: number, extraType: string | null, wicketType: string | null }} outcome
 * @param {{ matchId: string, scriptIndex: number }} meta
 */
export function applyDelivery(prevState, outcome, { matchId, scriptIndex }) {
  // If previous innings ended, roll into next innings or next loop before applying delivery
  let base = prevState;
  if (prevState.inningsComplete) {
    if (prevState.innings === 1) {
      base = createInningsState({
        loopNo: prevState.loopNo,
        innings: 2,
        target: prevState.runs + 1,
        seq: prevState.seq,
        scriptIndex: prevState.scriptIndex,
      });
    } else {
      base = createInningsState({
        loopNo: prevState.loopNo + 1,
        innings: 1,
        target: null,
        seq: prevState.seq,
        scriptIndex: prevState.scriptIndex,
      });
    }
  }

  const battingSquad = base.innings === 1 ? SQUADS.teamA : SQUADS.teamB;
  const bowlingSquad = base.innings === 1 ? SQUADS.teamB : SQUADS.teamA;

  const overNo = Math.floor(base.legalBalls / 6) + 1;
  const currentBowler = selectBowler(bowlingSquad.bowlers, overNo);
  const legal = outcome.extraType !== 'wide' && outcome.extraType !== 'noball';

  const newLegalBalls = base.legalBalls + (legal ? 1 : 0);
  const ballNo = legal ? ((newLegalBalls - 1) % 6) + 1 : base.legalBalls % 6;

  const totalBallRuns = outcome.runsBat + outcome.extras;
  const newRuns = base.runs + totalBallRuns;
  const newWickets = base.wickets + (outcome.wicketType ? 1 : 0);

  const strikerAtDelivery = base.striker;
  const nonStrikerAtDelivery = base.nonStriker;
  const playerOut = outcome.wicketType ? strikerAtDelivery : null;

  const ball = {
    matchId,
    seq: base.seq + 1,
    loopNo: base.loopNo,
    scriptIndex,
    innings: base.innings,
    overNo,
    ballNo,
    legal,
    striker: strikerAtDelivery,
    nonStriker: nonStrikerAtDelivery,
    bowler: currentBowler,
    runsBat: outcome.runsBat,
    extras: outcome.extras,
    extraType: outcome.extraType,
    wicketType: outcome.wicketType,
    playerOut,
    scoreRuns: newRuns,
    scoreWickets: newWickets,
    scoreLegalBalls: newLegalBalls,
    target: base.target,
  };

  // Compute next striker / nonStriker / nextBatterIdx
  let nextStriker = strikerAtDelivery;
  let nextNonStriker = nonStrikerAtDelivery;
  let nextBatterIdx = base.nextBatterIdx;

  if (outcome.wicketType && newWickets < MAX_WICKETS && nextBatterIdx < battingSquad.batters.length) {
    nextStriker = battingSquad.batters[nextBatterIdx];
    nextBatterIdx += 1;
  }

  const runsRun =
    outcome.extraType === 'wide'
      ? Math.max(0, outcome.extras - 1)
      : outcome.extraType === 'noball'
        ? outcome.runsBat
        : outcome.runsBat + outcome.extras;

  if (runsRun % 2 === 1) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  const inningsComplete = isInningsOver({
    wickets: newWickets,
    legalBalls: newLegalBalls,
    runs: newRuns,
    target: base.target,
  });

  if (!inningsComplete && legal && newLegalBalls % 6 === 0) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  const nextOverNo = Math.floor(newLegalBalls / 6) + 1;
  const nextBowler = inningsComplete
    ? currentBowler
    : selectBowler(bowlingSquad.bowlers, Math.min(nextOverNo, MAX_OVERS));

  const nextState = {
    loopNo: base.loopNo,
    innings: base.innings,
    seq: ball.seq,
    scriptIndex,
    runs: newRuns,
    wickets: newWickets,
    legalBalls: newLegalBalls,
    target: base.target,
    striker: nextStriker,
    nonStriker: nextNonStriker,
    nextBatterIdx,
    bowler: nextBowler,
    inningsComplete,
  };

  return { ball, nextState };
}

/**
 * Rebuild engine state from an ordered list of stored balls.
 * @param {Array<ReturnType<typeof applyDelivery>['ball']>} balls
 */
export function rebuildStateFromBalls(balls) {
  if (!balls || balls.length === 0) {
    return createInitialMatchState();
  }

  // Find the start of the latest loop & innings to replay cleanly for batter/bowler state
  const last = balls[balls.length - 1];
  const currentInningsBalls = balls.filter(
    (b) => b.loopNo === last.loopNo && b.innings === last.innings,
  );

  let state = createInningsState({
    loopNo: last.loopNo,
    innings: last.innings,
    target: last.target,
    seq: currentInningsBalls[0].seq - 1,
    scriptIndex: currentInningsBalls[0].scriptIndex - 1,
  });

  for (const b of currentInningsBalls) {
    const { nextState } = applyDelivery(
      state,
      {
        runsBat: b.runsBat,
        extras: b.extras,
        extraType: b.extraType,
        wicketType: b.wicketType,
      },
      { matchId: b.matchId, scriptIndex: b.scriptIndex },
    );
    state = nextState;
  }

  // Preserve exact seq from last stored ball
  state.seq = last.seq;
  state.scriptIndex = last.scriptIndex;
  return state;
}

/**
 * Recount score and player stats from a list of balls in the current innings.
 * @param {Array<ReturnType<typeof applyDelivery>['ball']>} inningsBalls
 */
export function computeInningsStats(inningsBalls) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let target = null;

  /** @type {Map<string, { name: string, runs: number, balls: number, fours: number, sixes: number, strikeRate: number, out: boolean }>} */
  const batters = new Map();
  /** @type {Map<string, { name: string, overs: string, maidens: number, legalBalls: number, runs: number, wickets: number, economy: number }>} */
  const bowlers = new Map();
  /** @type {Map<number, { bowler: string, legalBalls: number, runs: number }>} */
  const overSummaries = new Map();

  for (const b of inningsBalls) {
    runs += b.runsBat + b.extras;
    if (b.legal) legalBalls += 1;
    if (b.wicketType) wickets += 1;
    if (b.target !== null && b.target !== undefined) target = b.target;

    if (!batters.has(b.striker)) {
      batters.set(b.striker, {
        name: b.striker,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
      });
    }
    const strikerStat = batters.get(b.striker);
    strikerStat.runs += b.runsBat;
    if (b.extraType !== 'wide') strikerStat.balls += 1;
    if (b.runsBat === 4) strikerStat.fours += 1;
    if (b.runsBat === 6) strikerStat.sixes += 1;
    if (b.playerOut === b.striker) strikerStat.out = true;
    strikerStat.strikeRate =
      strikerStat.balls > 0
        ? Math.round((strikerStat.runs / strikerStat.balls) * 10000) / 100
        : 0;

    if (!bowlers.has(b.bowler)) {
      bowlers.set(b.bowler, {
        name: b.bowler,
        overs: '0.0',
        maidens: 0,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
      });
    }
    const bowlerStat = bowlers.get(b.bowler);
    const conceded = b.extraType !== 'bye' && b.extraType !== 'legbye' ? b.runsBat + b.extras : 0;
    bowlerStat.runs += conceded;
    if (b.legal) bowlerStat.legalBalls += 1;
    if (b.wicketType && b.wicketType !== 'runout') bowlerStat.wickets += 1;
    bowlerStat.overs = formatOvers(bowlerStat.legalBalls);
    bowlerStat.economy =
      bowlerStat.legalBalls > 0
        ? Math.round(((bowlerStat.runs * 6) / bowlerStat.legalBalls) * 100) / 100
        : 0;

    const overSummary = overSummaries.get(b.overNo) ?? {
      bowler: b.bowler,
      legalBalls: 0,
      runs: 0,
    };
    if (b.legal) overSummary.legalBalls += 1;
    overSummary.runs += conceded;
    overSummaries.set(b.overNo, overSummary);
  }

  for (const ov of overSummaries.values()) {
    if (ov.legalBalls === 6 && ov.runs === 0) {
      const bStat = bowlers.get(ov.bowler);
      if (bStat) bStat.maidens += 1;
    }
  }

  return {
    score: formatScore({ runs, wickets, legalBalls, target }),
    batters: Array.from(batters.values()),
    bowlers: Array.from(bowlers.values()),
  };
}

/**
 * Compute active batters (striker + non-striker) and active bowler figures
 * as they stand in the given state. Shared by GET /api/matches/:id and WS "ball" messages.
 * @param {Array<any>} inningsBalls
 * @param {{ striker: string, nonStriker: string, bowler: string }} state
 */
export function computeActiveFigures(inningsBalls, state) {
  const stats = computeInningsStats(inningsBalls);
  const batterMap = new Map(stats.batters.map((b) => [b.name, b]));
  const bowlerMap = new Map(stats.bowlers.map((b) => [b.name, b]));

  const batters = [state.striker, state.nonStriker].map((name, idx) => {
    const existing = batterMap.get(name) ?? {
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      out: false,
    };
    return {
      ...existing,
      onStrike: idx === 0,
    };
  });

  const bowler = bowlerMap.get(state.bowler) ?? {
    name: state.bowler,
    overs: '0.0',
    maidens: 0,
    legalBalls: 0,
    runs: 0,
    wickets: 0,
    economy: 0,
  };

  return { batters, bowler };
}

/**
 * Compute and attach post-ball `batters` and `bowlerStats` to every ball in `balls`
 * in a single O(N) pass (grouped by loopNo and innings).
 * @param {Array<any>} balls Ascending by seq
 * @returns {Array<any>}
 */
export function attachAllBallFigures(balls) {
  if (!balls || balls.length === 0) return [];

  let currentLoop = null;
  let currentInnings = null;
  let state = null;
  /** @type {Map<string, any>} */
  let batters = new Map();
  /** @type {Map<string, any>} */
  let bowlers = new Map();
  /** @type {Map<number, { bowler: string, legalBalls: number, runs: number }>} */
  let overSummaries = new Map();

  for (const b of balls) {
    if (b.loopNo !== currentLoop || b.innings !== currentInnings) {
      currentLoop = b.loopNo;
      currentInnings = b.innings;
      state = createInningsState({
        loopNo: b.loopNo,
        innings: b.innings,
        target: b.target,
        seq: b.seq - 1,
        scriptIndex: b.scriptIndex - 1,
      });
      batters = new Map();
      bowlers = new Map();
      overSummaries = new Map();
    }

    const { nextState } = applyDelivery(
      state,
      {
        runsBat: b.runsBat,
        extras: b.extras,
        extraType: b.extraType,
        wicketType: b.wicketType,
      },
      { matchId: b.matchId, scriptIndex: b.scriptIndex },
    );
    state = nextState;

    if (!batters.has(b.striker)) {
      batters.set(b.striker, {
        name: b.striker,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
      });
    }
    const strikerStat = batters.get(b.striker);
    strikerStat.runs += b.runsBat;
    if (b.extraType !== 'wide') strikerStat.balls += 1;
    if (b.runsBat === 4) strikerStat.fours += 1;
    if (b.runsBat === 6) strikerStat.sixes += 1;
    if (b.playerOut === b.striker) strikerStat.out = true;
    strikerStat.strikeRate =
      strikerStat.balls > 0
        ? Math.round((strikerStat.runs / strikerStat.balls) * 10000) / 100
        : 0;

    if (!bowlers.has(b.bowler)) {
      bowlers.set(b.bowler, {
        name: b.bowler,
        overs: '0.0',
        maidens: 0,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
      });
    }
    const bowlerStat = bowlers.get(b.bowler);
    const conceded = b.extraType !== 'bye' && b.extraType !== 'legbye' ? b.runsBat + b.extras : 0;
    bowlerStat.runs += conceded;
    if (b.legal) bowlerStat.legalBalls += 1;
    if (b.wicketType && b.wicketType !== 'runout') bowlerStat.wickets += 1;
    bowlerStat.overs = formatOvers(bowlerStat.legalBalls);
    bowlerStat.economy =
      bowlerStat.legalBalls > 0
        ? Math.round(((bowlerStat.runs * 6) / bowlerStat.legalBalls) * 100) / 100
        : 0;

    const overSummary = overSummaries.get(b.overNo) ?? {
      bowler: b.bowler,
      legalBalls: 0,
      runs: 0,
    };
    const prevMaiden = overSummary.legalBalls === 6 && overSummary.runs === 0;
    if (b.legal) overSummary.legalBalls += 1;
    overSummary.runs += conceded;
    const nowMaiden = overSummary.legalBalls === 6 && overSummary.runs === 0;
    if (!prevMaiden && nowMaiden) {
      bowlerStat.maidens += 1;
    }
    overSummaries.set(b.overNo, overSummary);

    b.batters = [state.striker, state.nonStriker].map((name, idx) => {
      const existing = batters.get(name) ?? {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
      };
      return { ...existing, onStrike: idx === 0 };
    });

    const activeBowler = bowlers.get(state.bowler) ?? {
      name: state.bowler,
      overs: '0.0',
      maidens: 0,
      legalBalls: 0,
      runs: 0,
      wickets: 0,
      economy: 0,
    };
    b.bowlerStats = { ...activeBowler };
  }

  return balls;
}
