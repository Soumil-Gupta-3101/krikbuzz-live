import { spawn } from 'node:child_process';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

/**
 * Spawn a workspace script and forward its output.
 * @param {string} workspace
 * @returns {import('node:child_process').ChildProcess}
 */
function startWorkspace(workspace) {
  const child = spawn(npmCmd, ['run', 'dev', '-w', workspace], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  child.on('exit', (code) => {
    if (code && code !== 0) {
      process.exitCode = code;
    }
  });
  return child;
}

const server = startWorkspace('server');
const client = startWorkspace('client');

function shutdown() {
  server.kill('SIGINT');
  client.kill('SIGINT');
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
