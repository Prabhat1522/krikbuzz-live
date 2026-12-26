import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createChatRouter } from './routes/chat.js';
import { createAskRouter } from './routes/ask.js';

export function createApp({ hub, simulator, cricketSync = null }) {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins =
    config.corsOrigin === '*'
      ? true
      : config.corsOrigin.split(',').map((s) => s.trim().replace(/\/$/, ''));

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      exposedHeaders: ['Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
    })
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.status(200).json({
      service: 'krikbuzz-live-api',
      status: 'ok',
      health: '/api/health',
      ws: '/ws?matchId=demo&since=0',
    });
  });

  app.use('/api/health', createHealthRouter({ hub, cricketSync }));
  app.use('/api/auth', createAuthRouter());
  app.use('/api/matches', createMatchesRouter({ simulator, cricketSync }));
  app.use('/api/matches', createPredictionsRouter());
  app.use('/api/matches', createChatRouter({ hub }));
  app.use('/api/matches', createAskRouter());

  // 404 handler for API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[server error]', err);
    }
    res.status(status).json({
      error: status >= 500 ? 'Internal server error' : err.message,
    });
  });

  return app;
}
