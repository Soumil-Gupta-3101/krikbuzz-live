# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is a single-process modular monolith built on Node.js 24 LTS. One HTTP server hosts the Express 5 REST API, the WebSocket broadcast hub, the deterministic match simulator, and the compiled React 19 production bundle (`client/dist`). PostgreSQL (Supabase) serves as the durable source of truth.

---

## 2. System Architecture

```mermaid
flowchart LR
  Browser["Client - React PWA"] -->|"REST /api"| Express["Express 5 API"]
  Browser <-->|"WebSocket /ws"| Hub["WebSocket Hub"]
  Sim["Match Simulator"] --> Engine["Match Engine"]
  Engine --> DB[("Supabase Postgres")]
  Engine --> Hub
  Engine --> Pred["Prediction Scorer"]
  Express --> Engine
  Express --> DB
  Express --> LLM["LLM Client - fetch"]
  Job["Commentary Job"] --> LLM
  Job --> DB
  LLM --> Groq["Groq API"]
  LLM --> Gemini["Gemini API"]
```

### Module Responsibilities

| Module | Responsibility |
|---|---|
| **Match Engine (`server/src/match/engine.js`)** | Pure cricket ruleset: legal/extra deliveries, strike rotation, bowler limits, innings/loop transitions, and single-pass player figure calculation (`computeActiveFigures`, `attachAllBallFigures`). |
| **Match Simulator (`server/src/match/simulator.js`)** | Serialized delivery queue, DB persistence before state mutation, startup recovery, loop pruning (retaining the latest 10 loops), and prediction scoring hooks. |
| **WebSocket Hub (`server/src/realtime/hub.js`)** | Per-match subscriptions, synchronous `since=` replay, 30 s ping/pong heartbeats, 1 kB max incoming payload enforcement, and socket error isolation. |
| **Prediction Service (`server/src/predictions/`)** | Open-over target resolution, bucket scoring (`10` / `3` / `0`), transactional over settlement, voiding of unstarted overs, and startup reconciliation of stale `open` predictions. |
| **Chat & Moderation (`server/src/chat/`)** | Sliding-window rate limiting (`5` msgs / `10 s`), English and Hindi/Hinglish blocklist matching, and cached LLM moderation. |
| **AI Services (`server/src/ai/`)** | Groq-to-Gemini failover client (`llm.js`), background batch commentary caching with numeric grounding (`commentary.js`), and deterministic intent-based Q&A (`ask.js`). |

---

## 3. Technology Stack

| Layer | Technology | Version |
|---|---|---|
| Runtime | Node.js | `>=24 <25` (24 LTS) |
| HTTP & Security | `express` / `helmet` / `zod` | `5.3.0` / `9.0.0` / `4.6.7` |
| Realtime | `ws` | `8.23.2` |
| Database | `pg` (Supabase PostgreSQL) | `8.23.1` |
| Authentication | `jsonwebtoken` / `bcryptjs` | `9.0.3` / `3.0.3` |
| Frontend | `react` / `react-dom` / `react-router` | `19.3.1` / `19.3.1` / `8.5.4` |
| Build & Styling | `vite` / `@vitejs/plugin-react` / `tailwindcss` | `8.4.2` / `6.3.1` / `4.3.5` |
| Testing & Formatting | `vitest` / `supertest` / `prettier` | `5.1.2` / `7.3.2` / `3.10.2` |

---

## 4. Data Model

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : makes
  USERS ||--o{ CHAT_MESSAGES : sends
  MATCHES ||--o{ BALLS : has
  MATCHES ||--o{ PREDICTIONS : has
  MATCHES ||--o{ CHAT_MESSAGES : has
```

### Tables

| Table | Primary Key | Key Columns & Constraints |
|---|---|---|
| `users` | `id` (`uuid`) | `email` (unique, lowercase), `password_hash` (bcrypt cost 10), `name` (1–40 chars), `role` (`fan` \| `admin`). |
| `matches` | `id` (`text`) | `title`, `team_a`, `team_b`, `status`. |
| `balls` | `(match_id, seq)` | Monotonically increasing `seq`, `loop_no`, `script_index`, `innings`, `over_no`, `ball_no`, `legal`, `striker`, `non_striker`, `bowler`, `runs_bat`, `extras`, `extra_type`, `wicket_type`, `player_out`, cumulative score, `target`. |
| `predictions` | `id` (`bigserial`) | `user_id`, `match_id`, `loop_no`, `innings`, `over_no`, `bucket` (`0-5`, `6-10`, `11+`), `status` (`open`, `scored`, `void`), `points`. Unique on `(user_id, match_id, loop_no, innings, over_no)`. |
| `chat_messages` | `id` (`bigserial`) | `match_id`, `user_id`, `text` (1–280 chars), `created_at`. |
| `commentary_cache` | `(script_hash, script_index)` | `text` cached per deterministic script delivery. |

### Indexes & Access Control
- **Indexes:** `idx_balls_match_loop`, `idx_predictions_match_status`, `idx_predictions_match_user`, and `idx_chat_messages_match_id_desc`.
- **Database Security:** All six tables have `ENABLE ROW LEVEL SECURITY` with zero permissive policies, and all table privileges are revoked from Supabase's `anon` and `authenticated` roles. Express serves as the sole database and authorization boundary.

---

## 5. Key Engineering Guarantees

### Missed-Ball Recovery
1. **Write-ahead persistence:** Deliveries are inserted into `balls` before updating in-memory state or broadcasting. Failed writes do not broadcast and retry on the next tick.
2. **Atomic replay & subscription:** On `/ws?matchId=demo&since=<seq>`, `hub.js` replays all retained balls with `seq > since` and registers the socket for live broadcasts synchronously in the same event-loop turn, eliminating gaps and duplicates.
3. **Client resilience:** `useMatchSocket.js` deduplicates by `seq <= lastSeq`, reconnects with exponential backoff (`0.5 s` to `8 s`) using `?since=<lastSeq>`, and enforces an `8 s` stale-socket watchdog alongside browser `online`/`offline` listeners.
4. **One-pass startup rebuild:** On restart, `simulator.init()` loads retained balls, reconstructs match state and per-ball batter/bowler figures in a single `O(N)` pass, and settles any stale `open` predictions.

### Grounded AI & Factuality
- **Commentary:** `commentaryService` pre-populates `commentary_cache` in batches of 20 deliveries off the live ball path. `isCommentaryGrounded()` rejects any generated line containing an integer absent from that delivery's data, falling back to deterministic templates.
- **Ask the Match:** Questions are mapped to 12 factual intents via keyword rules (with JSON LLM intent classification as fallback). All numbers are computed directly in Node.js from current-loop `balls`; future predictions, opinions, unknown players, and prompt injections receive a fixed refusal.
- **Moderation:** Chat messages pass through a local English + Hindi/Hinglish blocklist before an LLM check (8 s timeout, cached verdicts). If AI providers are unavailable, the blocklist decides.

---

## 6. Architectural Trade-Offs

| Decision | Benefit | Trade-off |
|---|---|---|
| **Single-process Node monolith** | Simple deployment and race-free WebSocket replay in one event loop. | Limited to vertical scaling; process restarts drop active sockets (clients recover automatically via `since=`). |
| **Deterministic repeating script** | Allows full commentary caching (`0` AI calls after Loop 1) and reproducible testing. | Match deliveries repeat across loops. |
| **Supabase PostgreSQL** | Durable managed storage with SSL and RLS lockdown. | External network hop on database writes and queries. |
| **Code-computed Q&A answers** | Eliminates hallucinated match statistics and resists prompt injection. | Restricted to predefined statistical intents. |

---

## 7. Scalability Analysis (100,000 Concurrent Fans)

1. **Primary Bottleneck:** Outbound WebSocket fan-out and event-loop serialization in a single Node process. Broadcasting a ~600-byte `ball` payload to 100,000 sockets every `2.5 s` requires ~24 MB/s of sustained outbound bandwidth plus per-socket TLS/memory overhead.
2. **Secondary Bottleneck:** Database write and aggregation contention from high-frequency chat inserts, concurrent prediction submissions, and leaderboard queries on a single `pg.Pool`.
3. **Scaling Path:**
   - Separate the simulator/match engine from stateless WebSocket gateway nodes.
   - Distribute ball and chat events across gateways via Redis Pub/Sub backed by a shared replay ring buffer.
   - Cache public `GET /api/matches*` and `leaderboard` responses in memory/Redis, and batch chat persistence.
