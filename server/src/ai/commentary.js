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
