/**
 * Fetch JSON from an API endpoint and throw a readable error on non-2xx responses.
 * @param {string} url
 * @returns {Promise<any>}
 */
async function requestJson(url) {
  const res = await fetch(url);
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
