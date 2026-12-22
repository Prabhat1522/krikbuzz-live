import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    seq: { type: Number, required: true },
    cycle: { type: Number, required: true, default: 1, index: true },
    innings: { type: Number, required: true, enum: [1, 2] },
    over: { type: Number, required: true, min: 1 },
    ballInOver: { type: Number, required: true, min: 1 },
    overDisplay: { type: String, required: true },
    runs: { type: Number, required: true, min: 0, max: 6 },
    extras: { type: Number, required: true, default: 0, min: 0 },
    extraType: {
      type: String,
      enum: [null, 'wide', 'noball', 'bye', 'legbye'],
      default: null,
    },
    totalRuns: { type: Number, required: true, min: 0 },
    isLegal: { type: Boolean, required: true, default: true },
    isWicket: { type: Boolean, required: true, default: false },
    wicketType: {
      type: String,
      enum: [null, 'bowled', 'caught', 'lbw', 'run_out', 'stumped'],
      default: null,
    },
    dismissedPlayer: { type: String, default: null },
    batter: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    scoreSnapshot: {
      runs: { type: Number, default: 0 },
      wickets: { type: Number, default: 0 },
      legalBalls: { type: Number, default: 0 },
      overs: { type: String, default: '0.0' },
      runRate: { type: Number, default: 0 },
      target: { type: Number, default: null },
      requiredRuns: { type: Number, default: null },
      requiredRunRate: { type: Number, default: null },
    },
    commentary: { type: String, default: '' },
    commentaryStatus: {
      type: String,
      enum: ['pending', 'ready'],
      default: 'pending',
    },
    commentarySource: {
      type: String,
      enum: ['pending', 'gemini', 'template'],
      default: 'pending',
    },
    timestamp: { type: Date, default: Date.now },
  },
  {
    timestamps: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1 });

export const Ball = mongoose.model('Ball', ballSchema);
