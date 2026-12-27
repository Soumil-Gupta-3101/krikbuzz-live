import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  askMatch,
  createPrediction,
  fetchBalls,
  fetchChat,
  fetchLeaderboard,
  fetchMatch,
  fetchMyPredictions,
  sendChatMessage,
  simulateBalls,
} from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useMatchSocket } from '../lib/useMatchSocket.js';
import { Scoreboard } from '../components/Scoreboard.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { Predictions } from '../components/Predictions.jsx';
import { Leaderboard } from '../components/Leaderboard.jsx';
import { Chat } from '../components/Chat.jsx';
import { Ask } from '../components/Ask.jsx';
import { EmptyState, ErrorState, LoadingState, OfflineBanner } from '../components/States.jsx';

export function Match() {
  const { id = 'demo' } = useParams();
  const { user, token } = useAuth();
  const [snapshot, setSnapshot] = useState(null);
  const [balls, setBalls] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [activeTab, setActiveTab] = useState('predict');
  const [mobileTab, setMobileTab] = useState('feed');
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [matchData, ballsData, lbData, chatData] = await Promise.all([
        fetchMatch(id),
        fetchBalls(id, 0),
        fetchLeaderboard(id),
        fetchChat(id),
      ]);
      setSnapshot(matchData);
      const sortedDesc = [...(ballsData.balls ?? [])].sort((a, b) => b.seq - a.seq);
      setBalls(sortedDesc);
      setLeaderboard(lbData.leaderboard ?? []);
      setChatMessages(chatData.messages ?? []);
    } catch (err) {
      setError(err?.message || 'Unable to load match');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    fetchMyPredictions(id, token)
      .then((data) => setMyPredictions(data.predictions ?? []))
      .catch(() => {});
  }, [id, token]);

  const handleWsBall = useCallback((ball) => {
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      return [ball, ...prev].slice(0, 100);
    });

    setSnapshot((prev) => {
      if (!prev) return prev;
      if (ball.seq <= (prev.lastSeq ?? 0)) return prev;
      return {
        ...prev,
        score: ball.score,
        batters: Array.isArray(ball.batters) && ball.batters.length > 0 ? ball.batters : prev.batters,
        bowler: ball.bowler && typeof ball.bowler === 'object' ? ball.bowler : prev.bowler,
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

  const handleWsEvent = useCallback(
    (msg) => {
      if (msg.type === 'prediction_window') {
        setSnapshot((prev) => (prev ? { ...prev, openTargets: msg.openTargets ?? [] } : prev));
      } else if (msg.type === 'leaderboard') {
        setLeaderboard(msg.leaderboard ?? []);
        if (token) {
          fetchMyPredictions(id, token)
            .then((data) => setMyPredictions(data.predictions ?? []))
            .catch(() => {});
        }
      } else if (msg.type === 'chat' && msg.message) {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.message.id)) return prev;
          return [...prev, msg.message].slice(-100);
        });
      }
    },
    [id, token],
  );

  const { status: wsStatus } = useMatchSocket({
    matchId: id,
    enabled: Boolean(snapshot),
    initialLastSeq: snapshot?.lastSeq ?? null,
    onBall: handleWsBall,
    onEvent: handleWsEvent,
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

  async function handlePredict(target, bucket) {
    if (!token) return;
    const res = await createPrediction(
      id,
      { innings: target.innings, over: target.over, bucket },
      token,
    );
    if (res?.prediction) {
      setMyPredictions((prev) => [res.prediction, ...prev]);
      setToast('Prediction saved');
      setTimeout(() => setToast(''), 3000);
    }
  }

  async function handleSendChat(text) {
    if (!token) return;
    const res = await sendChatMessage(id, text, token);
    if (res?.message) {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message].slice(-100);
      });
    }
  }

  async function handleAsk(question) {
    if (!token) return { answer: '' };
    return askMatch(id, question, token);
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

  const sideTabs = [
    { id: 'predict', label: 'Predict' },
    { id: 'chat', label: 'Chat' },
    { id: 'ask', label: 'Ask' },
    { id: 'ranks', label: 'Ranks' },
  ];

  const mobileTabs = [
    { id: 'feed', label: 'Feed' },
    { id: 'predict', label: 'Predict' },
    { id: 'chat', label: 'Chat' },
    { id: 'ask', label: 'Ask' },
    { id: 'ranks', label: 'Ranks' },
  ];

  return (
    <div className="space-y-4">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-50 rounded-lg border border-[var(--success)]/40 bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--success)] shadow-lg"
        >
          {toast}
        </div>
      )}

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

      {/* Mobile tabs (< 768px) */}
      <div className="md:hidden">
        <div role="tablist" aria-label="Match sections" className="flex gap-2 border-b border-[var(--border)] pb-2">
          {mobileTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={mobileTab === t.id}
              onClick={() => setMobileTab(t.id)}
              className={`min-h-[40px] flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${
                mobileTab === t.id
                  ? 'bg-[var(--primary)] text-[var(--primary-text)]'
                  : 'bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="mt-4">
          {mobileTab === 'feed' && (
            <BallFeed
              balls={balls}
              emptyState={<EmptyState message="Waiting for the first ball" />}
            />
          )}
          {mobileTab === 'predict' && (
            <Predictions
              openTargets={snapshot.openTargets}
              predictions={myPredictions}
              isSignedIn={Boolean(user)}
              onPredict={handlePredict}
            />
          )}
          {mobileTab === 'chat' && (
            <Chat
              messages={chatMessages}
              isSignedIn={Boolean(user)}
              onSend={handleSendChat}
            />
          )}
          {mobileTab === 'ask' && (
            <Ask isSignedIn={Boolean(user)} onAsk={handleAsk} />
          )}
          {mobileTab === 'ranks' && (
            <Leaderboard leaderboard={leaderboard} currentUserId={user?.id} />
          )}
        </div>
      </div>

      {/* Desktop 2-column layout (>= 768px) */}
      <div className="hidden gap-6 md:grid md:grid-cols-5">
        <div className="md:col-span-3">
          <BallFeed
            balls={balls}
            emptyState={<EmptyState message="Waiting for the first ball" />}
          />
        </div>
        <aside className="space-y-4 md:col-span-2">
          <div role="tablist" aria-label="Match interactions" className="flex gap-2">
            {sideTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[40px] flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  activeTab === t.id
                    ? 'bg-[var(--primary)] text-[var(--primary-text)]'
                    : 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'predict' && (
            <Predictions
              openTargets={snapshot.openTargets}
              predictions={myPredictions}
              isSignedIn={Boolean(user)}
              onPredict={handlePredict}
            />
          )}
          {activeTab === 'chat' && (
            <Chat
              messages={chatMessages}
              isSignedIn={Boolean(user)}
              onSend={handleSendChat}
            />
          )}
          {activeTab === 'ask' && (
            <Ask isSignedIn={Boolean(user)} onAsk={handleAsk} />
          )}
          {activeTab === 'ranks' && (
            <Leaderboard leaderboard={leaderboard} currentUserId={user?.id} />
          )}
        </aside>
      </div>
    </div>
  );
}
