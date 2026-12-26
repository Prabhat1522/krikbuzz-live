import React, { useMemo } from 'react';
import { ballBadgeClass, formatBallBadge } from '../utils/notifications.js';

export function BallFeed({ balls, replayedInfo, match }) {
  // Group over-end summary rows in the commentary stream like Cricbuzz/ESPNcricinfo
  const items = useMemo(() => {
    const out = [];
    const oversMap = new Map();
    for (const innNum of [1, 2]) {
      const summary = match?.innings?.[innNum]?.oversSummary || [];
      for (const o of summary) {
        oversMap.set(`${match?.currentCycle}-${innNum}-${o.over}`, o);
      }
    }

    for (let i = 0; i < balls.length; i += 1) {
      const ball = balls[i];
      const overKey = `${ball.cycle}-${ball.innings}-${ball.over}`;
      const overSummary = oversMap.get(overKey);
      const isLastBallOfCompletedOver =
        ball.isLegal &&
        ball.ballInOver === 6 &&
        overSummary;

      if (isLastBallOfCompletedOver) {
        out.push({
          kind: 'over_end',
          key: `ov-${ball.seq}`,
          over: ball.over,
          innings: ball.innings,
          runs: overSummary.runs,
          wickets: overSummary.wickets,
          bowler: overSummary.bowler,
          scoreText: `${ball.battingTeam} ${ball.score?.runs ?? ''}/${ball.score?.wickets ?? ''}`,
        });
      }

      out.push({ kind: 'ball', key: `b-${ball.seq}`, ball });
    }
    return out;
  }, [balls, match]);

  return (
    <div className="rounded-[6px] border border-[#d9dfe6] bg-white">
      {replayedInfo && (
        <div
          role="status"
          className="border-b border-[#bfdbfe] bg-[#eff6ff] px-4 py-2 text-xs font-medium text-[#1e40af]"
        >
          Synced {replayedInfo.count} missed ball{replayedInfo.count === 1 ? '' : 's'} after reconnect.
        </div>
      )}

      {items.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="text-sm font-semibold text-[#374151]">
            {match?.status === 'upcoming'
              ? 'Match scheduled — commentary starts at toss'
              : match?.source === 'cricapi'
              ? 'Live score updates stream here when the score changes'
              : 'No balls bowled yet'}
          </p>
          <p className="mt-1 text-xs text-[#6b7280]">
            {match?.status === 'upcoming' && match?.startsAt
              ? `Starts ${new Date(match.startsAt).toLocaleString()} at ${match.venue}.`
              : match?.externalStatus || 'Commentary updates here automatically as play progresses.'}
          </p>
        </div>
      ) : (
        <ul
          className="divide-y divide-[#eef1f4]"
          aria-live="polite"
          aria-label="Ball by ball commentary"
        >
          {items.map((item) => {
            if (item.kind === 'over_end') {
              return (
                <li
                  key={item.key}
                  className="flex flex-wrap items-center justify-between gap-2 bg-[#f3f5f8] px-4 py-2 text-[11px]"
                >
                  <span className="font-bold uppercase tracking-wider text-[#374151]">
                    End of Over {item.over}
                    <span className="mx-2 text-[#9ca3af]">•</span>
                    <span className="font-mono">{item.runs}</span> run{item.runs === 1 ? '' : 's'}
                    {item.wickets > 0 ? `, ${item.wickets} wkt` : ''}
                  </span>
                  <span className="font-mono font-semibold text-[#111827]">
                    {item.scoreText}
                  </span>
                </li>
              );
            }

            const { ball } = item;
            const badge = formatBallBadge(ball);
            return (
              <li
                key={item.key}
                className={`animate-slide-in flex items-start gap-3 px-4 py-3 ${
                  ball.isWicket ? 'bg-[#fef2f2]' : 'hover:bg-[#fafbfc]'
                }`}
              >
                <div className="flex w-10 shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#374151]">
                    {ball.overDisplay}
                  </span>
                  <span
                    className={`flex h-6 min-w-6 items-center justify-center rounded-full border px-1 font-mono text-[10px] font-bold ${ballBadgeClass(
                      badge
                    )}`}
                  >
                    {badge}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] leading-[1.45] text-[#1f2937]">
                    <span className="font-semibold text-[#111827]">
                      {ball.bowler} to {ball.batter},{' '}
                    </span>
                    {ball.commentary.replace(/^\d+\.\d+\s+/, '')}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
