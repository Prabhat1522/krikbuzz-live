import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { getRunsBucket, scorePredictionBucket } from './scorecard.js';

export async function getLeaderboard(matchId) {
  const rows = await Prediction.aggregate([
    { $match: { matchId, status: 'scored' } },
    {
      $group: {
        _id: '$userId',
        userName: { $last: '$userName' },
        points: { $sum: '$points' },
        totalPredictions: { $sum: 1 },
        exactHits: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        closeHits: {
          $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] },
        },
      },
    },
    { $sort: { points: -1, exactHits: -1, totalPredictions: 1, userName: 1 } },
    { $limit: 50 },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: String(row._id),
    name: row.userName,
    points: row.points,
    exactHits: row.exactHits,
    closeHits: row.closeHits,
    totalPredictions: row.totalPredictions,
  }));
}

export async function scoreOverPredictions(matchId, cycle, innings, over) {
  const pending = await Prediction.find({
    matchId,
    cycle,
    innings,
    over,
    status: 'pending',
  });

  const overBalls = await Ball.find({ matchId, cycle, innings, over }).lean();
  const actualRuns = overBalls.reduce((sum, b) => sum + (b.totalRuns || 0), 0);
  const actualBucket = getRunsBucket(actualRuns);
  const now = new Date();

  if (pending.length > 0) {
    const bulkOps = pending.map((pred) => {
      const points = scorePredictionBucket(pred.bucket, actualBucket);
      return {
        updateOne: {
          filter: { _id: pred._id, status: 'pending' },
          update: {
            $set: {
              status: 'scored',
              actualRuns,
              actualBucket,
              points,
              scoredAt: now,
            },
          },
        },
      };
    });
    await Prediction.bulkWrite(bulkOps);
  }

  const leaderboard = await getLeaderboard(matchId);
  return {
    innings,
    over,
    actualRuns,
    actualBucket,
    scoredCount: pending.length,
    leaderboard,
  };
}
