# Krikbuzz Live

A mobile-first live cricket match centre with real-time ball-by-ball updates, over predictions, leaderboard, moderated fan chat, and grounded AI commentary and Q&A.

## Local Setup

1. Ensure **Node.js 24 LTS** (`>=24 <25`) is installed.
2. Install dependencies:
   ```bash
   npm ci
   ```
3. Copy `.env.example` to `.env` and fill in your local or Supabase `DATABASE_URL` (never commit `.env`).
4. Run database migrations:
   ```bash
   npm run migrate
   ```
5. Start the development server and Vite client:
   ```bash
   npm run dev
   ```

## Commands

| Command | Description |
|---|---|
| `npm run dev` | Run Express server (`--watch`) and Vite dev server concurrently |
| `npm run build` | Build the React client into `client/dist` |
| `npm run migrate` | Apply `server/src/db/schema.sql` idempotently |
| `npm start` | Run migrations then start the production server |
| `npm test` | Run server tests with Vitest |
| `npm run format` | Format codebase with Prettier |

## Environment Variables

See `.env.example` for dummy values. Variables for features not yet built are optional.

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | No (default `development`) | Runtime mode (`development`, `production`, `test`) |
| `PORT` | No (default `3000`) | HTTP server listen port |
| `DATABASE_URL` | Yes for DB/migrations | Supabase Postgres session pooler connection string |
| `TEST_DATABASE_URL` | No | Postgres connection string for DB tests |
| `JWT_SECRET` | Phase 3 | HS256 signing secret for auth tokens |
| `ADMIN_EMAIL` | Phase 3 | Seeded admin email |
| `ADMIN_PASSWORD` | Phase 3 | Seeded admin password |
| `FAN_EMAIL` | Phase 3 | Seeded test fan email |
| `FAN_PASSWORD` | Phase 3 | Seeded test fan password |
| `GROQ_API_KEY` | Phase 5/6 | Primary LLM provider API key |
| `GROQ_MODEL` | Phase 5/6 | Groq model ID |
| `GEMINI_API_KEY` | Phase 5/6 | Backup LLM provider API key |
| `GEMINI_MODEL` | Phase 5/6 | Gemini model ID |
| `BALL_INTERVAL_MS` | No (default `2500`) | Simulator delivery interval in milliseconds |
| `SIM_SEED` | No (default `krikbuzz-demo-2026`) | Deterministic match script seed |

## Deployment (Render + Supabase)

- **Build Command:** `npm ci --include=dev && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

## Feature Status

| Phase | Feature | Status |
|---|---|---|
| 0 | Foundation, health check, client placeholder, DB schema & RLS lockdown | Built locally & DB migrated (pending Render deploy) |
| 1 | Match engine, simulator, match & ball endpoints | Complete (local tests passing) |
| 2 | WebSocket hub, replay, live scoreboard & feed | Complete (local tests & 50-client load test passing) |
| 3 | Auth, roles, admin simulate | Complete (local tests passing) |
| 4 | Over predictions & leaderboard | Complete (local tests passing) |
| 5 | Moderated realtime fan chat | Complete (local tests passing) |
| 6 | AI commentary & Ask the match | Complete (local tests passing) |
| Bonus | Offline PWA (manifest, icons, SW, offline scorecard) & Voice Ask | Complete (local tests & build passing) |
| 7 | Hardening, accessibility, load tests, submission | Pending |

## AI Usage Log

| Date | Tool | What it did | What the owner checked |
|---|---|---|---|
| 27 Dec 2026 | Antigravity | Scaffolded Phase 0 (workspaces, env config, Express health check, React/Tailwind placeholder, Postgres schema & migration, README) | Owner verified Supabase migration & RLS lockdown |
| 27 Dec 2026 | Antigravity | Implemented Phase 1 (seeded T20 script, pure match rules/scoreboard, Postgres repos, simulator with recovery/pruning, `/api/matches` read endpoints & tests) | Pending owner review |
| 27 Dec 2026 | Antigravity | Implemented Phase 2 (WebSocket hub with replay/heartbeat/1kB limit, React live scoreboard & ball feed, auto-reconnect hook, UI states, 50-client load test) | Pending owner review & live link verification |
| 27 Dec 2026 | Antigravity | Implemented Phase 3 (signup/login, JWT middleware, DB role check, auth rate limit, repeat-safe seeding, admin simulate, Login/header/admin UI & tests) | Pending owner review & live link verification |
| 27 Dec 2026 | Antigravity | Implemented Phase 4 (prediction rules/routes, engine lock/score/void/reconcile hooks, leaderboard endpoint & WS updates, Predictions/Leaderboard UI & tests) | Pending owner review & live link verification |
| 27 Dec 2026 | Antigravity | Implemented Phase 5 (chat API & 5/10s rate limit, Groq→Gemini LLM client, blocklist + AI moderation, live WS chat & Chat UI) | Pending owner review & live link verification |
| 27 Dec 2026 | Antigravity | Fixed Groq `openai/gpt-oss-20b` reasoning params & Gemini 8s timeout; verified both live | Owner verified live Render deployment |
| 27 Dec 2026 | Antigravity | Implemented Phase 6 (template commentary, cached batch AI commentary with number grounding, Ask intents/computed answers/refusals/rate limit, Ask UI) | Pending owner review & live link verification |
| 27 Dec 2026 | Antigravity + Stitch | Redesigned Match Centre UI (light broadcast theme in `docs/design.md`, hero scoreboard, `ThisOver`, `PlayerCards`, `BroadcastEffects` for FOUR/SIX/WICKET/WIN, top-3 podium, chat bubbles, mobile bottom tabs) | Owner approved Stitch preview; `npm test` & `npm run build` passed |
| 27 Dec 2026 | Antigravity | Added Bonus Offline PWA (manifest, original 192/512/maskable PNG icons, versioned `sw.js`, offline scorecard fallback) & Voice Ask (Web Speech API) | Pending owner live link test |
| 27 Dec 2026 | Antigravity + Stitch | Fixed 4 issues: mobile scoreboard overflow (`min-w-0`/fluid type), Stitch cricket stumps+ball icon set + SW `v3`, Voice Ask 1.5s silence debounce, and 8s WebSocket watchdog + offline/online handling | `npm test` & `npm run build` passed |
