import React, { useState } from 'react';
import { Play, Pause, RotateCcw, RefreshCw } from 'lucide-react';
import { api } from '../api.js';

const QUICK_OUTCOMES = [
  { code: '0', label: '0' },
  { code: '1', label: '1' },
  { code: '4', label: '4' },
  { code: '6', label: '6' },
  { code: 'W', label: 'W', danger: true },
  { code: 'WD', label: 'wd' },
];

export function AdminControls({ match, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  if (!match) return null;

  const run = async (payload, label) => {
    setBusy(true);
    setMsg('');
    try {
      await api.simulate(match.id, payload);
      setMsg(label);
      onRefresh?.();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const syncReal = async () => {
    setBusy(true);
    setMsg('');
    try {
      const res = await api.syncMatches(true);
      setMsg(`Synced ${res.synced ?? 0} real matches`);
      onRefresh?.();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#d9dfe6] border-l-4 border-l-[#f59e0b] bg-white px-3.5 py-2">
      <div className="flex items-center gap-2 text-xs">
        <span className="font-bold uppercase tracking-wider text-[#92400e]">
          Scorer Desk
        </span>
        {msg && <span className="text-[11px] text-[#52606d]">— {msg}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {match.source !== 'cricapi' && (
          <>
            {QUICK_OUTCOMES.map((o) => (
              <button
                key={o.code}
                type="button"
                disabled={busy}
                onClick={() => run({ outcome: o.code }, `Recorded ${o.label}`)}
                className={`h-7 min-w-7 rounded-[3px] border px-2 font-mono text-[11px] font-bold transition disabled:opacity-50 ${
                  o.danger
                    ? 'border-[#c81e1e] bg-[#c81e1e] text-white hover:bg-[#a81818]'
                    : 'border-[#d1d5db] bg-[#f8f9fb] text-[#111827] hover:bg-[#e5e7eb]'
                }`}
              >
                {o.label}
              </button>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={() => run({}, 'Bowled next ball')}
              className="h-7 rounded-[3px] bg-[#111827] px-2.5 text-[11px] font-semibold text-white hover:bg-[#374151] disabled:opacity-50"
            >
              Bowl
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(
                  { action: match.autoSimulate ? 'pause' : 'resume' },
                  match.autoSimulate ? 'Paused feed' : 'Resumed feed'
                )
              }
              className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#d1d5db] bg-white px-2 text-[11px] font-medium text-[#374151] hover:bg-[#f3f4f6] disabled:opacity-50"
            >
              {match.autoSimulate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {match.autoSimulate ? 'Pause' : 'Resume'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run({ action: 'reset' }, 'Started new match')}
              className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#d1d5db] bg-white px-2 text-[11px] font-medium text-[#374151] hover:bg-[#f3f4f6] disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={syncReal}
          className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#007a5e]/40 bg-[#ecfdf5] px-2 text-[11px] font-semibold text-[#005f49] hover:bg-[#d1fae5] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} /> Sync Real Matches
        </button>
      </div>
    </div>
  );
}
