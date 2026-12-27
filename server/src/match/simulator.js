import {
  applyDelivery,
  computeInningsStats,
  createInitialMatchState,
  formatScore,
  rebuildStateFromBalls,
} from './engine.js';
import { DEMO_MATCH, generateMatchScript } from './script.js';
import { getOpenTargets as computeOpenTargets } from '../predictions/service.js';
import {
  ensureDemoMatch,
  getRetainedBalls,
  insertBall,
  pruneOldLoops,
} from '../db/repos.js';
import { log } from '../lib/log.js';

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
 * }} options
 */
export function createMatchSimulator({
  pool,
  matchId = DEMO_MATCH.id,
  seed = 'krikbuzz-demo-2026',
  intervalMs = 2500,
  onBall,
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
   * Initialize match row and recover state from stored balls.
   */
  async function init() {
    await ensureDemoMatch(pool);
    await reloadFromDb();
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

      const savedBall = { ...ball, createdAt: writeRes.createdAt ?? new Date().toISOString() };
      state = nextState;
      buffer.push(savedBall);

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
    const stats = computeInningsStats(currentInningsBalls);

    // If innings just completed, keep its final score; otherwise use live state
    const score = formatScore({
      runs: state.runs,
      wickets: state.wickets,
      legalBalls: state.legalBalls,
      target: state.target,
    });

    const batterMap = new Map(stats.batters.map((b) => [b.name, b]));
    const activeBatters = [state.striker, state.nonStriker].map(
      (name) => batterMap.get(name) ?? { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false },
    );

    const bowlerMap = new Map(stats.bowlers.map((b) => [b.name, b]));
    const activeBowler = bowlerMap.get(state.bowler) ?? {
      name: state.bowler,
      overs: '0.0',
      legalBalls: 0,
      runs: 0,
      wickets: 0,
    };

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
   * Return retained balls with seq > sinceSeq in ascending order.
   * @param {number} [sinceSeq]
   */
  function getBallsSince(sinceSeq = 0) {
    return buffer.filter((b) => b.seq > sinceSeq);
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
    get scriptLength() {
      return script.entries.length;
    },
  };
}
