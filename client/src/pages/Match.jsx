import { useCallback, useEffect, useRef, useState } from 'react';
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
import { formatSavedTime, loadOfflineMatch, saveOfflineMatch } from '../lib/offlineCache.js';
import { Scoreboard } from '../components/Scoreboard.jsx';
import { ThisOver } from '../components/ThisOver.jsx';
import { PlayerCards } from '../components/PlayerCards.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { Predictions } from '../components/Predictions.jsx';
import { Leaderboard } from '../components/Leaderboard.jsx';
import { Chat } from '../components/Chat.jsx';
import { Ask } from '../components/Ask.jsx';
import { BroadcastEffects } from '../components/BroadcastEffects.jsx';
import { EmptyState, ErrorState, LoadingState, OfflineBanner } from '../components/States.jsx';

/**
 * Determine whether a live innings-2 ball ended the match, and compute the exact result.
 * @param {any} ball
 * @param {{ teamA: string, teamB: string }} match
 */
function computeMatchWinEvent(ball, match) {
  if (!ball || ball.innings !== 2 || ball.score?.target === null || ball.score?.target === undefined) {
    return null;
  }
  const { runs, wickets, target } = ball.score;
  if (runs >= target) {
    const wicketsLeft = 10 - wickets;
    return {
      kind: 'win',
      title: `${match.teamB} win!`,
      subtitle: `Won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'} (chased ${target})`,
    };
  }
  const isAllOut = wickets >= 10;
  const isFinalBall = ball.legal && ball.over === 20 && ball.ball === 6;
  if (!isAllOut && !isFinalBall) {
    return null;
  }
  const margin = target - 1 - runs;
  if (margin === 0) {
    return {
      kind: 'win',
      title: 'Match Tied!',
      subtitle: `Both sides finished on ${runs}`,
    };
  }
  return {
    kind: 'win',
    title: `${match.teamA} win!`,
    subtitle: `Won by ${margin} run${margin === 1 ? '' : 's'}`,
  };
}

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
  const [broadcastEvent, setBroadcastEvent] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [isOfflineMode, setIsOfflineMode] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  // Track initial seq so effects never fire on initial load or replay.
  const initialSeqRef = useRef(null);
  const matchRef = useRef(null);
  matchRef.current = snapshot?.match ?? null;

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
      initialSeqRef.current = matchData.lastSeq ?? 0;
      setSnapshot(matchData);
      const sortedDesc = [...(ballsData.balls ?? [])].sort((a, b) => b.seq - a.seq);
      setBalls(sortedDesc);
      setLeaderboard(lbData.leaderboard ?? []);
      setChatMessages(chatData.messages ?? []);
      setIsOfflineMode(false);
      setLastUpdatedAt(saveOfflineMatch(id, { snapshot: matchData, balls: sortedDesc }));
    } catch (err) {
      const cached = loadOfflineMatch(id);
      if (cached) {
        initialSeqRef.current = cached.snapshot.lastSeq ?? 0;
        setSnapshot(cached.snapshot);
        setBalls(cached.balls ?? []);
        setLastUpdatedAt(cached.savedAt);
        setIsOfflineMode(true);
      } else {
        setError(err?.message || 'Unable to load match');
      }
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
    let isNew = false;
    let updatedSnapshot = null;
    let updatedBalls = null;
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      isNew = true;
      updatedBalls = [ball, ...prev].slice(0, 100);
      return updatedBalls;
    });

    setSnapshot((prev) => {
      if (!prev) return prev;
      if (ball.seq <= (prev.lastSeq ?? 0)) return prev;
      updatedSnapshot = {
        ...prev,
        score: ball.score,
        batters: Array.isArray(ball.batters) && ball.batters.length > 0 ? ball.batters : prev.batters,
        bowler: ball.bowler && typeof ball.bowler === 'object' ? ball.bowler : prev.bowler,
        lastSeq: ball.seq,
      };
      return updatedSnapshot;
    });

    if (isNew && updatedSnapshot) {
      setIsOfflineMode(false);
      setLastUpdatedAt(
        saveOfflineMatch(id, {
          snapshot: updatedSnapshot,
          balls: updatedBalls ?? [],
        }),
      );
    }

    const isLiveNew =
      initialSeqRef.current !== null && ball.seq > initialSeqRef.current;

    if (isLiveNew && matchRef.current) {
      const winEvent = computeMatchWinEvent(ball, matchRef.current);
      if (winEvent) {
        setBroadcastEvent(winEvent);
        setAnnouncement(`${winEvent.title} ${winEvent.subtitle}`);
        return;
      }
      if (ball.wicket) {
        const outBatter = ball.batters?.find((b) => b.name === ball.wicket.playerOut);
        const detail = outBatter
          ? `${outBatter.runs} (${outBatter.balls}) · ${ball.wicket.type}`
          : ball.wicket.type;
        setBroadcastEvent({
          kind: 'wicket',
          title: 'WICKET!',
          subtitle: ball.wicket.playerOut,
          detail,
        });
      } else if (ball.runsBat === 6) {
        setBroadcastEvent({
          kind: 'six',
          title: 'SIX!',
          subtitle: `${ball.striker} launches it over the ropes!`,
        });
      } else if (ball.runsBat === 4) {
        setBroadcastEvent({
          kind: 'four',
          title: 'FOUR!',
          subtitle: `${ball.striker} finds the boundary!`,
        });
      }
    }

    if (isNew || isLiveNew) {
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

  useEffect(() => {
    if (wsStatus === 'connected') {
      setIsOfflineMode(false);
    } else if (wsStatus === 'reconnecting' && typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOfflineMode(true);
    }
  }, [wsStatus]);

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

  function handleTabKeyDown(e, tabs, current, setter) {
    const idx = tabs.findIndex((t) => t.id === current);
    if (idx === -1) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setter(tabs[(idx + 1) % tabs.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setter(tabs[(idx - 1 + tabs.length) % tabs.length].id);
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
          className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--text)]"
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

  const currentInnings = balls[0]?.innings ?? (snapshot.score.target ? 2 : 1);

  return (
    <div className="space-y-4">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      <BroadcastEffects event={broadcastEvent} onDismiss={() => setBroadcastEvent(null)} />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 z-50 rounded-xl border border-[var(--pitch)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold text-[var(--pitch)] shadow-lg md:bottom-4"
        >
          {toast}
        </div>
      )}

      {error && <ErrorState message={error} onRetry={loadInitial} />}

      <div className="flex items-center justify-between gap-2 text-xs font-bold">
        <Link
          to="/"
          className="text-[var(--primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          ← All matches
        </Link>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 ${
            wsStatus === 'connected'
              ? 'bg-[var(--pitch)]/10 text-[var(--pitch)]'
              : 'bg-[var(--gold)]/30 text-[#1F2937]'
          }`}
          aria-live="polite"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              wsStatus === 'connected' ? 'bg-[var(--pitch)]' : 'bg-[var(--warning)]'
            }`}
            aria-hidden="true"
          />
          {wsStatus === 'connected'
            ? 'Live connected'
            : wsStatus === 'reconnecting'
              ? 'Reconnecting…'
              : 'Connecting…'}
        </span>
      </div>

      {(isOfflineMode || wsStatus === 'reconnecting') && (
        <OfflineBanner
          message={
            isOfflineMode || lastUpdatedAt
              ? `Offline, last updated ${formatSavedTime(lastUpdatedAt)}`
              : 'Reconnecting… Live feed stays visible and will catch up.'
          }
        />
      )}

      <Scoreboard
        match={snapshot.match}
        score={snapshot.score}
        innings={currentInnings}
        isOffline={isOfflineMode || wsStatus === 'reconnecting'}
      />

      {user?.role === 'admin' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">Admin Controls</h2>
              <p className="text-xs text-[var(--muted)]">Advance the live match simulation</p>
            </div>
            <button
              type="button"
              disabled={simulating}
              onClick={handleSimulate}
              className="min-h-[44px] rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              {simulating ? 'Simulating…' : 'Simulate ball'}
            </button>
          </div>
          {simError && <p className="mt-2 text-sm font-medium text-[var(--wicket)]">{simError}</p>}
        </div>
      )}

      {/* Mobile content (< 768px) */}
      <div className="space-y-4 md:hidden">
        {mobileTab === 'feed' && (
          <div className="space-y-4">
            <ThisOver balls={balls} innings={currentInnings} />
            <PlayerCards batters={snapshot.batters} bowler={snapshot.bowler} />
            <BallFeed
              balls={balls}
              emptyState={<EmptyState message="Waiting for the first ball" />}
            />
          </div>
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
            currentUserId={user?.id}
            onSend={handleSendChat}
          />
        )}
        {mobileTab === 'ask' && <Ask isSignedIn={Boolean(user)} onAsk={handleAsk} />}
        {mobileTab === 'ranks' && (
          <Leaderboard leaderboard={leaderboard} currentUserId={user?.id} />
        )}
      </div>

      {/* Mobile fixed bottom tabs (< 768px) */}
      <nav
        aria-label="Match sections"
        role="tablist"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[var(--border)] bg-[var(--surface)] px-1 py-1.5 shadow-lg md:hidden"
      >
        {mobileTabs.map((t) => {
          const selected = mobileTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setMobileTab(t.id)}
              onKeyDown={(e) => handleTabKeyDown(e, mobileTabs, mobileTab, setMobileTab)}
              className={`min-h-[44px] flex-1 rounded-xl px-1 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                selected
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* Desktop 2-column layout (>= 768px) */}
      <div className="hidden gap-6 md:grid md:grid-cols-5">
        <div className="space-y-4 md:col-span-3">
          <ThisOver balls={balls} innings={currentInnings} />
          <PlayerCards batters={snapshot.batters} bowler={snapshot.bowler} />
          <BallFeed
            balls={balls}
            emptyState={<EmptyState message="Waiting for the first ball" />}
          />
        </div>
        <aside className="space-y-4 md:col-span-2">
          <div
            role="tablist"
            aria-label="Match interactions"
            className="flex gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5"
          >
            {sideTabs.map((t) => {
              const selected = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(t.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, sideTabs, activeTab, setActiveTab)}
                  className={`min-h-[40px] flex-1 rounded-xl px-3 py-1.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                    selected
                      ? 'bg-[var(--primary)] text-white'
                      : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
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
              currentUserId={user?.id}
              onSend={handleSendChat}
            />
          )}
          {activeTab === 'ask' && <Ask isSignedIn={Boolean(user)} onAsk={handleAsk} />}
          {activeTab === 'ranks' && (
            <Leaderboard leaderboard={leaderboard} currentUserId={user?.id} />
          )}
        </aside>
      </div>
    </div>
  );
}
