import { WebSocketServer, WebSocket } from 'ws';
import { createClient } from 'redis';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { config } from '../config.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

export class RealtimeHub {
  constructor() {
    this.wss = null;
    // matchId -> Set<clientState>
    this.rooms = new Map();
    this.redisPub = null;
    this.redisSub = null;
    this.redisReady = false;
    this.heartbeatTimer = null;
  }

  async attach(server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws, req) => {
      this._handleConnection(ws, req).catch(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close(1011, 'Internal server error');
        }
      });
    });

    // Heartbeat to detect stale/half-open mobile connections
    this.heartbeatTimer = setInterval(() => {
      if (!this.wss) return;
      for (const client of this.wss.clients) {
        if (client.isAlive === false) {
          client.terminate();
          continue;
        }
        client.isAlive = false;
        client.ping();
      }
    }, 30000);
    if (this.heartbeatTimer.unref) this.heartbeatTimer.unref();

    // Optional G1: Redis pub/sub for horizontal scaling across multiple API instances
    if (config.redisUrl) {
      await this._connectRedis(config.redisUrl);
    }

    return this;
  }

  async _connectRedis(redisUrl) {
    try {
      this.redisPub = createClient({ url: redisUrl });
      this.redisSub = createClient({ url: redisUrl });
      this.redisPub.on('error', () => {});
      this.redisSub.on('error', () => {});
      await Promise.all([this.redisPub.connect(), this.redisSub.connect()]);
      await this.redisSub.pSubscribe(`${CHANNEL_PREFIX}*`, (message, channel) => {
        const matchId = channel.slice(CHANNEL_PREFIX.length);
        try {
          const event = JSON.parse(message);
          this._fanOutLocal(matchId, event);
        } catch {
          // ignore malformed event
        }
      });
      this.redisReady = true;
      console.log(`[ws-hub:${config.instanceId}] Redis pub/sub enabled (${redisUrl})`);
    } catch (err) {
      this.redisReady = false;
      console.warn(`[ws-hub:${config.instanceId}] Redis unavailable, using local fan-out:`, err.message);
    }
  }

  async _handleConnection(ws, req) {
    const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const matchId = (url.searchParams.get('matchId') || 'demo').trim().toLowerCase();
    const rawSince = url.searchParams.get('since');
    const since = rawSince !== null && rawSince !== '' && !Number.isNaN(Number(rawSince))
      ? Math.max(0, Math.floor(Number(rawSince)))
      : null;

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    const client = {
      ws,
      matchId,
      // Replaying state buffers live balls so reconnect never misses or duplicates a ball
      replaying: true,
      liveQueue: [],
      lastSentSeq: since ?? 0,
    };

    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.rooms.get(matchId).add(client);

    ws.on('close', () => {
      this._removeClient(client);
    });
    ws.on('error', () => {
      this._removeClient(client);
    });

    // Optional ping message support from browser clients
    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString());
        if (parsed?.type === 'ping') {
          this._safeSend(ws, { type: 'pong', serverTime: new Date().toISOString() });
        }
      } catch {
        // ignore non-json client frames
      }
    });

    const match = await Match.findOne({ slug: matchId }).select('lastSeq status').lean();
    if (!match) {
      this._safeSend(ws, { type: 'error', message: `Match "${matchId}" not found` });
      ws.close(1008, 'Match not found');
      return;
    }

    this._safeSend(ws, {
      type: 'connected',
      matchId,
      instanceId: config.instanceId,
      currentSeq: match.lastSeq || 0,
      serverTime: new Date().toISOString(),
    });

    // Replay every ball strictly after `since`, in ascending seq order, before switching to live
    let replayedCount = 0;
    if (since !== null) {
      const missedBalls = await Ball.find({ matchId, seq: { $gt: since } })
        .sort({ seq: 1 })
        .lean();

      for (const ball of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        const payload = formatBallEvent(ball);
        this._safeSend(ws, payload);
        client.lastSentSeq = Math.max(client.lastSentSeq, ball.seq);
        replayedCount += 1;
      }
    } else {
      // No `since` provided: start from current live head so client doesn't dump full history
      client.lastSentSeq = match.lastSeq || 0;
    }

    // Drain any events that arrived during replay, deduplicating by seq
    const queued = client.liveQueue.sort((a, b) => {
      if (a.type === 'ball' && b.type === 'ball') return a.seq - b.seq;
      return 0;
    });
    client.liveQueue = [];

    for (const event of queued) {
      if (ws.readyState !== WebSocket.OPEN) break;
      if (event.type === 'ball') {
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }
      this._safeSend(ws, event);
    }

    client.replaying = false;

    this._safeSend(ws, {
      type: 'replay_complete',
      matchId,
      lastSeq: client.lastSentSeq,
      replayedCount,
    });
  }

  _removeClient(client) {
    const room = this.rooms.get(client.matchId);
    if (!room) return;
    room.delete(client);
    if (room.size === 0) {
      this.rooms.delete(client.matchId);
    }
  }

  _safeSend(ws, payload) {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
  }

  _fanOutLocal(matchId, event) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;
    const serialized = JSON.stringify(event);

    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        this._removeClient(client);
        continue;
      }
      if (client.replaying) {
        client.liveQueue.push(event);
        continue;
      }
      if (event.type === 'ball') {
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }
      client.ws.send(serialized);
    }
  }

  async publish(matchId, event) {
    if (this.redisReady && this.redisPub) {
      try {
        await this.redisPub.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
        return;
      } catch {
        // Fallback to local delivery if Redis publish hiccups
      }
    }
    this._fanOutLocal(matchId, event);
  }

  getStats() {
    let totalConnections = 0;
    const rooms = {};
    for (const [matchId, set] of this.rooms.entries()) {
      rooms[matchId] = set.size;
      totalConnections += set.size;
    }
    return {
      instanceId: config.instanceId,
      redisEnabled: this.redisReady,
      totalConnections,
      rooms,
    };
  }

  async close() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.wss) {
      for (const ws of this.wss.clients) {
        ws.close(1001, 'Server shutting down');
      }
      await new Promise((resolve) => this.wss.close(resolve));
    }
    if (this.redisPub) await this.redisPub.quit().catch(() => {});
    if (this.redisSub) await this.redisSub.quit().catch(() => {});
  }
}

export function formatBallEvent(ball) {
  return {
    type: 'ball',
    id: ball._id ? String(ball._id) : ball.id,
    matchId: ball.matchId,
    seq: ball.seq,
    cycle: ball.cycle,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    overDisplay: ball.overDisplay,
    runs: ball.runs,
    extras: ball.extras || 0,
    extraType: ball.extraType || null,
    totalRuns: ball.totalRuns,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType || null,
    dismissedPlayer: ball.dismissedPlayer || null,
    batter: ball.batter,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    battingTeam: ball.battingTeam,
    bowlingTeam: ball.bowlingTeam,
    score: ball.scoreSnapshot || {},
    commentary: ball.commentary || '',
    commentaryStatus: ball.commentaryStatus || 'ready',
    commentarySource: ball.commentarySource || 'template',
    timestamp: ball.timestamp instanceof Date ? ball.timestamp.toISOString() : ball.timestamp,
  };
}
