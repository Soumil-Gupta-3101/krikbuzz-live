# Krikbuzz Live — Architecture

## 1. Project Overview

Krikbuzz Live is a mobile-first live cricket match centre built around a continuously running demo match (`demo`). It is designed to deliver real-time ball-by-ball scoreboard updates, over predictions, a live leaderboard, moderated fan chat, and grounded AI commentary and Q&A.

The repository is currently at **Phase 0 (Foundation)**: the monorepo, environment validation, Express API skeleton (`/api/health`), React/Vite/Tailwind placeholder UI, and PostgreSQL schema with Row Level Security (RLS) lockdown are implemented and verified. Match simulation, WebSocket broadcasting, authentication, predictions, chat, and AI services are specified for Phases 1–6.

---

## 2. Architecture Overview

Krikbuzz Live uses a **single-process modular monolith** architecture:

- **One Node.js process** serves the REST API, static production frontend assets (`client/dist`), and (in Phase 2+) the WebSocket hub and match simulator.
- **PostgreSQL (Supabase)** is the single source of truth, accessed directly by the Express backend over the Supabase session pooler (`pg.Pool`).
- **The React client** is a thin presentation layer that communicates exclusively with the Express backend over `/api/*` (and `/ws` in Phase 2+). It never connects directly to Supabase or external AI providers.

---

## 3. System Architecture

### Current Implementation (Phase 0)

```mermaid
flowchart LR
  Browser["Browser (React + Vite)"] -->|GET /api/health| Express["Express 5 Server"]
  Express -->|Static files in prod| Dist["client/dist"]
  Express -->|pg.Pool + SSL| DB[("Supabase Postgres")]
  Migrate["migrate.js"] -->|schema.sql| DB
```

### Target System Architecture (Phases 1–6)

```mermaid
flowchart LR
  Browser["Fan Browser"] -->|REST /api/*| Express["Express 5 API"]
  Browser <-->|WebSocket /ws| Hub["WebSocket Hub"]
  Sim["Match Simulator"] --> Engine["Match Engine"]
  Engine --> DB[("Supabase Postgres")]
  Engine --> Hub
  Engine --> Pred["Prediction Scorer"]
  Express --> Engine
  Express --> DB
  Express --> LLM["LLM Client (fetch)"]
  Job["Commentary Job"] --> LLM
  Job --> DB
  LLM --> Groq["Groq API"]
  LLM --> Gemini["Gemini API"]
```

---

## 4. Technology Stack

All packages are pinned to exact versions in `package.json` and `package-lock.json` using ES modules (`"type": "module"`).

| Layer | Technology | Version |
|---|---|---|
| Runtime | Node.js | `>=24 <25` (24 LTS) |
| HTTP Server | `express` | `5.3.0` |
| Security Headers | `helmet` | `9.0.0` |
| Validation | `zod` | `4.6.7` |
| Database Client | `pg` | `8.23.1` |
| WebSocket | `ws` | `8.23.2` |
| Authentication | `jsonwebtoken` / `bcryptjs` | `9.0.3` / `3.0.3` |
| Frontend UI | `react` / `react-dom` | `19.3.1` |
| Client Routing | `react-router` | `8.5.4` |
| Build Tool | `vite` / `@vitejs/plugin-react` | `8.4.2` / `6.3.1` |
| Styling | `tailwindcss` / `@tailwindcss/vite` | `4.3.5` |
| Testing | `vitest` / `supertest` | `5.1.2` / `7.3.2` |
| Formatting | `prettier` | `3.10.2` |

Environment variables are loaded natively via `node --env-file-if-exists=../.env` without external `dotenv` dependencies.

---

## 5. Frontend Architecture

The frontend lives in the `client/` workspace and is built with React 19, Vite 8, and Tailwind CSS v4.

- **Entry & Build:** `client/index.html` mounts `client/src/main.jsx` and `client/src/App.jsx`. `npm run build` compiles static assets into `client/dist/`, which Express serves in production.
- **Development Proxy:** `client/vite.config.js` proxies `/api` to `http://localhost:3000` and `/ws` to `ws://localhost:3000` (`ws: true`).
- **Design System (`client/src/styles.css`):** Uses a dark stadium palette (`--bg: #0B1220`, `--surface: #131C2E`, `--surface-2: #1C2840`, `--border: #2C3A57`, `--text: #F1F5F9`, `--muted: #A3B1C6`, `--primary: #22C55E`, `--secondary: #38BDF8`, `--accent: #FACC15`, `--success: #4ADE80`, `--warning: #FBBF24`, `--error: #F87171`) and system font stack with `tabular-nums` for numeric alignment.
- **Current State (Phase 0):** `App.jsx` renders the Phase 0 Match Centre placeholder and queries `GET /api/health` to display live API status.
- **Planned Views (Phases 2–6):** Match list, live scoreboard, ball-by-ball feed with reconnect/replay, over predictions, leaderboard, fan chat, Ask the match, and login.

---

## 6. Backend Architecture

The backend lives in the `server/` workspace and follows a layered structure (`routes → services → db`).

### Implemented Modules (Phase 0)

| File | Responsibility |
|---|---|
| `server/src/index.js` | Creates the HTTP server (`node:http`), binds to `config.PORT`, and handles graceful `SIGINT`/`SIGTERM` shutdown. |
| `server/src/app.js` | Configures `trust proxy` (`1`), `helmet()`, `express.json({ limit: '10kb' })`, `GET /api/health`, JSON `404` for unknown `/api/*` routes, production SPA static serving from `client/dist`, and the central error handler. |
| `server/src/config.js` | Parses and validates `process.env` using `zod` (`parseConfig`). Optional variables for unbuilt phases allow `/api/health` to run without a database or AI keys. |
| `server/src/db/pool.js` | Manages a singleton `pg.Pool` (`max: 10`) with automatic SSL (`rejectUnauthorized: false`) for remote Postgres hosts such as Supabase. |
| `server/src/db/migrate.js` | Reads and executes `server/src/db/schema.sql` idempotently. |
| `server/src/lib/errors.js` | Defines `AppError(status, code, message)` for structured HTTP errors. |
| `server/src/lib/log.js` | Emits single-line JSON logs (`ts`, `level`, `event`, context). |

### Central Error Handling
All synchronous and asynchronous route errors flow to a single Express error middleware in `server/src/app.js`:
- `AppError` instances return their configured HTTP status and `{ "error": { "code": "...", "message": "..." } }`.
- Body parser errors return `413 PAYLOAD_TOO_LARGE` (>10 kB) or `400 INVALID_JSON`.
- Unhandled errors are logged without exposing stack traces to clients and return `500 INTERNAL_ERROR`.

---

## 7. Database Architecture

The schema is defined in `server/src/db/schema.sql` and applied idempotently via `npm run migrate`.

### Entity-Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : makes
  USERS ||--o{ CHAT_MESSAGES : sends
  MATCHES ||--o{ BALLS : has
  MATCHES ||--o{ PREDICTIONS : has
  MATCHES ||--o{ CHAT_MESSAGES : has
```

### Tables and Indexes

| Table | Primary Key | Purpose |
|---|---|---|
| `users` | `id` (`uuid`, default `gen_random_uuid()`) | Stores lowercase `email` (unique), `password_hash`, `name` (1–40 chars), `role` (`fan` or `admin`), and `created_at`. |
| `matches` | `id` (`text`) | Match metadata (`title`, `team_a`, `team_b`, `status`). |
| `balls` | `(match_id, seq)` | Delivery-by-delivery log (`loop_no`, `script_index`, `innings`, `over_no`, `ball_no`, `legal`, batters/bowler, runs, extras, wickets, cumulative score, `target`). |
| `predictions` | `id` (`bigserial`) | Per-user over predictions (`bucket`: `0-5`, `6-10`, `11+`; `status`: `open`, `scored`, `void`; `points`). Unique on `(user_id, match_id, loop_no, innings, over_no)`. |
| `chat_messages` | `id` (`bigserial`) | Match chat messages (`text` 1–280 chars, `user_id`, `created_at`). |
| `commentary_cache` | `(script_hash, script_index)` | Cached AI commentary lines keyed by deterministic script hash and delivery index. |

**Indexes:**
- `idx_balls_match_loop` on `balls(match_id, loop_no)`
- `idx_predictions_match_status` on `predictions(match_id, status)`
- `idx_predictions_match_user` on `predictions(match_id, user_id)`
- `idx_chat_messages_match_id_desc` on `chat_messages(match_id, id DESC)`

---

## 8. Authentication and Authorization

**Status:** Database table (`users`) and environment configuration (`JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FAN_EMAIL`, `FAN_PASSWORD`) are provisioned in Phase 0; auth routes and middleware are scheduled for Phase 3.

### Target Design (Phase 3)
- **Password Hashing:** `bcryptjs` with cost factor 10; passwords must be 8–72 characters; emails are normalized to lowercase.
- **Tokens:** Stateless HS256 JWTs (`jsonwebtoken`, 7-day expiry) carrying `sub` and `role`, sent via `Authorization: Bearer <token>`.
- **Role Enforcement:** Public signups always receive the `fan` role. Admin routes (`/api/matches/:id/simulate`) verify the user's role against the database.
- **Public Read Access:** Health check, match reads, ball history, leaderboard, chat history, and WebSocket streams require no token.

---

## 9. API Communication Flow

### Implemented Endpoints (Phase 0)

| Method & Path | Auth | Response | Notes |
|---|---|---|---|
| `GET /api/health` | None | `200 {"status":"ok"}` | Independent of database state. |
| `ALL /api/*` (unmatched) | None | `404 {"error":{"code":"NOT_FOUND","message":"API route not found"}}` | Always returns JSON, never HTML. |

### Target Endpoints & Realtime Protocol (Phases 1–6)
- **REST API:** Auth (`/api/auth/signup`, `/api/auth/login`), match reads (`/api/matches`, `/api/matches/:id`, `/api/matches/:id/balls?since=`), predictions (`/api/matches/:id/predictions`, `/api/matches/:id/predictions/me`, `/api/matches/:id/leaderboard`), chat (`/api/matches/:id/chat`), Q&A (`/api/matches/:id/ask`), and admin simulation (`/api/matches/:id/simulate`).
- **WebSocket (`/ws?matchId=<id>&since=<seq>`):** Server-to-client push for `ball`, `chat`, `leaderboard`, and `prediction_window` events, with synchronous replay of retained balls (`seq > since`) before live subscription and 30 s server heartbeats.
  - **`ball` message payload:** includes `seq`, `loop`, `innings`, `over`, `ball`, `legal`, `striker`, `nonStriker`, `runsBat`, `extras`, `extraType`, `wicket`, `score`, `commentary`, `ts`, plus post-ball `batters` (`[{ name, runs, balls, fours, sixes, strikeRate, onStrike, out }]`) and `bowler` (`{ name, overs, maidens, runs, wickets, economy, legalBalls }`) computed by the same pure function (`computeActiveFigures`) as `GET /api/matches/:id`.

---

## 10. AI Integration Architecture

**Status:** Environment variables (`GROQ_API_KEY`, `GROQ_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`) and the `commentary_cache` table are provisioned in Phase 0; AI services are scheduled for Phases 5–6.

### Target Design (Phases 5–6)
- **Provider Failover:** Native `fetch` calls Groq (primary) and falls back to Google Gemini (secondary), skipping a provider for 60 s on HTTP 429 or timeout.
- **Grounded Commentary:** A background job pre-populates `commentary_cache` in batches of 20 deliveries off the live ball path. Generated lines containing numbers absent from the ball data are rejected; built-in templates cover any gaps.
- **Ask the Match:** Rule-based intent matching runs first, with JSON LLM intent classification as fallback. Answers are computed deterministically from stored current-loop balls so the LLM never generates match numbers.
- **Chat Moderation:** Local English and Hindi/Hinglish blocklist runs first, followed by an LLM check (2.5 s timeout) with verdict caching; falls back to the blocklist if AI providers are unavailable.

---

## 11. Security Architecture

- **Database Lockdown (Implemented):**
  - The Express backend connects as PostgreSQL role `postgres` (`rolbypassrls = true`) via the Supabase session pooler over SSL.
  - Row Level Security (`ENABLE ROW LEVEL SECURITY`) is enabled on all 6 tables in `public` with **zero permissive policies** (default-deny for Supabase's `anon` and `authenticated` roles).
  - All table privileges (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `REFERENCES`, `TRIGGER`, `TRUNCATE`) are explicitly revoked from `anon` and `authenticated` in `server/src/db/schema.sql`.
- **HTTP Hardening (Implemented):**
  - `helmet` sets standard security headers.
  - `express.json({ limit: '10kb' })` caps request payloads at 10 kB.
  - `trust proxy` is set to `1` for accurate client IP handling behind Render's reverse proxy.
  - Central error handling prevents stack traces from leaking to clients.
- **Secrets Management (Implemented):**
  - `.env` and `.env.*` (except `.env.example`) are excluded via `.gitignore`.
  - AI provider keys and `JWT_SECRET` remain server-side only.
- **Planned Controls (Phases 3–5):** Parameterised SQL in repositories, plain-text chat rendering, and in-memory rate limits (auth: 30/min per IP, chat: 5/10 s per user, ask: 10/min per user).

---

## 12. Deployment Architecture

- **Hosting:** Single Render Web Service (Free tier) running Node 24 LTS.
  - **Build Command:** `npm ci --include=dev && npm run build`
  - **Start Command:** `npm start` (executes `npm run migrate` then starts `server/src/index.js`)
  - **Health Check Path:** `/api/health`
- **Database:** Supabase Postgres (Free tier), connected via the IPv4-compatible **session pooler** URI (`DATABASE_URL`).
- **Keep-Alive:** External uptime monitor polling `GET /api/health` every 5 minutes.
- **Local Development:** `npm run dev` runs both the Express server (`node --watch`) and Vite dev server (`client/`) concurrently via `scripts/dev.js`.

---

## 13. Key Design Decisions

| Decision | Rationale | Trade-off |
|---|---|---|
| **Single-process Node monolith** | Simplifies deployment on a single free Render instance and enables race-free WebSocket replay in one event loop. | No horizontal scaling; server restarts drop active WebSocket connections (clients reconnect with `since`). |
| **Supabase Postgres over Render Postgres** | Render's free PostgreSQL instances expire after 30 days; Supabase provides persistent free-tier storage via the session pooler. | Introduces an external database network hop. |
| **Express as sole DB/auth boundary** | Keeps custom JWT auth, rate limiting, and validation in one place and allows complete RLS lockdown of Supabase's Data API. | Client cannot use Supabase Realtime or PostgREST directly. |
| **Native `fetch` and `pg` without ORMs/SDKs** | Minimizes bundle size, avoids abstraction overhead, and keeps SQL and HTTP timeouts explicit. | Requires manual SQL queries and JSON schema validation (`zod`). |
| **Deterministic match script & code-computed Q&A** | Fits free-tier AI quotas via caching (`commentary_cache`) and guarantees zero hallucinated match statistics. | Match deliveries repeat across loops; Q&A is limited to supported intents. |
