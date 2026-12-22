import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { computeMatchView } from '../services/scorecard.js';
import { askTheMatch } from '../services/ai.js';
import { optionalAuth } from '../middleware/auth.js';
import { createSlidingWindowLimiter } from '../middleware/rateLimit.js';

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a question').max(300, 'Question too long'),
});

export function createAskRouter() {
  const router = Router({ mergeParams: true });

  const askLimiter = createSlidingWindowLimiter({
    windowMs: 10_000,
    max: 15,
    message: 'Too many AI questions. Please wait a few seconds.',
  });

  // POST /api/matches/:id/ask
  router.post('/:id/ask', optionalAuth, askLimiter, async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const parsed = askSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid question payload',
        });
      }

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

      const matchView = computeMatchView(match, cycleBalls);
      const result = await askTheMatch(parsed.data.question, matchView);

      return res.status(200).json({
        matchId,
        question: parsed.data.question,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
