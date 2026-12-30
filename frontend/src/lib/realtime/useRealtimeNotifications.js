import { useEffect, useRef } from 'react';
import { performRefresh } from '../api/axios.js';

const RECONNECT_DELAYS_MS = [3000, 6000, 12000, 25000];

export function useRealtimeNotifications({ enabled, onNotification, onReconnect }) {
  const onNotificationRef = useRef(onNotification);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onNotificationRef.current = onNotification;
  }, [onNotification]);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof window.EventSource !== 'function') {
      return undefined;
    }

    let disposed = false;
    let source = null;
    let retryTimer = null;
    let retryIndex = 0;
    let hasConnectedOnce = false;

    const closeSource = () => {
      if (source) {
        try {
          source.close();
        } catch {
          // Abaikan galat penutupan EventSource
        }
        source = null;
      }
    };

    const clearRetryTimer = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || document.visibilityState === 'hidden') return;
      clearRetryTimer();
      const delay = RECONNECT_DELAYS_MS[Math.min(retryIndex, RECONNECT_DELAYS_MS.length - 1)];
      retryIndex = Math.min(retryIndex + 1, RECONNECT_DELAYS_MS.length - 1);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (!disposed && document.visibilityState !== 'hidden') {
          connect();
        }
      }, delay);
    };

    const connect = () => {
      if (disposed) return;
      clearRetryTimer();
      closeSource();

      const es = new window.EventSource('/api/v1/notifications/stream', {
        withCredentials: true
      });
      source = es;

      es.addEventListener('connected', () => {
        if (disposed) return;
        retryIndex = 0;
        if (hasConnectedOnce) {
          onReconnectRef.current?.();
        }
        hasConnectedOnce = true;
      });

      es.addEventListener('notification', (event) => {
        if (disposed) return;
        try {
          const payload = JSON.parse(event.data);
          onNotificationRef.current?.(payload);
        } catch {
          // Abaikan payload event yang tidak valid
        }
      });

      es.addEventListener('error', () => {
        if (disposed || source !== es) return;
        closeSource();
        performRefresh()
          .catch(() => {})
          .finally(() => {
            if (!disposed) scheduleReconnect();
          });
      });
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.visibilityState === 'visible' && !source && !retryTimer) {
        connect();
      }
    };

    connect();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearRetryTimer();
      closeSource();
    };
  }, [enabled]);
}
