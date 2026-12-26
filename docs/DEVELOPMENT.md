# Development Guide

## Prerequisites

- **Node.js** `>= 20.0.0` (developed on Node `v22.13.1`)
- **npm** `>= 10`
- **MongoDB** `7+` or `8+` (for running the app locally; automated tests use `mongodb-memory-server`)
- Optional: **Redis** `7+` (for testing multi-instance WebSocket pub/sub)
- Optional: **Gemini API key** (for live LLM commentary, moderation, and Q&A)

## First-Time Setup

```bash
npm run install:all
cp .env.example .env
```

Start MongoDB locally (for example, on Windows `net start MongoDB` or `mongod --dbpath <your-db-dir>`), then start both servers:

```bash
# Single command from repo root (waits for backend :4000 before starting client :5173)
npm run dev
```

Or launch both processes in separate terminals:

```bash
# Terminal 1: API + WebSocket Hub + demo match simulator on :4000
npm run dev:server

# Terminal 2: React + Vite dev server on :5173 (proxies /api and /ws)
npm run dev:client
```

## Available Root Scripts

| Command | Purpose |
|---|---|
| `npm run install:all` | Install dependencies for both `server/` and `client/` |
| `npm run dev:server` | Start backend with `node --watch src/index.js` |
| `npm run dev:client` | Start Vite dev server on `http://localhost:5173` |
| `npm start` | Start backend in standard mode |
| `npm run seed` | Seed admin account and initial matches (`demo`, `eng-sa-t20`) |
| `npm run build` | Build production frontend bundle to `client/dist/` |
| `npm test` | Run Vitest suite (unit, API contract, and 50-client WS load test) |
| `npm run test:load` | Run only the 50-concurrent-WebSocket-client & reconnect replay test |

## Multi-Instance Scaling with Docker (Optional)

```bash
docker compose up --build
```

This starts MongoDB, Redis, `api-1` (`:4001`, simulator enabled), and `api-2` (`:4002`, simulator disabled). Connect WebSocket clients to both ports to verify cross-instance delivery via Redis pub/sub.

## Testing Notes

- `server/tests/scorecard.test.js` covers overs formatting, run rate, extras, wickets, and prediction bucket scoring.
- `server/tests/api.test.js` covers `/api/health`, signup role enforcement, admin-only `/simulate`, prediction locking/duplicates/scoring, leaderboard sorting, grounded `/ask` + refusal, chat moderation (`422`) and rate limit (`429`), and innings summaries.
- `server/tests/load-50.test.js` opens 50 concurrent `ws` clients, verifies every ball lands on all 50 clients in under 1 second, disconnects 10 clients, simulates 4 balls, reconnects with `?since=3`, and confirms ordered replay `[4, 5, 6, 7]` followed by live ball `8`.
- Tests explicitly clear `GEMINI_API_KEY` and disable the background simulator timer so runs are fast and deterministic.

## Troubleshooting

### `ECONNREFUSED 127.0.0.1:27017`
MongoDB is not running. Start your local MongoDB service (`net start MongoDB` on Windows or `brew services start mongodb-community` on macOS) or update `MONGODB_URI` in `.env` to a running instance.

### Port `4000` or `5173` already in use
Set `PORT=4001` in `.env` (and update the proxy target in `client/vite.config.js`), or stop the process holding the port.

### Service worker caches stale assets
In development, the service worker only registers when `import.meta.env.PROD` is true (`client/src/main.jsx`). If you test a production build locally and want a clean reload, unregister the worker in DevTools → Application → Service Workers.

### Browser notifications not appearing
Click the bell icon in the header to grant notification permission. Some browsers block notifications on non-HTTPS origins other than `localhost`.
