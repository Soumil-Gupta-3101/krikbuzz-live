import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchMatches } from '../lib/api.js';

export function Matches() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMatches();
      setMatches(data.matches ?? []);
    } catch (err) {
      setError(err?.message || 'Unable to load matches');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[var(--text)]">Live Matches</h1>

      {loading && (
        <div
          aria-busy="true"
          className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)]"
        />
      )}

      {!loading && error && (
        <div className="rounded-xl border border-[var(--error)]/40 bg-[var(--surface)] p-4 text-sm">
          <p className="text-[var(--error)]">{error}</p>
          <button
            type="button"
            onClick={load}
            className="mt-3 min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 font-semibold text-[var(--text)]"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && matches.length === 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
          No live matches available right now.
        </div>
      )}

      <div className="grid gap-4">
        {matches.map((m) => (
          <Link
            key={m.id}
            to={`/match/${m.id}`}
            className="block rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--success)]">
                {m.status}
              </span>
              <span className="tabular-nums text-sm font-bold text-[var(--accent)]">
                {m.score.runs}/{m.score.wickets} ({m.score.overs})
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-[var(--text)]">{m.title}</h2>
            <p className="mt-1 text-sm text-[var(--secondary)]">Open Match Centre →</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
