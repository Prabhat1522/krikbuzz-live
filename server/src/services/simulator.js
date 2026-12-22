import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { config } from '../config.js';
import {
  formatOvers,
  calculateRunRate,
  computeInningsStats,
  computeMatchView,
} from './scorecard.js';
import { scoreOverPredictions } from './predictions.js';
import {
  buildTemplateCommentary,
  generateBallCommentary,
  generateInningsSummary,
} from './ai.js';
import { formatBallEvent } from '../ws/hub.js';
import { buildDemoInitialState } from './seed.js';

const WICKET_TYPES = ['bowled', 'caught', 'caught', 'lbw', 'caught', 'run_out', 'stumped'];

function chooseDeliveryOutcome(forcedOutcome) {
  if (forcedOutcome) {
    const code = String(forcedOutcome).toUpperCase();
    if (code === 'W') {
      return { runs: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: 'caught' };
    }
    if (code === 'WD') {
      return { runs: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
    }
    if (code === 'NB') {
      return { runs: 0, extras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
    }
    if (code === 'LB') {
      return { runs: 0, extras: 1, extraType: 'legbye', isLegal: true, isWicket: false, wicketType: null };
    }
    if (code === 'B') {
      return { runs: 0, extras: 1, extraType: 'bye', isLegal: true, isWicket: false, wicketType: null };
    }
    const n = Number(code);
    if ([0, 1, 2, 3, 4, 6].includes(n)) {
      return { runs: n, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
    }
  }

  // Realistic exciting T6/T20 weighted distribution
  const r = Math.random();
  if (r < 0.24) return { runs: 0, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.50) return { runs: 1, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.62) return { runs: 2, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.64) return { runs: 3, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.78) return { runs: 4, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.87) return { runs: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.93) {
    const wt = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)];
    return { runs: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: wt };
  }
  if (r < 0.96) return { runs: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
  if (r < 0.98) {
    const nbRuns = Math.random() < 0.4 ? 1 : 0;
    return { runs: nbRuns, extras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
  }
  return { runs: 0, extras: 1, extraType: 'legbye', isLegal: true, isWicket: false, wicketType: null };
}

export class MatchSimulator {
  constructor(hub) {
    this.hub = hub;
    this.timer = null;
    this.inFlight = new Set();
  }

  start() {
    if (this.timer || !config.enableSimulator) return;
    const interval = Math.max(1000, config.demoBallIntervalMs);
    this.timer = setInterval(() => {
      this._tickDemo().catch((err) => {
        console.error('[simulator] tick error:', err.message);
      });
    }, interval);
    if (this.timer.unref) this.timer.unref();
    console.log(`[simulator] Always-live demo match ticking every ${interval}ms`);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async _tickDemo() {
    const match = await Match.findOne({ slug: 'demo' });
    if (!match || !match.autoSimulate) return;

    // Handle innings break or post-match loop pause
    if (match.status === 'innings_break') {
      if (match.inningsBreakUntil && new Date() >= match.inningsBreakUntil) {
        await this._startSecondInnings(match);
      }
      return;
    }

    if (match.status === 'completed') {
      if (match.inningsBreakUntil && new Date() >= match.inningsBreakUntil) {
        await this.resetMatchCycle('demo', { keepSeq: true });
      }
      return;
    }

    if (match.status === 'upcoming') {
      match.status = 'live';
      match.simulationState = buildDemoInitialState(match.teams);
      await match.save();
    }

    await this.simulateBall('demo');
  }

  async _startSecondInnings(match) {
    const teams = match.teams;
    const batTeam = teams[1];
    const bowlTeam = teams[0];
    const inn1Runs = match.simulationState?.firstInningsRuns ?? match.simulationState?.runs ?? 0;

    match.currentInnings = 2;
    match.status = 'live';
    match.inningsBreakUntil = null;
    match.simulationState = {
      striker: batTeam.players[0],
      nonStriker: batTeam.players[1],
      bowler: bowlTeam.bowlers[0],
      nextBatterIdx: 2,
      bowlerIdx: 0,
      legalBallsInInnings: 0,
      legalBallsInOver: 0,
      runs: 0,
      wickets: 0,
      target: inn1Runs + 1,
      firstInningsRuns: inn1Runs,
    };
    match.markModified('simulationState');
    await match.save();

    if (this.hub) {
      await this.hub.publish(match.slug, {
        type: 'innings_start',
        matchId: match.slug,
        innings: 2,
        battingTeam: batTeam.name,
        target: inn1Runs + 1,
      });
    }
  }

  async resetMatchCycle(matchId, { keepSeq = true } = {}) {
    const match = await Match.findOne({ slug: matchId });
    if (!match) return null;

    const nextCycle = keepSeq ? (match.currentCycle || 1) + 1 : 1;
    if (!keepSeq) {
      await Ball.deleteMany({ matchId });
      match.lastSeq = 0;
      match.inningsSummaries = [];
    }

    match.currentCycle = nextCycle;
    match.currentInnings = 1;
    match.status = 'live';
    match.inningsBreakUntil = null;
    match.result = { winner: null, margin: null, text: null };
    match.simulationState = buildDemoInitialState(match.teams);
    match.markModified('simulationState');
    await match.save();

    if (this.hub) {
      await this.hub.publish(match.slug, {
        type: 'match_reset',
        matchId: match.slug,
        cycle: match.currentCycle,
        lastSeq: match.lastSeq,
      });
    }

    return match;
  }

  async simulateBall(matchId, { forcedOutcome = null } = {}) {
    if (this.inFlight.has(matchId)) {
      return null;
    }
    this.inFlight.add(matchId);

    try {
      const match = await Match.findOne({ slug: matchId });
      if (!match) {
        const err = new Error(`Match "${matchId}" not found`);
        err.status = 404;
        throw err;
      }

      // If admin manually triggers simulate on an upcoming/completed/break match, advance cleanly
      if (match.status === 'upcoming') {
        match.status = 'live';
        match.simulationState = buildDemoInitialState(match.teams);
      } else if (match.status === 'innings_break') {
        await this._startSecondInnings(match);
        return this.simulateBall(matchId, { forcedOutcome });
      } else if (match.status === 'completed') {
        await this.resetMatchCycle(matchId, { keepSeq: true });
        return this.simulateBall(matchId, { forcedOutcome });
      }

      const teams = match.teams;
      const inn = match.currentInnings === 2 ? 2 : 1;
      const batTeam = inn === 2 ? teams[1] : teams[0];
      const bowlTeam = inn === 2 ? teams[0] : teams[1];

      const sim = match.simulationState?.striker
        ? { ...match.simulationState }
        : buildDemoInitialState(teams);

      const outcome = chooseDeliveryOutcome(forcedOutcome);
      const totalRuns = outcome.runs + outcome.extras;

      const overNumber = Math.floor(sim.legalBallsInInnings / 6) + 1;
      const newLegalBallsInInnings = outcome.isLegal
        ? sim.legalBallsInInnings + 1
        : sim.legalBallsInInnings;
      const newLegalBallsInOver = outcome.isLegal
        ? sim.legalBallsInOver + 1
        : sim.legalBallsInOver;

      const displayBallInOver = outcome.isLegal
        ? newLegalBallsInOver
        : Math.max(1, sim.legalBallsInOver + 1);
      const overDisplay = outcome.isLegal
        ? `${overNumber - 1}.${newLegalBallsInOver}`
        : `${overNumber - 1}.${Math.min(6, sim.legalBallsInOver + 1)}`;

      const nextSeq = (match.lastSeq || 0) + 1;
      const newRuns = sim.runs + totalRuns;
      const newWickets = sim.wickets + (outcome.isWicket ? 1 : 0);

      const maxLegalBalls = match.oversLimit * 6;
      const ballsRemaining = Math.max(0, maxLegalBalls - newLegalBallsInInnings);
      const target = inn === 2 ? sim.target : null;
      const requiredRuns = target != null ? Math.max(0, target - newRuns) : null;
      const requiredRunRate =
        target != null && requiredRuns > 0 && ballsRemaining > 0
          ? Number(((requiredRuns * 6) / ballsRemaining).toFixed(2))
          : target != null && requiredRuns === 0
          ? 0
          : null;

      const scoreSnapshot = {
        runs: newRuns,
        wickets: newWickets,
        legalBalls: newLegalBallsInInnings,
        overs: formatOvers(newLegalBallsInInnings),
        runRate: calculateRunRate(newRuns, newLegalBallsInInnings),
        target,
        requiredRuns,
        requiredRunRate,
      };

      const draftBall = {
        matchId: match.slug,
        seq: nextSeq,
        cycle: match.currentCycle || 1,
        innings: inn,
        over: overNumber,
        ballInOver: displayBallInOver,
        overDisplay,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        totalRuns,
        isLegal: outcome.isLegal,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        dismissedPlayer: outcome.isWicket ? sim.striker : null,
        batter: sim.striker,
        nonStriker: sim.nonStriker,
        bowler: sim.bowler,
        battingTeam: batTeam.name,
        bowlingTeam: bowlTeam.name,
        scoreSnapshot,
        commentaryStatus: 'pending',
        commentarySource: 'pending',
        timestamp: new Date(),
      };

      // Instant zero-latency fallback line so the live feed is immediately readable (< 10ms)
      draftBall.commentary = buildTemplateCommentary(draftBall);

      // Persist ball FIRST (authoritative source of truth for replay)
      const createdBall = await Ball.create(draftBall);

      // Advance simulation state (batter rotation, new batter, over change)
      let striker = sim.striker;
      let nonStriker = sim.nonStriker;
      let bowler = sim.bowler;
      let nextBatterIdx = sim.nextBatterIdx ?? 2;
      let bowlerIdx = sim.bowlerIdx ?? 0;

      if (outcome.isWicket && newWickets < 10) {
        const nextBatter =
          batTeam.players[nextBatterIdx % batTeam.players.length] || `Batter ${nextBatterIdx + 1}`;
        striker = nextBatter;
        nextBatterIdx += 1;
      } else {
        // Rotate strike on odd runs off bat or odd bye/legbye
        const strikeRuns = outcome.extraType === 'bye' || outcome.extraType === 'legbye'
          ? outcome.extras
          : outcome.runs;
        if (strikeRuns % 2 === 1) {
          [striker, nonStriker] = [nonStriker, striker];
        }
      }

      const overCompleted = outcome.isLegal && newLegalBallsInOver === 6;
      const inningsEnded =
        newWickets >= 10 ||
        newLegalBallsInInnings >= maxLegalBalls ||
        (inn === 2 && target != null && newRuns >= target);

      if (overCompleted && !inningsEnded) {
        [striker, nonStriker] = [nonStriker, striker];
        bowlerIdx = (bowlerIdx + 1) % bowlTeam.bowlers.length;
        bowler = bowlTeam.bowlers[bowlerIdx];
      }

      match.lastSeq = nextSeq;
      match.simulationState = {
        striker,
        nonStriker,
        bowler,
        nextBatterIdx,
        bowlerIdx,
        legalBallsInInnings: newLegalBallsInInnings,
        legalBallsInOver: overCompleted ? 0 : newLegalBallsInOver,
        runs: newRuns,
        wickets: newWickets,
        target,
        firstInningsRuns: inn === 1 ? newRuns : sim.firstInningsRuns,
      };

      let matchCompleted = false;
      if (inningsEnded) {
        if (inn === 1) {
          match.status = 'innings_break';
          match.inningsBreakUntil = new Date(Date.now() + config.demoBreakMs);
        } else {
          matchCompleted = true;
          match.status = 'completed';
          match.inningsBreakUntil = new Date(Date.now() + config.demoBreakMs + 3000);
          if (newRuns >= target) {
            const wicketsLeft = 10 - newWickets;
            match.result = {
              winner: batTeam.name,
              margin: `${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`,
              text: `${batTeam.name} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`,
            };
          } else if (newRuns === target - 1) {
            match.result = {
              winner: null,
              margin: 'tie',
              text: 'Match Tied!',
            };
          } else {
            const runMargin = target - 1 - newRuns;
            match.result = {
              winner: bowlTeam.name,
              margin: `${runMargin} run${runMargin === 1 ? '' : 's'}`,
              text: `${bowlTeam.name} won by ${runMargin} run${runMargin === 1 ? '' : 's'}`,
            };
          }
        }
      }

      match.markModified('simulationState');
      await match.save();

      // Immediately broadcast ball over WS (< 10ms, NEVER waits for Gemini!)
      const ballEvent = formatBallEvent(createdBall);
      if (this.hub) {
        await this.hub.publish(match.slug, ballEvent);
      }

      // Score predictions asynchronously whenever an over finishes (or innings ends early mid-over)
      if (overCompleted || inningsEnded) {
        this._handleOverComplete(match.slug, match.currentCycle, inn, overNumber).catch(() => {});
      }

      // G2: Generate AI innings summary with 3 highlights when innings ends
      if (inningsEnded) {
        this._handleInningsEnd(match.slug, match.currentCycle, inn, batTeam.name, match.oversLimit).catch(
          () => {}
        );
      }

      // M6(a): Generate grounded AI commentary asynchronously without blocking live feed!
      this._enrichBallCommentaryAsync(createdBall).catch(() => {});

      const cycleBalls = await Ball.find({
        matchId: match.slug,
        cycle: match.currentCycle,
      })
        .sort({ seq: 1 })
        .lean();

      return {
        ball: ballEvent,
        match: computeMatchView(match, cycleBalls),
        overCompleted,
        inningsEnded,
        matchCompleted,
      };
    } finally {
      this.inFlight.delete(matchId);
    }
  }

  async _enrichBallCommentaryAsync(ballDoc) {
    const { commentary, source } = await generateBallCommentary(ballDoc);
    await Ball.updateOne(
      { _id: ballDoc._id },
      {
        $set: {
          commentary,
          commentaryStatus: 'ready',
          commentarySource: source,
        },
      }
    );

    if (this.hub) {
      await this.hub.publish(ballDoc.matchId, {
        type: 'commentary',
        matchId: ballDoc.matchId,
        seq: ballDoc.seq,
        commentary,
        source,
      });
    }
  }

  async _handleOverComplete(matchId, cycle, innings, over) {
    const scored = await scoreOverPredictions(matchId, cycle, innings, over);
    if (this.hub) {
      await this.hub.publish(matchId, {
        type: 'prediction_scored',
        matchId,
        ...scored,
      });
    }
  }

  async _handleInningsEnd(matchId, cycle, innings, battingTeam, oversLimit) {
    const innBalls = await Ball.find({ matchId, cycle, innings }).sort({ seq: 1 }).lean();
    const stats = computeInningsStats(innBalls, oversLimit);
    const summaryData = await generateInningsSummary(stats, battingTeam, innings, oversLimit);

    const record = {
      innings,
      cycle,
      battingTeam,
      scoreText: `${stats.runs}/${stats.wickets} (${stats.overs})`,
      ...summaryData,
      generatedAt: new Date(),
    };

    await Match.updateOne(
      { slug: matchId },
      { $push: { inningsSummaries: record } }
    );

    if (this.hub) {
      await this.hub.publish(matchId, {
        type: 'innings_summary',
        matchId,
        ...record,
      });
    }
  }
}
