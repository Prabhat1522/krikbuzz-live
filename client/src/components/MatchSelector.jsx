import React, { useState, useMemo } from 'react';

function formatScheduleLabel(startsAt) {
  if (!startsAt) return 'Scheduled';
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return 'Scheduled';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MatchSelector({ matches, selectedId, onSelect }) {
  const [filter, setFilter] = useState('all'); // all | live | upcoming | completed

  const filtered = useMemo(() => {
    if (!matches) return [];
    if (filter === 'all') return matches;
    if (filter === 'live') {
      return matches.filter((m) => m.status === 'live' || m.status === 'innings_break');
    }
    return matches.filter((m) => m.status === filter);
  }, [matches, filter]);

  if (!matches || matches.length === 0) return null;

  const counts = {
    all: matches.length,
    live: matches.filter((m) => m.status === 'live' || m.status === 'innings_break').length,
    upcoming: matches.filter((m) => m.status === 'upcoming').length,
    completed: matches.filter((m) => m.status === 'completed').length,
  };

  return (
    <div className="bg-[#23272c] text-[#e5e7eb] border-b border-[#111827]">
      {/* Filter strip */}
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5 text-[11px] sm:px-4">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All' },
            { id: 'live', label: 'Live' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'completed', label: 'Results' },
          ].map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`shrink-0 rounded-[3px] px-2 py-0.5 font-semibold transition ${
                  active
                    ? 'bg-[#007a5e] text-white'
                    : 'text-[#cbd5e1] hover:bg-white/10 hover:text-white'
                }`}
              >
                {f.label} ({counts[f.id]})
              </button>
            );
          })}
        </div>
        <span className="hidden text-[10px] text-[#9ca3af] sm:inline">
          Select a match
        </span>
      </div>

      {/* Match cards strip */}
      <div
        className="mx-auto flex max-w-[1200px] items-stretch overflow-x-auto no-scrollbar px-2 sm:px-3"
        role="tablist"
        aria-label="Matches"
      >
        {filtered.length === 0 ? (
          <div className="px-3 py-2 text-xs text-[#9ca3af]">
            No {filter} matches available right now.
          </div>
        ) : (
          filtered.map((m) => {
            const active = m.id === selectedId;
            const isLive = m.status === 'live' || m.status === 'innings_break';
            const inn1 = m.innings?.[1];
            const inn2 = m.innings?.[2];
            const hasScore =
              isLive ||
              (m.status === 'completed' && (inn1?.totalBallsBowled > 0 || inn1?.runs > 0));

            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelect(m.id)}
                className={`flex shrink-0 flex-col justify-center border-b-2 border-r border-r-white/10 px-3 py-2 text-left text-xs transition focus:outline-none ${
                  active
                    ? 'border-b-[#34d399] bg-white/10 text-white'
                    : 'border-b-transparent text-[#cbd5e1] hover:bg-white/5 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold tracking-tight">{m.shortTitle}</span>
                  {m.isDemo && (
                    <span className="rounded-[2px] bg-white/15 px-1 py-px text-[9px] font-bold uppercase text-[#e5e7eb]">
                      Sim
                    </span>
                  )}
                  {isLive && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" aria-label="Live" />
                  )}
                </div>

                {hasScore ? (
                  <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[#9ca3af]">
                    {m.status === 'completed' ? (
                      <>
                        <span className="text-[#e5e7eb]">
                          {inn1?.runs ?? 0}/{inn1?.wickets ?? 0}
                        </span>
                        {inn2 && (inn2.totalBallsBowled > 0 || inn2.runs > 0) && (
                          <>
                            {' • '}
                            <span className="text-[#e5e7eb]">
                              {inn2.runs}/{inn2.wickets}
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      <span className="font-semibold text-[#86efac]">
                        {m.score?.runs ?? 0}/{m.score?.wickets ?? 0} ({m.score?.overs ?? '0.0'})
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="mt-0.5 text-[10px] text-[#93c5fd]">
                    {formatScheduleLabel(m.startsAt)}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
