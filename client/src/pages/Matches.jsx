import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchMatches } from '../lib/api.js';
import { TeamBadge } from '../components/Scoreboard.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';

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
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-[var(--text)]">Live Matches</h1>
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          Match Centre
        </span>
      </div>

      {loading && matches.length === 0 && <LoadingState rows={1} heightClass="h-32" />}

      {error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && matches.length === 0 && (
        <EmptyState message="No live matches available right now." />
      )}

      <div className="grid gap-4">
        {matches.map((m) => (
          <Link
            key={m.id}
            to={`/match/${m.id}`}
            className="block rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm transition-colors hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pitch)]/10 px-2.5 py-0.5 text-xs font-bold uppercase text-[var(--pitch)]">
                <span className="h-2 w-2 rounded-full bg-[var(--pitch)]" aria-hidden="true" />
                {m.status}
              </span>
              <span className="tabular-nums text-xs font-semibold text-[var(--muted)]">
                CRR {m.score.runRate.toFixed(2)}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <TeamBadge name={m.teamA} variant="a" />
                <div>
                  <h2 className="text-lg font-bold text-[var(--text)]">{m.title}</h2>
                  <p className="text-xs font-medium text-[var(--muted)]">
                    Tap to watch live ball-by-ball, predict, and chat
                  </p>
                </div>
              </div>

              <div className="text-right tabular-nums">
                <p className="text-2xl font-extrabold text-[var(--text)]">
                  {m.score.runs}/{m.score.wickets}
                </p>
                <p className="text-xs font-bold text-[var(--muted)]">({m.score.overs} ov)</p>
              </div>
            </div>

            <p className="mt-4 text-sm font-bold text-[var(--primary)]">Open Match Centre →</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
