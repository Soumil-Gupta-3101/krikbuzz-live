import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { fetchBalls, fetchMatch, simulateBalls } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useMatchSocket } from '../lib/useMatchSocket.js';
import { Scoreboard } from '../components/Scoreboard.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { EmptyState, ErrorState, LoadingState, OfflineBanner } from '../components/States.jsx';

export function Match() {
  const { id = 'demo' } = useParams();
  const { user, token } = useAuth();
  const [snapshot, setSnapshot] = useState(null);
  const [balls, setBalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState('');
  const [announcement, setAnnouncement] = useState('');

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

  const handleWsBall = useCallback((ball) => {
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      return [ball, ...prev].slice(0, 100);
    });

    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        score: ball.score,
        lastSeq: ball.seq,
      };
    });

    if (ball.wicket) {
      setAnnouncement(
        `Wicket! ${ball.wicket.playerOut} out (${ball.wicket.type}). Score ${ball.score.runs} for ${ball.score.wickets}.`,
      );
    } else if (ball.runsBat === 6) {
      setAnnouncement(
        `Six! ${ball.striker} hits 6. Score ${ball.score.runs} for ${ball.score.wickets}.`,
      );
    } else if (ball.runsBat === 4) {
      setAnnouncement(
        `Four! ${ball.striker} hits 4. Score ${ball.score.runs} for ${ball.score.wickets}.`,
      );
    } else if (ball.legal && ball.ball === 6) {
      setAnnouncement(
        `End of over ${ball.over}. Score ${ball.score.runs} for ${ball.score.wickets}.`,
      );
    }
  }, []);

  const { status: wsStatus } = useMatchSocket({
    matchId: id,
    enabled: Boolean(snapshot),
    initialLastSeq: snapshot?.lastSeq ?? null,
    onBall: handleWsBall,
  });

  async function handleSimulate() {
    if (!token) return;
    setSimulating(true);
    setSimError('');
    try {
      await simulateBalls(id, 1, token);
    } catch (err) {
      setSimError(err?.message || 'Unable to simulate ball');
    } finally {
      setSimulating(false);
    }
  }

  if (loading && !snapshot) {
    return <LoadingState rows={3} heightClass="h-32" />;
  }

  if (error && !snapshot) {
    return (
      <div className="space-y-4">
        <ErrorState message={error} onRetry={loadInitial} />
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
        >
          Back to matches
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {error && <ErrorState message={error} onRetry={loadInitial} />}

      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
        <Link to="/" className="text-[var(--secondary)] hover:underline">
          ← All matches
        </Link>
        <span
          className={
            wsStatus === 'connected' ? 'text-[var(--success)]' : 'text-[var(--warning)]'
          }
          aria-live="polite"
        >
          {wsStatus === 'connected'
            ? 'Live connected'
            : wsStatus === 'reconnecting'
              ? 'Reconnecting…'
              : 'Connecting…'}
        </span>
      </div>

      {wsStatus === 'reconnecting' && <OfflineBanner />}

      <Scoreboard
        match={snapshot.match}
        score={snapshot.score}
        batters={snapshot.batters}
        bowler={snapshot.bowler}
      />

      <div className="grid gap-6 md:grid-cols-5">
        <div className="md:col-span-3">
          <BallFeed
            balls={balls}
            emptyState={<EmptyState message="Waiting for the first ball" />}
          />
        </div>
        <aside className="space-y-4 md:col-span-2">
          {user?.role === 'admin' && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--text)]">Admin Controls</h2>
                <button
                  type="button"
                  disabled={simulating}
                  onClick={handleSimulate}
                  className="min-h-[44px] rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--primary-text)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secondary)]"
                >
                  {simulating ? 'Simulating…' : 'Simulate ball'}
                </button>
              </div>
              {simError && <p className="mt-2 text-sm text-[var(--error)]">{simError}</p>}
            </div>
          )}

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
