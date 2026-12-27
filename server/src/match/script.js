import { createHash } from 'node:crypto';

export const DEMO_MATCH = Object.freeze({
  id: 'demo',
  title: 'Mumbai Mavericks vs Bengaluru Blazers',
  teamA: 'Mumbai Mavericks',
  teamB: 'Bengaluru Blazers',
  status: 'live',
});

export const SQUADS = Object.freeze({
  teamA: Object.freeze({
    name: 'Mumbai Mavericks',
    batters: Object.freeze([
      'Aarav Mehta',
      'Rohan Kulkarni',
      'Kabir Nair',
      'Siddharth Rao',
      'Vikram Joshi',
      'Devansh Patel',
      'Arjun Deshmukh',
      'Pranav Iyer',
      'Kunal Verma',
      'Nikhil Sharma',
      'Tarun Shetty',
    ]),
    bowlers: Object.freeze([
      'Kunal Verma',
      'Nikhil Sharma',
      'Tarun Shetty',
      'Arjun Deshmukh',
      'Pranav Iyer',
    ]),
  }),
  teamB: Object.freeze({
    name: 'Bengaluru Blazers',
    batters: Object.freeze([
      'Ishaan Gowda',
      'Karthik Reddy',
      'Aditya Menon',
      'Neeraj Hegde',
      'Varun Bhat',
      'Manish Rao',
      'Harshavardhan K',
      'Surya Prakash',
      'Deepak Nair',
      'Ritesh Kumar',
      'Yashwant Pai',
    ]),
    bowlers: Object.freeze([
      'Deepak Nair',
      'Ritesh Kumar',
      'Yashwant Pai',
      'Surya Prakash',
      'Harshavardhan K',
    ]),
  }),
});

/**
 * Create a deterministic 32-bit PRNG (Mulberry32) from a string seed.
 * @param {string} seed
 * @returns {() => number}
 */
export function createSeededRng(seed) {
  const digest = createHash('sha256').update(String(seed)).digest();
  let state = digest.readUInt32LE(0);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick a delivery outcome using the seeded PRNG.
 * @param {() => number} rng
 * @returns {{ runsBat: number, extras: number, extraType: string | null, wicketType: string | null }}
 */
function sampleOutcome(rng) {
  const roll = rng();
  if (roll < 0.04) {
    // Wide: 1 extra (occasionally +1 more run)
    const extraRuns = rng() < 0.15 ? 2 : 1;
    return { runsBat: 0, extras: extraRuns, extraType: 'wide', wicketType: null };
  }
  if (roll < 0.065) {
    // No-ball: 1 extra + batter runs (0, 1, or 4)
    const batRoll = rng();
    const runsBat = batRoll < 0.4 ? 0 : batRoll < 0.8 ? 1 : 4;
    return { runsBat, extras: 1, extraType: 'noball', wicketType: null };
  }
  if (roll < 0.08) {
    // Bye or legbye: 1 or 2 extras
    const extraType = rng() < 0.5 ? 'bye' : 'legbye';
    const extras = rng() < 0.8 ? 1 : 2;
    return { runsBat: 0, extras, extraType, wicketType: null };
  }
  if (roll < 0.125) {
    // Wicket on a legal ball
    const types = ['bowled', 'caught', 'lbw', 'runout'];
    const wicketType = types[Math.floor(rng() * types.length)];
    return { runsBat: 0, extras: 0, extraType: null, wicketType };
  }
  if (roll < 0.42) {
    return { runsBat: 0, extras: 0, extraType: null, wicketType: null };
  }
  if (roll < 0.75) {
    return { runsBat: 1, extras: 0, extraType: null, wicketType: null };
  }
  if (roll < 0.84) {
    return { runsBat: 2, extras: 0, extraType: null, wicketType: null };
  }
  if (roll < 0.86) {
    return { runsBat: 3, extras: 0, extraType: null, wicketType: null };
  }
  if (roll < 0.95) {
    return { runsBat: 4, extras: 0, extraType: null, wicketType: null };
  }
  return { runsBat: 6, extras: 0, extraType: null, wicketType: null };
}

/**
 * Generate a deterministic sequence of delivery outcomes for one full T20 match (2 innings).
 * Each innings runs until 20 overs (120 legal balls), 10 wickets, or target reached.
 * @param {string} seed
 * @returns {{ scriptHash: string, entries: Array<{ innings: 1 | 2, runsBat: number, extras: number, extraType: string | null, wicketType: string | null }> }}
 */
export function generateMatchScript(seed) {
  const rng = createSeededRng(seed);
  /** @type {Array<{ innings: 1 | 2, runsBat: number, extras: number, extraType: string | null, wicketType: string | null }>} */
  const entries = [];

  let innings1Runs = 0;

  for (const innings of /** @type {const} */ ([1, 2])) {
    let runs = 0;
    let wickets = 0;
    let legalBalls = 0;
    const target = innings === 2 ? innings1Runs + 1 : null;

    while (legalBalls < 120 && wickets < 10 && (target === null || runs < target)) {
      const outcome = sampleOutcome(rng);
      entries.push({ innings, ...outcome });
      runs += outcome.runsBat + outcome.extras;
      const isLegal = outcome.extraType !== 'wide' && outcome.extraType !== 'noball';
      if (isLegal) {
        legalBalls += 1;
      }
      if (outcome.wicketType) {
        wickets += 1;
      }
    }

    if (innings === 1) {
      innings1Runs = runs;
    }
  }

  const scriptHash = createHash('sha256')
    .update(JSON.stringify({ seed, entries }))
    .digest('hex')
    .slice(0, 16);

  return { scriptHash, entries };
}
