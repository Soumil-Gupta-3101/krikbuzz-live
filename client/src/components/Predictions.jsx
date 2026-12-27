import { useState } from 'react';
import { Link } from 'react-router';

const BUCKETS = [
  { value: '0-5', label: '0–5 runs' },
  { value: '6-10', label: '6–10 runs' },
  { value: '11+', label: '11+ runs' },
];

/**
 * Over prediction panel.
 * @param {{
 *   openTargets: Array<{ innings: number, over: number }>,
 *   predictions: Array<any>,
 *   isSignedIn: boolean,
 *   onPredict: (target: { innings: number, over: number }, bucket: '0-5' | '6-10' | '11+') => Promise<void>,
 * }} props
 */
export function Predictions({ openTargets = [], predictions = [], isSignedIn, onPredict }) {
  const [submittingBucket, setSubmittingBucket] = useState(null);
  const [error, setError] = useState('');

  const activeTarget = openTargets[0] ?? null;
  const existingForActive = activeTarget
    ? predictions.find(
        (p) =>
          p.innings === activeTarget.innings &&
          p.over === activeTarget.over &&
          p.status === 'open',
      )
    : null;

  async function handlePick(bucket) {
    if (!activeTarget || submittingBucket) return;
    setError('');
    setSubmittingBucket(bucket);
    try {
      await onPredict(activeTarget, bucket);
    } catch (err) {
      setError(err?.message || 'Could not save prediction');
    } finally {
      setSubmittingBucket(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--text)]">
            {activeTarget
              ? `Innings ${activeTarget.innings} · Over ${activeTarget.over}`
              : 'Waiting for next over'}
          </h3>
          <span className="text-xs font-semibold text-[var(--muted)]">
            10 pts exact · 3 pts adjacent
          </span>
        </div>

        {!isSignedIn ? (
          <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--muted)]">
            <Link to="/login" className="font-semibold text-[var(--secondary)] hover:underline">
              Log in to take part
            </Link>{' '}
            in over predictions.
          </div>
        ) : !activeTarget ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            No open over right now. Next window opens automatically.
          </p>
        ) : existingForActive ? (
          <div className="mt-3 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary)]/10 p-3 text-sm">
            <p className="font-semibold text-[var(--success)]">
              Predicted: {existingForActive.bucket} runs
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Locks at first ball of Over {activeTarget.over}
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => (
              <button
                key={b.value}
                type="button"
                disabled={Boolean(submittingBucket)}
                onClick={() => handlePick(b.value)}
                className="min-h-[48px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 text-sm font-bold text-[var(--text)] transition-colors hover:border-[var(--primary)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
              >
                {submittingBucket === b.value ? 'Saving…' : b.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2 text-sm text-[var(--error)]">
            {error}
          </p>
        )}
      </div>

      {isSignedIn && predictions.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h4 className="text-sm font-bold text-[var(--text)]">Your Predictions</h4>
          <ul className="mt-2 space-y-2 text-sm">
            {predictions.slice(0, 8).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 border-b border-[var(--border)]/60 pb-1.5 last:border-none last:pb-0"
              >
                <span className="text-[var(--muted)]">
                  Inn {p.innings} · Ov {p.over} ({p.bucket})
                </span>
                <span
                  className={`tabular-nums font-semibold ${
                    p.status === 'scored'
                      ? p.points > 0
                        ? 'text-[var(--success)]'
                        : 'text-[var(--muted)]'
                      : p.status === 'void'
                        ? 'text-[var(--warning)]'
                        : 'text-[var(--secondary)]'
                  }`}
                >
                  {p.status === 'scored'
                    ? `+${p.points} pts`
                    : p.status === 'void'
                      ? 'Void'
                      : 'Open'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
