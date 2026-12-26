import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { computeMatchView } from '../services/scorecard.js';
import { formatBallEvent } from '../ws/hub.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export function createMatchesRouter({ simulator, cricketSync }) {
  const router = Router();

  // GET /api/matches
  router.get('/', async (_req, res, next) => {
    try {
      const matches = await Match.find({})
        .sort({ isDemo: -1, status: 1, startsAt: 1, lastSyncedAt: -1, createdAt: 1 })
        .lean();
      const views = await Promise.all(
        matches.map(async (m) => {
          const cycleBalls = await Ball.find({
            matchId: m.slug,
            cycle: m.currentCycle || 1,
          })
            .sort({ seq: 1 })
            .lean();
          return computeMatchView(m, cycleBalls);
        })
      );
      return res.status(200).json({
        matches: views,
        sync: cricketSync ? cricketSync.getStatus() : null,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/sync (admin triggers immediate external live/schedule sync)
  router.post('/sync', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      if (!cricketSync || !cricketSync.isEnabled()) {
        return res.status(400).json({ error: 'CRICKET_API_KEY is not configured on the server.' });
      }
      const force = Boolean(req.body?.force);
      const result = await cricketSync.syncAll({ includeUpcoming: true, force });
      return res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id
  router.get('/:id', async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const match = await Match.findOne({ slug: matchId }).lean();
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }
      const cycleBalls = await Ball.find({
        matchId: match.slug,
        cycle: match.currentCycle || 1,
      })
        .sort({ seq: 1 })
        .lean();
      return res.status(200).json({ match: computeMatchView(match, cycleBalls) });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/balls?since=<seq>
  router.get('/:id/balls', async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const match = await Match.findOne({ slug: matchId }).select('slug lastSeq').lean();
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }

      const rawSince = req.query.since;
      const since =
        rawSince !== undefined && rawSince !== '' && !Number.isNaN(Number(rawSince))
          ? Math.max(0, Math.floor(Number(rawSince)))
          : 0;

      const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 500));

      const balls = await Ball.find({
        matchId,
        seq: { $gt: since },
      })
        .sort({ seq: 1 })
        .limit(limit)
        .lean();

      return res.status(200).json({
        matchId,
        since,
        lastSeq: match.lastSeq || 0,
        balls: balls.map(formatBallEvent),
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/:id/simulate (admin only)
  router.post('/:id/simulate', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const match = await Match.findOne({ slug: matchId });
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }

      const { action, outcome, count } = req.body || {};

      if (action === 'pause' || action === 'stop_sim') {
        match.autoSimulate = false;
        await match.save();
        return res.status(200).json({ autoSimulate: false, matchId });
      }
      if (action === 'resume' || action === 'start_sim') {
        match.autoSimulate = true;
        await match.save();
        return res.status(200).json({ autoSimulate: true, matchId });
      }
      if (action === 'reset') {
        const updated = await simulator.resetMatchCycle(matchId, { keepSeq: true });
        return res.status(200).json({
          reset: true,
          cycle: updated.currentCycle,
          lastSeq: updated.lastSeq,
        });
      }

      const numBalls = Math.min(12, Math.max(1, Number(count) || 1));
      const results = [];
      for (let i = 0; i < numBalls; i += 1) {
        const r = await simulator.simulateBall(matchId, {
          forcedOutcome: outcome || null,
        });
        if (r) results.push(r);
      }

      if (results.length === 0) {
        return res.status(409).json({ error: 'A simulation tick is already in progress; retry shortly.' });
      }

      const last = results[results.length - 1];
      return res.status(201).json({
        simulated: results.length,
        ball: last.ball,
        balls: results.map((r) => r.ball),
        match: last.match,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
