import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { createSlidingWindowLimiter } from '../middleware/rateLimit.js';
import { moderateChatMessage } from '../services/ai.js';

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(400, 'Message too long (max 400 chars)'),
});

export function createChatRouter({ hub }) {
  const router = Router({ mergeParams: true });

  // M5: 5 messages per 10 seconds per user
  const chatRateLimiter = createSlidingWindowLimiter({
    windowMs: 10_000,
    max: 5,
    keyFn: (req) => `chat:${req.user._id}:${req.params.id.toLowerCase()}`,
    message: 'Rate limit exceeded: max 5 messages per 10 seconds.',
  });

  // GET /api/matches/:id/chat
  router.get('/:id/chat', async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const match = await Match.findOne({ slug: matchId }).select('slug').lean();
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }

      const messages = await ChatMessage.find({ matchId })
        .sort({ createdAt: -1 })
        .limit(60)
        .lean();

      return res.status(200).json({
        matchId,
        messages: messages.reverse().map((m) => ({
          id: String(m._id),
          matchId: m.matchId,
          userId: String(m.userId),
          userName: m.userName,
          userRole: m.userRole,
          text: m.text,
          createdAt: m.createdAt,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/:id/chat
  router.post('/:id/chat', requireAuth, chatRateLimiter, async (req, res, next) => {
    try {
      const matchId = req.params.id.toLowerCase();
      const parsed = chatSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid chat message',
        });
      }

      const match = await Match.findOne({ slug: matchId }).select('slug').lean();
      if (!match) {
        return res.status(404).json({ error: `Match "${matchId}" not found` });
      }

      const text = parsed.data.text;
      const moderation = await moderateChatMessage(text);
      if (!moderation.allowed) {
        return res.status(422).json({
          error: moderation.reason || 'Message blocked by AI moderation.',
          code: 'CONTENT_MODERATION_BLOCKED',
          source: moderation.source,
        });
      }

      const created = await ChatMessage.create({
        matchId,
        userId: req.user._id,
        userName: req.user.name,
        userRole: req.user.role,
        text,
        moderationSource: moderation.source,
      });

      const msgPayload = created.toJSON();
      if (hub) {
        await hub.publish(matchId, {
          type: 'chat',
          matchId,
          message: msgPayload,
        });
      }

      return res.status(201).json({ message: msgPayload });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
