import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { log } from './lib/log.js';

const app = createApp();
const server = http.createServer(app);

server.listen(config.PORT, () => {
  log('info', 'server_started', {
    port: config.PORT,
    env: config.NODE_ENV,
  });
});

function shutdown(signal) {
  log('info', 'server_stopping', { signal });
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
