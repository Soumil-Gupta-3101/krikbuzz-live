# Krikbuzz Live

A mobile-first, real-time cricket match centre featuring ball-by-ball WebSocket streaming, over predictions, a live leaderboard, moderated fan chat, grounded AI commentary and Q&A, and offline PWA support.

**Live Application:** https://krikbuzz-live-ln3k.onrender.com  
**Health Endpoint:** https://krikbuzz-live-ln3k.onrender.com/api/health

---

## Features

- **Real-Time Scoreboard & Ball Feed:** Live runs, wickets, overs, run rate, chase progress bar, active batter/bowler figures, current-over summary, and animated boundary/wicket/result overlays delivered via WebSocket (`/ws`).
- **Gap-Free Reconnect & Replay:** Clients track the last received sequence number (`seq`) and reconnect with exponential backoff (`?since=<seq>`), receiving all missed deliveries in order before resuming live updates.
- **Over Predictions & Leaderboard:** Authenticated fans predict run buckets (`0–5`, `6–10`, `11+`) for upcoming overs. Predictions lock at the first ball of the over, score transactionally (`10` pts exact, `3` pts adjacent), and update the top-50 leaderboard in real time.
- **Moderated Fan Chat:** Real-time match chat with a `5` messages / `10 s` sliding-window rate limit, English and Hindi/Hinglish blocklist filtering, and LLM-based toxicity checks.
- **Grounded AI Commentary & Ask the Match:** Background batch commentary generation cached in PostgreSQL with numeric verification against ball data and deterministic template fallbacks. The Q&A endpoint classifies user questions into factual intents and computes every statistic directly from stored deliveries.
- **Offline PWA & Voice Input:** Installable Progressive Web App with a versioned service worker (`sw.js`) for app-shell and match-read caching, local scorecard persistence with offline status indicators, and optional Web Speech API voice input.

---

## Tech Stack

- **Backend:** Node.js 24 LTS, Express 5, `ws` (WebSockets), `zod`, `helmet`, `jsonwebtoken`, `bcryptjs`
- **Frontend:** React 19, React Router 8, Vite 8, Tailwind CSS v4
- **Database:** PostgreSQL (Supabase via session pooler, `pg`) with Row Level Security
- **AI Providers:** Groq & Google Gemini via native `fetch` (with automatic failover and template fallbacks)
- **Testing & Formatting:** Vitest, Supertest, Prettier

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the system diagram, data model, and scalability analysis.

---

## Local Setup

### Prerequisites
- **Node.js 24 LTS** (`>=24 <25`)
- A PostgreSQL database (local or Supabase session pooler URI)

### Steps
1. Install workspace dependencies:
   ```bash
   npm ci
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Update `.env` with your `DATABASE_URL`, `JWT_SECRET`, seeded account credentials, and optional AI API keys.
3. Apply the database schema and seed initial data:
   ```bash
   npm run migrate
   npm run seed
   ```
4. Start the backend and frontend development servers:
   ```bash
   npm run dev
   ```

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Run Express server (`--watch`) and Vite dev server concurrently |
| `npm run build` | Build the production React bundle into `client/dist` |
| `npm run migrate` | Apply `server/src/db/schema.sql` idempotently |
| `npm run seed` | Seed the `demo` match and configured admin/fan accounts idempotently |
| `npm start` | Run migrations, seed accounts, and start the production server |
| `npm test` | Run server unit and API contract tests via Vitest |
| `npm run format` | Format all files with Prettier |

---

## Environment Variables

See `.env.example` for reference values.

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | No (default `development`) | Runtime environment (`development`, `production`, `test`) |
| `PORT` | No (default `3000`) | HTTP server listen port |
| `DATABASE_URL` | Yes | PostgreSQL connection string (Supabase session pooler) |
| `TEST_DATABASE_URL` | No | PostgreSQL connection string for integration tests |
| `JWT_SECRET` | Yes | Signing secret for HS256 JWTs |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Yes | Credentials for the seeded admin account |
| `FAN_EMAIL` / `FAN_PASSWORD` | Yes | Credentials for the seeded fan account |
| `GROQ_API_KEY` / `GROQ_MODEL` | Optional | Primary LLM provider key and model ID |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional | Backup LLM provider key and model ID |
| `BALL_INTERVAL_MS` | No (default `2500`) | Delivery simulation interval in milliseconds |
| `SIM_SEED` | No (default `krikbuzz-demo-2026`) | Seed for deterministic match script generation |

---

## Deployment

Configured for single-service deployment on **Render** with **Supabase PostgreSQL**:

- **Build Command:** `npm ci --include=dev && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

---

## Load & Reliability Verification

Verified against the live deployment (`wss://krikbuzz-live-ln3k.onrender.com/ws?matchId=demo`) using `scripts/load-test.js`:

- **Concurrency:** 50 simultaneous WebSocket clients receiving live deliveries
- **Integrity:** 0 missed balls, 0 duplicate deliveries, contiguous `seq` across reconnect replay
- **End-to-End Delivery Latency:** `p50: 331 ms`, `p95: 340 ms`, `max: 341 ms`
