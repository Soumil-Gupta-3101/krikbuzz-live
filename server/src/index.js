import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { closePool, getPool } from './db/pool.js';
import { createMatchSimulator } from './match/simulator.js';
import { createWsHub } from './realtime/hub.js';
import { log } from './lib/log.js';

/** @type {ReturnType<typeof createMatchSimulator> | undefined} */
let simulator;
/** @type {ReturnType<typeof createWsHub> | undefined} */
let hub;
/** @type {import('pg').Pool | undefined} */
let pool;

const app = createApp();
const server = http.createServer(app);

if (config.DATABASE_URL) {
  pool = getPool();
  simulator = createMatchSimulator({
    pool,
    seed: config.SIM_SEED,
    intervalMs: config.BALL_INTERVAL_MS,
    onBall: (ball) => {
      hub?.broadcastBall(ball);
    },
  });
  await simulator.init();
  hub = createWsHub({ server, simulator });
  simulator.start();
} else {
  log('warn', 'simulator_skipped_no_db');
}

// Re-mount app with simulator and pool now that they are initialized
const wiredApp = createApp({ simulator, pool, jwtSecret: config.JWT_SECRET });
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
  simulator?.stop();
  hub?.close();
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
