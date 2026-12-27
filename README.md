# Krikbuzz Live

A real-time, mobile-first cricket match centre built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **MongoDB + Mongoose**, native **WebSockets (`ws`)**, **JWT + bcrypt**, optional **Redis pub/sub**, and **Gemini AI** (with deterministic fallbacks).

- **Live Web App (Vercel):** https://krikbuzz-live-theta-two.vercel.app
- **Live API & WebSocket Backend (Render):** https://krikbuzz-live-api-sqxs.onrender.com (`wss://krikbuzz-live-api-sqxs.onrender.com/ws?matchId=demo&since=0`)

## Features

- **Live scoreboard & commentary**: Ball-by-ball updates over native WebSockets with legal-ball overs, run rate, target/required rate, inline batter and bowler tables, and end-of-over dividers.
- **Reconnect replay**: Clients send `?matchId=<id>&since=<lastSeq>` on reconnect; the server replays missed balls in ascending `seq` order while buffering concurrent live deliveries to prevent gaps or duplicates.
- **Over predictions & leaderboard**: Fans pick `0-5`, `6-10`, or `11+` runs before an over starts. Predictions lock as soon as the first ball is bowled, a unique MongoDB index prevents double submissions, and completed overs score `10` (exact) or `3` (adjacent).
- **Moderated fan chat**: Real-time match chat with a per-user sliding-window limit (`5` messages per `10` seconds, HTTP `429`) and abuse moderation (HTTP `422`).
- **Match stats assistant**: Grounded Q&A backed by stored ball records (refuses off-topic or unanswerable questions), plus browser voice input via the Web Speech API.
- **Always-live demo simulator**: Drives match `demo` every `2.5s` and loops continuously while keeping `seq` monotonically increasing across match cycles.
- **Innings summaries**: Generates 3 grounded highlights when each innings finishes.
- **PWA & wicket alerts**: Service worker + `localStorage` snapshot fallback for offline scorecard viewing, and browser Notification API alerts on wickets.
- **Optional horizontal scaling**: Enable Redis pub/sub via `REDIS_URL` to fan out events across multiple API instances (`docker-compose.yml` included).

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 6, Tailwind CSS 4, Lucide icons |
| Backend | Node.js (ESM), Express 4, Zod |
| Database | MongoDB, Mongoose 8 |
| Realtime | Native WebSockets (`ws`), optional Redis pub/sub (`redis`) |
| Auth | JWT (`jsonwebtoken`), `bcryptjs` |
| AI | Gemini REST API with deterministic local fallbacks |
| Testing | Vitest, Supertest, `mongodb-memory-server` |

## Project Structure

```text
krikbuzz-live/
├── client/
│   ├── public/          # manifest.webmanifest, sw.js, icon.svg
│   ├── src/
│   │   ├── components/  # Header, MatchSelector, Scoreboard, BallFeed, Panels, TeamFlag
│   │   ├── hooks/       # useAuth, useMatchSocket
│   │   ├── utils/       # notifications, offline snapshot helpers
│   │   ├── api.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── middleware/  # auth (JWT/roles), rateLimit (sliding window)
│   │   ├── models/      # User, Match, Ball, Prediction, ChatMessage
│   │   ├── routes/      # health, auth, matches, predictions, chat, ask
│   │   ├── scripts/     # seed.js
│   │   ├── services/    # scorecard, simulator, predictions, ai, seed
│   │   ├── ws/          # hub.js (native ws + replay buffer + Redis pub/sub)
│   │   ├── app.js
│   │   ├── config.js
│   │   ├── db.js
│   │   └── index.js
│   ├── tests/           # scorecard.test.js, api.test.js, load-50.test.js
│   ├── Dockerfile
│   └── package.json
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API_DOCUMENTATION.md
│   └── DEVELOPMENT.md
├── .env.example
├── .gitignore
├── CONTRIBUTING.md
├── docker-compose.yml
├── LICENSE
└── package.json
```

## Architecture Overview

```mermaid
flowchart LR
  Client["React + Vite PWA"] <-->|"REST (JWT) & WS /ws?matchId=demo&since=N"| Server["Express + ws Hub"]
  Server --> DB[(MongoDB)]
  Server -.->|Async non-blocking| AI["Gemini API / Fallback"]
  Server <-->|Optional REDIS_URL| Redis[(Redis Pub/Sub)]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for sequence diagrams, MongoDB schemas, replay guarantees, AI grounding, and the 100k-fan bottleneck analysis.

## Screenshots

Screenshots can be added to `docs/screenshots/` after deploying or capturing local runs:
- Matchday scoreboard & live commentary (desktop & mobile)
- Over predictions & live leaderboard
- Fan chat & match stats Q&A

## Installation & Running Locally

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Configure environment variables
Copy `.env.example` to `.env` if you want to override defaults (local MongoDB works without a custom file):
```bash
cp .env.example .env
```

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | HTTP and WebSocket server port |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/krikbuzz_live` | MongoDB connection URI |
| `JWT_SECRET` | dev placeholder | Secret used to sign JWT tokens (replace in production) |
| `ADMIN_EMAIL` | `admin@krikbuzz.live` | Seeded demo admin email |
| `ADMIN_PASSWORD` | `AdminPass123!` | Seeded demo admin password (change in production) |
| `GEMINI_API_KEY` | empty | Optional Gemini API key (falls back to deterministic engine when unset) |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model name |
| `REDIS_URL` | empty | Optional Redis URL for multi-instance WebSocket fan-out |
| `CRICKET_API_KEY` | empty | Optional CricketData.org API key for real live & upcoming matches |
| `CRICKET_SYNC_INTERVAL_MS` | `300000` | Sync interval for real matches (default 5 min to preserve free quota) |
| `ENABLE_SIMULATOR` | `true` | Toggle background `demo` match simulator |
| `DEMO_BALL_INTERVAL_MS` | `2500` | Delay between simulated deliveries |
| `DEMO_OVERS_PER_INNINGS` | `6` | Overs per innings in the demo match |

### 3. Start MongoDB, backend, and frontend
```bash
# Single command from repo root (waits for backend :4000 before starting client :5173)
npm run dev
```

Or run them in two separate terminals:
```bash
# Terminal 1: API + WebSocket hub + demo simulator (http://localhost:4000)
npm run dev:server

# Terminal 2: React client (http://localhost:5173)
npm run dev:client
```

### Demo Admin Account (local / demo only)
- **Email:** `admin@krikbuzz.live`
- **Password:** `AdminPass123!`
- Unlocks **Scorer Desk** (`POST /api/matches/:id/simulate`, pause/resume, force outcomes, reset cycle).
- Standard sign-ups (`POST /api/auth/signup`) always receive `role: "fan"`.

## API & WebSocket Summary

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /api/health` | Public | `{ "status": "ok", db, ai, ws }` |
| `POST /api/auth/signup` | Public | Returns `201 { token, user }` (always `fan`) |
| `POST /api/auth/login` | Public | Returns `200 { token, user }` |
| `GET /api/matches` | Public | Matches with computed live scorecards |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Every ball with `seq > since`, sorted ascending |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }`; `409` on duplicate or locked over |
| `GET /api/matches/:id/leaderboard` | Public | Ranked fan scores (`10` exact / `3` adjacent) |
| `POST /api/matches/:id/chat` | Bearer | `5 msg / 10s` (`429`), abuse moderation (`422`) |
| `POST /api/matches/:id/ask` | Public / Optional | Grounded match Q&A (`{ answer, grounded, sources, provider }`) |
| `POST /api/matches/:id/simulate` | **Admin only** | `401` unauth, `403` fan, `201` admin |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Streams `ball`, `commentary`, `chat`, `prediction_scored`, `innings_summary` |

Full request/response schemas are documented in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md).

## Testing & Build

```bash
npm test            # Unit + API contract + 50-client WS fan-out & replay tests
npm run test:load   # 50 concurrent WebSocket clients benchmark only
npm run build       # Production Vite build to client/dist/
```

## AI Integration

- **Commentary**: Balls broadcast immediately with a template line so the live feed is never blocked. Gemini upgrades the line asynchronously using only structured ball JSON and emits a `commentary` WebSocket event.
- **Moderation**: Regex checks run first for instant blocking of explicit abuse and spam; when `GEMINI_API_KEY` is configured, borderline messages are checked via Gemini JSON classification. Blocked messages return HTTP `422`.
- **Q&A**: Answers use only the computed match data snapshot. Without an API key (or on timeout), a deterministic engine answers match-stat questions and refuses off-topic/predictive queries.

## Deployment (Render + Vercel)

- **Backend on Render**: Connect your GitHub repo on [Render](https://render.com) as a **Blueprint** (uses [`render.yaml`](render.yaml)) or a **Web Service** (`Root Directory: server`, `Build Command: npm install`, `Start Command: npm start`, `Health Check Path: /api/health`). Set `MONGODB_URI`, `CORS_ORIGIN` (your Vercel URL), `ADMIN_PASSWORD`, `GEMINI_API_KEY`, and `CRICKET_API_KEY`.
- **Frontend on Vercel**: Import the GitHub repo on [Vercel](https://vercel.com) with `Root Directory: client` (uses [`client/vercel.json`](client/vercel.json)), `Build Command: npm run build`, `Output Directory: dist`, and set `VITE_API_URL=https://<your-render-service>.onrender.com` and `VITE_WS_URL=wss://<your-render-service>.onrender.com`.
- **Multi-instance demo**: Run `docker compose up --build` to launch MongoDB, Redis, `api-1` (`:4001`), and `api-2` (`:4002`).

## Feature Implementation Status

| Feature | Status |
|---|---|
| M1 Auth & server-side roles (`fan` / `admin`) | Implemented & tested |
| M2 Live sequenced ball feed & accurate scorecard | Implemented & tested |
| M3 WebSocket fan-out (< 1s for 50 clients) & reconnect replay | Implemented & tested |
| M4 Over predictions, locking, unique guard & leaderboard | Implemented & tested |
| M5 Realtime chat, rate limit (`429`) & AI moderation (`422`) | Implemented & tested |
| M6 Grounded AI commentary & "Ask the match" Q&A | Implemented & tested |
| M7 Mobile-first responsive UI, empty/loading/error states, a11y basics | Implemented |
| G1 Redis pub/sub horizontal scaling | Implemented (opt-in via `REDIS_URL`) |
| G2 Innings summary with 3 highlights | Implemented & tested |
| Bonus: PWA offline scorecard | Implemented (`sw.js` + `localStorage`) |
| Bonus: Wicket push notifications | Implemented (Web Notifications API) |
| Bonus: Voice "Ask the match" | Implemented (Web Speech API) |

## License

MIT — see [LICENSE](LICENSE).