import mongoose from 'mongoose';

export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    cycle: { type: Number, required: true, default: 1 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, required: true },
    innings: { type: Number, required: true, enum: [1, 2] },
    over: { type: Number, required: true, min: 1 },
    bucket: { type: String, required: true, enum: PREDICTION_BUCKETS },
    status: { type: String, enum: ['pending', 'scored'], default: 'pending', index: true },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, enum: [null, ...PREDICTION_BUCKETS], default: null },
    points: { type: Number, default: 0 },
    scoredAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        ret.userId = String(ret.userId);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Enforces M4: exactly one prediction per fan per (match, cycle, innings, over)
predictionSchema.index(
  { matchId: 1, cycle: 1, innings: 1, over: 1, userId: 1 },
  { unique: true }
);

export const Prediction = mongoose.model('Prediction', predictionSchema);
