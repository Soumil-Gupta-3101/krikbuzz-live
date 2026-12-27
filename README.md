# Krikbuzz Live

A mobile-first, real-time cricket match centre featuring ball-by-ball WebSocket streaming, over predictions, a live leaderboard, moderated fan chat, grounded AI commentary and Q&A, and offline PWA support.

**Live Application:** https://krikbuzz-live-ln3k.onrender.com  
**Health Endpoint:** https://krikbuzz-live-ln3k.onrender.com/api/health

---

## Test Logins

| Role | Email | Password |
|---|---|---|
| Fan | `fan@gmail.com` | `fan@123` |
| Admin | `admin@gmail.com` | `admin@123` |

Visitors can also create a new fan account via `/login` (`POST /api/auth/signup`).

---

## Feature Status

| Feature | Status |
|---|---|
| Live Scoreboard, Ball-by-Ball Feed & Replay (`/ws?since=`) | Complete |
| Auth, Role Enforcement (`fan` / `admin`) & Admin Simulate | Complete |
| Over Predictions, Transactional Scoring & Live Leaderboard | Complete |
| Moderated Realtime Fan Chat (5 msgs / 10 s, blocklist + AI) | Complete |
| Grounded AI Commentary Cache & Ask the Match | Complete |
| Offline PWA, Event Overlays & Voice Ask | Complete |

---

## Tech Stack

- **Backend:** Node.js 24 LTS, Express 5, `ws` (WebSockets), `zod`, `helmet`, `jsonwebtoken`, `bcryptjs`
- **Frontend:** React 19, React Router 8, Vite 8, Tailwind CSS v4
- **Database:** PostgreSQL (Supabase via session pooler, `pg`) with Row Level Security enabled on all tables
- **AI Providers:** Groq & Google Gemini via native `fetch` (with automatic failover and template fallbacks)
- **Testing & Formatting:** Vitest, Supertest, Prettier

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the system diagram, data model, and scalability analysis.

---

## Local Setup

1. Ensure **Node.js 24 LTS** (`>=24 <25`) is installed, then install dependencies:
   ```bash
   npm ci
   ```
2. Copy `.env.example` to `.env` and fill in your `DATABASE_URL`, `JWT_SECRET`, seeded account credentials, and optional AI keys:
   ```bash
   cp .env.example .env
   ```
3. Apply the database schema and seed accounts:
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

## Deployment & Load Verification

- **Render Build Command:** `npm ci --include=dev && npm run build`
- **Render Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **50-Client Live Load Test (`scripts/load-test.js`):** `0` gaps/duplicates, contiguous reconnect replay, `p50: 331 ms`, `p95: 340 ms`, `max: 341 ms`.

---

## AI Usage Log

| Tool | Scope | Owner Verification |
|---|---|---|
| Antigravity | Backend/frontend scaffolding, tests, and documentation drafting | Reviewed diffs, verified Supabase RLS, tested live endpoints & load test |
| Google Stitch | UI layout mockups and cricket app icon SVG | Reviewed previews and verified light broadcast theme & icon export |
