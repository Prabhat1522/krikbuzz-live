import React from 'react';

/**
 * Compact dark match-ticker strip directly below the teal header,
 * matching familiar Indian cricket broadcast navigation.
 */
export function MatchSelector({ matches, selectedId, onSelect }) {
  if (!matches || matches.length === 0) return null;

  return (
    <div className="bg-[#23272c] text-[#e5e7eb] border-b border-[#111827]">
      <div
        className="mx-auto flex max-w-[1200px] items-stretch overflow-x-auto no-scrollbar px-2 sm:px-3"
        role="tablist"
        aria-label="Matches"
      >
        <span className="hidden shrink-0 items-center pr-3 mr-1 border-r border-white/10 text-[10px] font-bold uppercase tracking-[0.08em] text-[#9ca3af] sm:flex">
          Matches
        </span>
        {matches.map((m) => {
          const active = m.id === selectedId;
          const isLive = m.status === 'live' || m.status === 'innings_break';
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(m.id)}
              className={`flex shrink-0 items-center gap-2.5 border-b-2 px-3 py-2 text-left text-xs transition focus:outline-none ${
                active
                  ? 'border-[#34d399] bg-white/10 text-white'
                  : 'border-transparent text-[#cbd5e1] hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="font-semibold tracking-tight">{m.shortTitle}</span>
              {isLive ? (
                <>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#86efac]">
                    {m.score?.runs ?? 0}/{m.score?.wickets ?? 0}{' '}
                    <span className="text-[#9ca3af]">({m.score?.overs ?? '0.0'})</span>
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" aria-label="Live" />
                </>
              ) : (
                <span className="text-[10px] font-medium uppercase text-[#9ca3af]">
                  {m.status}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
