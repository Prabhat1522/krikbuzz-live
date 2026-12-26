import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz_live',
  jwtSecret: process.env.JWT_SECRET || 'krikbuzz-dev-secret-change-in-production-32chars',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminName: process.env.ADMIN_NAME || 'Match Admin',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'AdminPass123!',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  redisUrl: process.env.REDIS_URL || '',
  enableSimulator: process.env.ENABLE_SIMULATOR !== 'false',
  demoBallIntervalMs: Number(process.env.DEMO_BALL_INTERVAL_MS || 2500),
  demoOversPerInnings: Number(process.env.DEMO_OVERS_PER_INNINGS || 6),
  demoBreakMs: Number(process.env.DEMO_BREAK_MS || 6000),
  instanceId: process.env.INSTANCE_ID || `api-${process.pid}`,
  cricketApiKey: process.env.CRICKET_API_KEY || '',
  cricketSyncIntervalMs: Number(process.env.CRICKET_SYNC_INTERVAL_MS || 300000),
};
