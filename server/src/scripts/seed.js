import { config } from '../config.js';
import { connectDb, disconnectDb } from '../db.js';
import { ensureSeedData } from '../services/seed.js';

async function run() {
  await connectDb(config.mongoUri);
  const { admin, demo } = await ensureSeedData();
  console.log(`Seeded admin: ${admin.email} (role: ${admin.role})`);
  console.log(`Seeded match: ${demo.slug} (${demo.title})`);
  await disconnectDb();
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
