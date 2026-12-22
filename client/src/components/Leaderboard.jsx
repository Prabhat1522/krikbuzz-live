import React from 'react';

export function Leaderboard({ entries, currentUserId }) {
  if (!entries || entries.length === 0) {
    return (
      <div className="rounded-[4px] border border-dashed border-[#d1d5db] px-4 py-8 text-center">
        <p className="text-xs font-semibold text-[#374151]">No scores posted yet</p>
        <p className="mt-1 text-[11px] text-[#6b7280]">
          Rankings appear after the first predicted over finishes.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[4px] border border-[#d9dfe6] bg-white">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-[#e5e9ee] bg-[#f3f5f8] text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
          <tr>
            <th className="w-9 px-3 py-2">#</th>
            <th className="px-2 py-2">Player</th>
            <th className="px-2 py-2 text-right">Exact</th>
            <th className="px-3 py-2 text-right">Pts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eef1f4]">
          {entries.map((entry) => {
            const isMe = currentUserId && entry.userId === currentUserId;
            return (
              <tr
                key={entry.userId}
                className={isMe ? 'bg-[#ecfdf5]' : 'hover:bg-[#fafbfc]'}
              >
                <td className="px-3 py-2 font-mono font-bold text-[#52606d] tabular-nums">
                  {entry.rank}
                </td>
                <td className="px-2 py-2">
                  <span className="font-semibold text-[#111827]">{entry.name}</span>
                  {isMe && (
                    <span className="ml-1.5 text-[10px] font-semibold text-[#007a5e]">
                      (you)
                    </span>
                  )}
                </td>
                <td className="px-2 py-2 text-right font-mono text-[#52606d] tabular-nums">
                  {entry.exactHits}
                </td>
                <td className="px-3 py-2 text-right font-mono font-bold text-[#111827] tabular-nums">
                  {entry.points}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
