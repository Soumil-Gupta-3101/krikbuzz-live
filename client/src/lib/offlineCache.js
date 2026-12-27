const PREFIX = 'krikbuzz_offline_match_';

/**
 * Save the latest match snapshot and balls for offline viewing.
 * @param {string} matchId
 * @param {{ snapshot: any, balls: Array<any> }} data
 * @returns {number} Timestamp saved
 */
export function saveOfflineMatch(matchId, { snapshot, balls }) {
  const savedAt = Date.now();
  try {
    localStorage.setItem(
      `${PREFIX}${matchId}`,
      JSON.stringify({
        snapshot,
        balls: (balls ?? []).slice(0, 100),
        savedAt,
      }),
    );
  } catch {
    // ignore quota errors
  }
  return savedAt;
}

/**
 * Load the last saved match snapshot and balls.
 * @param {string} matchId
 * @returns {{ snapshot: any, balls: Array<any>, savedAt: number } | null}
 */
export function loadOfflineMatch(matchId) {
  try {
    const raw = localStorage.getItem(`${PREFIX}${matchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.snapshot || !parsed?.savedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Format an offline timestamp for display.
 * @param {number | null} ts
 * @returns {string}
 */
export function formatSavedTime(ts) {
  if (!ts) return 'unknown';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return 'recently';
  }
}
