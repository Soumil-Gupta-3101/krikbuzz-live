import { useEffect, useRef, useState } from 'react';

const INITIAL_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 8000;
const WATCHDOG_MS = 8000;

/**
 * Subscribe to /ws?matchId=<id>&since=<lastSeq> with automatic exponential-backoff reconnect,
 * immediate offline/online detection, and an 8 s stale-connection watchdog.
 * @param {{
 *   matchId: string,
 *   enabled: boolean,
 *   initialLastSeq: number | null,
 *   onBall: (ball: any) => void,
 *   onEvent?: (msg: any) => void,
 * }} options
 * @returns {{ status: 'connected' | 'connecting' | 'reconnecting' | 'offline' }}
 */
export function useMatchSocket({ matchId, enabled, initialLastSeq, onBall, onEvent }) {
  const [status, setStatus] = useState(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting',
  );
  const lastSeqRef = useRef(initialLastSeq ?? 0);
  const onBallRef = useRef(onBall);
  onBallRef.current = onBall;
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (initialLastSeq !== null && initialLastSeq > lastSeqRef.current) {
      lastSeqRef.current = initialLastSeq;
    }
  }, [initialLastSeq]);

  useEffect(() => {
    if (!enabled) return undefined;

    let disposed = false;
    let ws = null;
    let reconnectTimer = null;
    let watchdogTimer = null;
    let backoffMs = INITIAL_BACKOFF_MS;
    let hasConnectedOnce = false;
    let socketGeneration = 0;

    function clearTimers() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    }

    function teardownSocket() {
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        try {
          ws.close();
        } catch {
          // ignore close error
        }
        ws = null;
      }
    }

    function resetWatchdog(gen) {
      if (watchdogTimer) clearTimeout(watchdogTimer);
      watchdogTimer = setTimeout(() => {
        if (disposed || gen !== socketGeneration) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          teardownSocket();
          setStatus('offline');
          return;
        }
        // No ball/message for 8 s -> drop stale socket and reconnect
        teardownSocket();
        setStatus('reconnecting');
        connect();
      }, WATCHDOG_MS);
    }

    function scheduleReconnect() {
      if (disposed || reconnectTimer) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('offline');
        return;
      }
      setStatus('reconnecting');
      const delay = backoffMs;
      backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    }

    function connect() {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        teardownSocket();
        clearTimers();
        setStatus('offline');
        return;
      }

      clearTimers();
      teardownSocket();

      const gen = ++socketGeneration;
      setStatus(hasConnectedOnce ? 'reconnecting' : 'connecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sinceParam = lastSeqRef.current !== null ? `&since=${lastSeqRef.current}` : '';
      const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}${sinceParam}`;

      const socket = new WebSocket(url);
      ws = socket;

      socket.onopen = () => {
        if (disposed || gen !== socketGeneration) return;
        hasConnectedOnce = true;
        backoffMs = INITIAL_BACKOFF_MS;
        setStatus('connected');
        resetWatchdog(gen);
      };

      socket.onmessage = (event) => {
        if (disposed || gen !== socketGeneration) return;
        resetWatchdog(gen);

        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg?.type === 'ball' && typeof msg.seq === 'number') {
          if (msg.seq <= lastSeqRef.current) {
            return;
          }
          lastSeqRef.current = msg.seq;
          onBallRef.current?.(msg);
        } else if (msg?.type) {
          onEventRef.current?.(msg);
        }
      };

      socket.onclose = () => {
        if (disposed || gen !== socketGeneration) return;
        if (watchdogTimer) {
          clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
        ws = null;
        scheduleReconnect();
      };

      socket.onerror = () => {
        if (disposed || gen !== socketGeneration) return;
        try {
          socket.close();
        } catch {
          // ignore
        }
      };
    }

    function handleOnline() {
      if (disposed) return;
      clearTimers();
      backoffMs = INITIAL_BACKOFF_MS;
      connect();
    }

    function handleOffline() {
      if (disposed) return;
      socketGeneration += 1;
      clearTimers();
      teardownSocket();
      setStatus('offline');
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      disposed = true;
      socketGeneration += 1;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearTimers();
      teardownSocket();
    };
  }, [matchId, enabled]);

  return { status };
}
