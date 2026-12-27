import { useEffect, useRef, useState } from 'react';

const INITIAL_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 8000;

/**
 * Subscribe to /ws?matchId=<id>&since=<lastSeq> with automatic exponential-backoff reconnect.
 * @param {{
 *   matchId: string,
 *   enabled: boolean,
 *   initialLastSeq: number | null,
 *   onBall: (ball: any) => void,
 * }} options
 */
export function useMatchSocket({ matchId, enabled, initialLastSeq, onBall, onEvent }) {
  const [status, setStatus] = useState('connecting');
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
    let backoffMs = INITIAL_BACKOFF_MS;
    let hasConnectedOnce = false;

    function connect() {
      if (disposed) return;
      setStatus(hasConnectedOnce ? 'reconnecting' : 'connecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sinceParam = lastSeqRef.current !== null ? `&since=${lastSeqRef.current}` : '';
      const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}${sinceParam}`;

      ws = new WebSocket(url);

      ws.onopen = () => {
        if (disposed) return;
        hasConnectedOnce = true;
        backoffMs = INITIAL_BACKOFF_MS;
        setStatus('connected');
      };

      ws.onmessage = (event) => {
        if (disposed) return;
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

      ws.onclose = () => {
        if (disposed) return;
        setStatus('reconnecting');
        const delay = backoffMs;
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    }

    function handleOnline() {
      if (disposed) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        backoffMs = INITIAL_BACKOFF_MS;
        connect();
      }
    }

    function handleOffline() {
      if (!disposed) {
        setStatus('reconnecting');
      }
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      disposed = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [matchId, enabled]);

  return { status };
}
