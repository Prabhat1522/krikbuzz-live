import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    color: { type: String, default: '#0ea5e9' },
    accent: { type: String, default: '#38bdf8' },
    flag: { type: String, default: '🏏' },
    logoUrl: { type: String, default: '' },
    players: { type: [String], default: [] },
    bowlers: { type: [String], default: [] },
  },
  { _id: false }
);

const externalScoreSchema = new mongoose.Schema(
  {
    r: { type: Number, default: 0 },
    w: { type: Number, default: 0 },
    o: { type: Number, default: 0 },
    inning: { type: String, default: '' },
  },
  { _id: false }
);

const inningsSummarySchema = new mongoose.Schema(
  {
    innings: { type: Number, required: true },
    cycle: { type: Number, default: 1 },
    battingTeam: { type: String, required: true },
    scoreText: { type: String, required: true },
    title: { type: String, required: true },
    summary: { type: String, required: true },
    highlights: { type: [String], default: [] },
    source: { type: String, enum: ['gemini', 'template'], default: 'template' },
    generatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    title: { type: String, required: true },
    shortTitle: { type: String, required: true },
    series: { type: String, default: 'Krikbuzz Champions Series' },
    venue: { type: String, default: 'Wankhede Stadium, Mumbai' },
    status: {
      type: String,
      enum: ['live', 'innings_break', 'completed', 'upcoming'],
      default: 'upcoming',
      index: true,
    },
    oversLimit: { type: Number, default: 6 },
    teams: { type: [teamSchema], default: [] },
    toss: {
      winner: { type: String, default: '' },
      decision: { type: String, enum: ['bat', 'bowl'], default: 'bat' },
    },
    currentCycle: { type: Number, default: 1 },
    currentInnings: { type: Number, default: 1 },
    lastSeq: { type: Number, default: 0 },
    inningsBreakUntil: { type: Date, default: null },
    inningsSummaries: { type: [inningsSummarySchema], default: [] },
    result: {
      winner: { type: String, default: null },
      margin: { type: String, default: null },
      text: { type: String, default: null },
    },
    isDemo: { type: Boolean, default: false },
    autoSimulate: { type: Boolean, default: false },
    source: { type: String, enum: ['local', 'cricapi'], default: 'local', index: true },
    externalId: { type: String, default: null, index: true },
    matchType: { type: String, default: 't20' },
    externalStatus: { type: String, default: '' },
    externalScores: { type: [externalScoreSchema], default: [] },
    lastSyncedAt: { type: Date, default: null },
    startsAt: { type: Date, default: null },
    simulationState: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

export const Match = mongoose.model('Match', matchSchema);
