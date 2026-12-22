import React from 'react';
import { TeamFlag } from './TeamFlag.jsx';
import { ballBadgeClass } from '../utils/notifications.js';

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

  const statusText =
    match.result?.text
      ? match.result.text
      : score.target != null
      ? `${match.battingTeam} need ${score.requiredRuns} runs in ${score.ballsRemaining} balls`
      : match.status === 'innings_break'
      ? `Innings break • ${team2?.shortName || 'Chase'} need ${(inn1?.runs ?? 0) + 1} to win`
      : match.status === 'upcoming'
      ? 'Match yet to begin'
      : match.toss?.winner
      ? `${match.toss.winner} won the toss and opted to ${match.toss.decision}`
      : 'Live match in progress';

  const statusColor =
    match.result?.text
      ? 'text-[#007a5e]'
      : match.status === 'live'
      ? 'text-[#b91c1c]'
      : 'text-[#92400e]';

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
        </div>
        <span className="truncate">{match.venue}</span>
      </div>

      {/* Main score body */}
      <div className="px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          {/* Two-team score lines */}
          <div className="space-y-2" aria-live="polite" aria-atomic="true">
            {/* Team 1 */}
            <div className="flex items-center justify-between gap-6 sm:justify-start sm:min-w-[300px]">
              <div className="flex items-center gap-2.5">
                <TeamFlag shortName={team1?.shortName} size="lg" />
                <span
                  className={`text-sm sm:text-[15px] ${
                    match.currentInnings === 1 ? 'font-bold text-[#111827]' : 'font-medium text-[#4b5563]'
                  }`}
                >
                  {team1?.name || 'Team 1'}
                </span>
              </div>
              {inn1?.totalBallsBowled > 0 ? (
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span
                    className={`text-[19px] sm:text-[22px] font-bold ${
                      match.currentInnings === 1 ? 'text-[#111827]' : 'text-[#4b5563]'
                    }`}
                  >
                    {inn1.runs}/{inn1.wickets}
                  </span>
                  <span className="text-xs font-medium text-[#6b7280]">({inn1.overs})</span>
                </div>
              ) : (
                <span className="text-xs text-[#9ca3af]">—</span>
              )}
            </div>

            {/* Team 2 */}
            <div className="flex items-center justify-between gap-6 sm:justify-start sm:min-w-[300px]">
              <div className="flex items-center gap-2.5">
                <TeamFlag shortName={team2?.shortName} size="lg" />
                <span
                  className={`text-sm sm:text-[15px] ${
                    match.currentInnings === 2 ? 'font-bold text-[#111827]' : 'font-medium text-[#4b5563]'
                  }`}
                >
                  {team2?.name || 'Team 2'}
                </span>
              </div>
              {inn2?.totalBallsBowled > 0 ? (
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span
                    className={`text-[19px] sm:text-[22px] font-bold ${
                      match.currentInnings === 2 ? 'text-[#111827]' : 'text-[#4b5563]'
                    }`}
                  >
                    {inn2.runs}/{inn2.wickets}
                  </span>
                  <span className="text-xs font-medium text-[#6b7280]">({inn2.overs})</span>
                </div>
              ) : (
                <span className="text-xs text-[#9ca3af]">
                  {match.currentInnings === 1 && match.status !== 'upcoming' ? 'Yet to bat' : '—'}
                </span>
              )}
            </div>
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
              <div>
                <span className="font-medium uppercase text-[10px] tracking-wider text-[#7b8794]">
                  P&apos;ship{' '}
                </span>
                <span className="font-mono font-semibold text-[#111827] tabular-nums">
                  {score.partnership?.runs ?? 0}({score.partnership?.balls ?? 0})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Status line */}
        <p className={`mt-2.5 text-[13px] font-medium ${statusColor}`}>{statusText}</p>
      </div>

      {/* Live crease mini-tables (classic broadcast style) */}
      {match.status !== 'upcoming' && (
        <div className="grid border-t border-[#e5e9ee] bg-[#fafbfc] text-xs md:grid-cols-12">
          {/* Batters */}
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

          {/* Bowler + Recent over strip */}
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
