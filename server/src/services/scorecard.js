export function formatOvers(legalBalls) {
  const safe = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function getRunsBucket(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePredictionBucket(predicted, actualBucket) {
  const buckets = ['0-5', '6-10', '11+'];
  const pIdx = buckets.indexOf(predicted);
  const aIdx = buckets.indexOf(actualBucket);
  if (pIdx === -1 || aIdx === -1) return 0;
  const diff = Math.abs(pIdx - aIdx);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export function formatBallBadge(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.totalRuns > 1 ? `${ball.totalRuns}WD` : 'WD';
  if (ball.extraType === 'noball') return ball.runs > 0 ? `${ball.totalRuns}NB` : 'NB';
  if (ball.extraType === 'bye') return `${ball.extras}B`;
  if (ball.extraType === 'legbye') return `${ball.extras}LB`;
  if (ball.runs === 0) return '•';
  return String(ball.runs);
}

export function computeInningsStats(balls, oversLimit = 6, target = null) {
  const ordered = [...balls].sort((a, b) => a.seq - b.seq);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extrasTotal = 0;
  let fours = 0;
  let sixes = 0;
  const extrasBreakdown = { wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const battersMap = new Map();
  const bowlersMap = new Map();
  const oversMap = new Map();
  const fallOfWickets = [];

  let partnershipRuns = 0;
  let partnershipBalls = 0;

  const ensureBatter = (name) => {
    if (!battersMap.has(name)) {
      battersMap.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
        dismissal: 'not out',
      });
    }
    return battersMap.get(name);
  };

  const ensureBowler = (name) => {
    if (!bowlersMap.has(name)) {
      bowlersMap.set(name, {
        name,
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        economy: 0,
        dots: 0,
        wides: 0,
        noBalls: 0,
      });
    }
    return bowlersMap.get(name);
  };

  for (const ball of ordered) {
    const batter = ensureBatter(ball.batter);
    if (ball.nonStriker) ensureBatter(ball.nonStriker);
    const bowler = ensureBowler(ball.bowler);

    runs += ball.totalRuns;
    extrasTotal += ball.extras || 0;
    partnershipRuns += ball.totalRuns;

    if (ball.extraType === 'wide') {
      extrasBreakdown.wides += ball.extras || 0;
      bowler.wides += 1;
      bowler.runsConceded += ball.totalRuns;
    } else if (ball.extraType === 'noball') {
      extrasBreakdown.noBalls += ball.extras || 0;
      bowler.noBalls += 1;
      bowler.runsConceded += ball.totalRuns;
      batter.runs += ball.runs;
    } else if (ball.extraType === 'bye') {
      extrasBreakdown.byes += ball.extras || 0;
      batter.balls += 1;
      partnershipBalls += 1;
    } else if (ball.extraType === 'legbye') {
      extrasBreakdown.legByes += ball.extras || 0;
      batter.balls += 1;
      partnershipBalls += 1;
    } else {
      batter.runs += ball.runs;
      batter.balls += 1;
      bowler.runsConceded += ball.runs;
      partnershipBalls += 1;
      if (ball.runs === 0 && !ball.isWicket) bowler.dots += 1;
    }

    if (ball.runs === 4 && !ball.extraType) {
      batter.fours += 1;
      fours += 1;
    }
    if (ball.runs === 6 && !ball.extraType) {
      batter.sixes += 1;
      sixes += 1;
    }

    if (ball.isLegal) {
      legalBalls += 1;
      bowler.legalBalls += 1;
    }

    if (!oversMap.has(ball.over)) {
      oversMap.set(ball.over, {
        over: ball.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        bowler: ball.bowler,
        balls: [],
      });
    }
    const overRec = oversMap.get(ball.over);
    overRec.runs += ball.totalRuns;
    if (ball.isLegal) overRec.legalBalls += 1;
    overRec.balls.push({
      seq: ball.seq,
      badge: formatBallBadge(ball),
      runs: ball.runs,
      totalRuns: ball.totalRuns,
      isWicket: ball.isWicket,
      extraType: ball.extraType,
      overDisplay: ball.overDisplay,
    });

    if (ball.isWicket) {
      wickets += 1;
      overRec.wickets += 1;
      const outName = ball.dismissedPlayer || ball.batter;
      const outBatter = ensureBatter(outName);
      outBatter.out = true;
      const wt = ball.wicketType || 'out';
      outBatter.dismissal =
        wt === 'bowled'
          ? `b ${ball.bowler}`
          : wt === 'lbw'
          ? `lbw b ${ball.bowler}`
          : wt === 'caught'
          ? `c & b ${ball.bowler}`
          : wt === 'stumped'
          ? `st b ${ball.bowler}`
          : 'run out';

      if (wt !== 'run_out') {
        bowler.wickets += 1;
      }

      fallOfWickets.push({
        wicketNumber: wickets,
        player: outName,
        runs,
        overDisplay: ball.overDisplay,
        bowler: ball.bowler,
        wicketType: wt,
      });

      partnershipRuns = 0;
      partnershipBalls = 0;
    }
  }

  const batters = [...battersMap.values()].map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0,
  }));

  const oversSummary = [...oversMap.values()]
    .sort((a, b) => a.over - b.over)
    .map((o) => {
      const completed = o.legalBalls >= 6;
      return {
        ...o,
        completed,
        bucket: getRunsBucket(o.runs),
      };
    });

  // Compute maidens per bowler
  for (const o of oversSummary) {
    if (o.completed && o.runs === 0 && bowlersMap.has(o.bowler)) {
      bowlersMap.get(o.bowler).maidens += 1;
    }
  }

  const bowlers = [...bowlersMap.values()].map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
  }));

  const maxLegalBalls = oversLimit * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - legalBalls);
  const runRate = calculateRunRate(runs, legalBalls);
  const requiredRuns = target != null ? Math.max(0, target - runs) : null;
  const requiredRunRate =
    target != null && requiredRuns > 0 && ballsRemaining > 0
      ? Number(((requiredRuns * 6) / ballsRemaining).toFixed(2))
      : target != null && requiredRuns === 0
      ? 0
      : null;

  const lastBall = ordered[ordered.length - 1] || null;
  const activeOverNumber = Math.floor(legalBalls / 6) + 1;
  const activeOverBalls = oversMap.get(activeOverNumber)?.balls || [];

  const topScorer = [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const topWicketTaker =
    [...bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0] || null;
  const highestOver =
    [...oversSummary].sort((a, b) => b.runs - a.runs || a.over - b.over)[0] || null;

  return {
    battingTeam: lastBall?.battingTeam || null,
    bowlingTeam: lastBall?.bowlingTeam || null,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate,
    extras: extrasTotal,
    extrasBreakdown,
    fours,
    sixes,
    target,
    requiredRuns,
    requiredRunRate,
    ballsRemaining,
    currentOver: Math.min(oversLimit, activeOverNumber),
    completedOvers: Math.floor(legalBalls / 6),
    thisOver: activeOverBalls,
    partnership: {
      runs: partnershipRuns,
      balls: partnershipBalls,
    },
    batters,
    bowlers,
    oversSummary,
    fallOfWickets,
    topScorer,
    topWicketTaker,
    highestOver,
    totalBallsBowled: ordered.length,
    lastBall: lastBall
      ? {
          seq: lastBall.seq,
          overDisplay: lastBall.overDisplay,
          badge: formatBallBadge(lastBall),
          batter: lastBall.batter,
          nonStriker: lastBall.nonStriker,
          bowler: lastBall.bowler,
          commentary: lastBall.commentary,
        }
      : null,
    recentBalls: ordered.slice(-12).map((b) => ({
      seq: b.seq,
      overDisplay: b.overDisplay,
      badge: formatBallBadge(b),
      runs: b.totalRuns,
      isWicket: b.isWicket,
      batter: b.batter,
      bowler: b.bowler,
    })),
  };
}

function buildExternalInningsStats(extScore, oversLimit, target, teams) {
  if (!extScore) return null;
  const num = Number(extScore.o) || 0;
  const wholeOvers = Math.floor(num);
  const ballsPart = Math.min(5, Math.max(0, Math.round((num - wholeOvers) * 10)));
  const legalBalls = wholeOvers * 6 + ballsPart;
  const runs = Number(extScore.r) || 0;
  const wickets = Number(extScore.w) || 0;
  const overs = formatOvers(legalBalls);
  const runRate = calculateRunRate(runs, legalBalls);
  const maxLegalBalls = oversLimit * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - legalBalls);
  const requiredRuns = target != null ? Math.max(0, target - runs) : null;
  const requiredRunRate =
    target != null && requiredRuns > 0 && ballsRemaining > 0
      ? Number(((requiredRuns * 6) / ballsRemaining).toFixed(2))
      : target != null && requiredRuns === 0
      ? 0
      : null;

  const inningLower = (extScore.inning || '').toLowerCase();
  let battingTeam = teams[0]?.name || 'Team A';
  if (inningLower.includes(',')) {
    const first = inningLower.split(',')[0].trim();
    const match = teams.find((t) => t.name.toLowerCase() === first);
    if (match) battingTeam = match.name;
  } else {
    const match = teams.find((t) => inningLower.includes(t.name.toLowerCase()));
    if (match) battingTeam = match.name;
  }
  const battingObj = teams.find((t) => t.name === battingTeam) || teams[0];
  const bowlingObj = teams.find((t) => t.name !== battingTeam) || teams[1] || teams[0];

  return {
    battingTeam: battingObj?.name || battingTeam,
    battingShort: battingObj?.shortName || '',
    bowlingTeam: bowlingObj?.name || '',
    runs,
    wickets,
    legalBalls,
    overs,
    runRate,
    extras: 0,
    extrasBreakdown: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    fours: 0,
    sixes: 0,
    target,
    requiredRuns,
    requiredRunRate,
    ballsRemaining,
    currentOver: Math.min(oversLimit, wholeOvers + (ballsPart > 0 ? 1 : 0)),
    completedOvers: wholeOvers,
    thisOver: [],
    partnership: { runs: 0, balls: 0 },
    batters: [],
    bowlers: [],
    oversSummary: [],
    fallOfWickets: [],
    topScorer: null,
    topWicketTaker: null,
    highestOver: null,
    totalBallsBowled: legalBalls,
    lastBall: null,
    recentBalls: [],
  };
}

export function computeMatchView(matchDoc, cycleBalls = []) {
  const teams = matchDoc.teams || [];
  const isExternal = matchDoc.source === 'cricapi';
  const extScores = Array.isArray(matchDoc.externalScores) ? matchDoc.externalScores : [];

  const inn1Balls = cycleBalls.filter((b) => b.innings === 1);
  const inn2Balls = cycleBalls.filter((b) => b.innings === 2);

  let inn1 = computeInningsStats(inn1Balls, matchDoc.oversLimit, null);
  let target =
    inn1Balls.length > 0 && (matchDoc.currentInnings === 2 || matchDoc.status === 'completed')
      ? inn1.runs + 1
      : null;
  let inn2 = computeInningsStats(inn2Balls, matchDoc.oversLimit, target);

  // Use external real-world score snapshots when available
  if (isExternal && extScores.length > 0) {
    const ext1 = buildExternalInningsStats(extScores[0], matchDoc.oversLimit, null, teams);
    if (ext1) inn1 = ext1;
    if (extScores[1]) {
      target = extScores[0].r + 1;
      const ext2 = buildExternalInningsStats(extScores[1], matchDoc.oversLimit, target, teams);
      if (ext2) inn2 = ext2;
    }
  }

  const activeInnings = matchDoc.currentInnings === 2 ? inn2 : inn1;
  const sim = matchDoc.simulationState || {};

  const battingTeamObj =
    teams.find((t) => t.name === activeInnings.battingTeam) ||
    (matchDoc.currentInnings === 2 ? teams[1] || teams[0] : teams[0]);
  const bowlingTeamObj =
    teams.find((t) => t.name !== battingTeamObj?.name) ||
    (matchDoc.currentInnings === 2 ? teams[0] : teams[1] || teams[0]);

  const completedOvers = Math.floor(activeInnings.legalBalls / 6);
  // Next over open for predictions is the first over that hasn't had any ball bowled yet
  const activeBalls = matchDoc.currentInnings === 2 ? inn2Balls : inn1Balls;
  const startedOvers = new Set(activeBalls.map((b) => b.over));
  let nextPredictableOver = completedOvers + 1;
  while (startedOvers.has(nextPredictableOver)) {
    nextPredictableOver += 1;
  }
  const predictionsOpen =
    !isExternal && matchDoc.status === 'live' && nextPredictableOver <= matchDoc.oversLimit;

  const latestSummaries = (matchDoc.inningsSummaries || []).filter(
    (s) => s.cycle === matchDoc.currentCycle
  );

  return {
    id: matchDoc.slug,
    slug: matchDoc.slug,
    title: matchDoc.title,
    shortTitle: matchDoc.shortTitle,
    series: matchDoc.series,
    venue: matchDoc.venue,
    status: matchDoc.status,
    oversLimit: matchDoc.oversLimit,
    isDemo: matchDoc.isDemo,
    autoSimulate: matchDoc.autoSimulate,
    source: matchDoc.source || 'local',
    matchType: matchDoc.matchType || 't20',
    externalStatus: matchDoc.externalStatus || '',
    lastSyncedAt: matchDoc.lastSyncedAt || null,
    teams,
    toss: matchDoc.toss,
    currentCycle: matchDoc.currentCycle,
    currentInnings: matchDoc.currentInnings,
    lastSeq: matchDoc.lastSeq,
    inningsBreakUntil: matchDoc.inningsBreakUntil,
    result: matchDoc.result?.text ? matchDoc.result : null,
    startsAt: matchDoc.startsAt,
    battingTeam: battingTeamObj?.name || activeInnings.battingTeam || '',
    bowlingTeam: bowlingTeamObj?.name || activeInnings.bowlingTeam || '',
    battingShort: battingTeamObj?.shortName || '',
    bowlingShort: bowlingTeamObj?.shortName || '',
    score: {
      innings: matchDoc.currentInnings,
      battingTeam: battingTeamObj?.shortName || battingTeamObj?.name || '',
      bowlingTeam: bowlingTeamObj?.shortName || bowlingTeamObj?.name || '',
      runs: activeInnings.runs,
      wickets: activeInnings.wickets,
      legalBalls: activeInnings.legalBalls,
      overs: activeInnings.overs,
      runRate: activeInnings.runRate,
      target: activeInnings.target,
      requiredRuns: activeInnings.requiredRuns,
      requiredRunRate: activeInnings.requiredRunRate,
      ballsRemaining: activeInnings.ballsRemaining,
      thisOver: activeInnings.thisOver,
      partnership: activeInnings.partnership,
      striker: sim.striker || activeInnings.lastBall?.batter || battingTeamObj?.players?.[0] || '',
      nonStriker: sim.nonStriker || activeInnings.lastBall?.nonStriker || battingTeamObj?.players?.[1] || '',
      bowler: sim.bowler || activeInnings.lastBall?.bowler || bowlingTeamObj?.bowlers?.[0] || '',
      lastBall: activeInnings.lastBall,
      recentBalls: activeInnings.recentBalls,
    },
    innings: {
      1: {
        ...inn1,
        battingTeam: inn1.battingTeam || teams[0]?.name || 'Team A',
        battingShort: inn1.battingShort || teams[0]?.shortName || 'TMA',
        bowlingTeam: inn1.bowlingTeam || teams[1]?.name || 'Team B',
      },
      2: {
        ...inn2,
        battingTeam: inn2.battingTeam || teams[1]?.name || 'Team B',
        battingShort: inn2.battingShort || teams[1]?.shortName || 'TMB',
        bowlingTeam: inn2.bowlingTeam || teams[0]?.name || 'Team A',
      },
    },
    predictionWindow: {
      innings: matchDoc.currentInnings,
      nextOver: predictionsOpen ? nextPredictableOver : null,
      open: predictionsOpen,
      lockedOvers: [...startedOvers].sort((a, b) => a - b),
    },
    inningsSummaries: latestSummaries,
  };
}
