import React, { useState } from 'react';

export function ScorecardPanel({ match }) {
  const [selectedInn, setSelectedInn] = useState(match?.currentInnings || 1);

  if (!match) return null;
  const innData = match.innings?.[selectedInn];
  const summaries = match.inningsSummaries || [];

  return (
    <div className="space-y-3">
      {/* Innings Wrap Highlights */}
      {summaries.map((s) => (
        <div
          key={`${s.cycle}-${s.innings}`}
          className="rounded-[6px] border border-[#d9dfe6] border-l-4 border-l-[#007a5e] bg-white p-4"
        >
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#007a5e]">
            {s.title}
          </h4>
          <p className="mt-1 text-[13px] text-[#374151]">{s.summary}</p>
          <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-[#4b5563]">
            {(s.highlights || []).map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      ))}

      {/* Innings selector tabs */}
      <div className="flex overflow-hidden rounded-[6px] border border-[#d9dfe6] bg-white">
        {[1, 2].map((num) => {
          const data = match.innings?.[num];
          const active = selectedInn === num;
          return (
            <button
              key={num}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedInn(num)}
              className={`flex flex-1 items-center justify-between px-4 py-2.5 text-xs transition ${
                active
                  ? 'bg-[#007a5e] font-semibold text-white'
                  : 'bg-[#f8f9fb] font-medium text-[#374151] hover:bg-[#eef1f4]'
              } ${num === 1 ? 'border-r border-[#d9dfe6]' : ''}`}
            >
              <span>{data?.battingTeam || `Innings ${num}`}</span>
              <span className="font-mono tabular-nums">
                {data?.runs ?? 0}/{data?.wickets ?? 0} ({data?.overs ?? '0.0'})
              </span>
            </button>
          );
        })}
      </div>

      {!innData || (innData.totalBallsBowled === 0 && innData.runs === 0) ? (
        <div className="rounded-[6px] border border-[#d9dfe6] bg-white p-8 text-center text-xs text-[#6b7280]">
          Innings {selectedInn} has not started yet.
        </div>
      ) : innData.batters.length === 0 ? (
        <div className="rounded-[6px] border border-[#d9dfe6] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#e5e9ee] pb-3">
            <div>
              <p className="text-sm font-bold text-[#111827]">{innData.battingTeam}</p>
              <p className="text-xs text-[#6b7280]">Innings {selectedInn} summary</p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-lg font-bold text-[#111827]">
                {innData.runs}/{innData.wickets}
              </p>
              <p className="text-xs text-[#52606d]">
                {innData.overs} overs • RR {innData.runRate}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#6b7280]">
            Detailed batter and bowler splits are unavailable on the live summary feed for this
            fixture. Team totals update automatically from CricketData.
          </p>
        </div>
      ) : (
        <>
          {/* Batting Card */}
          <div className="overflow-hidden rounded-[6px] border border-[#d9dfe6] bg-white">
            <div className="border-b border-[#e5e9ee] bg-[#f3f5f8] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#374151]">
              Batting
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e5e9ee] bg-[#fafbfc] text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                  <tr>
                    <th className="px-4 py-2">Batter</th>
                    <th className="px-2 py-2 text-right">R</th>
                    <th className="px-2 py-2 text-right">B</th>
                    <th className="px-2 py-2 text-right">4s</th>
                    <th className="px-2 py-2 text-right">6s</th>
                    <th className="px-4 py-2 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1f4]">
                  {innData.batters.map((b) => (
                    <tr key={b.name} className="hover:bg-[#fafbfc]">
                      <td className="px-4 py-2">
                        <p className="font-semibold text-[#005f49]">
                          {b.name}
                          {!b.out && '*'}
                        </p>
                        <p className="text-[11px] text-[#6b7280]">{b.dismissal}</p>
                      </td>
                      <td className="px-2 py-2 text-right font-mono font-bold text-[#111827] tabular-nums">
                        {b.runs}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-[#52606d] tabular-nums">
                        {b.balls}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-[#52606d] tabular-nums">
                        {b.fours}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-[#52606d] tabular-nums">
                        {b.sixes}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-[#374151] tabular-nums">
                        {b.strikeRate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e9ee] bg-[#fafbfc] px-4 py-2 text-xs text-[#4b5563]">
              <span>
                Extras <strong className="font-mono text-[#111827]">{innData.extras}</strong> (b{' '}
                {innData.extrasBreakdown.byes}, lb {innData.extrasBreakdown.legByes}, wd{' '}
                {innData.extrasBreakdown.wides}, nb {innData.extrasBreakdown.noBalls})
              </span>
              <span className="font-mono font-bold text-[#111827]">
                Total {innData.runs}/{innData.wickets} ({innData.overs} ov)
              </span>
            </div>
          </div>

          {/* Bowling Card */}
          <div className="overflow-hidden rounded-[6px] border border-[#d9dfe6] bg-white">
            <div className="border-b border-[#e5e9ee] bg-[#f3f5f8] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#374151]">
              Bowling
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e5e9ee] bg-[#fafbfc] text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                  <tr>
                    <th className="px-4 py-2">Bowler</th>
                    <th className="px-2 py-2 text-right">O</th>
                    <th className="px-2 py-2 text-right">R</th>
                    <th className="px-2 py-2 text-right">W</th>
                    <th className="px-4 py-2 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1f4]">
                  {innData.bowlers.map((bw) => (
                    <tr key={bw.name} className="hover:bg-[#fafbfc]">
                      <td className="px-4 py-2 font-semibold text-[#005f49]">{bw.name}</td>
                      <td className="px-2 py-2 text-right font-mono text-[#52606d] tabular-nums">
                        {bw.overs}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-[#374151] tabular-nums">
                        {bw.runsConceded}
                      </td>
                      <td className="px-2 py-2 text-right font-mono font-bold text-[#111827] tabular-nums">
                        {bw.wickets}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-[#374151] tabular-nums">
                        {bw.economy}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Over by over grid */}
          {innData.oversSummary.length > 0 && (
            <div className="overflow-hidden rounded-[6px] border border-[#d9dfe6] bg-white">
              <div className="border-b border-[#e5e9ee] bg-[#f3f5f8] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#374151]">
                Overs Summary
              </div>
              <div className="grid grid-cols-2 divide-x divide-y divide-[#eef1f4] sm:grid-cols-3">
                {innData.oversSummary.map((o) => (
                  <div
                    key={o.over}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#111827]">Over {o.over}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-[#6b7280]">
                        ({o.bucket})
                      </span>
                    </div>
                    <span className="font-mono font-bold text-[#111827] tabular-nums">
                      {o.runs}/{o.wickets}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
