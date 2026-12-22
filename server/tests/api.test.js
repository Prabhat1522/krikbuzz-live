import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../src/db.js';
import { ensureSeedData } from '../src/services/seed.js';
import { RealtimeHub } from '../src/ws/hub.js';
import { MatchSimulator } from '../src/services/simulator.js';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { Match } from '../src/models/Match.js';

let mongod;
let server;
let app;
let hub;
let simulator;
let fanToken;
let fan2Token;
let adminToken;

beforeAll(async () => {
  // Ensure deterministic fallback during tests even if dev machine has a key set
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
}, 30000);

afterAll(async () => {
  simulator?.stop();
  await hub?.close();
  await disconnectDb();
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongod?.stop();
});

describe('Krikbuzz Live REST Contract & Business Rules', () => {
  it('GET /api/health returns status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('enforces signup (always fan role), login, and duplicate checks', async () => {
    const s1 = await request(app).post('/api/auth/signup').send({
      name: 'Rohit Fan',
      email: 'fan1@test.com',
      password: 'Password123!',
      role: 'admin', // attempted privilege escalation MUST be ignored
    });
    expect(s1.status).toBe(201);
    expect(s1.body.token).toBeTruthy();
    expect(s1.body.user.role).toBe('fan');
    fanToken = s1.body.token;

    const dup = await request(app).post('/api/auth/signup').send({
      name: 'Dup Fan',
      email: 'fan1@test.com',
      password: 'Password123!',
    });
    expect(dup.status).toBe(409);

    const s2 = await request(app).post('/api/auth/signup').send({
      name: 'Virat Fan',
      email: 'fan2@test.com',
      password: 'Password123!',
    });
    expect(s2.status).toBe(201);
    fan2Token = s2.body.token;

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'fan1@test.com',
      password: 'wrong',
    });
    expect(badLogin.status).toBe(401);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: config.adminEmail,
      password: config.adminPassword,
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;
  });

  it('enforces admin-only role on POST /api/matches/:id/simulate', async () => {
    const unauth = await request(app).post('/api/matches/demo/simulate').send({});
    expect(unauth.status).toBe(401);

    const asFan = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    expect(asFan.status).toBe(403);
  });

  it('allows predictions before over starts, blocks duplicates, locks after start, and scores accurately', async () => {
    // Predict Over 1 BEFORE any ball is bowled
    const p1 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(p1.status).toBe(201);

    const p2 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(p2.status).toBe(201);

    // Duplicate prediction rejected
    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(dup.status).toBe(409);

    // Bowl first ball (4 runs) -> Over 1 is now locked!
    const sim1 = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ outcome: '4' });
    expect(sim1.status).toBe(201);
    expect(sim1.body.ball.seq).toBe(1);

    const locked = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(locked.status).toBe(409);

    // Finish Over 1: 4 + 1WD + 6 + 1 + 0 + 2 + 1 = 15 runs -> bucket "11+"
    for (const outcome of ['WD', '6', '1', '0', '2', '1']) {
      const r = await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ outcome });
      expect(r.status).toBe(201);
    }

    // Wait briefly for async prediction scoring
    await new Promise((resolve) => setTimeout(resolve, 150));

    const lb = await request(app).get('/api/matches/demo/leaderboard');
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard.length).toBe(2);
    // fan1 picked 11+ (exact = 10 pts), fan2 picked 6-10 (adjacent = 3 pts)
    expect(lb.body.leaderboard[0].name).toBe('Rohit Fan');
    expect(lb.body.leaderboard[0].points).toBe(10);
    expect(lb.body.leaderboard[1].name).toBe('Virat Fan');
    expect(lb.body.leaderboard[1].points).toBe(3);

    // Verify GET /api/matches/:id/balls?since=<seq>
    const replay = await request(app).get('/api/matches/demo/balls?since=3');
    expect(replay.status).toBe(200);
    expect(replay.body.balls.map((b) => b.seq)).toEqual([4, 5, 6, 7]);
  });

  it('answers grounded match questions and refuses unanswerable ones', async () => {
    const topRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(topRes.status).toBe(200);
    expect(topRes.body.answer).toMatch(/R\. Sharma|V\. Kohli/);
    expect(topRes.body.grounded).toBe(true);

    const rrRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the current run rate?' });
    expect(rrRes.status).toBe(200);
    expect(rrRes.body.answer).toContain('15'); // 15 runs in 1.0 over = RR 15

    const refuseRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who will win the next World Cup?' });
    expect(refuseRes.status).toBe(200);
    expect(refuseRes.body.grounded).toBe(false);
    expect(refuseRes.body.answer.toLowerCase()).toContain("isn't available");
  });

  it('enforces AI moderation (422) and rate limit (5 msgs / 10s -> 429) on chat', async () => {
    // Moderation blocks abusive message with HTTP 422
    const toxic = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You are a fucking idiot' });
    expect(toxic.status).toBe(422);

    // Rate limit: send 5 clean messages -> 201, 6th -> 429
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fan2Token}`)
        .send({ text: `Great boundary #${i}!` });
      expect(ok.status).toBe(201);
    }
    const sixth = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'One too many!' });
    expect(sixth.status).toBe(429);
  });

  it('generates an AI innings summary with 3 highlights when innings ends (G2)', async () => {
    // Demo match is 6 overs; Over 1 complete, simulate 5 more overs (30 legal balls)
    for (let i = 0; i < 30; i += 1) {
      await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ outcome: '1' });
    }

    await new Promise((resolve) => setTimeout(resolve, 200));

    const match = await Match.findOne({ slug: 'demo' }).lean();
    expect(match.status).toBe('innings_break');
    expect(match.inningsSummaries.length).toBeGreaterThanOrEqual(1);
    const s = match.inningsSummaries[0];
    expect(s.innings).toBe(1);
    expect(s.highlights).toHaveLength(3);
  });
});
