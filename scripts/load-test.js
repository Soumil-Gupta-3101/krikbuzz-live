import { WebSocket } from 'ws';

const CLIENT_COUNT = Number(process.env.LOAD_CLIENTS || 50);
const TARGET_BALLS = Number(process.env.LOAD_BALLS || 4);
const BASE_URL = process.env.LOAD_TEST_URL || 'ws://127.0.0.1:3000/ws?matchId=demo';
const TIMEOUT_MS = Number(process.env.LOAD_TIMEOUT_MS || 25_000);

/**
 * Connect one WebSocket client and collect ball messages.
 * @param {string} url
 */
function openClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    /** @type {Array<{ seq: number, latencyMs: number }>} */
    const received = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg?.type === 'ball') {
        received.push({
          seq: msg.seq,
          latencyMs: Math.max(0, Date.now() - msg.ts),
        });
      }
    });

    ws.once('open', () => resolve({ ws, received }));
    ws.once('error', reject);
  });
}

/**
 * Verify a sequence array is strictly contiguous (no gaps, no duplicates, no reordering).
 * @param {number[]} seqs
 */
function assertContiguous(seqs) {
  for (let i = 1; i < seqs.length; i += 1) {
    if (seqs[i] !== seqs[i - 1] + 1) {
      throw new Error(`Non-contiguous seq: ${seqs[i - 1]} -> ${seqs[i]}`);
    }
  }
}

async function main() {
  console.log(`Connecting ${CLIENT_COUNT} clients to ${BASE_URL} (target ${TARGET_BALLS} balls)...`);
  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, () => openClient(BASE_URL)),
  );

  // Wait until every client has received at least TARGET_BALLS live balls
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (clients.every((c) => c.received.length >= TARGET_BALLS)) {
      break;
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  for (let i = 0; i < clients.length; i += 1) {
    const seqs = clients[i].received.map((r) => r.seq);
    if (seqs.length < TARGET_BALLS) {
      throw new Error(`Client ${i} received only ${seqs.length}/${TARGET_BALLS} balls`);
    }
    assertContiguous(seqs);
  }

  // Test reconnect replay: disconnect client 0, wait for 2 more balls, reconnect with since=lastSeq
  const reconnectBaseSeq = clients[0].received[clients[0].received.length - 1].seq;
  clients[0].ws.close();

  const waitSeq = reconnectBaseSeq + 2;
  const replayDeadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < replayDeadline) {
    if (clients[1].received.some((r) => r.seq >= waitSeq)) {
      break;
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  const separator = BASE_URL.includes('?') ? '&' : '?';
  const reconnected = await openClient(`${BASE_URL}${separator}since=${reconnectBaseSeq}`);
  await new Promise((r) => setTimeout(r, 300));
  const replayedSeqs = reconnected.received.map((r) => r.seq);
  if (replayedSeqs.length < 2) {
    throw new Error(`Expected >= 2 replayed balls since ${reconnectBaseSeq}, got ${replayedSeqs.length}`);
  }
  assertContiguous([reconnectBaseSeq, ...replayedSeqs]);

  // Compute latency stats across all live deliveries
  const latencies = clients
    .flatMap((c) => c.received.map((r) => r.latencyMs))
    .sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
  const max = latencies[latencies.length - 1] ?? 0;

  for (const c of clients) {
    c.ws.close();
  }
  reconnected.ws.close();

  console.log(
    JSON.stringify({
      clients: CLIENT_COUNT,
      ballsPerClient: TARGET_BALLS,
      replayedSeqs,
      latencyMs: { p50, p95, max },
    }),
  );

  if (max >= 1000) {
    throw new Error(`Max latency ${max}ms exceeded 1000ms SLA`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
