import { useEffect, useRef, useState } from 'react';
import { getWsUrl } from '../api.js';

/**
 * Native WebSocket hook with automatic reconnect & `?since=<lastSeq>` replay.
 */
export function useMatchSocket(matchId, initialSeq = 0, handlers = {}) {
  const [status, setStatus] = useState('connecting'); // connecting | live | reconnecting | offline
  const [lastSeq, setLastSeq] = useState(initialSeq);
  const [replayedInfo, setReplayedInfo] = useState(null);

  const lastSeqRef = useRef(initialSeq);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  // Keep ref in sync if initial hydration advances seq
  useEffect(() => {
    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
      setLastSeq(initialSeq);
    }
  }, [initialSeq]);

  // Reset seq tracker when switching matches
  useEffect(() => {
    lastSeqRef.current = initialSeq || 0;
    setLastSeq(initialSeq || 0);
  }, [matchId]);

  useEffect(() => {
    if (!matchId) return undefined;

    let ws = null;
    let closedByUser = false;
    let attempt = 0;
    let reconnectTimer = null;

    const connect = () => {
      if (closedByUser) return;
      if (!navigator.onLine) {
        setStatus('offline');
        return;
      }

      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
      const since = lastSeqRef.current;
      const url = getWsUrl(matchId, since);

      try {
        ws = new WebSocket(url);
      } catch {
        setStatus('offline');
        return;
      }

      ws.onopen = () => {
        attempt = 0;
        setStatus('live');
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        const h = handlersRef.current;
        switch (msg.type) {
          case 'connected':
            if (typeof msg.currentSeq === 'number' && msg.currentSeq > lastSeqRef.current && since === null) {
              lastSeqRef.current = msg.currentSeq;
              setLastSeq(msg.currentSeq);
            }
            break;
          case 'ball':
            if (msg.seq > lastSeqRef.current) {
              lastSeqRef.current = msg.seq;
              setLastSeq(msg.seq);
            }
            h.onBall?.(msg);
            break;
          case 'commentary':
            h.onCommentary?.(msg);
            break;
          case 'chat':
            h.onChat?.(msg.message);
            break;
          case 'prediction_scored':
            h.onPredictionScored?.(msg);
            break;
          case 'innings_summary':
            h.onInningsSummary?.(msg);
            break;
          case 'innings_start':
            h.onInningsStart?.(msg);
            break;
          case 'match_reset':
            h.onMatchReset?.(msg);
            break;
          case 'replay_complete':
            if (typeof msg.lastSeq === 'number' && msg.lastSeq > lastSeqRef.current) {
              lastSeqRef.current = msg.lastSeq;
              setLastSeq(msg.lastSeq);
            }
            if (msg.replayedCount > 0) {
              setReplayedInfo({ count: msg.replayedCount, at: Date.now() });
              setTimeout(() => setReplayedInfo(null), 4000);
            }
            break;
          default:
            break;
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        if (!navigator.onLine) {
          setStatus('offline');
          return;
        }
        setStatus('reconnecting');
        const delay = Math.min(8000, 1000 * 2 ** Math.min(attempt, 3));
        attempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const handleOnline = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      attempt = 1;
      connect();
    };
    const handleOffline = () => {
      setStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      closedByUser = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [matchId]);

  return { status, lastSeq, replayedInfo };
}
