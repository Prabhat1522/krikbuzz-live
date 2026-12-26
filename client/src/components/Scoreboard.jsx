import React from 'react';
import { TeamFlag } from './TeamFlag.jsx';
import { ballBadgeClass } from '../utils/notifications.js';

function formatUpcomingTime(startsAt) {
  if (!startsAt) return null;
  const target = new Date(startsAt);
  if (Number.isNaN(target.getTime())) return null;

  const formatted = target.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const diffMs = target.getTime() - Date.now();
  if (diffMs <= 0) return formatted;
  const totalMins = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  const countdown =
    days > 0 ? `in ${days}d ${hours}h` : hours > 0 ? `in ${hours}h ${mins}m` : `in ${mins}m`;

  return `${formatted} (${countdown})`;
}

export function Scoreboard({ match, lastEventHighlight }) {
  if (!match) return null;

  const score = match.score || {};
  const inn1 = match.innings?.[1];
  const inn2 = match.innings?.[2];
  const teams = match.teams || [];
  const team1 = teams[0];
  const team2 = teams[1];

  const activeInn = match.currentInnings === 2 ? inn2 : inn1;
  const batters = activeInn?.batters || [];
  const bowlers = activeInn?.bowlers || [];

  const striker = batters.find((b) => b.name === score.striker);
  const nonStriker = batters.find((b) => b.name === score.nonStriker);
  const bowler = bowlers.find((bw) => bw.name === score.bowler);
  const thisOver = score.thisOver || [];

  const hasInn1Score = Boolean(inn1 && (inn1.totalBallsBowled > 0 || inn1.runs > 0));
  const hasInn2Score = Boolean(inn2 && (inn2.totalBallsBowled > 0 || inn2.runs > 0));
  const hasCreaseDetails =
    match.status !== 'upcoming' && (Boolean(score.striker) || batters.length > 0);

  const scheduleText = formatUpcomingTime(match.startsAt);

  const statusText = match.result?.text
    ? match.result.text
    : match.externalStatus
    ? match.externalStatus
    : score.target != null
    ? `${match.battingTeam} need ${score.requiredRuns} runs in ${score.ballsRemaining} balls`
    : match.status === 'innings_break'
    ? `Innings break • ${team2?.shortName || 'Chase'} need ${(inn1?.runs ?? 0) + 1} to win`
    : match.status === 'upcoming'
    ? scheduleText
      ? `Scheduled: ${scheduleText}`
      : 'Match yet to begin'
    : match.toss?.winner
    ? `${match.toss.winner} won the toss and opted to ${match.toss.decision}`
    : 'Live match in progress';

  const statusColor = match.result?.text
    ? 'text-[#007a5e]'
    : match.status === 'live'
    ? 'text-[#b91c1c]'
    : match.status === 'upcoming'
    ? 'text-[#1d4ed8]'
    : 'text-[#92400e]';

  // Match each team row to the matching innings score when team names differ from array order
  const scoreForTeam = (teamObj, fallbackInn, fallbackIdx) => {
    if (
      inn1 &&
      (inn1.totalBallsBowled > 0 || inn1.runs > 0) &&
      teamObj?.name &&
      inn1.battingTeam?.toLowerCase() === teamObj.name.toLowerCase()
    ) {
      return { inn: inn1, isActive: match.currentInnings === 1 };
    }
    if (
      inn2 &&
      (inn2.totalBallsBowled > 0 || inn2.runs > 0) &&
      teamObj?.name &&
      inn2.battingTeam?.toLowerCase() === teamObj.name.toLowerCase()
    ) {
      return { inn: inn2, isActive: match.currentInnings === 2 };
    }
    const has = fallbackIdx === 1 ? hasInn1Score : hasInn2Score;
    return has ? { inn: fallbackInn, isActive: match.currentInnings === fallbackIdx } : null;
  };

  const t1Score = scoreForTeam(team1, inn1, 1);
  const t2Score = scoreForTeam(team2, inn2, 2);

  return (
    <section
      aria-label="Live scoreboard"
      className="rounded-[6px] border border-[#d9dfe6] bg-white"
    >
      {/* Match header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e9ee] px-4 py-2.5 text-[11px] text-[#52606d]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <span className="font-semibold text-[#111827]">{match.title}</span>
          <span className="text-[#9aa5b1]">•</span>
          <span>{match.series}</span>
          {match.matchType && (
            <span className="rounded-[2px] bg-[#eef1f4] px-1.5 py-px font-mono text-[10px] font-semibold uppercase text-[#374151]">
              {match.matchType}
            </span>
          )}
        </div>
        <span className="truncate">{match.venue}</span>
      </div>

      {/* Main score body */}
      <div className="px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          {/* Two-team score lines */}
          <div className="space-y-2" aria-live="polite" aria-atomic="true">
            {[
              { team: team1, data: t1Score, label: 'Team 1' },
              { team: team2, data: t2Score, label: 'Team 2' },
            ].map(({ team, data, label }) => (
              <div
                key={team?.name || label}
                className="flex items-center justify-between gap-6 sm:justify-start sm:min-w-[320px]"
              >
                <div className="flex items-center gap-2.5">
                  <TeamFlag
                    shortName={team?.shortName}
                    logoUrl={team?.logoUrl}
                    size="lg"
                  />
                  <span
                    className={`text-sm sm:text-[15px] ${
                      data?.isActive ? 'font-bold text-[#111827]' : 'font-medium text-[#4b5563]'
                    }`}
                  >
                    {team?.name || label}
                  </span>
                </div>
                {data ? (
                  <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span
                      className={`text-[19px] sm:text-[22px] font-bold ${
                        data.isActive ? 'text-[#111827]' : 'text-[#4b5563]'
                      }`}
                    >
                      {data.inn.runs}/{data.inn.wickets}
                    </span>
                    <span className="text-xs font-medium text-[#6b7280]">({data.inn.overs})</span>
                  </div>
                ) : (
                  <span className="text-xs text-[#9ca3af]">
                    {match.status === 'live' ? 'Yet to bat' : '—'}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Event flash + compact match rates */}
          <div className="flex flex-wrap items-center gap-4 sm:flex-col sm:items-end sm:gap-2">
            {lastEventHighlight && (
              <span
                key={lastEventHighlight.key}
                className={`animate-pop-in rounded-[3px] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white ${
                  lastEventHighlight.label === 'WICKET!'
                    ? 'bg-[#c81e1e]'
                    : lastEventHighlight.label === 'SIX!'
                    ? 'bg-[#007a5e]'
                    : 'bg-[#1d4ed8]'
                }`}
              >
                {lastEventHighlight.label}
              </span>
            )}

            {match.status !== 'upcoming' && (
              <div className="flex items-center gap-4 text-xs text-[#52606d]">
                <div>
                  <span className="font-medium uppercase text-[10px] tracking-wider text-[#7b8794]">
                    CRR{' '}
                  </span>
                  <span className="font-mono font-semibold text-[#111827] tabular-nums">
                    {Number(score.runRate || 0).toFixed(2)}
                  </span>
                </div>
                {score.target != null && score.requiredRunRate != null && (
                  <div>
                    <span className="font-medium uppercase text-[10px] tracking-wider text-[#7b8794]">
                      REQ{' '}
                    </span>
                    <span className="font-mono font-semibold text-[#b91c1c] tabular-nums">
                      {Number(score.requiredRunRate).toFixed(2)}
                    </span>
                  </div>
                )}
                {hasCreaseDetails && (
                  <div>
                    <span className="font-medium uppercase text-[10px] tracking-wider text-[#7b8794]">
                      P&apos;ship{' '}
                    </span>
                    <span className="font-mono font-semibold text-[#111827] tabular-nums">
                      {score.partnership?.runs ?? 0}({score.partnership?.balls ?? 0})
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Status line */}
        <p className={`mt-2.5 text-[13px] font-medium ${statusColor}`}>{statusText}</p>
      </div>

      {/* Live crease mini-tables (shown when player-level ball data is available) */}
      {hasCreaseDetails && (
        <div className="grid border-t border-[#e5e9ee] bg-[#fafbfc] text-xs md:grid-cols-12">
          <div className="overflow-x-auto md:col-span-6 md:border-r md:border-[#e5e9ee]">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#e5e9ee] text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                  <th className="px-4 py-1.5">Batter</th>
                  <th className="px-2 py-1.5 text-right">R</th>
                  <th className="px-2 py-1.5 text-right">B</th>
                  <th className="px-2 py-1.5 text-right">4s</th>
                  <th className="px-2 py-1.5 text-right">6s</th>
                  <th className="px-3 py-1.5 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1f4] font-mono tabular-nums">
                {score.striker && (
                  <tr>
                    <td className="px-4 py-1.5 font-sans font-semibold text-[#111827]">
                      {score.striker}
                      <span className="text-[#007a5e]">*</span>
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-[#111827]">
                      {striker?.runs ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {striker?.balls ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {striker?.fours ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {striker?.sixes ?? 0}
                    </td>
                    <td className="px-3 py-1.5 text-right text-[#52606d]">
                      {striker?.strikeRate ?? 0}
                    </td>
                  </tr>
                )}
                {score.nonStriker && (
                  <tr>
                    <td className="px-4 py-1.5 font-sans font-medium text-[#374151]">
                      {score.nonStriker}
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold text-[#374151]">
                      {nonStriker?.runs ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {nonStriker?.balls ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {nonStriker?.fours ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {nonStriker?.sixes ?? 0}
                    </td>
                    <td className="px-3 py-1.5 text-right text-[#52606d]">
                      {nonStriker?.strikeRate ?? 0}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between border-t border-[#e5e9ee] md:col-span-6 md:border-t-0">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#e5e9ee] text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                  <th className="px-4 py-1.5">Bowler</th>
                  <th className="px-2 py-1.5 text-right">O</th>
                  <th className="px-2 py-1.5 text-right">R</th>
                  <th className="px-2 py-1.5 text-right">W</th>
                  <th className="px-3 py-1.5 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {score.bowler && (
                  <tr>
                    <td className="px-4 py-1.5 font-sans font-semibold text-[#111827]">
                      {score.bowler}*
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {bowler?.overs ?? '0.0'}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[#52606d]">
                      {bowler?.runsConceded ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-[#111827]">
                      {bowler?.wickets ?? 0}
                    </td>
                    <td className="px-3 py-1.5 text-right text-[#52606d]">
                      {bowler?.economy ?? 0}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e5e9ee] px-4 py-2">
              <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                This Over:
              </span>
              {thisOver.length === 0 ? (
                <span className="text-[11px] text-[#9ca3af]">Starting over</span>
              ) : (
                thisOver.map((b) => (
                  <span
                    key={b.seq}
                    title={`${b.overDisplay}: ${b.totalRuns} run(s)`}
                    className={`animate-pop-in flex h-6 min-w-6 items-center justify-center rounded-full border px-1 font-mono text-[10px] font-bold ${ballBadgeClass(
                      b.badge
                    )}`}
                  >
                    {b.badge}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
