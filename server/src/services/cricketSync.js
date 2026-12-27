import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { config } from '../config.js';
import { formatBallEvent } from '../ws/hub.js';
import { calculateRunRate, formatOvers } from './scorecard.js';

const CRICAPI_BASE = 'https://api.cricapi.com/v1';

const TEAM_COLORS = [
  { color: '#0284c7', accent: '#38bdf8' },
  { color: '#007a5e', accent: '#34d399' },
  { color: '#b45309', accent: '#f59e0b' },
  { color: '#be123c', accent: '#fb7185' },
  { color: '#4338ca', accent: '#818cf8' },
];

export function oversFloatToLegalBalls(o) {
  const num = Number(o) || 0;
  const wholeOvers = Math.floor(num);
  const ballsPart = Math.round((num - wholeOvers) * 10);
  return wholeOvers * 6 + Math.min(5, Math.max(0, ballsPart));
}

function deriveShortName(name = '') {
  const clean = name.replace(/women/i, 'W').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  return clean.slice(0, 4).toUpperCase() || 'TM';
}

function inferOversLimit(matchType = '') {
  const t = String(matchType).toLowerCase();
  if (t === 't20' || t === 't20i') return 20;
  if (t === 'odi' || t === 'list a') return 50;
  if (t === 't10') return 10;
  if (t === 'test') return 90;
  return 20;
}

function parseSeriesName(fullName = '') {
  const parts = fullName.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 3) return parts.slice(2).join(', ');
  if (parts.length === 2) return parts[1];
  return 'International / Domestic Cricket';
}

function buildShortTitle(teams, teamInfo = []) {
  const s0 =
    teamInfo.find((t) => t.name?.toLowerCase() === teams[0]?.toLowerCase())?.shortname ||
    deriveShortName(teams[0]);
  const s1 =
    teamInfo.find((t) => t.name?.toLowerCase() === teams[1]?.toLowerCase())?.shortname ||
    deriveShortName(teams[1]);
  return `${s0} vs ${s1}`;
}

function buildTeamObjects(teams = [], teamInfo = []) {
  return teams.slice(0, 2).map((teamName, idx) => {
    const info =
      teamInfo.find((t) => t.name?.toLowerCase() === teamName.toLowerCase()) || {};
    const palette = TEAM_COLORS[(teamName.length + idx) % TEAM_COLORS.length];
    const logoUrl =
      info.img && !info.img.includes('icon512.png') ? info.img : '';
    return {
      name: teamName,
      shortName: info.shortname || deriveShortName(teamName),
      color: palette.color,
      accent: palette.accent,
      flag: '',
      logoUrl,
      players: [],
      bowlers: [],
    };
  });
}

function mapStatus(m) {
  if (m.matchEnded) return 'completed';
  if (m.matchStarted) {
    if (/innings\s*break/i.test(m.status || '')) return 'innings_break';
    return 'live';
  }
  return 'upcoming';
}

function resolveScoreTeam(inningText = '', teams = [], fallbackIdx = 0) {
  const lower = inningText.toLowerCase();
  // CricAPI sometimes formats 2nd innings as "TeamB,TeamA Inning 1" -> first team is usually batting
  if (lower.includes(',')) {
    const firstPart = lower.split(',')[0].trim();
    const matched = teams.find((t) => t.toLowerCase() === firstPart);
    if (matched) return matched;
  }
  const exact = teams.find((t) => lower.includes(t.toLowerCase()));
  return exact || teams[fallbackIdx] || 'Team';
}

function isPlaceholderMatch(m) {
  const teams = m.teams || [];
  if (teams.length < 2) return true;
  return teams.some((t) => /^tbc$/i.test(String(t).trim()));
}

export class CricketSyncService {
  constructor(hub) {
    this.hub = hub;
    this.timer = null;
    this.inFlight = false;
    this.lastSyncAt = null;
    this.lastUpcomingSyncAt = null;
    this.lastApiInfo = null;
    this.lastError = null;
  }

  isEnabled() {
    return Boolean(config.cricketApiKey);
  }

  getStatus() {
    return {
      enabled: this.isEnabled(),
      provider: 'cricketdata.org',
      lastSyncAt: this.lastSyncAt,
      lastUpcomingSyncAt: this.lastUpcomingSyncAt,
      apiQuota: this.lastApiInfo
        ? {
            hitsToday: this.lastApiInfo.hitsToday,
            hitsLimit: this.lastApiInfo.hitsLimit,
          }
        : null,
      lastError: this.lastError,
    };
  }

  start() {
    if (!this.isEnabled() || this.timer) return;
    const interval = Math.max(60_000, config.cricketSyncIntervalMs);

    // Run an initial sync shortly after startup without delaying server boot
    setTimeout(() => {
      this.syncAll({ includeUpcoming: true }).catch((err) => {
        console.warn('[cricket-sync] initial sync warning:', err.message);
      });
    }, 1500);

    this.timer = setInterval(() => {
      // Refresh upcoming schedule at most once per 30 minutes to save free-tier quota
      const needUpcoming =
        !this.lastUpcomingSyncAt ||
        Date.now() - new Date(this.lastUpcomingSyncAt).getTime() > 30 * 60_000;
      this.syncAll({ includeUpcoming: needUpcoming }).catch((err) => {
        console.warn('[cricket-sync] periodic sync warning:', err.message);
      });
    }, interval);
    if (this.timer.unref) this.timer.unref();
    console.log(
      `[cricket-sync] CricketData.org sync active (every ${Math.round(interval / 1000)}s)`
    );
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async _fetchEndpoint(path) {
    const url = `${CRICAPI_BASE}/${path}?apikey=${encodeURIComponent(
      config.cricketApiKey
    )}&offset=0`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      throw new Error(`CricketData API HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.status !== 'success') {
      throw new Error(json.reason || 'CricketData API returned non-success status');
    }
    if (json.info) {
      this.lastApiInfo = json.info;
    }
    return json.data || [];
  }

  async syncAll({ includeUpcoming = true, force = false } = {}) {
    if (!this.isEnabled()) {
      return { synced: 0, skipped: 'CRICKET_API_KEY not configured' };
    }
    if (this.inFlight) {
      return { synced: 0, skipped: 'Sync already in progress' };
    }
    if (
      !force &&
      this.lastSyncAt &&
      Date.now() - new Date(this.lastSyncAt).getTime() < 25_000
    ) {
      return {
        synced: 0,
        cached: true,
        ...this.getStatus(),
      };
    }

    this.inFlight = true;
    this.lastError = null;
    let upserted = 0;

    try {
      const currentRaw = await this._fetchEndpoint('currentMatches');
      const filteredCurrent = currentRaw
        .filter((m) => !isPlaceholderMatch(m))
        .slice(0, 12);

      for (const m of filteredCurrent) {
        const changed = await this._upsertExternalMatch(m);
        if (changed) upserted += 1;
      }

      if (includeUpcoming) {
        const matchesRaw = await this._fetchEndpoint('matches');
        const now = Date.now();
        const upcomingRaw = matchesRaw
          .filter((m) => {
            if (isPlaceholderMatch(m) || m.matchStarted) return false;
            const startMs = m.dateTimeGMT ? Date.parse(`${m.dateTimeGMT}Z`) : NaN;
            return !Number.isNaN(startMs) && startMs >= now - 6 * 3600_000;
          })
          .sort((a, b) => Date.parse(`${a.dateTimeGMT}Z`) - Date.parse(`${b.dateTimeGMT}Z`))
          .slice(0, 8);

        for (const m of upcomingRaw) {
          const changed = await this._upsertExternalMatch(m);
          if (changed) upserted += 1;
        }
        this.lastUpcomingSyncAt = new Date();
      }

      this.lastSyncAt = new Date();
      return {
        synced: upserted,
        ...this.getStatus(),
      };
    } catch (err) {
      this.lastError = err.message;
      throw err;
    } finally {
      this.inFlight = false;
    }
  }

  async _upsertExternalMatch(raw) {
    const slug = `cricapi-${String(raw.id).slice(0, 8).toLowerCase()}`;
    const teams = buildTeamObjects(raw.teams || [], raw.teamInfo || []);
    const status = mapStatus(raw);
    const oversLimit = inferOversLimit(raw.matchType);
    const startsAt = raw.dateTimeGMT ? new Date(`${raw.dateTimeGMT}Z`) : null;
    const rawScores = Array.isArray(raw.score) ? raw.score : [];
    const currentInnings = rawScores.length >= 2 ? 2 : 1;

    const existing = await Match.findOne({ slug });
    const prevLatest = existing?.externalScores?.[existing.externalScores.length - 1];
    const nextLatest = rawScores[rawScores.length - 1];

    const scoreChanged =
      status === 'live' &&
      nextLatest &&
      (!prevLatest ||
        prevLatest.r !== nextLatest.r ||
        prevLatest.w !== nextLatest.w ||
        prevLatest.o !== nextLatest.o);

    const updateDoc = {
      slug,
      title: raw.name,
      shortTitle: buildShortTitle(raw.teams || [], raw.teamInfo || []),
      series: parseSeriesName(raw.name),
      venue: raw.venue || 'Venue TBA',
      status,
      oversLimit,
      teams,
      currentInnings,
      isDemo: false,
      autoSimulate: false,
      source: 'cricapi',
      externalId: raw.id,
      matchType: String(raw.matchType || 't20').toLowerCase(),
      externalStatus: raw.status || '',
      externalScores: rawScores,
      lastSyncedAt: new Date(),
      startsAt,
      result:
        status === 'completed' && raw.status
          ? { winner: null, margin: null, text: raw.status }
          : { winner: null, margin: null, text: null },
    };

    const doc = await Match.findOneAndUpdate(
      { slug },
      { $set: updateDoc, $setOnInsert: { currentCycle: 1, lastSeq: 0 } },
      { upsert: true, new: true }
    );

    // Emit a real-time sequenced update when a live external match's score advances
    if (scoreChanged && nextLatest) {
      const battingTeam = resolveScoreTeam(nextLatest.inning, raw.teams || [], currentInnings - 1);
      const bowlingTeam =
        (raw.teams || []).find((t) => t !== battingTeam) || raw.teams?.[0] || 'Bowling';
      const legalBalls = oversFloatToLegalBalls(nextLatest.o);
      const deltaRuns = prevLatest ? Math.max(0, nextLatest.r - prevLatest.r) : 0;
      const deltaWickets = prevLatest ? Math.max(0, nextLatest.w - prevLatest.w) : 0;
      const overNum = Math.max(1, Math.floor(legalBalls / 6) + (legalBalls % 6 === 0 ? 0 : 1));
      const ballInOver = Math.max(1, legalBalls % 6 || 6);

      const nextSeq = (doc.lastSeq || 0) + 1;
      const commentary =
        deltaWickets > 0
          ? `LIVE UPDATE: Wicket! ${battingTeam} are ${nextLatest.r}/${nextLatest.w} (${formatOvers(legalBalls)} ov). ${raw.status || ''}`.trim()
          : `LIVE UPDATE: ${battingTeam} move to ${nextLatest.r}/${nextLatest.w} in ${formatOvers(legalBalls)} overs. ${raw.status || ''}`.trim();

      const ballDoc = await Ball.create({
        matchId: slug,
        seq: nextSeq,
        cycle: doc.currentCycle || 1,
        innings: currentInnings,
        over: overNum,
        ballInOver,
        overDisplay: formatOvers(legalBalls),
        runs: Math.min(6, deltaRuns),
        extras: 0,
        extraType: null,
        totalRuns: deltaRuns,
        isLegal: true,
        isWicket: deltaWickets > 0,
        wicketType: deltaWickets > 0 ? 'caught' : null,
        dismissedPlayer: null,
        batter: battingTeam,
        nonStriker: battingTeam,
        bowler: bowlingTeam,
        battingTeam,
        bowlingTeam,
        scoreSnapshot: {
          runs: nextLatest.r,
          wickets: nextLatest.w,
          legalBalls,
          overs: formatOvers(legalBalls),
          runRate: calculateRunRate(nextLatest.r, legalBalls),
          target: currentInnings === 2 && rawScores[0] ? rawScores[0].r + 1 : null,
          requiredRuns:
            currentInnings === 2 && rawScores[0]
              ? Math.max(0, rawScores[0].r + 1 - nextLatest.r)
              : null,
          requiredRunRate: null,
        },
        commentary,
        commentaryStatus: 'ready',
        commentarySource: 'template',
        timestamp: new Date(),
      });

      await Match.updateOne({ slug }, { $set: { lastSeq: nextSeq } });
      if (this.hub) {
        await this.hub.publish(slug, formatBallEvent(ballDoc));
      }
    }

    return true;
  }
}
