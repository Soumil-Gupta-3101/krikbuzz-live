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
