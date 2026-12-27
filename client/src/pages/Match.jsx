import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { fetchBalls, fetchMatch } from '../lib/api.js';
import { Scoreboard } from '../components/Scoreboard.jsx';
import { BallFeed } from '../components/BallFeed.jsx';

export function Match() {
  const { id = 'demo' } = useParams();
  const [snapshot, setSnapshot] = useState(null);
  const [balls, setBalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [matchData, ballsData] = await Promise.all([fetchMatch(id), fetchBalls(id, 0)]);
      setSnapshot(matchData);
      const sortedDesc = [...(ballsData.balls ?? [])].sort((a, b) => b.seq - a.seq);
      setBalls(sortedDesc);
    } catch (err) {
      setError(err?.message || 'Unable to load match');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  if (loading && !snapshot) {
    return (
      <div aria-busy="true" className="space-y-4">
        <div className="h-40 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-24 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (error && !snapshot) {
    return (
      <div className="rounded-xl border border-[var(--error)]/40 bg-[var(--surface)] p-6">
        <p className="text-sm text-[var(--error)]">{error}</p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={loadInitial}
            className="min-h-[44px] rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-text)]"
          >
            Retry
          </button>
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
          >
            Back to matches
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Scoreboard
        match={snapshot.match}
        score={snapshot.score}
        batters={snapshot.batters}
        bowler={snapshot.bowler}
      />

      <div className="grid gap-6 md:grid-cols-5">
        <div className="md:col-span-3">
          <BallFeed balls={balls} />
        </div>
        <aside className="md:col-span-2">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">
            <h2 className="text-base font-bold text-[var(--text)]">Match Centre</h2>
            <p className="mt-1">
              Predictions, leaderboard, fan chat, and match Q&amp;A will appear here in upcoming
              phases.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
