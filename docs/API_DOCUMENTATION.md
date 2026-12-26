# API Documentation

Base URL (local development): `http://localhost:4000`
WebSocket URL (local development): `ws://localhost:4000/ws`

All protected endpoints expect a Bearer token in the `Authorization` header:

```text
Authorization: Bearer <jwt_token>
```

---

## Health

### `GET /api/health`
Auth: None

Response `200 OK`:
```json
{
  "status": "ok",
  "db": "connected",
  "ai": "deterministic-fallback",
  "ws": {
    "instanceId": "api-1234",
    "redisEnabled": false,
    "totalConnections": 0,
    "rooms": {}
  },
  "timestamp": "2026-12-22T12:00:00.000Z"
}
```

---

## Authentication

### `POST /api/auth/signup`
Auth: None. Server always assigns `role: "fan"`.

Request body:
```json
{
  "name": "Rohit Fan",
  "email": "fan@example.com",
  "password": "Password123!"
}
```

Responses:
- `201 Created`: `{ "token": "<jwt>", "user": { "id": "...", "name": "...", "email": "...", "role": "fan" } }`
- `400 Bad Request`: Validation error
- `409 Conflict`: Email already registered

### `POST /api/auth/login`
Auth: None

Request body:
```json
{
  "email": "fan@example.com",
  "password": "Password123!"
}
```

Responses:
- `200 OK`: `{ "token": "<jwt>", "user": { "id": "...", "name": "...", "email": "...", "role": "fan" } }`
- `400 Bad Request`: Validation error
- `401 Unauthorized`: Invalid email or password

### `GET /api/auth/me`
Auth: Bearer token required (`fan` or `admin`)

Responses:
- `200 OK`: `{ "user": { "id": "...", "name": "...", "email": "...", "role": "..." } }`
- `401 Unauthorized`: Missing, invalid, or expired token

---

## Matches and Ball Feed

### `GET /api/matches`
Auth: None

Response `200 OK`: `{ "matches": [ ...matchViews ] }`

### `GET /api/matches/:id`
Auth: None (`:id` is match slug, e.g. `demo` or `eng-sa-t20`)

Responses:
- `200 OK`: `{ "match": { id, title, status, oversLimit, currentCycle, currentInnings, lastSeq, score, innings, predictionWindow, inningsSummaries, ... } }`
- `404 Not Found`: Match not found

### `GET /api/matches/:id/balls?since=<seq>&limit=<n>`
Auth: None

Query parameters:
- `since` (default `0`): returns every ball strictly after `since` (`seq > since`), sorted ascending by `seq`.
- `limit` (default `500`, max `1000`).

Response `200 OK`:
```json
{
  "matchId": "demo",
  "since": 0,
  "lastSeq": 4,
  "balls": [
    {
      "type": "ball",
      "id": "...",
      "matchId": "demo",
      "seq": 1,
      "cycle": 1,
      "innings": 1,
      "over": 1,
      "ballInOver": 1,
      "overDisplay": "0.1",
      "runs": 4,
      "extras": 0,
      "extraType": null,
      "totalRuns": 4,
      "isLegal": true,
      "isWicket": false,
      "wicketType": null,
      "dismissedPlayer": null,
      "batter": "R. Sharma",
      "nonStriker": "V. Kohli",
      "bowler": "M. Starc",
      "battingTeam": "India",
      "bowlingTeam": "Australia",
      "score": {
        "runs": 4,
        "wickets": 0,
        "legalBalls": 1,
        "overs": "0.1",
        "runRate": 24,
        "target": null,
        "requiredRuns": null,
        "requiredRunRate": null
      },
      "commentary": "...",
      "commentaryStatus": "ready",
      "commentarySource": "template",
      "timestamp": "2026-12-22T12:00:00.000Z"
    }
  ]
}
```

### `POST /api/matches/sync`
Auth: Bearer token required — **`admin` role only**

Triggers a sync of real live, recent, and upcoming scheduled matches from CricketData.org when `CRICKET_API_KEY` is configured. Respects a 25-second cooldown unless `{ "force": true }` is sent.

Response `200 OK`:
```json
{
  "synced": 14,
  "enabled": true,
  "provider": "cricketdata.org",
  "lastSyncAt": "2026-12-26T06:11:12.181Z",
  "apiQuota": { "hitsToday": 5, "hitsLimit": 100 }
}
```

### `POST /api/matches/:id/simulate`
Auth: Bearer token required — **`admin` role only**

Request body (all fields optional):
- `{}` — simulate 1 random delivery
- `{ "outcome": "0" | "1" | "2" | "3" | "4" | "6" | "W" | "WD" | "NB" | "LB" | "B" }` — force outcome
- `{ "count": 1..12 }` — simulate multiple deliveries sequentially
- `{ "action": "pause" | "resume" | "reset" }` — pause/resume auto-simulator or reset match cycle (keeps `seq` monotonically increasing)

Responses:
- `201 Created`: `{ "simulated": 1, "ball": {...}, "balls": [...], "match": {...} }`
- `200 OK`: For `pause`, `resume`, or `reset` actions
- `401 Unauthorized`: Missing or invalid token
- `403 Forbidden`: Authenticated as `fan`
- `409 Conflict`: Simulation tick currently in flight

---

## Predictions and Leaderboard

### `POST /api/matches/:id/predictions`
Auth: Bearer token required (`fan` or `admin`)

Request body:
```json
{
  "innings": 1,
  "over": 2,
  "bucket": "6-10"
}
```
Valid buckets: `"0-5"`, `"6-10"`, `"11+"`.
Scoring: `10` points for exact bucket, `3` points for adjacent bucket, `0` otherwise.

Responses:
- `201 Created`: `{ "prediction": { id, matchId, cycle, userId, userName, innings, over, bucket, status: "pending", ... } }`
- `400 Bad Request`: Invalid innings, over, or bucket
- `401 Unauthorized`: Not signed in
- `409 Conflict`: Duplicate prediction for that over, over already started, innings finished, or match completed

### `GET /api/matches/:id/predictions/me`
Auth: Bearer token required

Response `200 OK`: `{ "predictions": [...] }`

### `GET /api/matches/:id/leaderboard`
Auth: None

Response `200 OK`:
```json
{
  "matchId": "demo",
  "leaderboard": [
    {
      "rank": 1,
      "userId": "...",
      "name": "Rohit Fan",
      "points": 10,
      "exactHits": 1,
      "closeHits": 0,
      "totalPredictions": 1
    }
  ]
}
```

---

## Fan Chat

### `GET /api/matches/:id/chat`
Auth: None

Response `200 OK`: `{ "matchId": "demo", "messages": [...] }` (latest 60 messages, oldest first)

### `POST /api/matches/:id/chat`
Auth: Bearer token required

Rate limit: **5 messages per 10 seconds** per user per match.

Request body:
```json
{ "text": "Great boundary!" }
```

Responses:
- `201 Created`: `{ "message": { id, matchId, userId, userName, userRole, text, createdAt } }`
- `400 Bad Request`: Empty message or longer than 400 characters
- `401 Unauthorized`: Not signed in
- `422 Unprocessable Entity`: `{ "error": "...", "code": "CONTENT_MODERATION_BLOCKED", "source": "local" | "gemini" }`
- `429 Too Many Requests`: `{ "error": "...", "retryAfterSec": 4 }` (includes `Retry-After` header)

---

## Match Stats Assistant

### `POST /api/matches/:id/ask`
Auth: Optional Bearer token (rate-limited at 15 requests per 10 seconds)

Request body:
```json
{ "question": "Who is the top scorer?" }
```

Response `200 OK`:
```json
{
  "matchId": "demo",
  "question": "Who is the top scorer?",
  "answer": "The top scorer so far is R. Sharma with 10 runs off 3 balls (1 fours, 1 sixes, SR 333.3).",
  "grounded": true,
  "sources": ["battingStats"],
  "provider": "deterministic"
}
```

---

## WebSocket Endpoint

### `WS /ws?matchId=<id>&since=<seq>`
Auth: None

Server event types:
- `connected`: `{ type, matchId, instanceId, currentSeq, serverTime }`
- `ball`: `{ type: "ball", seq, matchId, cycle, innings, over, ballInOver, overDisplay, runs, extras, extraType, totalRuns, isLegal, isWicket, wicketType, dismissedPlayer, batter, nonStriker, bowler, battingTeam, bowlingTeam, score, commentary, commentaryStatus, commentarySource, timestamp }`
- `replay_complete`: `{ type: "replay_complete", matchId, lastSeq, replayedCount }`
- `commentary`: `{ type: "commentary", matchId, seq, commentary, source }`
- `chat`: `{ type: "chat", matchId, message }`
- `prediction_scored`: `{ type: "prediction_scored", matchId, innings, over, actualRuns, actualBucket, scoredCount, leaderboard }`
- `innings_summary`: `{ type: "innings_summary", matchId, innings, cycle, battingTeam, scoreText, title, summary, highlights, source }`
- `innings_start`: `{ type: "innings_start", matchId, innings, battingTeam, target }`
- `match_reset`: `{ type: "match_reset", matchId, cycle, lastSeq }`
