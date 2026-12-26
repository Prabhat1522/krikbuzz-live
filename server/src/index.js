import http from 'node:http';
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { ensureSeedData } from './services/seed.js';
import { RealtimeHub } from './ws/hub.js';
import { MatchSimulator } from './services/simulator.js';
import { CricketSyncService } from './services/cricketSync.js';
import { createApp } from './app.js';

async function main() {
  await connectDb(config.mongoUri);
  console.log(`[db] Connected to MongoDB (${config.mongoUri})`);

  const { admin, demo } = await ensureSeedData();
  console.log(`[seed] Admin: ${admin.email} | Demo match: ${demo.slug} (seq=${demo.lastSeq})`);

  const hub = new RealtimeHub();
  const simulator = new MatchSimulator(hub);
  const cricketSync = new CricketSyncService(hub);
  const app = createApp({ hub, simulator, cricketSync });
  const server = http.createServer(app);

  await hub.attach(server);

  server.listen(config.port, () => {
    console.log(`[krikbuzz:${config.instanceId}] HTTP & WS listening on http://localhost:${config.port}`);
    console.log(`[krikbuzz:${config.instanceId}] WebSocket endpoint: ws://localhost:${config.port}/ws?matchId=demo&since=0`);
    console.log(`[krikbuzz:${config.instanceId}] AI mode: ${config.geminiApiKey ? `Gemini (${config.geminiModel})` : 'Deterministic grounded fallback'}`);
    simulator.start();
    cricketSync.start();
  });

  const shutdown = async (signal) => {
    console.log(`[krikbuzz] Received ${signal}, shutting down...`);
    simulator.stop();
    cricketSync.stop();
    await hub.close();
    await disconnectDb();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[krikbuzz] Fatal startup error:', err);
  process.exit(1);
});
