import { config } from '../config.js';
import { getRunsBucket } from './scorecard.js';

const GEMINI_TIMEOUT_MS = 4500;

async function callGemini(prompt, { systemInstruction = '', temperature = 0.2, maxTokens = 220 } = {}) {
  if (!config.geminiApiKey) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.geminiModel
  )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };

  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  }
}

// ---------- M6(a): Ball Commentary ----------

export function buildTemplateCommentary(ball) {
  const { batter, bowler, runs, extraType, extras, isWicket, wicketType, overDisplay, scoreSnapshot } = ball;
  const scoreBit = scoreSnapshot ? ` (${scoreSnapshot.runs}/${scoreSnapshot.wickets})` : '';

  const pick = (arr) => arr[Math.abs((ball.seq || 1) * 7 + (ball.over || 1)) % arr.length];

  if (isWicket) {
    const how =
      wicketType === 'bowled'
        ? 'cleans him up with a searing delivery!'
        : wicketType === 'lbw'
        ? 'traps him plumb in front — umpire raises the finger!'
        : wicketType === 'caught'
        ? 'finds the edge and the catch is safely pouched!'
        : wicketType === 'stumped'
        ? 'beats him in flight and the keeper does the rest!'
        : 'direct hit catches the batter well short!';
    return `${overDisplay} WICKET! ${bowler} to ${batter} — ${how}${scoreBit}`;
  }
  if (extraType === 'wide') {
    return `${overDisplay} WIDE from ${bowler}, drifting down leg for ${extras} extra${scoreBit}.`;
  }
  if (extraType === 'noball') {
    return `${overDisplay} NO BALL! ${bowler} oversteps; ${runs > 0 ? `${batter} punches ${runs} off it` : 'extra run added'}${scoreBit}.`;
  }
  if (extraType === 'bye' || extraType === 'legbye') {
    return `${overDisplay} ${extraType === 'bye' ? 'Byes' : 'Leg bye'} — ${extras} sneaky run${extras > 1 ? 's' : ''} taken by ${batter}${scoreBit}.`;
  }
  if (runs === 6) {
    return pick([
      `${overDisplay} SIX! ${batter} launches ${bowler} high over deep mid-wicket into the stands${scoreBit}!`,
      `${overDisplay} MAXIMUM! Clean arc from ${batter} off ${bowler} — miles into the night sky${scoreBit}!`,
      `${overDisplay} HUGE SIX! ${batter} steps down and deposits ${bowler} straight down the ground${scoreBit}!`,
    ]);
  }
  if (runs === 4) {
    return pick([
      `${overDisplay} FOUR! ${batter} threads the gap off ${bowler} and races to the fence${scoreBit}.`,
      `${overDisplay} CRACKING FOUR! Short from ${bowler} and ${batter} puts it away with authority${scoreBit}.`,
      `${overDisplay} BOUNDARY! Crisp drive by ${batter} past cover off ${bowler}${scoreBit}.`,
    ]);
  }
  if (runs === 3) {
    return `${overDisplay} Three runs! ${batter} works ${bowler} into the deep and pushes hard for the third${scoreBit}.`;
  }
  if (runs === 2) {
    return `${overDisplay} Two runs taken as ${batter} tucks ${bowler} into the gap and sprints back${scoreBit}.`;
  }
  if (runs === 1) {
    return pick([
      `${overDisplay} Single — ${batter} nudges ${bowler} and rotates the strike${scoreBit}.`,
      `${overDisplay} One run off ${bowler}, smart strike rotation from ${batter}${scoreBit}.`,
    ]);
  }
  return pick([
    `${overDisplay} Dot ball — tight line from ${bowler}, ${batter} defends solidly${scoreBit}.`,
    `${overDisplay} No run. Good length by ${bowler}, ${batter} plays it back cleanly${scoreBit}.`,
    `${overDisplay} Swing and a miss! ${bowler} beats ${batter} outside off${scoreBit}.`,
  ]);
}

export async function generateBallCommentary(ball) {
  const fallback = buildTemplateCommentary(ball);
  if (!config.geminiApiKey) {
    return { commentary: fallback, source: 'template' };
  }

  const factPacket = {
    over: ball.overDisplay,
    batter: ball.batter,
    bowler: ball.bowler,
    runsOffBat: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    teamScore: `${ball.scoreSnapshot?.runs ?? 0}/${ball.scoreSnapshot?.wickets ?? 0}`,
    teamOvers: ball.scoreSnapshot?.overs ?? '0.0',
  };

  const text = await callGemini(
    `Write ONE energetic live cricket commentary sentence (max 22 words) describing ONLY this delivery:\n${JSON.stringify(
      factPacket
    )}\nDo NOT mention any player, stadium, shot speed, or number not in the JSON.`,
    {
      systemInstruction:
        'You are a concise cricket commentator. Use ONLY the facts provided in the JSON. Never invent statistics, speeds, or unprovided names.',
      temperature: 0.35,
      maxTokens: 70,
    }
  );

  if (!text) {
    return { commentary: fallback, source: 'template' };
  }
  const clean = text.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
  if (!clean || clean.length > 220) {
    return { commentary: fallback, source: 'template' };
  }
  return { commentary: clean, source: 'gemini' };
}

// ---------- M5: Chat AI Moderation ----------

const ABUSE_PATTERNS = [
  /\b(fuck|fucking|fucker|shit|bitch|asshole|bastard|dick|cunt|whore|slut|retard|nigger|faggot|kys|kill\s+yourself|die\s+bitch|motherfucker|mc|bc|chutiya|madarchod|behenchod|bhosdike|randi|harami|gaandu)\b/i,
  /(kill\s+you|hate\s+you|go\s+die|bomb\s+the|murder\s+you|i\s+will\s+hurt)/i,
];

export async function moderateChatMessage(text) {
  const normalized = String(text || '').trim();
  // Always run fast deterministic filter first (zero latency, catches explicit slurs even if Gemini is down)
  for (const regex of ABUSE_PATTERNS) {
    if (regex.test(normalized)) {
      return {
        allowed: false,
        reason: 'Message blocked for abusive or offensive language.',
        source: 'local',
      };
    }
  }

  // Excessive repetitive spam check
  if (/(.)\1{14,}/.test(normalized)) {
    return {
      allowed: false,
      reason: 'Message blocked as spam.',
      source: 'local',
    };
  }

  if (!config.geminiApiKey) {
    return { allowed: true, reason: null, source: 'local' };
  }

  const verdict = await callGemini(
    `Classify this live cricket fan chat message. Reply with ONLY valid JSON: {"allowed": true|false, "reason": "short reason or null"}.\nBlock ONLY hate speech, severe profanity, harassment, threats, slurs, or blatant spam. Allow normal sports banter like "what a terrible shot!", "bowler got smashed!", "India will crush them!".\nMessage: ${JSON.stringify(
      normalized
    )}`,
    {
      systemInstruction:
        'You are a strict JSON content moderator for a live cricket fan chat. Output JSON only.',
      temperature: 0,
      maxTokens: 60,
    }
  );

  if (verdict) {
    try {
      const jsonMatch = verdict.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (typeof parsed.allowed === 'boolean') {
          return {
            allowed: parsed.allowed,
            reason: parsed.allowed ? null : parsed.reason || 'Message flagged by AI moderation.',
            source: 'gemini',
          };
        }
      }
    } catch {
      // fall through to allow if Gemini returned malformed text
    }
  }

  return { allowed: true, reason: null, source: 'local' };
}

// ---------- M6(b): Grounded "Ask the match" ----------

function buildGroundedContext(matchView) {
  const inn1 = matchView.innings[1];
  const inn2 = matchView.innings[2];
  return {
    match: matchView.title,
    venue: matchView.venue,
    status: matchView.status,
    oversLimit: matchView.oversLimit,
    currentInnings: matchView.currentInnings,
    toss: matchView.toss,
    result: matchView.result?.text || null,
    innings1: {
      team: inn1.battingTeam,
      score: `${inn1.runs}/${inn1.wickets}`,
      overs: inn1.overs,
      runRate: inn1.runRate,
      extras: inn1.extras,
      fours: inn1.fours,
      sixes: inn1.sixes,
      topScorer: inn1.topScorer
        ? { name: inn1.topScorer.name, runs: inn1.topScorer.runs, balls: inn1.topScorer.balls, strikeRate: inn1.topScorer.strikeRate }
        : null,
      topWicketTaker: inn1.topWicketTaker
        ? { name: inn1.topWicketTaker.name, wickets: inn1.topWicketTaker.wickets, runsConceded: inn1.topWicketTaker.runsConceded, overs: inn1.topWicketTaker.overs }
        : null,
      highestOver: inn1.highestOver
        ? { over: inn1.highestOver.over, runs: inn1.highestOver.runs, bowler: inn1.highestOver.bowler }
        : null,
      batters: inn1.batters.map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, dismissal: b.dismissal })),
      bowlers: inn1.bowlers.map((bw) => ({ name: bw.name, overs: bw.overs, runs: bw.runsConceded, wickets: bw.wickets, economy: bw.economy })),
      fallOfWickets: inn1.fallOfWickets,
      oversBreakdown: inn1.oversSummary.map((o) => ({ over: o.over, runs: o.runs, wickets: o.wickets, bucket: o.bucket, bowler: o.bowler })),
    },
    innings2:
      inn2.totalBallsBowled > 0
        ? {
            team: inn2.battingTeam,
            score: `${inn2.runs}/${inn2.wickets}`,
            overs: inn2.overs,
            runRate: inn2.runRate,
            target: inn2.target,
            requiredRuns: inn2.requiredRuns,
            requiredRunRate: inn2.requiredRunRate,
            extras: inn2.extras,
            fours: inn2.fours,
            sixes: inn2.sixes,
            topScorer: inn2.topScorer
              ? { name: inn2.topScorer.name, runs: inn2.topScorer.runs, balls: inn2.topScorer.balls, strikeRate: inn2.topScorer.strikeRate }
              : null,
            topWicketTaker: inn2.topWicketTaker
              ? { name: inn2.topWicketTaker.name, wickets: inn2.topWicketTaker.wickets, runsConceded: inn2.topWicketTaker.runsConceded, overs: inn2.topWicketTaker.overs }
              : null,
            highestOver: inn2.highestOver
              ? { over: inn2.highestOver.over, runs: inn2.highestOver.runs, bowler: inn2.highestOver.bowler }
              : null,
            batters: inn2.batters.map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, dismissal: b.dismissal })),
            bowlers: inn2.bowlers.map((bw) => ({ name: bw.name, overs: bw.overs, runs: bw.runsConceded, wickets: bw.wickets, economy: bw.economy })),
            fallOfWickets: inn2.fallOfWickets,
            oversBreakdown: inn2.oversSummary.map((o) => ({ over: o.over, runs: o.runs, wickets: o.wickets, bucket: o.bucket, bowler: o.bowler })),
          }
        : null,
  };
}

function answerDeterministically(question, matchView) {
  const q = question.toLowerCase();
  const active = matchView.innings[matchView.currentInnings];
  const inn1 = matchView.innings[1];
  const inn2 = matchView.innings[2];
  const allBatters = [...inn1.batters, ...inn2.batters];
  const allBowlers = [...inn1.bowlers, ...inn2.bowlers];
  const allOvers = [
    ...inn1.oversSummary.map((o) => ({ ...o, innings: 1 })),
    ...inn2.oversSummary.map((o) => ({ ...o, innings: 2 })),
  ];

  // Refuse clearly out-of-scope / unanswerable / predictive questions
  const outOfScope =
    /\b(weather|temperature|rain|tomorrow|next match|world cup|2011|1983|2023|ipl|career|lifetime|history|who will win|predict|stock|president|capital of|recipe|salary|net worth|age|wife|girlfriend|injury)\b/i;
  if (outOfScope.test(q)) {
    return {
      answer:
        "I can only answer questions using this match's stored live data, and that information isn't available here.",
      grounded: false,
      sources: [],
    };
  }

  // If no innings score / balls yet
  if (inn1.totalBallsBowled === 0 && inn2.totalBallsBowled === 0 && inn1.runs === 0 && inn2.runs === 0) {
    if (matchView.status === 'upcoming' && matchView.startsAt) {
      return {
        answer: `${matchView.title} is scheduled to start at ${new Date(matchView.startsAt).toUTCString()} at ${matchView.venue}.`,
        grounded: true,
        sources: ['match'],
      };
    }
    return {
      answer: `No deliveries have been bowled in ${matchView.title} yet, so there are no live match stats to report.`,
      grounded: true,
      sources: ['match'],
    };
  }

  // Specific player lookup (check if user asks about a player in this match)
  const mentionedBatter = allBatters.find((b) =>
    q.includes(b.name.split(' ').pop().toLowerCase()) && b.name.split(' ').pop().length > 2
  );

  if (/\b(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*run|best\s*batter|who\s*scored\s*most)\b/i.test(q)) {
    const top = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    if (top) {
      return {
        answer: `The top scorer so far is ${top.name} with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`,
        grounded: true,
        sources: ['battingStats'],
      };
    }
  }

  if (/\b(top\s*wicket|most\s*wickets|leading\s*wicket|best\s*bowler|purple|who\s*took\s*most)\b/i.test(q)) {
    const topB = [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
    if (topB && topB.wickets > 0) {
      return {
        answer: `The leading wicket-taker is ${topB.name} with ${topB.wickets} wicket${topB.wickets > 1 ? 's' : ''} for ${topB.runsConceded} runs in ${topB.overs} overs (Econ ${topB.economy}).`,
        grounded: true,
        sources: ['bowlingStats'],
      };
    }
    return {
      answer: 'No bowler has taken a wicket yet in this match.',
      grounded: true,
      sources: ['bowlingStats'],
    };
  }

  if (/\b(highest\s*over|biggest\s*over|most\s*expensive\s*over|max\s*runs\s*in\s*an\s*over)\b/i.test(q)) {
    const best = [...allOvers].sort((a, b) => b.runs - a.runs)[0];
    if (best) {
      return {
        answer: `The highest-scoring over is Innings ${best.innings}, Over ${best.over} bowled by ${best.bowler}, going for ${best.runs} runs (${best.wickets} wicket${best.wickets === 1 ? '' : 's'}).`,
        grounded: true,
        sources: ['oversSummary'],
      };
    }
  }

  if (/\b(six|sixes|6s|four|fours|4s|boundar)\b/i.test(q)) {
    const totalFours = inn1.fours + inn2.fours;
    const totalSixes = inn1.sixes + inn2.sixes;
    return {
      answer: `So far in this match, batters have hit ${totalFours} fours and ${totalSixes} sixes (Innings 1: ${inn1.fours}×4, ${inn1.sixes}×6${
        inn2.totalBallsBowled > 0 ? `; Innings 2: ${inn2.fours}×4, ${inn2.sixes}×6` : ''
      }).`,
      grounded: true,
      sources: ['ballFeed'],
    };
  }

  if (/\b(target|need|required|chase|rrr)\b/i.test(q)) {
    if (matchView.currentInnings === 2 && inn2.target != null) {
      return {
        answer: `${inn2.battingTeam} need ${inn2.requiredRuns} runs from ${inn2.ballsRemaining} balls to reach the target of ${inn2.target}${
          inn2.requiredRunRate != null ? ` (required run rate: ${inn2.requiredRunRate})` : ''
        }.`,
        grounded: true,
        sources: ['scoreboard'],
      };
    }
    return {
      answer: `The match is still in the 1st innings (${inn1.battingTeam}: ${inn1.runs}/${inn1.wickets} in ${inn1.overs} overs), so no target has been set yet.`,
      grounded: true,
      sources: ['scoreboard'],
    };
  }

  if (/\b(run\s*rate|crr|economy)\b/i.test(q)) {
    return {
      answer: `The current run rate is ${active.runRate} (${active.battingTeam}: ${active.runs}/${active.wickets} in ${active.overs} overs).`,
      grounded: true,
      sources: ['scoreboard'],
    };
  }

  if (/\b(partnership|stand)\b/i.test(q)) {
    return {
      answer: `The current partnership is ${active.partnership.runs} runs off ${active.partnership.balls} legal balls.`,
      grounded: true,
      sources: ['scoreboard'],
    };
  }

  if (/\b(extra|wide|no\s*ball|bye)\b/i.test(q)) {
    return {
      answer: `Extras in the current innings total ${active.extras} (${active.extrasBreakdown.wides} wides, ${active.extrasBreakdown.noBalls} no-balls, ${active.extrasBreakdown.byes} byes, ${active.extrasBreakdown.legByes} leg-byes).`,
      grounded: true,
      sources: ['scoreboard'],
    };
  }

  if (/\b(score|status|winning|overs|last\s*ball|recent|summary|how\s*is)\b/i.test(q)) {
    const scoreLine = `${active.battingTeam} are ${active.runs}/${active.wickets} in ${active.overs} overs (RR ${active.runRate})`;
    const targetBit =
      matchView.currentInnings === 2 && inn2.target != null
        ? `, chasing ${inn2.target} (need ${inn2.requiredRuns} off ${inn2.ballsRemaining} balls)`
        : '';
    const lastBit = active.lastBall
      ? `. Last ball (${active.lastBall.overDisplay}): ${active.lastBall.badge} — ${active.lastBall.bowler} to ${active.lastBall.batter}.`
      : '.';
    return {
      answer: `${scoreLine}${targetBit}${lastBit}`,
      grounded: true,
      sources: ['scoreboard', 'ballFeed'],
    };
  }

  if (/\b(fall\s*of\s*wicket|wicket|who\s*got\s*out|dismissed)\b/i.test(q)) {
    if (active.fallOfWickets.length === 0) {
      return {
        answer: `No wickets have fallen yet in the current innings (${active.battingTeam}: ${active.runs}/${active.wickets}).`,
        grounded: true,
        sources: ['fallOfWickets'],
      };
    }
    const fowText = active.fallOfWickets
      .map((f) => `${f.wicketNumber}-${f.runs} (${f.player}, ${f.overDisplay})`)
      .join(', ');
    return {
      answer: `Fall of wickets in the current innings: ${fowText}.`,
      grounded: true,
      sources: ['fallOfWickets'],
    };
  }

  if (/\b(toss|venue|stadium|where)\b/i.test(q)) {
    return {
      answer: `${matchView.title} is being played at ${matchView.venue}. ${
        matchView.toss?.winner ? `${matchView.toss.winner} won the toss and elected to ${matchView.toss.decision}.` : ''
      }`.trim(),
      grounded: true,
      sources: ['match'],
    };
  }

  if (mentionedBatter) {
    return {
      answer: `${mentionedBatter.name} has scored ${mentionedBatter.runs} runs off ${mentionedBatter.balls} balls (${mentionedBatter.fours} fours, ${mentionedBatter.sixes} sixes, SR ${mentionedBatter.strikeRate}, ${mentionedBatter.dismissal}).`,
      grounded: true,
      sources: ['battingStats'],
    };
  }

  const overMatch = q.match(/over\s*(\d+)/);
  if (overMatch) {
    const overNum = Number(overMatch[1]);
    const rec = active.oversSummary.find((o) => o.over === overNum);
    if (rec) {
      return {
        answer: `Innings ${matchView.currentInnings}, Over ${rec.over} (bowled by ${rec.bowler}): ${rec.runs} runs, ${rec.wickets} wicket${rec.wickets === 1 ? '' : 's'}, bucket ${rec.bucket}.`,
        grounded: true,
        sources: ['oversSummary'],
      };
    }
    return {
      answer: `Over ${overNum} has not been bowled yet in the current innings.`,
      grounded: true,
      sources: ['oversSummary'],
    };
  }

  return {
    answer:
      "I can't answer that from the stored match data. Try asking about the score, top scorer, top wicket-taker, target, run rate, extras, fall of wickets, boundaries, or a specific over.",
    grounded: false,
    sources: [],
  };
}

export async function askTheMatch(question, matchView) {
  const cleanQ = String(question || '').trim();
  if (!cleanQ) {
    return {
      answer: 'Please ask a question about the match.',
      grounded: false,
      sources: [],
      provider: 'deterministic',
    };
  }

  const context = buildGroundedContext(matchView);

  if (config.geminiApiKey) {
    const answer = await callGemini(
      `MATCH DATA (single source of truth):\n${JSON.stringify(context)}\n\nFAN QUESTION: ${JSON.stringify(cleanQ)}`,
      {
        systemInstruction:
          'You are Krikbuzz Match AI. Answer ONLY from the provided MATCH DATA JSON. Never invent, estimate, or recall outside statistics, weather, future winners, or historical trivia. If the answer is not directly present in MATCH DATA, reply clearly: "I cannot answer that from the stored match data." Keep answers concise (1–2 sentences) and exact with every number.',
        temperature: 0.1,
        maxTokens: 160,
      }
    );

    if (answer) {
      const cleaned = answer.replace(/\s+/g, ' ').trim();
      const refused = /cannot answer|don't have|not available|no data|not present/i.test(cleaned);
      return {
        answer: cleaned,
        grounded: !refused,
        sources: refused ? [] : ['gemini+matchData'],
        provider: 'gemini',
      };
    }
  }

  const det = answerDeterministically(cleanQ, matchView);
  return {
    ...det,
    provider: 'deterministic',
  };
}

// ---------- G2: Innings Summary with 3 AI Highlights ----------

export async function generateInningsSummary(inningsStats, battingTeam, inningsNumber, oversLimit) {
  const scoreText = `${inningsStats.runs}/${inningsStats.wickets} (${inningsStats.overs})`;

  const fallbackHighlights = [];
  if (inningsStats.topScorer) {
    fallbackHighlights.push(
      `${inningsStats.topScorer.name} led the batting with ${inningsStats.topScorer.runs} off ${inningsStats.topScorer.balls} balls (SR ${inningsStats.topScorer.strikeRate}).`
    );
  }
  if (inningsStats.topWicketTaker && inningsStats.topWicketTaker.wickets > 0) {
    fallbackHighlights.push(
      `${inningsStats.topWicketTaker.name} starred with the ball taking ${inningsStats.topWicketTaker.wickets}/${inningsStats.topWicketTaker.runsConceded} in ${inningsStats.topWicketTaker.overs} overs.`
    );
  } else {
    fallbackHighlights.push(
      `The batting side kept wickets intact, finishing with ${inningsStats.fours} fours and ${inningsStats.sixes} sixes.`
    );
  }
  if (inningsStats.highestOver) {
    fallbackHighlights.push(
      `Over ${inningsStats.highestOver.over} (bucket ${getRunsBucket(
        inningsStats.highestOver.runs
      )}) was the biggest over, yielding ${inningsStats.highestOver.runs} runs.`
    );
  } else {
    fallbackHighlights.push(
      `Innings run rate finished at ${inningsStats.runRate} across ${oversLimit} overs.`
    );
  }

  const fallback = {
    title: `Innings ${inningsNumber} Wrap: ${battingTeam} post ${scoreText}`,
    summary: `${battingTeam} finished on ${scoreText} at a run rate of ${inningsStats.runRate}, hitting ${inningsStats.fours} fours and ${inningsStats.sixes} sixes.`,
    highlights: fallbackHighlights.slice(0, 3),
    source: 'template',
  };

  if (!config.geminiApiKey) return fallback;

  const facts = {
    innings: inningsNumber,
    battingTeam,
    score: scoreText,
    runRate: inningsStats.runRate,
    fours: inningsStats.fours,
    sixes: inningsStats.sixes,
    extras: inningsStats.extras,
    topScorer: inningsStats.topScorer,
    topWicketTaker: inningsStats.topWicketTaker,
    highestOver: inningsStats.highestOver,
  };

  const raw = await callGemini(
    `Summarize this completed cricket innings strictly from the JSON data. Reply ONLY with valid JSON: {"title": string, "summary": string, "highlights": [string, string, string]}.\nData: ${JSON.stringify(
      facts
    )}`,
    {
      systemInstruction:
        'You are a cricket analyst. Use ONLY numbers and names in the provided JSON. Return exactly 3 concise highlights.',
      temperature: 0.25,
      maxTokens: 250,
    }
  );

  if (raw) {
    try {
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]);
        if (
          parsed.title &&
          parsed.summary &&
          Array.isArray(parsed.highlights) &&
          parsed.highlights.length === 3
        ) {
          return {
            title: String(parsed.title),
            summary: String(parsed.summary),
            highlights: parsed.highlights.map(String),
            source: 'gemini',
          };
        }
      }
    } catch {
      // fall back
    }
  }

  return fallback;
}
