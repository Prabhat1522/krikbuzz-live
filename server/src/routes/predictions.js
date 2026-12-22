import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction, PREDICTION_BUCKETS } from '../models/Prediction.js';
import { requireAuth } from '../middleware/auth.js';
import { getLeaderboard } from '../services/predictions.js';

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1),
  bucket: z.enum(PREDICTION_BUCKETS),
});

export function createPredictionsRouter() {
  const router = Router({ mergeParams: true });

  // POST /api/matches/:id/predictions
  router.post('/:id/predictions', requireAuth, async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const parsed = predictionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid prediction. Provide innings (1|2), over (>=1), and bucket ("0-5", "6-10", or "11+").',
          issues: parsed.error.issues,
        });
      }

      const { innings, over, bucket } = parsed.data;
      const match = await Match.findOne({ slug: matchId }).lean();
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }

      if (over > match.oversLimit) {
        return res.status(400).json({
          error: `Over ${over} exceeds match limit of ${match.oversLimit} overs.`,
        });
      }

      if (match.status === 'completed') {
        return res.status(409).json({
          error: 'Match is completed; predictions are locked.',
        });
      }

      if (innings < match.currentInnings) {
        return res.status(409).json({
          error: `Innings ${innings} is already finished; predictions are locked.`,
        });
      }

      const cycle = match.currentCycle || 1;
      // Lock check: if ANY ball in (matchId, cycle, innings, over) has been bowled, over is locked!
      const alreadyStarted = await Ball.exists({
        matchId,
        cycle,
        innings,
        over,
      });

      if (alreadyStarted) {
        return res.status(409).json({
          error: `Over ${over} of innings ${innings} has already started; predictions are locked.`,
        });
      }

      const prediction = await Prediction.create({
        matchId,
        cycle,
        userId: req.user._id,
        userName: req.user.name,
        innings,
        over,
        bucket,
        status: 'pending',
      });

      return res.status(201).json({
        prediction: prediction.toJSON(),
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          error: 'You have already submitted a prediction for this over.',
        });
      }
      next(err);
    }
  });

  // GET /api/matches/:id/predictions/me
  router.get('/:id/predictions/me', requireAuth, async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const match = await Match.findOne({ slug: matchId }).select('currentCycle').lean();
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }

      const predictions = await Prediction.find({
        matchId,
        userId: req.user._id,
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();

      return res.status(200).json({
        predictions: predictions.map((p) => ({
          id: String(p._id),
          matchId: p.matchId,
          cycle: p.cycle,
          innings: p.innings,
          over: p.over,
          bucket: p.bucket,
          status: p.status,
          actualRuns: p.actualRuns,
          actualBucket: p.actualBucket,
          points: p.points,
          createdAt: p.createdAt,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/leaderboard
  router.get('/:id/leaderboard', async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const match = await Match.findOne({ slug: matchId }).select('slug').lean();
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }

      const leaderboard = await getLeaderboard(matchId);
      return res.status(200).json({ matchId, leaderboard });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
