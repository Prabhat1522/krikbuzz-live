import React, { useState } from 'react';
import { Check, Lock, AlertCircle } from 'lucide-react';
import { api } from '../api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5', hint: 'runs' },
  { id: '6-10', label: '6–10', hint: 'runs' },
  { id: '11+', label: '11+', hint: 'runs' },
];

export function PredictionsPanel({
  match,
  user,
  myPredictions,
  onPredictionCreated,
  onRequireAuth,
}) {
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const windowInfo = match?.predictionWindow || {};
  const nextOver = windowInfo.nextOver;
  const open = Boolean(windowInfo.open && nextOver);
  const targetInnings = windowInfo.innings || match?.currentInnings || 1;

  const alreadyPredicted = myPredictions.find(
    (p) =>
      p.cycle === match?.currentCycle &&
      p.innings === targetInnings &&
      p.over === nextOver
  );

  const handleSubmit = async () => {
    if (!user) {
      onRequireAuth?.();
      return;
    }
    if (!open || alreadyPredicted) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitPrediction(match.id, {
        innings: targetInnings,
        over: nextOver,
        bucket: selectedBucket,
      });
      onPredictionCreated?.(res.prediction);
      setFeedback({
        type: 'ok',
        text: `Saved ${selectedBucket} runs for Over ${nextOver}.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[4px] border border-[#d9dfe6] bg-[#fafbfc] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#111827]">
              {open ? `Predict Over ${nextOver}` : 'Over Predictor'}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#52606d]">
              Exact match 10 pts · Adjacent bucket 3 pts
            </p>
          </div>
          {open ? (
            <span className="rounded-[3px] bg-[#e6f4f0] px-2 py-0.5 text-[10px] font-bold uppercase text-[#007a5e]">
              Inn {targetInnings} Open
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#e5e7eb] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#4b5563]">
              <Lock className="h-3 w-3" /> Closed
            </span>
          )}
        </div>

        {open ? (
          alreadyPredicted ? (
            <div className="mt-3 flex items-start gap-2 rounded-[4px] border border-[#a7f3d0] bg-[#ecfdf5] p-2.5 text-xs text-[#065f46]">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#007a5e]" />
              <span>
                Your pick for Over {alreadyPredicted.over} is{' '}
                <strong>{alreadyPredicted.bucket} runs</strong>. Results post after the over ends.
              </span>
            </div>
          ) : (
            <>
              <div
                className="mt-3 grid grid-cols-3 gap-2"
                role="radiogroup"
                aria-label="Predicted runs in next over"
              >
                {BUCKETS.map((b) => {
                  const active = selectedBucket === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedBucket(b.id)}
                      className={`rounded-[4px] border px-2 py-2.5 text-center transition focus:outline-none focus:ring-2 focus:ring-[#007a5e]/40 ${
                        active
                          ? 'border-[#007a5e] bg-[#007a5e] text-white'
                          : 'border-[#d1d5db] bg-white text-[#1f2937] hover:border-[#007a5e]/50'
                      }`}
                    >
                      <span className="block font-mono text-sm font-bold">{b.label}</span>
                      <span
                        className={`block text-[10px] ${
                          active ? 'text-white/80' : 'text-[#6b7280]'
                        }`}
                      >
                        {b.hint}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="mt-3 w-full rounded-[4px] bg-[#007a5e] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#00634c] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#007a5e]/40"
              >
                {!user
                  ? 'Sign in to predict'
                  : submitting
                  ? 'Submitting…'
                  : `Lock ${selectedBucket} for Over ${nextOver}`}
              </button>
            </>
          )
        ) : (
          <p className="mt-2.5 text-xs text-[#6b7280]">
            No upcoming over is open for picks right now.
          </p>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-2.5 flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-xs ${
              feedback.type === 'ok'
                ? 'bg-[#ecfdf5] text-[#065f46]'
                : 'bg-[#fef2f2] text-[#991b1b]'
            }`}
          >
            {feedback.type === 'err' && <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* History */}
      <div>
        <h4 className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">
          Your Picks
        </h4>
        {!user ? (
          <p className="rounded-[4px] border border-dashed border-[#d1d5db] px-3 py-4 text-center text-xs text-[#6b7280]">
            Sign in to save over picks and track points.
          </p>
        ) : myPredictions.length === 0 ? (
          <p className="rounded-[4px] border border-dashed border-[#d1d5db] px-3 py-4 text-center text-xs text-[#6b7280]">
            No picks submitted yet.
          </p>
        ) : (
          <ul className="divide-y divide-[#eef1f4] rounded-[4px] border border-[#d9dfe6] bg-white">
            {myPredictions.slice(0, 8).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[#111827]">
                    I{p.innings} Ov {p.over}
                  </span>
                  <span className="ml-2 font-mono text-[11px] text-[#374151]">
                    {p.bucket}
                  </span>
                  {p.status === 'scored' && (
                    <span className="ml-1.5 font-mono text-[10px] text-[#6b7280]">
                      (actual {p.actualRuns})
                    </span>
                  )}
                </div>
                {p.status === 'scored' ? (
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      p.points === 10
                        ? 'text-[#007a5e]'
                        : p.points === 3
                        ? 'text-[#1d4ed8]'
                        : 'text-[#6b7280]'
                    }`}
                  >
                    +{p.points}
                  </span>
                ) : (
                  <span className="text-[10px] font-medium uppercase text-[#92400e]">
                    Pending
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
