import { DEMO_MATCH } from '../match/script.js';

/**
 * Map a snake_case balls row to camelCase domain object.
 * @param {Record<string, any>} row
 */
function mapBallRow(row) {
  return {
    matchId: row.match_id,
    seq: Number(row.seq),
    loopNo: Number(row.loop_no),
    scriptIndex: Number(row.script_index),
    innings: Number(row.innings),
    overNo: Number(row.over_no),
    ballNo: Number(row.ball_no),
    legal: Boolean(row.legal),
    striker: row.striker,
    nonStriker: row.non_striker,
    bowler: row.bowler,
    runsBat: Number(row.runs_bat),
    extras: Number(row.extras),
    extraType: row.extra_type ?? null,
    wicketType: row.wicket_type ?? null,
    playerOut: row.player_out ?? null,
    scoreRuns: Number(row.score_runs),
    scoreWickets: Number(row.score_wickets),
    scoreLegalBalls: Number(row.score_legal_balls),
    target: row.target !== null && row.target !== undefined ? Number(row.target) : null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

/**
 * Ensure the demo match row exists in the matches table.
 * @param {import('pg').Pool} pool
 * @returns {Promise<void>}
 */
export async function ensureDemoMatch(pool) {
  await pool.query(
    `INSERT INTO matches (id, title, team_a, team_b, status)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE
     SET title = EXCLUDED.title,
         team_a = EXCLUDED.team_a,
         team_b = EXCLUDED.team_b,
         status = EXCLUDED.status`,
    [DEMO_MATCH.id, DEMO_MATCH.title, DEMO_MATCH.teamA, DEMO_MATCH.teamB, DEMO_MATCH.status],
  );
}

/**
 * List all matches.
 * @param {import('pg').Pool} pool
 * @returns {Promise<Array<{ id: string, title: string, teamA: string, teamB: string, status: string }>>}
 */
export async function listMatches(pool) {
  const res = await pool.query(
    'SELECT id, title, team_a, team_b, status FROM matches ORDER BY id ASC',
  );
  return res.rows.map((r) => ({
    id: r.id,
    title: r.title,
    teamA: r.team_a,
    teamB: r.team_b,
    status: r.status,
  }));
}

/**
 * Fetch a single match by id.
 * @param {import('pg').Pool} pool
 * @param {string} matchId
 */
export async function getMatchById(pool, matchId) {
  const res = await pool.query(
    'SELECT id, title, team_a, team_b, status FROM matches WHERE id = $1',
    [matchId],
  );
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return {
    id: r.id,
    title: r.title,
    teamA: r.team_a,
    teamB: r.team_b,
    status: r.status,
  };
}

/**
 * Persist a delivery row. Returns duplicate: true if (match_id, seq) already exists.
 * @param {import('pg').Pool} pool
 * @param {Record<string, any>} ball
 * @returns {Promise<{ inserted: boolean, duplicate: boolean, createdAt?: string }>}
 */
export async function insertBall(pool, ball) {
  try {
    const res = await pool.query(
      `INSERT INTO balls (
         match_id, seq, loop_no, script_index, innings, over_no, ball_no, legal,
         striker, non_striker, bowler, runs_bat, extras, extra_type,
         wicket_type, player_out, score_runs, score_wickets, score_legal_balls, target
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8,
         $9, $10, $11, $12, $13, $14,
         $15, $16, $17, $18, $19, $20
       )
       RETURNING created_at`,
      [
        ball.matchId,
        ball.seq,
        ball.loopNo,
        ball.scriptIndex,
        ball.innings,
        ball.overNo,
        ball.ballNo,
        ball.legal,
        ball.striker,
        ball.nonStriker,
        ball.bowler,
        ball.runsBat,
        ball.extras,
        ball.extraType,
        ball.wicketType,
        ball.playerOut,
        ball.scoreRuns,
        ball.scoreWickets,
        ball.scoreLegalBalls,
        ball.target,
      ],
    );
    return {
      inserted: true,
      duplicate: false,
      createdAt: res.rows[0].created_at.toISOString(),
    };
  } catch (err) {
    if (err?.code === '23505') {
      return { inserted: false, duplicate: true };
    }
    throw err;
  }
}

/**
 * Fetch retained balls for a match with seq > sinceSeq, ascending.
 * @param {import('pg').Pool} pool
 * @param {string} matchId
 * @param {number} [sinceSeq]
 */
export async function getRetainedBalls(pool, matchId, sinceSeq = 0) {
  const res = await pool.query(
    `SELECT match_id, seq, loop_no, script_index, innings, over_no, ball_no, legal,
            striker, non_striker, bowler, runs_bat, extras, extra_type,
            wicket_type, player_out, score_runs, score_wickets, score_legal_balls, target, created_at
     FROM balls
     WHERE match_id = $1 AND seq > $2
     ORDER BY seq ASC`,
    [matchId, sinceSeq],
  );
  return res.rows.map(mapBallRow);
}

/**
 * Prune balls older than the retained loop window (current + previous 9 loops = 10 loops).
 * @param {import('pg').Pool} pool
 * @param {string} matchId
 * @param {number} currentLoopNo
 * @param {number} [keepLoops]
 * @returns {Promise<number>}
 */
export async function pruneOldLoops(pool, matchId, currentLoopNo, keepLoops = 10) {
  const cutoff = currentLoopNo - keepLoops;
  if (cutoff <= 0) return 0;
  const res = await pool.query(
    'DELETE FROM balls WHERE match_id = $1 AND loop_no <= $2',
    [matchId, cutoff],
  );
  return res.rowCount ?? 0;
}

/**
 * Create a new user account. Returns null if email already exists.
 * @param {import('pg').Pool} pool
 * @param {{ email: string, passwordHash: string, name: string, role?: 'fan' | 'admin' }} user
 */
export async function createUser(pool, { email, passwordHash, name, role = 'fan' }) {
  try {
    const res = await pool.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, name, role`,
      [email.toLowerCase(), passwordHash, name, role],
    );
    return res.rows[0];
  } catch (err) {
    if (err?.code === '23505') {
      return null;
    }
    throw err;
  }
}

/**
 * Find a user by email (case-insensitive via lowercase storage).
 * @param {import('pg').Pool} pool
 * @param {string} email
 */
export async function findUserByEmail(pool, email) {
  const res = await pool.query(
    `SELECT id, email, password_hash, name, role
     FROM users
     WHERE email = $1`,
    [email.toLowerCase()],
  );
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return {
    id: r.id,
    email: r.email,
    passwordHash: r.password_hash,
    name: r.name,
    role: r.role,
  };
}

/**
 * Find a user's public profile and role by id.
 * @param {import('pg').Pool} pool
 * @param {string} id
 */
export async function findUserById(pool, id) {
  const res = await pool.query(
    `SELECT id, email, name, role
     FROM users
     WHERE id = $1`,
    [id],
  );
  return res.rows[0] ?? null;
}

/**
 * Map a predictions row to camelCase domain object.
 * @param {Record<string, any>} r
 */
function mapPredictionRow(r) {
  return {
    id: Number(r.id),
    userId: r.user_id,
    matchId: r.match_id,
    loopNo: Number(r.loop_no),
    innings: Number(r.innings),
    over: Number(r.over_no),
    bucket: r.bucket,
    status: r.status,
    points: r.points !== null && r.points !== undefined ? Number(r.points) : null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

/**
 * Create a prediction. Returns null on unique constraint violation (duplicate).
 * @param {import('pg').Pool} pool
 * @param {{ userId: string, matchId: string, loopNo: number, innings: number, overNo: number, bucket: string }} input
 */
export async function createPrediction(pool, { userId, matchId, loopNo, innings, overNo, bucket }) {
  try {
    const res = await pool.query(
      `INSERT INTO predictions (user_id, match_id, loop_no, innings, over_no, bucket, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'open')
       RETURNING id, user_id, match_id, loop_no, innings, over_no, bucket, status, points, created_at`,
      [userId, matchId, loopNo, innings, overNo, bucket],
    );
    return mapPredictionRow(res.rows[0]);
  } catch (err) {
    if (err?.code === '23505') {
      return null;
    }
    throw err;
  }
}

/**
 * List a user's predictions for a match, newest first.
 * @param {import('pg').Pool} pool
 * @param {string} matchId
 * @param {string} userId
 */
export async function getUserPredictions(pool, matchId, userId) {
  const res = await pool.query(
    `SELECT id, user_id, match_id, loop_no, innings, over_no, bucket, status, points, created_at
     FROM predictions
     WHERE match_id = $1 AND user_id = $2
     ORDER BY id DESC
     LIMIT 50`,
    [matchId, userId],
  );
  return res.rows.map(mapPredictionRow);
}

/**
 * Fetch all open predictions for a match.
 * @param {import('pg').Pool} pool
 * @param {string} matchId
 */
export async function getOpenPredictions(pool, matchId) {
  const res = await pool.query(
    `SELECT id, user_id, match_id, loop_no, innings, over_no, bucket, status, points, created_at
     FROM predictions
     WHERE match_id = $1 AND status = 'open'
     ORDER BY id ASC`,
    [matchId],
  );
  return res.rows.map(mapPredictionRow);
}

/**
 * Score all open predictions for a completed over in a single transaction.
 * @param {import('pg').Pool} pool
 * @param {{ matchId: string, loopNo: number, innings: number, overNo: number, actualRuns: number, calcPoints: (bucket: any, runs: number) => number }} params
 * @returns {Promise<number>} Number of rows scored
 */
export async function scoreOverPredictions(
  pool,
  { matchId, loopNo, innings, overNo, actualRuns, calcPoints },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const openRes = await client.query(
      `SELECT id, bucket
       FROM predictions
       WHERE match_id = $1 AND loop_no = $2 AND innings = $3 AND over_no = $4 AND status = 'open'
       FOR UPDATE`,
      [matchId, loopNo, innings, overNo],
    );

    let scoredCount = 0;
    for (const row of openRes.rows) {
      const pts = calcPoints(row.bucket, actualRuns);
      const upd = await client.query(
        `UPDATE predictions
         SET status = 'scored', points = $1
         WHERE id = $2 AND status = 'open'`,
        [pts, row.id],
      );
      scoredCount += upd.rowCount ?? 0;
    }

    await client.query('COMMIT');
    return scoredCount;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Void a single open prediction by id (or all open predictions for a never-started over).
 * @param {import('pg').Pool} pool
 * @param {number} predictionId
 */
export async function voidPredictionById(pool, predictionId) {
  const res = await pool.query(
    `UPDATE predictions
     SET status = 'void', points = 0
     WHERE id = $1 AND status = 'open'`,
    [predictionId],
  );
  return res.rowCount ?? 0;
}

/**
 * Void all open predictions for a specific (matchId, loopNo, innings, overNo).
 * @param {import('pg').Pool} pool
 * @param {{ matchId: string, loopNo: number, innings: number, overNo: number }} target
 */
export async function voidOverPredictions(pool, { matchId, loopNo, innings, overNo }) {
  const res = await pool.query(
    `UPDATE predictions
     SET status = 'void', points = 0
     WHERE match_id = $1 AND loop_no = $2 AND innings = $3 AND over_no = $4 AND status = 'open'`,
    [matchId, loopNo, innings, overNo],
  );
  return res.rowCount ?? 0;
}

/**
 * Compute top-50 leaderboard for a match from scored predictions.
 * @param {import('pg').Pool} pool
 * @param {string} matchId
 */
export async function getLeaderboard(pool, matchId) {
  const res = await pool.query(
    `SELECT
       u.id AS user_id,
       u.name,
       COALESCE(SUM(p.points), 0)::int AS points,
       COALESCE(SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END), 0)::int AS correct,
       COUNT(p.id)::int AS total
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1 AND p.status = 'scored'
     GROUP BY u.id, u.name
     ORDER BY points DESC, correct DESC, u.name ASC
     LIMIT 50`,
    [matchId],
  );
  return res.rows.map((r, idx) => ({
    rank: idx + 1,
    userId: r.user_id,
    name: r.name,
    points: Number(r.points),
    correct: Number(r.correct),
    total: Number(r.total),
  }));
}

/**
 * Fetch the last N chat messages for a match, ordered oldest to newest.
 * @param {import('pg').Pool} pool
 * @param {string} matchId
 * @param {number} [limit]
 */
export async function getChatMessages(pool, matchId, limit = 50) {
  const res = await pool.query(
    `SELECT c.id, c.match_id, c.user_id, u.name AS user_name, c.text, c.created_at
     FROM chat_messages c
     JOIN users u ON u.id = c.user_id
     WHERE c.match_id = $1
     ORDER BY c.id DESC
     LIMIT $2`,
    [matchId, limit],
  );
  return res.rows.reverse().map((r) => ({
    id: Number(r.id),
    matchId: r.match_id,
    userId: r.user_id,
    userName: r.user_name,
    text: r.text,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  }));
}

/**
 * Insert a new chat message and return it with author name.
 * @param {import('pg').Pool} pool
 * @param {{ matchId: string, userId: string, text: string }} input
 */
export async function insertChatMessage(pool, { matchId, userId, text }) {
  const res = await pool.query(
    `WITH inserted AS (
       INSERT INTO chat_messages (match_id, user_id, text)
       VALUES ($1, $2, $3)
       RETURNING id, match_id, user_id, text, created_at
     )
     SELECT i.id, i.match_id, i.user_id, u.name AS user_name, i.text, i.created_at
     FROM inserted i
     JOIN users u ON u.id = i.user_id`,
    [matchId, userId, text],
  );
  const r = res.rows[0];
  return {
    id: Number(r.id),
    matchId: r.match_id,
    userId: r.user_id,
    userName: r.user_name,
    text: r.text,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

/**
 * Load all cached commentary lines for a script hash.
 * @param {import('pg').Pool} pool
 * @param {string} scriptHash
 * @returns {Promise<Map<number, string>>}
 */
export async function getCommentaryCache(pool, scriptHash) {
  const res = await pool.query(
    `SELECT script_index, text
     FROM commentary_cache
     WHERE script_hash = $1`,
    [scriptHash],
  );
  const map = new Map();
  for (const r of res.rows) {
    map.set(Number(r.script_index), r.text);
  }
  return map;
}

/**
 * Insert or update cached commentary lines for a script hash.
 * @param {import('pg').Pool} pool
 * @param {string} scriptHash
 * @param {Array<{ scriptIndex: number, text: string }>} items
 * @returns {Promise<void>}
 */
export async function upsertCommentaryCache(pool, scriptHash, items) {
  if (items.length === 0) return;
  for (const item of items) {
    await pool.query(
      `INSERT INTO commentary_cache (script_hash, script_index, text)
       VALUES ($1, $2, $3)
       ON CONFLICT (script_hash, script_index) DO UPDATE
       SET text = EXCLUDED.text`,
      [scriptHash, item.scriptIndex, item.text],
    );
  }
}
