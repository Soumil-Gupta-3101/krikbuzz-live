import http from 'node:http';
import { createCommentaryService } from './ai/commentary.js';
import { createLlmClient } from './ai/llm.js';
import { config } from './config.js';
import { createApp } from './app.js';
import { closePool, getPool } from './db/pool.js';
import { getLeaderboard } from './db/repos.js';
import { DEMO_MATCH, generateMatchScript } from './match/script.js';
import { createMatchSimulator } from './match/simulator.js';
import { createWsHub } from './realtime/hub.js';
import { log } from './lib/log.js';

/** @type {ReturnType<typeof createMatchSimulator> | undefined} */
let simulator;
/** @type {ReturnType<typeof createWsHub> | undefined} */
let hub;
/** @type {import('pg').Pool | undefined} */
let pool;
/** @type {ReturnType<typeof createCommentaryService> | undefined} */
let commentaryService;

const app = createApp();
const server = http.createServer(app);

if (config.DATABASE_URL) {
  pool = getPool();
  const llm = createLlmClient();
  const script = generateMatchScript(config.SIM_SEED);
  commentaryService = createCommentaryService({ pool, llm, script });
  await commentaryService.init();

  simulator = createMatchSimulator({
    pool,
    seed: config.SIM_SEED,
    intervalMs: config.BALL_INTERVAL_MS,
    getCommentary: (ball) => commentaryService.getCommentary(ball),
    onBall: (ball) => {
      hub?.broadcastBall(ball);
    },
    onPredictionWindow: (openTargets) => {
      hub?.broadcast(DEMO_MATCH.id, { type: 'prediction_window', openTargets });
    },
    onPredictionsScored: async ({ matchId }) => {
      try {
        const leaderboard = await getLeaderboard(pool, matchId);
        hub?.broadcast(matchId, { type: 'leaderboard', leaderboard });
      } catch (err) {
        log('error', 'leaderboard_broadcast_failed', {
          matchId,
          message: err?.message ?? 'Unknown error',
        });
      }
    },
  });
  await simulator.init();
  hub = createWsHub({ server, simulator });
  simulator.start();
  commentaryService.start();
} else {
  log('warn', 'simulator_skipped_no_db');
}

// Re-mount app with simulator and pool now that they are initialized
const wiredApp = createApp({
  simulator,
  pool,
  jwtSecret: config.JWT_SECRET,
  onChatMessage: (message) => {
    hub?.broadcast(message.matchId, { type: 'chat', message });
  },
});
server.removeAllListeners('request');
server.on('request', wiredApp);

server.listen(config.PORT, () => {
  log('info', 'server_started', {
    port: config.PORT,
    env: config.NODE_ENV,
  });
});

async function shutdown(signal) {
  log('info', 'server_stopping', { signal });
  commentaryService?.stop();
  simulator?.stop();
  hub?.close();
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
