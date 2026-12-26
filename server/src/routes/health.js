import { Router } from 'express';
import mongoose from 'mongoose';
import { config } from '../config.js';

export function createHealthRouter({ hub, cricketSync }) {
  const router = Router();

  router.get('/', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(200).json({
      status: 'ok',
      db: dbReady ? 'connected' : 'disconnected',
      ai: config.geminiApiKey ? 'gemini' : 'deterministic-fallback',
      cricketSync: cricketSync ? cricketSync.getStatus() : null,
      ws: hub ? hub.getStats() : null,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
