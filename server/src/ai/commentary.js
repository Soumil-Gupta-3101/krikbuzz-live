import { getCommentaryCache, upsertCommentaryCache } from '../db/repos.js';
import { log } from '../lib/log.js';
import { applyDelivery, createInitialMatchState } from '../match/engine.js';

const BATCH_SIZE = 20;
const JOB_INTERVAL_MS = 15_000;

/**
 * Build a deterministic, data-grounded template commentary line for a single delivery.
 * Uses only numbers and names present in the ball data.
 * @param {any} ball
 * @returns {string}
 */
export function formatTemplateCommentary(ball) {
  const {
    bowler,
    striker,
    runsBat,
    extras,
    extraType,
    wicketType,
    playerOut,
    scoreRuns,
    scoreWickets,
  } = ball;

  if (wicketType) {
    const outName = playerOut || striker;
    return `WICKET! ${bowler} gets ${outName} (${wicketType}). Score ${scoreRuns}/${scoreWickets}.`;
  }
  if (extraType === 'wide') {
    return `Wide ball from ${bowler}, ${extras} extra${extras === 1 ? '' : 's'} added. Score ${scoreRuns}/${scoreWickets}.`;
  }
  if (extraType === 'noball') {
    return runsBat > 0
      ? `No-ball by ${bowler}! ${striker} takes ${runsBat} off the bat plus ${extras} extra. Score ${scoreRuns}/${scoreWickets}.`
      : `No-ball from ${bowler}, ${extras} extra added. Score ${scoreRuns}/${scoreWickets}.`;
  }
  if (extraType === 'bye' || extraType === 'legbye') {
    return `${extras} ${extraType}${extras === 1 ? '' : 's'} as ${striker} watches ${bowler} go by. Score ${scoreRuns}/${scoreWickets}.`;
  }
  if (runsBat === 6) {
    return `SIX! ${striker} launches ${bowler} for 6! Score ${scoreRuns}/${scoreWickets}.`;
  }
  if (runsBat === 4) {
    return `FOUR! ${striker} drives ${bowler} to the boundary for 4. Score ${scoreRuns}/${scoreWickets}.`;
  }
  if (runsBat === 0) {
    return `Dot ball, ${bowler} keeps ${striker} quiet for 0. Score ${scoreRuns}/${scoreWickets}.`;
  }
  return `${striker} takes ${runsBat} run${runsBat === 1 ? '' : 's'} off ${bowler}. Score ${scoreRuns}/${scoreWickets}.`;
}

/**
 * Verify that every integer appearing in an AI commentary line is present in that ball's data.
 * @param {string} line
 * @param {any} ball
 * @returns {boolean}
 */
export function isCommentaryGrounded(line, ball) {
  if (!line || typeof line !== 'string') return false;
  const trimmed = line.trim();
  if (trimmed.length === 0 || trimmed.length > 240) return false;

  const allowed = new Set(
    [
      ball.runsBat,
      ball.extras,
      ball.overNo,
      ball.ballNo,
      ball.scoreRuns,
      ball.scoreWickets,
      ball.target,
    ]
      .filter((v) => v !== null && v !== undefined)
      .map((v) => String(v)),
  );

  const matches = trimmed.match(/\d+/g) ?? [];
  return matches.every((num) => allowed.has(num));
}

/**
 * Precompute the deterministic ball objects for a match script so batch commentary
 * has exact batters, bowlers, and scores without touching live state.
 * @param {Array<any>} entries
 * @param {string} matchId
 */
function buildScriptBalls(entries, matchId = 'demo') {
  let state = createInitialMatchState();
  const balls = [];
  for (let i = 0; i < entries.length; i += 1) {
    const res = applyDelivery(state, entries[i], { matchId, scriptIndex: i });
    balls.push(res.ball);
    state = res.nextState;
  }
  return balls;
}

/**
 * Create a background batch AI commentary service with DB cache and template fallback.
 * @param {{
 *   pool: import('pg').Pool,
 *   llm?: { complete: Function },
 *   script: { scriptHash: string, entries: Array<any> },
 *   intervalMs?: number,
 * }} options
 */
export function createCommentaryService({ pool, llm, script, intervalMs = JOB_INTERVAL_MS }) {
  /** @type {Map<number, string>} */
  let cache = new Map();
  const scriptBalls = buildScriptBalls(script.entries);
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;
  let running = false;

  async function init() {
    try {
      cache = await getCommentaryCache(pool, script.scriptHash);
    } catch (err) {
      log('warn', 'commentary_cache_load_failed', { message: err?.message ?? 'Error' });
    }
  }

  /**
   * Normalize ambiguous ", X runs, Y wickets" phrasing into "— Team score X/Y"
   * so cached AI lines clearly distinguish team score from batter stats.
   * @param {string} text
   * @param {any} ball
   * @returns {string}
   */
  function normalizeScoreWording(text, ball) {
    const pattern = new RegExp(
      `,?\\s*\\b${ball.scoreRuns}\\s+runs?,\\s*${ball.scoreWickets}\\s+wickets?\\.?`,
      'i',
    );
    if (pattern.test(text)) {
      return text.replace(pattern, ` — Team score ${ball.scoreRuns}/${ball.scoreWickets}.`);
    }
    return text;
  }

  /**
   * Return cached AI commentary if available, otherwise deterministic template.
   * Synchronous and non-blocking.
   * @param {any} ball
   * @returns {string}
   */
  function getCommentary(ball) {
    const cached = cache.get(ball.scriptIndex);
    if (cached && isCommentaryGrounded(cached, ball)) {
      return normalizeScoreWording(cached, ball);
    }
    return formatTemplateCommentary(ball);
  }

  /**
   * Generate and cache up to 20 missing commentary lines in one LLM request.
   * Rejects any line containing numbers absent from that ball's data.
   */
  async function fillNextBatch() {
    if (!llm || running) return 0;
    const missing = [];
    for (let i = 0; i < scriptBalls.length && missing.length < BATCH_SIZE; i += 1) {
      if (!cache.has(i)) {
        missing.push(scriptBalls[i]);
      }
    }
    if (missing.length === 0) {
      stop();
      return 0;
    }

    running = true;
    try {
      const payload = missing.map((b) => ({
        index: b.scriptIndex,
        striker: b.striker,
        bowler: b.bowler,
        runsBat: b.runsBat,
        extras: b.extras,
        extraType: b.extraType,
        wicketType: b.wicketType,
        scoreRuns: b.scoreRuns,
        scoreWickets: b.scoreWickets,
      }));

      const res = await llm.complete({
        system:
          'You are a concise cricket commentator. For each ball object, write one exciting sentence (max 180 chars) using ONLY the names and numbers present in that ball object. Format the team score as "Team score X/Y" (never "X runs, Y wickets" after a batter name). Do not invent any new numbers. Return ONLY JSON: {"lines":[{"index":0,"text":"..."}]}.',
        user: JSON.stringify(payload),
        timeoutMs: 8000,
        jsonMode: true,
        maxTokens: 1500,
      });

      if (!res?.text) return 0;

      const parsed = JSON.parse(res.text);
      const items = Array.isArray(parsed?.lines) ? parsed.lines : [];
      const valid = [];

      for (const item of items) {
        const idx = Number(item?.index);
        const text = typeof item?.text === 'string' ? item.text.trim() : '';
        const ball = scriptBalls[idx];
        if (!ball || !text) continue;
        if (isCommentaryGrounded(text, ball)) {
          cache.set(idx, text);
          valid.push({ scriptIndex: idx, text });
        }
      }

      if (valid.length > 0) {
        await upsertCommentaryCache(pool, script.scriptHash, valid);
      }
      return valid.length;
    } catch (err) {
      log('warn', 'commentary_batch_failed', { message: err?.message ?? 'Error' });
      return 0;
    } finally {
      running = false;
    }
  }

  function start() {
    if (timer || !llm) return;
    timer = setInterval(() => {
      fillNextBatch().catch(() => {});
    }, intervalMs);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    init,
    getCommentary,
    fillNextBatch,
    start,
    stop,
  };
}
