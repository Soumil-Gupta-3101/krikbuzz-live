import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { closePool, getPool } from './db/pool.js';
import { createMatchSimulator } from './match/simulator.js';
import { log } from './lib/log.js';

/** @type {ReturnType<typeof createMatchSimulator> | undefined} */
let simulator;

if (config.DATABASE_URL) {
  const pool = getPool();
  simulator = createMatchSimulator({
    pool,
    seed: config.SIM_SEED,
    intervalMs: config.BALL_INTERVAL_MS,
  });
  await simulator.init();
  simulator.start();
} else {
  log('warn', 'simulator_skipped_no_db');
}

const app = createApp({ simulator });
const server = http.createServer(app);

server.listen(config.PORT, () => {
  log('info', 'server_started', {
    port: config.PORT,
    env: config.NODE_ENV,
  });
});

async function shutdown(signal) {
  log('info', 'server_stopping', { signal });
  simulator?.stop();
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
