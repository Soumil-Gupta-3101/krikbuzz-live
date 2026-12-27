import {
  applyDelivery,
  computeActiveFigures,
  createInitialMatchState,
  formatScore,
  rebuildStateFromBalls,
} from './engine.js';
import { DEMO_MATCH, generateMatchScript } from './script.js';
import {
  calculatePredictionPoints,
  getOpenTargets as computeOpenTargets,
  getOverRuns,
  reconcileOpenPredictions,
} from '../predictions/service.js';
import {
  ensureDemoMatch,
  getOpenPredictions,
  getRetainedBalls,
  insertBall,
  pruneOldLoops,
  scoreOverPredictions,
  voidOverPredictions,
  voidPredictionById,
} from '../db/repos.js';
import { log } from '../lib/log.js';
import { formatTemplateCommentary } from '../ai/commentary.js';

const RETAINED_LOOPS = 10;

/**
 * Create a match simulator that serializes deliveries, persists before state update,
 * recovers from restarts, prunes old loops, and invokes onBall hooks.
 * @param {{
 *   pool: import('pg').Pool,
 *   matchId?: string,
 *   seed?: string,
 *   intervalMs?: number,
 *   onBall?: (ball: any, snapshot: any) => void,
 *   onPredictionsScored?: (info: { matchId: string, scored: number, voided: number }) => void,
 *   onPredictionWindow?: (openTargets: Array<{ innings: number, over: number }>) => void,
 *   getCommentary?: (ball: any) => string,
 * }} options
 */
export function createMatchSimulator({
  pool,
  matchId = DEMO_MATCH.id,
  seed = 'krikbuzz-demo-2026',
  intervalMs = 2500,
  onBall,
  onPredictionsScored,
  onPredictionWindow,
  getCommentary,
}) {
  const script = generateMatchScript(seed);
  let state = createInitialMatchState();
  /** @type {Array<any>} */
  let buffer = [];
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;
  let queue = Promise.resolve();

  /**
   * Reload state and in-memory ball buffer from the database.
   */
  async function reloadFromDb() {
    const retained = await getRetainedBalls(pool, matchId, 0);
    buffer = retained;
    state = rebuildStateFromBalls(retained);
  }

  /**
   * Initialize match row, recover state from stored balls, and reconcile stale open predictions.
   */
  async function init() {
    await ensureDemoMatch(pool);
    await reloadFromDb();
    try {
      await reconcileOpenPredictions({
        pool,
        matchId,
        balls: buffer,
        state,
        repos: {
          getOpenPredictions,
          scoreOverPredictions,
          voidPredictionById,
        },
      });
    } catch (err) {
      log('error', 'reconcile_predictions_failed', {
        matchId,
        message: err?.message ?? 'Unknown error',
      });
    }
  }

  /**
   * Enqueue an async operation so only one delivery processes at a time.
   * @template T
   * @param {() => Promise<T>} task
   * @returns {Promise<T>}
   */
  function enqueue(task) {
    const run = queue.then(task, task);
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /**
   * Advance the match by one delivery, persisting before updating state or notifying.
   */
  function step() {
    return enqueue(async () => {
      const nextScriptIndex = (state.scriptIndex + 1) % script.entries.length;
      const outcome = script.entries[nextScriptIndex];
      const prevLoopNo = state.loopNo;

      const { ball, nextState } = applyDelivery(state, outcome, {
        matchId,
        scriptIndex: nextScriptIndex,
      });

      const writeRes = await insertBall(pool, ball);
      if (writeRes.duplicate) {
        log('warn', 'ball_duplicate_key_reload', { matchId, seq: ball.seq });
        await reloadFromDb();
        return null;
      }

      const prevTargetsJson = JSON.stringify(
        computeOpenTargets(state).map(({ innings, over }) => ({ innings, over })),
      );
      const savedBall = {
        ...ball,
        commentary: getCommentary ? getCommentary(ball) : formatTemplateCommentary(ball),
        createdAt: writeRes.createdAt ?? new Date().toISOString(),
      };
      state = nextState;
      buffer.push(savedBall);

      const currentInningsBalls = buffer.filter(
        (b) => b.loopNo === savedBall.loopNo && b.innings === savedBall.innings,
      );
      const figures = computeActiveFigures(currentInningsBalls, state);
      savedBall.batters = figures.batters;
      savedBall.bowlerStats = figures.bowler;

      if (savedBall.loopNo > prevLoopNo) {
        const minLoop = savedBall.loopNo - (RETAINED_LOOPS - 1);
        buffer = buffer.filter((b) => b.loopNo >= minLoop);
        try {
          await pruneOldLoops(pool, matchId, savedBall.loopNo, RETAINED_LOOPS);
        } catch (err) {
          log('error', 'prune_loops_failed', {
            matchId,
            loopNo: savedBall.loopNo,
            message: err?.message ?? 'Unknown error',
          });
        }
      }

      if (onBall) {
        try {
          onBall(savedBall, getSnapshot());
        } catch (err) {
          log('error', 'on_ball_hook_failed', {
            matchId,
            seq: savedBall.seq,
            message: err?.message ?? 'Unknown error',
          });
        }
      }

      // Score completed over or early innings end, and void unstarted overs if innings ended
      const overFinished = savedBall.legal && savedBall.scoreLegalBalls % 6 === 0;
      if (overFinished || nextState.inningsComplete) {
        try {
          let scored = 0;
          let voided = 0;
          const actualRuns = getOverRuns(buffer, {
            loopNo: savedBall.loopNo,
            innings: savedBall.innings,
            overNo: savedBall.overNo,
          });
          if (actualRuns !== null) {
            scored += await scoreOverPredictions(pool, {
              matchId,
              loopNo: savedBall.loopNo,
              innings: savedBall.innings,
              overNo: savedBall.overNo,
              actualRuns,
              calcPoints: calculatePredictionPoints,
            });
          }

          if (nextState.inningsComplete && savedBall.overNo < 20) {
            voided += await voidOverPredictions(pool, {
              matchId,
              loopNo: savedBall.loopNo,
              innings: savedBall.innings,
              overNo: savedBall.overNo + 1,
            });
          }

          if ((scored > 0 || voided > 0) && onPredictionsScored) {
            onPredictionsScored({ matchId, scored, voided });
          }
        } catch (err) {
          log('error', 'prediction_scoring_failed', {
            matchId,
            seq: savedBall.seq,
            message: err?.message ?? 'Unknown error',
          });
        }
      }

      const nextTargets = computeOpenTargets(state).map(({ innings, over }) => ({ innings, over }));
      if (onPredictionWindow && JSON.stringify(nextTargets) !== prevTargetsJson) {
        try {
          onPredictionWindow(nextTargets);
        } catch (err) {
          log('error', 'on_prediction_window_failed', {
            matchId,
            message: err?.message ?? 'Unknown error',
          });
        }
      }

      return savedBall;
    });
  }

  /**
   * Build the current match snapshot from in-memory state and current-innings balls.
   */
  function getSnapshot() {
    const currentInningsBalls = buffer.filter(
      (b) => b.loopNo === state.loopNo && b.innings === state.innings,
    );
    const { batters: activeBatters, bowler: activeBowler } = computeActiveFigures(
      currentInningsBalls,
      state,
    );

    // If innings just completed, keep its final score; otherwise use live state
    const score = formatScore({
      runs: state.runs,
      wickets: state.wickets,
      legalBalls: state.legalBalls,
      target: state.target,
    });

    return {
      match: DEMO_MATCH,
      score,
      batters: activeBatters,
      bowler: activeBowler,
      openTargets: computeOpenTargets(state).map(({ innings, over }) => ({ innings, over })),
      lastSeq: state.seq,
    };
  }

  /**
   * Return currently open prediction targets with server-derived loopNo.
   */
  function getOpenTargets() {
    return computeOpenTargets(state);
  }

  /**
   * Ensure a ball has post-ball batters and bowlerStats (for example after a DB restart).
   * @param {any} ball
   */
  function enrichBall(ball) {
    if (ball.batters && ball.bowlerStats) {
      return ball;
    }
    const upToBall = buffer.filter(
      (b) => b.loopNo === ball.loopNo && b.innings === ball.innings && b.seq <= ball.seq,
    );
    const ballState = rebuildStateFromBalls(upToBall);
    const figures = computeActiveFigures(upToBall, ballState);
    ball.batters = figures.batters;
    ball.bowlerStats = figures.bowler;
    return ball;
  }

  /**
   * Return retained balls with seq > sinceSeq in ascending order.
   * @param {number} [sinceSeq]
   */
  function getBallsSince(sinceSeq = 0) {
    return buffer.filter((b) => b.seq > sinceSeq).map(enrichBall);
  }

  /**
   * Start the periodic simulation timer.
   */
  function start() {
    if (timer) return;
    timer = setInterval(() => {
      step().catch((err) => {
        log('error', 'simulator_tick_failed', {
          matchId,
          message: err?.message ?? 'Unknown error',
        });
      });
    }, intervalMs);
  }

  /**
   * Stop the simulation timer.
   */
  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    init,
    step,
    start,
    stop,
    getSnapshot,
    getOpenTargets,
    getBallsSince,
    get scriptHash() {
      return script.scriptHash;
    },
    get script() {
      return script;
    },
    get scriptLength() {
      return script.entries.length;
    },
  };
}
