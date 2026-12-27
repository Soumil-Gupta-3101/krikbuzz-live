import { useState } from 'react';
import { Link } from 'react-router';

const BUCKETS = [
  { value: '0-5', label: '0–5', sub: 'Low scoring' },
  { value: '6-10', label: '6–10', sub: 'Steady over' },
  { value: '11+', label: '11+', sub: 'Big over' },
];

/**
 * Over prediction panel with 3 large choice cards and locked state.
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
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[var(--text)]">
              {activeTarget
                ? `Predict Over ${activeTarget.over}`
                : 'Waiting for next over'}
            </h3>
            <p className="text-xs text-[var(--muted)]">
              {activeTarget
                ? `Innings ${activeTarget.innings} · 10 pts exact, 3 pts adjacent`
                : 'Next window opens automatically'}
            </p>
          </div>
          {activeTarget && (
            <span className="rounded-full bg-[var(--primary)]/10 px-2.5 py-1 text-xs font-bold text-[var(--primary)]">
              {existingForActive ? 'LOCKED IN' : 'OPEN'}
            </span>
          )}
        </div>

        {!isSignedIn ? (
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--muted)]">
            <Link to="/login" className="font-bold text-[var(--primary)] hover:underline">
              Log in to take part
            </Link>{' '}
            in over predictions.
          </div>
        ) : !activeTarget ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            No open over right now.
          </p>
        ) : existingForActive ? (
          <div className="mt-3 rounded-xl border-2 border-[var(--pitch)] bg-[var(--pitch)]/10 p-3.5 text-sm">
            <p className="font-bold text-[var(--pitch)]">
              Locked: {existingForActive.bucket} runs
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Scores automatically at the end of Over {activeTarget.over}.
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {BUCKETS.map((b) => (
              <button
                key={b.value}
                type="button"
                disabled={Boolean(submittingBucket)}
                onClick={() => handlePick(b.value)}
                className="flex min-h-[72px] flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2.5 text-center transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary)]/5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                <span className="tabular-nums text-base font-extrabold text-[var(--text)]">
                  {submittingBucket === b.value ? '…' : b.label}
                </span>
                <span className="mt-0.5 text-[11px] font-medium text-[var(--muted)]">{b.sub}</span>
              </button>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2 text-sm font-medium text-[var(--wicket)]">
            {error}
          </p>
        )}
      </div>

      {isSignedIn && predictions.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h4 className="text-sm font-bold text-[var(--text)]">Your Recent Predictions</h4>
          <ul className="mt-2.5 divide-y divide-[var(--border)]/70 text-sm">
            {predictions.slice(0, 8).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
              >
                <span className="text-[var(--muted)]">
                  Inn {p.innings} · Ov {p.over} ({p.bucket})
                </span>
                <span
                  className={`tabular-nums font-bold ${
                    p.status === 'scored'
                      ? p.points > 0
                        ? 'text-[var(--pitch)]'
                        : 'text-[var(--muted)]'
                      : p.status === 'void'
                        ? 'text-[var(--warning)]'
                        : 'text-[var(--primary)]'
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
