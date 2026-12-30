import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRealtimeNotifications } from './useRealtimeNotifications.js';

vi.mock('../api/axios.js', () => ({
  performRefresh: vi.fn().mockResolvedValue({})
}));

class MockEventSource {
  static instances = [];

  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.listeners = new Map();
    this.closed = false;
    MockEventSource.instances.push(this);
  }

  addEventListener(type, cb) {
    const list = this.listeners.get(type) || [];
    list.push(cb);
    this.listeners.set(type, list);
  }

  emit(type, data) {
    const event = { data };
    for (const cb of this.listeners.get(type) || []) {
      cb(event);
    }
  }

  close() {
    this.closed = true;
  }
}

describe('useRealtimeNotifications', () => {
  const originalEventSource = window.EventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    window.EventSource = MockEventSource;
  });

  afterEach(() => {
    window.EventSource = originalEventSource;
  });

  it('connects with credentials, dispatches notification and reconnect callbacks, and closes on unmount', () => {
    const onNotification = vi.fn();
    const onReconnect = vi.fn();

    const { unmount } = renderHook(() =>
      useRealtimeNotifications({ enabled: true, onNotification, onReconnect })
    );

    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0];
    expect(es.url).toBe('/api/v1/notifications/stream');
    expect(es.options).toEqual({ withCredentials: true });

    act(() => {
      es.emit('connected', '{"ok":true}');
    });
    expect(onReconnect).not.toHaveBeenCalled();

    act(() => {
      es.emit('notification', JSON.stringify({ id: 'n-1', title: 'Tugas Baru', body: 'Cek jadwal' }));
    });
    expect(onNotification).toHaveBeenCalledWith({ id: 'n-1', title: 'Tugas Baru', body: 'Cek jadwal' });

    act(() => {
      es.emit('connected', '{"ok":true}');
    });
    expect(onReconnect).toHaveBeenCalledTimes(1);

    unmount();
    expect(es.closed).toBe(true);
  });

  it('does not open EventSource when disabled', () => {
    renderHook(() =>
      useRealtimeNotifications({ enabled: false, onNotification: vi.fn() })
    );
    expect(MockEventSource.instances).toHaveLength(0);
  });
});
