import http from 'node:http';
import { WebSocket } from 'ws';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createMatchSimulator } from '../src/match/simulator.js';
import { createWsHub } from '../src/realtime/hub.js';

function createMemoryPool() {
  const rows = [];
  return {
    async query(sql, params = []) {
      if (sql.startsWith('INSERT INTO matches')) return { rows: [] };
      if (sql.startsWith('SELECT match_id, seq')) {
        const since = Number(params[1] ?? 0);
        return { rows: rows.filter((r) => r.seq > since) };
      }
      if (sql.startsWith('INSERT INTO balls')) {
        const created_at = new Date();
        rows.push({
          match_id: params[0],
          seq: params[1],
          loop_no: params[2],
          script_index: params[3],
          innings: params[4],
          over_no: params[5],
          ball_no: params[6],
          legal: params[7],
          striker: params[8],
          non_striker: params[9],
          bowler: params[10],
          runs_bat: params[11],
          extras: params[12],
          extra_type: params[13],
          wicket_type: params[14],
          player_out: params[15],
          score_runs: params[16],
          score_wickets: params[17],
          score_legal_balls: params[18],
          target: params[19],
          created_at,
        });
        return { rows: [{ created_at }] };
      }
      if (sql.startsWith('DELETE FROM balls')) return { rowCount: 0 };
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on('message', (data) => {
      messages.push(JSON.parse(data.toString()));
    });
    ws.on('open', () => resolve({ ws, messages }));
    ws.on('error', reject);
  });
}

describe('WebSocket hub', () => {
  /** @type {Array<() => Promise<void>>} */
  const cleanups = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()();
    }
  });

  it('replays missed balls when since is provided and receives live balls without gaps or duplicates', async () => {
    const pool = createMemoryPool();
    let hub;
    const simulator = createMatchSimulator({
      pool,
      seed: 'ws-test-seed',
      onBall: (ball) => hub.broadcastBall(ball),
    });
    await simulator.init();

    const server = http.createServer(createApp({ simulator }));
    hub = createWsHub({ server, simulator });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    cleanups.push(async () => {
      hub.close();
      await new Promise((resolve) => server.close(resolve));
    });

    // Generate balls 1, 2, 3 before connecting
    await simulator.step();
    await simulator.step();
    await simulator.step();

    // Client A: live only (no since)
    const clientLive = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    // Client B: replay since=1 (should get 2, 3)
    const clientReplay = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=demo&since=1`);
    cleanups.push(async () => {
      clientLive.ws.close();
      clientReplay.ws.close();
    });

    // Wait a tick for replay messages
    await new Promise((r) => setTimeout(r, 30));
    expect(clientLive.messages).toEqual([]);
    expect(clientReplay.messages.map((m) => m.seq)).toEqual([2, 3]);
    expect(clientReplay.messages[0].type).toBe('ball');

    // Emit ball 4 live -> both receive seq 4
    await simulator.step();
    await new Promise((r) => setTimeout(r, 30));

    expect(clientLive.messages.map((m) => m.seq)).toEqual([4]);
    expect(clientReplay.messages.map((m) => m.seq)).toEqual([2, 3, 4]);
  });

  it('enforces 1 kB max payload and isolates bad sockets', async () => {
    const pool = createMemoryPool();
    let hub;
    const simulator = createMatchSimulator({
      pool,
      seed: 'ws-test-seed',
      onBall: (ball) => hub.broadcastBall(ball),
    });
    await simulator.init();

    const server = http.createServer(createApp({ simulator }));
    hub = createWsHub({ server, simulator });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    cleanups.push(async () => {
      hub.close();
      await new Promise((resolve) => server.close(resolve));
    });

    const goodClient = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    const badClient = await connectWs(`ws://127.0.0.1:${port}/ws?matchId=demo`);
    cleanups.push(async () => {
      goodClient.ws.close();
      badClient.ws.close();
    });

    // Send oversized > 1 kB payload from badClient -> server closes badClient without affecting goodClient
    const closedPromise = new Promise((resolve) => {
      badClient.ws.on('close', (code) => resolve(code));
    });
    badClient.ws.send('x'.repeat(2048));
    const closeCode = await closedPromise;
    expect(closeCode).toBe(1009);

    await simulator.step();
    await new Promise((r) => setTimeout(r, 30));
    expect(goodClient.messages.map((m) => m.seq)).toEqual([1]);
  });
});
