/**
 * Fetch JSON from an API endpoint and throw a readable error on non-2xx responses.
 * @param {string} url
 * @param {{ method?: string, body?: unknown, token?: string | null }} [options]
 * @returns {Promise<any>}
 */
async function requestJson(url, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Fetch all matches.
 */
export function fetchMatches() {
  return requestJson('/api/matches');
}

/**
 * Fetch match snapshot by id.
 * @param {string} matchId
 */
export function fetchMatch(matchId) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}`);
}

/**
 * Fetch balls for a match with seq > since.
 * @param {string} matchId
 * @param {number} [since]
 */
export function fetchBalls(matchId, since = 0) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`);
}

/**
 * Sign up a new fan account.
 * @param {{ email: string, password: string, name: string }} payload
 */
export function signup(payload) {
  return requestJson('/api/auth/signup', { method: 'POST', body: payload });
}

/**
 * Log in with email and password.
 * @param {{ email: string, password: string }} payload
 */
export function login(payload) {
  return requestJson('/api/auth/login', { method: 'POST', body: payload });
}

/**
 * Admin-only: force simulation of extra balls.
 * @param {string} matchId
 * @param {number} count
 * @param {string} token
 */
export function simulateBalls(matchId, count, token) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
    method: 'POST',
    body: { count },
    token,
  });
}

/**
 * Fetch current user's predictions for a match.
 * @param {string} matchId
 * @param {string} token
 */
export function fetchMyPredictions(matchId, token) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`, { token });
}

/**
 * Submit a prediction for an open over.
 * @param {string} matchId
 * @param {{ innings: number, over: number, bucket: '0-5' | '6-10' | '11+' }} payload
 * @param {string} token
 */
export function createPrediction(matchId, payload, token) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
    method: 'POST',
    body: payload,
    token,
  });
}

/**
 * Fetch public top-50 leaderboard for a match.
 * @param {string} matchId
 */
export function fetchLeaderboard(matchId) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`);
}

/**
 * Fetch last 50 chat messages for a match.
 * @param {string} matchId
 */
export function fetchChat(matchId) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/chat`);
}

/**
 * Post a chat message to a match.
 * @param {string} matchId
 * @param {string} text
 * @param {string} token
 */
export function sendChatMessage(matchId, text, token) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
    method: 'POST',
    body: { text },
    token,
  });
}

/**
 * Ask a factual question about the match.
 * @param {string} matchId
 * @param {string} question
 * @param {string} token
 */
export function askMatch(matchId, question, token) {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
    method: 'POST',
    body: { question },
    token,
  });
}
