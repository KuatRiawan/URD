import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { createNotification } from '../services/notify.js';
import {
  closeAllSseConnections,
  getActiveSseClientCount,
  publishUserEvent,
  registerSseClient
} from '../services/realtime-sse.js';

function createMockRes() {
  const headers = {};
  const chunks = [];
  const res = {
    writableEnded: false,
    destroyed: false,
    headers,
    chunks,
    setHeader(k, v) {
      headers[k] = v;
    },
    flushHeaders() {},
    write(chunk) {
      chunks.push(String(chunk));
      return true;
    },
    end() {
      this.writableEnded = true;
    }
  };
  return res;
}

describe('Realtime SSE Hub & Notifications Stream', () => {
  afterEach(() => {
    closeAllSseConnections();
  });

  it('sets SSE headers, sends connected frame, isolates events per user, and enforces max connections', () => {
    const resA1 = createMockRes();
    const resB1 = createMockRes();

    const cleanupA1 = registerSseClient('user-a', resA1);
    const cleanupB1 = registerSseClient('user-b', resB1);

    expect(resA1.headers['Content-Type']).toBe('text/event-stream; charset=utf-8');
    expect(resA1.headers['Cache-Control']).toBe('no-cache, no-transform');
    expect(resA1.headers['X-Accel-Buffering']).toBe('no');
    expect(resA1.chunks.join('')).toContain('event: connected');
    expect(getActiveSseClientCount()).toBe(2);

    const delivered = publishUserEvent('user-a', 'notification', { id: 'n1', title: 'Halo A' });
    expect(delivered).toBe(1);
    expect(resA1.chunks.join('')).toContain('event: notification');
    expect(resA1.chunks.join('')).toContain('"Halo A"');
    expect(resB1.chunks.join('')).not.toContain('"Halo A"');

    // Membuka 5 koneksi tambahan untuk user-a membatasi total koneksi user-a maksimal 5
    for (let i = 0; i < 5; i += 1) {
      registerSseClient('user-a', createMockRes());
    }
    expect(resA1.writableEnded).toBe(true);
    expect(getActiveSseClientCount()).toBe(6); // 5 untuk user-a + 1 untuk user-b

    cleanupA1();
    cleanupB1();
    expect(getActiveSseClientCount()).toBe(5);

    closeAllSseConnections();
    expect(getActiveSseClientCount()).toBe(0);
  });

  it('delivers SSE notification to target user when createNotification commits', async () => {
    const stamp = Date.now();
    const { rows: users } = await query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active)
       VALUES
         ($1, '$2b$10$abcdefghijklmnopqrstuu', 'SSE User A', 'MARKETING', true),
         ($2, '$2b$10$abcdefghijklmnopqrstuu', 'SSE User B', 'MARKETING', true)
       RETURNING id`,
      [`sse.a.${stamp}@upayariksadaya.com`, `sse.b.${stamp}@upayariksadaya.com`]
    );
    const userA = users[0].id;
    const userB = users[1].id;

    const resA = createMockRes();
    const resB = createMockRes();
    registerSseClient(userA, resA);
    registerSseClient(userB, resB);

    const created = await createNotification({
      userId: userA,
      type: 'ORDER_NEW',
      title: 'Booking Baru SSE',
      body: 'PO uji SSE masuk',
      link: '/app/orders'
    });
    await new Promise((resolve) => setImmediate(resolve));

    const outputA = resA.chunks.join('');
    const outputB = resB.chunks.join('');
    expect(outputA).toContain('event: notification');
    expect(outputA).toContain(created.id);
    expect(outputA).toContain('Booking Baru SSE');
    expect(outputB).not.toContain(created.id);
  });

  it('rejects unauthenticated GET /api/v1/notifications/stream with 401', async () => {
    const res = await request(app).get('/api/v1/notifications/stream');
    expect(res.status).toBe(401);
  });
});
