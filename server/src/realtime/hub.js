import { WebSocket, WebSocketServer } from 'ws';
import { formatScore } from '../match/engine.js';
import { DEMO_MATCH } from '../match/script.js';
import { log } from '../lib/log.js';

const MAX_PAYLOAD_BYTES = 1024;
const HEARTBEAT_INTERVAL_MS = 30_000;

/**
 * Format a ball into the WebSocket "ball" message contract.
 * @param {any} b
 * @returns {Record<string, any>}
 */
export function formatWsBall(b) {
  return {
    type: 'ball',
    seq: b.seq,
    loop: b.loopNo,
    innings: b.innings,
    over: b.overNo,
    ball: b.ballNo,
    legal: b.legal,
    striker: b.striker,
    nonStriker: b.nonStriker,
    bowler: b.bowlerStats ?? {
      name: b.bowler,
      overs: '0.0',
      maidens: 0,
      runs: 0,
      wickets: 0,
      economy: 0,
    },
    batters: b.batters ?? [],
    runsBat: b.runsBat,
    extras: b.extras,
    extraType: b.extraType,
    wicket: b.wicketType ? { type: b.wicketType, playerOut: b.playerOut } : null,
    score: formatScore({
      runs: b.scoreRuns,
      wickets: b.scoreWickets,
      legalBalls: b.scoreLegalBalls,
      target: b.target,
    }),
    commentary: b.commentary ?? null,
    ts: Date.now(),
  };
}

/**
 * Create the WebSocket hub for /ws?matchId=<id>&since=<seq>.
 * @param {{
 *   server: import('node:http').Server,
 *   simulator: ReturnType<import('../match/simulator.js').createMatchSimulator>,
 *   heartbeatMs?: number,
 * }} options
 */
export function createWsHub({ server, simulator, heartbeatMs = HEARTBEAT_INTERVAL_MS }) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD_BYTES,
  });

  /** @type {Map<string, Set<WebSocket>>} */
  const clientsByMatch = new Map();

  /**
   * Safely send a JSON payload to one socket, isolating failures.
   * @param {WebSocket} ws
   * @param {string} payload
   * @param {string} matchId
   */
  function safeSend(ws, payload, matchId) {
    if (ws.readyState !== WebSocket.OPEN) {
      clientsByMatch.get(matchId)?.delete(ws);
      return;
    }
    try {
      ws.send(payload);
    } catch (err) {
      log('warn', 'ws_send_failed', { matchId, message: err?.message ?? 'Send failed' });
      clientsByMatch.get(matchId)?.delete(ws);
      try {
        ws.terminate();
      } catch {
        // ignore termination error
      }
    }
  }

  /**
   * Broadcast a JSON-serializable event to all sockets subscribed to matchId.
   * @param {string} matchId
   * @param {Record<string, any>} event
   */
  function broadcast(matchId, event) {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;
    const payload = JSON.stringify(event);
    for (const ws of Array.from(clients)) {
      safeSend(ws, payload, matchId);
    }
  }

  /**
   * Broadcast a persisted ball to all subscribers of its match.
   * @param {any} ball
   */
  function broadcastBall(ball) {
    broadcast(ball.matchId, formatWsBall(ball));
  }

  wss.on('connection', (ws, _req, context) => {
    const { matchId, since } = context;
    /** @type {any} */ (ws).isAlive = true;

    ws.on('pong', () => {
      /** @type {any} */ (ws).isAlive = true;
    });

    // Server-to-client only: ignore any incoming client messages.
    ws.on('message', () => {});

    ws.on('error', (err) => {
      log('warn', 'ws_socket_error', { matchId, message: err?.message ?? 'Socket error' });
      clientsByMatch.get(matchId)?.delete(ws);
    });

    ws.on('close', () => {
      clientsByMatch.get(matchId)?.delete(ws);
    });

    // Synchronous replay then subscribe in the same tick: no gaps, duplicates, or reordering.
    if (since !== null) {
      const missed = simulator.getBallsSince(since);
      for (const ball of missed) {
        safeSend(ws, JSON.stringify(formatWsBall(ball)), matchId);
      }
    }

    if (!clientsByMatch.has(matchId)) {
      clientsByMatch.set(matchId, new Set());
    }
    clientsByMatch.get(matchId).add(ws);
  });

  function handleUpgrade(req, socket, head) {
    let url;
    try {
      url = new URL(req.url ?? '/', 'http://localhost');
    } catch {
      socket.destroy();
      return;
    }

    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const matchId = url.searchParams.get('matchId') || DEMO_MATCH.id;
    if (matchId !== DEMO_MATCH.id) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const sinceRaw = url.searchParams.get('since');
    let since = null;
    if (sinceRaw !== null && sinceRaw !== '') {
      const parsed = Number(sinceRaw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      since = parsed;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, { matchId, since });
    });
  }

  server.on('upgrade', handleUpgrade);

  const heartbeatTimer = setInterval(() => {
    for (const [matchId, clients] of clientsByMatch.entries()) {
      for (const ws of Array.from(clients)) {
        if (/** @type {any} */ (ws).isAlive === false) {
          clients.delete(ws);
          ws.terminate();
          continue;
        }
        /** @type {any} */ (ws).isAlive = false;
        try {
          ws.ping();
        } catch {
          clients.delete(ws);
          ws.terminate();
        }
      }
      if (clients.size === 0) {
        clientsByMatch.delete(matchId);
      }
    }
  }, heartbeatMs);

  function close() {
    clearInterval(heartbeatTimer);
    server.off('upgrade', handleUpgrade);
    for (const clients of clientsByMatch.values()) {
      for (const ws of clients) {
        ws.terminate();
      }
    }
    clientsByMatch.clear();
    wss.close();
  }

  return {
    broadcast,
    broadcastBall,
    close,
    getClientCount(matchId = DEMO_MATCH.id) {
      return clientsByMatch.get(matchId)?.size ?? 0;
    },
  };
}
