import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../src/db.js';
import { ensureSeedData } from '../src/services/seed.js';
import { RealtimeHub } from '../src/ws/hub.js';
import { MatchSimulator } from '../src/services/simulator.js';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';

let mongod;
let server;
let app;
let hub;
let simulator;
let port;
let adminToken;

function openWsClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const balls = [];
    const timestamps = [];
    let replayDone = false;

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') {
        balls.push(msg);
        timestamps.push({ seq: msg.seq, receivedAt: Date.now() });
      }
      if (msg.type === 'replay_complete') {
        replayDone = true;
      }
    });

    ws.on('open', () => {
      resolve({
        ws,
        balls,
        timestamps,
        isReplayDone: () => replayDone,
        waitForBall: (seq, timeoutMs = 1000) =>
          new Promise((res, rej) => {
            if (balls.some((b) => b.seq === seq)) return res(Date.now());
            const start = Date.now();
            const timer = setInterval(() => {
              const found = timestamps.find((t) => t.seq === seq);
              if (found) {
                clearInterval(timer);
                res(found.receivedAt);
              } else if (Date.now() - start > timeoutMs) {
                clearInterval(timer);
                rej(new Error(`Timed out waiting for seq ${seq}`));
              }
            }, 10);
          }),
        waitForReplayComplete: (timeoutMs = 2000) =>
          new Promise((res, rej) => {
            if (replayDone) return res();
            const start = Date.now();
            const timer = setInterval(() => {
              if (replayDone) {
                clearInterval(timer);
                res();
              } else if (Date.now() - start > timeoutMs) {
                clearInterval(timer);
                rej(new Error('Timed out waiting for replay_complete'));
              }
            }, 10);
          }),
      });
    });
    ws.on('error', reject);
  });
}

beforeAll(async () => {
  config.geminiApiKey = '';
  config.enableSimulator = false;

  mongod = await MongoMemoryServer.create();
  await connectDb(mongod.getUri());
  await ensureSeedData();

  hub = new RealtimeHub();
  simulator = new MatchSimulator(hub);
  app = createApp({ hub, simulator });
  server = http.createServer(app);
  await hub.attach(server);
  await new Promise((resolve) => server.listen(0, resolve));
  port = server.address().port;

  const login = await request(app).post('/api/auth/login').send({
    email: config.adminEmail,
    password: config.adminPassword,
  });
  adminToken = login.body.token;
}, 30000);

afterAll(async () => {
  simulator?.stop();
  await hub?.close();
  await disconnectDb();
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongod?.stop();
});

describe('Realtime fan-out (50 clients < 1s) & reconnect replay', () => {
  it('fans out every ball to 50 concurrent WebSocket clients within 1 second', async () => {
    const clients = await Promise.all(
      Array.from({ length: 50 }, () =>
        openWsClient(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`)
      )
    );

    await Promise.all(clients.map((c) => c.waitForReplayComplete()));

    for (const expectedSeq of [1, 2, 3]) {
      const sentAt = Date.now();
      const simRes = await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ outcome: expectedSeq === 2 ? '6' : '1' });
      expect(simRes.status).toBe(201);
      expect(simRes.body.ball.seq).toBe(expectedSeq);

      const arrivalTimes = await Promise.all(
        clients.map((c) => c.waitForBall(expectedSeq, 1000))
      );

      for (const arrived of arrivalTimes) {
        expect(arrived - sentAt).toBeLessThan(1000);
      }
    }

    for (const c of clients) {
      const seqs = c.balls.map((b) => b.seq);
      expect(seqs).toEqual([1, 2, 3]);
    }

    // Disconnect 10 clients and simulate 4 more balls while they are offline
    for (let i = 0; i < 10; i += 1) {
      clients[i].ws.close();
    }

    for (const outcome of ['4', '0', 'W', '2']) {
      await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ outcome });
    }

    // Reconnect those clients with ?since=3 and verify exact ordered replay BEFORE live balls
    const reconnected = await Promise.all(
      Array.from({ length: 10 }, () =>
        openWsClient(`ws://127.0.0.1:${port}/ws?matchId=demo&since=3`)
      )
    );
    await Promise.all(reconnected.map((c) => c.waitForReplayComplete()));

    for (const rc of reconnected) {
      expect(rc.balls.map((b) => b.seq)).toEqual([4, 5, 6, 7]);
    }

    // Now fire ball #8 live and verify BOTH long-lived AND reconnected clients get it cleanly
    const sim8 = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ outcome: '4' });
    expect(sim8.body.ball.seq).toBe(8);

    await Promise.all([
      ...clients.slice(10).map((c) => c.waitForBall(8, 1000)),
      ...reconnected.map((c) => c.waitForBall(8, 1000)),
    ]);

    for (const rc of reconnected) {
      expect(rc.balls.map((b) => b.seq)).toEqual([4, 5, 6, 7, 8]);
    }

    // Clean up sockets
    for (const c of [...clients.slice(10), ...reconnected]) {
      c.ws.close();
    }
  }, 20000);
});
