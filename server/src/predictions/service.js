export const PREDICTION_BUCKETS = Object.freeze(['0-5', '6-10', '11+']);

/**
 * Map total runs in an over (including extras) to a prediction bucket.
 * @param {number} runs
 * @returns {'0-5' | '6-10' | '11+'}
 */
export function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Compute points for a predicted bucket against actual over runs:
 * 10 for exact match, 3 for adjacent bucket, 0 otherwise.
 * @param {'0-5' | '6-10' | '11+'} predictedBucket
 * @param {number} actualRuns
 * @returns {number}
 */
export function calculatePredictionPoints(predictedBucket, actualRuns) {
  const actualBucket = getBucketForRuns(actualRuns);
  const predIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (predIdx === -1 || actualIdx === -1) return 0;
  const diff = Math.abs(predIdx - actualIdx);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

/**
 * Determine currently open prediction targets from simulator state.
 * Server derives loopNo for each open { innings, over }.
 * @param {{
 *   seq: number,
 *   loopNo: number,
 *   innings: 1 | 2,
 *   legalBalls: number,
 *   wickets: number,
 *   inningsComplete: boolean,
 * }} state
 * @returns {Array<{ loopNo: number, innings: 1 | 2, over: number }>}
 */
export function getOpenTargets(state) {
  if (!state) return [];

  // Before any delivery in the match, over 1 of loop 1 innings 1 is open.
  if (state.seq === 0) {
    return [{ loopNo: state.loopNo, innings: 1, over: 1 }];
  }

  // If current innings just finished, only the first over of the next innings/loop is open.
  if (state.inningsComplete) {
    if (state.innings === 1) {
      return [{ loopNo: state.loopNo, innings: 2, over: 1 }];
    }
    return [{ loopNo: state.loopNo + 1, innings: 1, over: 1 }];
  }

  const currentOver = Math.min(20, Math.floor(state.legalBalls / 6) + 1);
  /** @type {Array<{ loopNo: number, innings: 1 | 2, over: number }>} */
  const targets = [];

  if (currentOver < 20) {
    targets.push({
      loopNo: state.loopNo,
      innings: state.innings,
      over: currentOver + 1,
    });
  }

  // During over 20 or once 9 wickets are down, the first over of the next innings is also open.
  if (currentOver === 20 || state.wickets >= 9) {
    if (state.innings === 1) {
      targets.push({ loopNo: state.loopNo, innings: 2, over: 1 });
    } else {
      targets.push({ loopNo: state.loopNo + 1, innings: 1, over: 1 });
    }
  }

  return targets;
}

/**
 * Resolve a client's { innings, over } request against open targets.
 * Returns the matching target with server-derived loopNo, or null if locked/not open.
 * @param {ReturnType<typeof getOpenTargets>} openTargets
 * @param {number} innings
 * @param {number} over
 */
export function resolveOpenTarget(openTargets, innings, over) {
  return openTargets.find((t) => t.innings === innings && t.over === over) ?? null;
}

/**
 * Sum total runs (bat + extras) for a specific (loopNo, innings, overNo) from balls.
 * @param {Array<any>} balls
 * @param {{ loopNo: number, innings: number, overNo: number }} target
 * @returns {number | null}
 */
export function getOverRuns(balls, { loopNo, innings, overNo }) {
  const overBalls = balls.filter(
    (b) => b.loopNo === loopNo && b.innings === innings && b.overNo === overNo,
  );
  if (overBalls.length === 0) return null;
  return overBalls.reduce((sum, b) => sum + b.runsBat + b.extras, 0);
}

/**
 * Determine whether a target (loopNo, innings, overNo) is strictly in the past
 * relative to the current match state.
 * @param {{ loopNo: number, innings: number, overNo: number }} pred
 * @param {{ loopNo: number, innings: number, legalBalls: number, inningsComplete: boolean }} state
 */
export function isTargetPast(pred, state) {
  if (pred.loopNo < state.loopNo) return true;
  if (pred.loopNo > state.loopNo) return false;
  if (pred.innings < state.innings) return true;
  if (pred.innings > state.innings) return false;
  if (state.inningsComplete) return true;
  const currentOver = Math.floor(state.legalBalls / 6) + 1;
  return pred.over < currentOver;
}

/**
 * Reconcile stale open predictions at startup or innings end:
 * score overs that have recorded balls and are complete/past, and void past overs with no balls.
 * @param {{
 *   pool: import('pg').Pool,
 *   matchId: string,
 *   balls: Array<any>,
 *   state: any,
 *   repos: {
 *     getOpenPredictions: Function,
 *     scoreOverPredictions: Function,
 *     voidPredictionById: Function,
 *   },
 * }} params
 * @returns {Promise<{ scored: number, voided: number }>}
 */
export async function reconcileOpenPredictions({ pool, matchId, balls, state, repos }) {
  const openRows = await repos.getOpenPredictions(pool, matchId);
  if (openRows.length === 0) return { scored: 0, voided: 0 };

  let scored = 0;
  let voided = 0;
  const scoredKeys = new Set();

  for (const row of openRows) {
    const key = `${row.loopNo}:${row.innings}:${row.over}`;
    const overBalls = balls.filter(
      (b) => b.loopNo === row.loopNo && b.innings === row.innings && b.overNo === row.over,
    );

    const legalCount = overBalls.filter((b) => b.legal).length;
    const past = isTargetPast(row, state);
    const overCompleted =
      legalCount >= 6 ||
      (overBalls.length > 0 && past) ||
      (overBalls.length > 0 &&
        state.inningsComplete &&
        row.loopNo === state.loopNo &&
        row.innings === state.innings);

    if (overCompleted) {
      if (!scoredKeys.has(key)) {
        scoredKeys.add(key);
        const actualRuns = overBalls.reduce((sum, b) => sum + b.runsBat + b.extras, 0);
        scored += await repos.scoreOverPredictions(pool, {
          matchId,
          loopNo: row.loopNo,
          innings: row.innings,
          overNo: row.over,
          actualRuns,
          calcPoints: calculatePredictionPoints,
        });
      }
    } else if (past && overBalls.length === 0) {
      voided += await repos.voidPredictionById(pool, row.id);
    }
  }

  return { scored, voided };
}
