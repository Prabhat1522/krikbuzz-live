# Architecture

This document describes how **Krikbuzz Live** moves match data from delivery generation through MongoDB, WebSockets, optional Redis pub/sub, AI enrichment, and the React PWA client.

## High-Level System Diagram

```mermaid
flowchart LR
  subgraph Client["React + Vite + Tailwind PWA"]
    UI["Scoreboard / Commentary / Scorecard / Predict / Chat / Stats"]
    WSClient["useMatchSocket (?matchId=demo&since=lastSeq)"]
    SW["Service Worker + localStorage Snapshot"]
  end

  subgraph Server["Node.js + Express + ws"]
    API["REST API (JWT Auth, Rate Limiter, AI Moderation)"]
    Hub["RealtimeHub (Native ws + Replay Queue)"]
    Sim["MatchSimulator (demo match, 2.5s tick)"]
    Score["Scorecard Engine (Pure Calculations)"]
    AI["AI Service (Gemini REST + Deterministic Fallback)"]
  end

  DB[(MongoDB)]
  Redis[(Redis Pub/Sub - Optional)]

  UI -->|HTTPS + Bearer JWT| API
  WSClient <-->|ws://host/ws?matchId=id&since=seq| Hub
  API --> DB
  API --> Score
  API --> AI
  Sim --> DB
  Sim --> Hub
  Sim -.->|Async non-blocking| AI
  AI -.->|commentary & innings_summary| Hub
  Hub <-->|Optional channel: krikbuzz:match:id| Redis
```

## Frontend / Backend Communication

- **REST (`client/src/api.js`)**: Handles authentication, initial hydration (`GET /api/matches/:id`, `GET /api/matches/:id/balls?since=0`, chat history, leaderboard), predictions, chat posting, stats questions, and admin simulation controls.
- **Native WebSockets (`client/src/hooks/useMatchSocket.js`, `server/src/ws/hub.js`)**: Mounted at `/ws?matchId=<id>&since=<seq>` on the same HTTP server as Express via the `ws` package.
- **Vite dev proxy (`client/vite.config.js`)**: Forwards `/api` to `http://127.0.0.1:4000` and upgrades `/ws` to `ws://127.0.0.1:4000`.

## MongoDB Collections and Relationships

| Collection | Model | Key Fields | Indexes |
|---|---|---|---|
| `users` | `User` | `name`, `email`, `passwordHash` (`select: false`), `role` (`fan` \| `admin`) | Unique `{ email: 1 }` |
| `matches` | `Match` | `slug` (exposed as `id`), `teams`, `status`, `oversLimit`, `currentCycle`, `currentInnings`, `lastSeq`, `inningsSummaries`, `simulationState` | Unique `{ slug: 1 }`, `{ status: 1 }` |
| `balls` | `Ball` | `matchId` (slug), `seq`, `cycle`, `innings`, `over`, `ballInOver`, `overDisplay`, `runs`, `extras`, `extraType`, `totalRuns`, `isLegal`, `isWicket`, `scoreSnapshot`, `commentary` | Unique `{ matchId: 1, seq: 1 }`, `{ matchId: 1, cycle: 1, innings: 1, over: 1 }` |
| `predictions` | `Prediction` | `matchId`, `cycle`, `userId` (`ObjectId` ref `User`), `innings`, `over`, `bucket`, `status`, `actualRuns`, `actualBucket`, `points` | Unique `{ matchId: 1, cycle: 1, innings: 1, over: 1, userId: 1 }` |
| `chatmessages` | `ChatMessage` | `matchId`, `userId` (`ObjectId` ref `User`), `userName`, `userRole`, `text`, `moderationSource`, `createdAt` | `{ matchId: 1, createdAt: -1 }` |

### Looping Without Breaking Monotonic `seq`

The `demo` match loops continuously after the 2nd innings ends. Instead of resetting `seq` back to `1`, `MatchSimulator.resetMatchCycle()` increments `currentCycle` while keeping `lastSeq` monotonically increasing forever. Scoreboard aggregations filter by `currentCycle`, so each new match starts at `0/0 (0.0)` while connected WebSocket clients keep seeing strictly increasing `seq` values across cycle boundaries.

## WebSocket Broadcasting and Reconnect Replay

Every delivery is persisted to MongoDB **before** it is published over WebSocket.

When a client connects to `/ws?matchId=demo&since=S`:

```mermaid
sequenceDiagram
  participant C as Client
  participant H as RealtimeHub
  participant DB as MongoDB

  C->>H: Connect /ws?matchId=demo&since=10
  Note over H: Set replaying=true, liveQueue=[]
  H->>C: { type: "connected", currentSeq }
  H->>DB: Find balls where matchId="demo" AND seq > 10 ORDER BY seq ASC
  Note over H: Live ball #13 arrives during query -> buffered in liveQueue
  DB-->>H: Balls [11, 12]
  H->>C: ball #11, ball #12 (lastSentSeq=12)
  Note over H: Flush liveQueue sorted by seq, skip seq <= 12
  H->>C: ball #13 (lastSentSeq=13)
  Note over H: Set replaying=false
  H->>C: { type: "replay_complete", lastSeq: 13, replayedCount: 2 }
```

This guarantees:
1. **No missed balls** during the replay database query.
2. **No duplicates** if a live event overlaps with the replay query.
3. **Strict ascending `seq` order** before switching to live delivery.

Clients track `lastSeqRef` in `useMatchSocket.js` and automatically reconnect with exponential backoff (1s, 2s, 4s, capped at 8s) using `?since=<lastSeqRef.current>`.

## Redis Pub/Sub Scaling

When `REDIS_URL` is configured, `RealtimeHub` opens dedicated publisher and subscriber clients using the `redis` package and subscribes to pattern `krikbuzz:match:*`.

- Calling `hub.publish(matchId, event)` publishes JSON to `krikbuzz:match:<matchId>`.
- Every API instance subscribed to Redis receives the event and calls `_fanOutLocal(matchId, event)` for its own connected sockets.
- When `REDIS_URL` is unset or Redis is unavailable, `RealtimeHub` falls back cleanly to local in-memory fan-out without crashing.
- `docker-compose.yml` demonstrates a two-instance topology (`api-1` on `:4001` with the simulator enabled, `api-2` on `:4002` with the simulator disabled).

## AI Commentary Pipeline

1. `MatchSimulator.simulateBall()` computes the ball, attaches an immediate deterministic template commentary line, saves it to MongoDB, and calls `hub.publish()` right away (well under 1 second; Gemini never blocks the live ball feed).
2. In the background, `_enrichBallCommentaryAsync()` calls `generateBallCommentary()` using only the structured delivery JSON (`over`, `batter`, `bowler`, `runsOffBat`, `extras`, `extraType`, `isWicket`, `wicketType`, `teamScore`, `teamOvers`).
3. If `GEMINI_API_KEY` is configured and returns a valid single-sentence response, MongoDB is updated and `{ type: "commentary", matchId, seq, commentary, source: "gemini" }` is broadcast so clients upgrade that delivery in place.
4. On innings completion, `_handleInningsEnd()` asynchronously produces a grounded 3-highlight summary and publishes `{ type: "innings_summary", ... }`.

## Grounded AI Question-Answering

`POST /api/matches/:id/ask`:
- Recomputes every team, batting, bowling, extras, boundary, partnership, fall-of-wickets, and over-by-over stat deterministically from stored `Ball` records (`computeMatchView`).
- When `GEMINI_API_KEY` is set, sends that exact JSON object as the sole source of truth with `temperature: 0.1` and explicit instructions to refuse anything missing from the JSON.
- When `GEMINI_API_KEY` is omitted or times out (4.5s), `answerDeterministically()` answers supported match-stat queries with exact DB values and refuses off-topic/predictive questions (weather, future winners, career stats, historical tournaments).

## Security Considerations

- **Password hashing**: `bcryptjs` with salt rounds `10`; `passwordHash` has `select: false` and is stripped in `User.toJSON()`.
- **Role enforcement**: `POST /api/auth/signup` always assigns `role: "fan"` server-side regardless of request body. Admin endpoints require `requireAuth` + `requireRole('admin')` (`401` if unauthenticated, `403` if `fan`).
- **Rate limiting**: Per-user sliding window (`5` messages per `10` seconds) executes **before** AI moderation to prevent spamming upstream LLM quota.
- **Moderation**: Fast regex filter catches explicit slurs/threats and extreme repetition immediately; optional Gemini JSON classification checks borderline abuse and returns HTTP `422`.
- **Input validation**: Request bodies validated with `zod`; Express JSON body limit capped at `100kb`.
- **Secrets management**: No credentials committed; `.env` is ignored and `.env.example` holds placeholders only.

## Scalability and Bottlenecks at 100,000 Fans

| Bottleneck | Why It Breaks First | Mitigation |
|---|---|---|
| Single WS process RAM & CPU | 100k open sockets exhaust one Node.js process's memory and CPU. | Already serialize each broadcast payload once per room; scale horizontally across stateless WS gateway instances via Redis pub/sub (or NATS/Kafka) behind a Layer-4 load balancer. |
| Reconnect storm hitting MongoDB | A brief network blip or wicket triggers thousands of simultaneous `Ball.find({ seq: { $gt: since } })` queries. | Cache the recent 50–100 deliveries per match in an in-memory ring buffer or Redis Sorted Set (`ZRANGEBYSCORE`); keep client jittered exponential backoff. |
| Post-ball REST refresh fan-in | `App.jsx` currently calls `GET /api/matches/:id` after each ball event for full batting/bowling tables. | Embed compact scorecard deltas in the WS `ball` message or cache the match view in Redis / CDN with a 1-second TTL. |
| In-memory rate limiter | `createSlidingWindowLimiter()` stores counters in process memory and does not share limits across instances. | Move sliding-window counters to Redis (`INCR`/`EXPIRE` or Lua script). |
