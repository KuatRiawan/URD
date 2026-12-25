import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';
import {
  computeInspectorDuration,
  computeDinasDistributionDuration,
  computeDistributionDuration
} from '../services/duration-sla.js';
import { notifyRoles } from '../services/notify.js';

describe('Stage 4 — Manager (PIMPINAN / MANAGER) RBAC, Monitoring & SLA Suite', () => {
  const auth = (token) => ({ Authorization: `Bearer ${token}` });
  const sign = (user) =>
    jwt.sign(
      { sub: user.id, role: user.role, fullName: user.full_name, tokenVersion: 1 },
      env.jwtSecret,
      { expiresIn: '1h' }
    );

  let managerUser;
  let pimpinanUser;
  let adminUser;
  let managerToken;
  let pimpinanToken;
  let adminToken;

  beforeAll(async () => {
    const suffix = Date.now();
    const createUser = async (prefix, role, fullName) => {
      const { rows } = await query(
        `INSERT INTO users (email, password_hash, full_name, role, is_active)
         VALUES ($1, '$2b$10$abcdefghijklmnopqrstuu', $2, $3, true)
         ON CONFLICT (email) DO UPDATE SET is_active = true, role = $3
         RETURNING id, full_name, role`,
        [`${prefix}.${suffix}@upayariksadaya.com`, fullName, role]
      );
      return rows[0];
    };

    pimpinanUser = await createUser('mgr.stage4.p', 'PIMPINAN', 'Pimpinan QA Stage 4');
    managerUser = { ...pimpinanUser, role: 'MANAGER' };
    adminUser = await createUser('mgr.stage4.a', 'ADMIN_KANTOR', 'Admin QA Stage 4');

    managerToken = sign(managerUser);
    pimpinanToken = sign(pimpinanUser);
    adminToken = sign(adminUser);
  });

  it('1. Grants read-only monitoring access to both MANAGER and PIMPINAN and hides infra telemetry', async () => {
    const readEndpoints = [
      '/api/v1/dashboard/summary',
      '/api/v1/dashboard/work-queue',
      '/api/v1/orders',
      '/api/v1/schedules/activities',
      '/api/v1/lhpp',
      '/api/v1/lhpp/monitoring',
      '/api/v1/bap',
      '/api/v1/distributions',
      '/api/v1/suket',
      '/api/v1/suket/monitoring',
      '/api/v1/reminders',
      '/api/v1/audit-logs',
      '/api/v1/issues',
      '/api/v1/clients',
      '/api/v1/objects',
      '/api/v1/inspectors'
    ];

    for (const token of [managerToken, pimpinanToken]) {
      for (const ep of readEndpoints) {
        const res = await request(app).get(ep).set(auth(token));
        expect(res.status, `${ep} should return 200`).toBe(200);
      }

      const sumRes = await request(app).get('/api/v1/dashboard/summary').set(auth(token));
      expect(sumRes.body.systemInfo).toBeUndefined();
      expect(sumRes.body.metrics.totalBackups).toBeUndefined();
      expect(typeof sumRes.body.metrics.totalOrders).toBe('number');
      expect(typeof sumRes.body.metrics.overdueUnits).toBe('number');

      const sysRes = await request(app).get('/api/v1/system-settings').set(auth(token));
      expect(sysRes.status).toBe(200);
      expect(sysRes.body.systemInfo).toBeUndefined();
    }
  });

  it('2. Blocks ALL operational, administrative, and technical mutations for MANAGER and PIMPINAN (403)', async () => {
    const fakeId = '11111111-1111-4111-8111-111111111111';
    const forbiddenCalls = [
      ['get', '/api/v1/users'],
      ['post', '/api/v1/orders'],
      ['post', '/api/v1/inspections/templates'],
      ['post', `/api/v1/inspections/templates/${fakeId}/versions`],
      ['patch', `/api/v1/inspections/templates/versions/${fakeId}/validate`],
      ['post', `/api/v1/inspections/${fakeId}/reopen`],
      ['post', `/api/v1/lhpp/${fakeId}/admin-review`],
      ['post', `/api/v1/lhpp/${fakeId}/ak3-approve`],
      ['post', `/api/v1/lhpp/${fakeId}/ak3-return`],
      ['post', `/api/v1/lhpp-templates/${fakeId}/preview`],
      ['post', `/api/v1/bap/${fakeId}/share-log`],
      ['post', `/api/v1/bap/${fakeId}/finalize`],
      ['patch', `/api/v1/distributions/${fakeId}/status`],
      ['post', '/api/v1/reminders/run-check']
    ];

    for (const token of [managerToken, pimpinanToken]) {
      for (const [method, url] of forbiddenCalls) {
        const res = await request(app)[method](url).set(auth(token)).send({});
        expect(res.status, `${method.toUpperCase()} ${url} must be 403`).toBe(403);
      }
    }
  });

  it('3. Matches Inspector (1-10/11-20/>20) and Dinas (1-30/31-60/>60) SLA rules and stops clock when DITERIMA', () => {
    const base = new Date('2026-10-01T02:00:00Z');
    const plusDays = (n) => new Date(base.getTime() + n * 86400000);

    // Inspector thresholds
    expect(computeInspectorDuration({ inspectedAt: null, now: base }).color).toBe('neutral');
    expect(computeInspectorDuration({ inspectedAt: base, now: plusDays(10) }).color).toBe('green');
    expect(computeInspectorDuration({ inspectedAt: base, now: plusDays(11) }).color).toBe('yellow');
    expect(computeInspectorDuration({ inspectedAt: base, now: plusDays(20) }).color).toBe('yellow');
    expect(computeInspectorDuration({ inspectedAt: base, now: plusDays(21) }).color).toBe('red');

    // Dinas thresholds (open)
    expect(computeDinasDistributionDuration({ sentAt: null, status: 'BELUM_DIKIRIM', now: base }).color).toBe('neutral');
    expect(computeDinasDistributionDuration({ sentAt: base, status: 'DIKIRIM', now: plusDays(30) }).color).toBe('green');
    expect(computeDinasDistributionDuration({ sentAt: base, status: 'DIKIRIM', now: plusDays(31) }).color).toBe('yellow');
    expect(computeDinasDistributionDuration({ sentAt: base, status: 'DIKIRIM', now: plusDays(60) }).color).toBe('yellow');
    expect(computeDinasDistributionDuration({ sentAt: base, status: 'DIKIRIM', now: plusDays(61) }).color).toBe('red');

    // Completed distribution stops clock permanently (BUG-MGR-02)
    const dinasDone = computeDinasDistributionDuration({
      sentAt: base,
      status: 'DITERIMA',
      completedAt: plusDays(5),
      now: plusDays(120)
    });
    expect(dinasDone.stopped).toBe(true);
    expect(dinasDone.days).toBe(5);
    expect(dinasDone.color).toBe('green');

    const clientDone = computeDistributionDuration({
      sentAt: base,
      status: 'DITERIMA',
      completedAt: plusDays(3),
      now: plusDays(90)
    });
    expect(clientDone.stopped).toBe(true);
    expect(clientDone.days).toBe(3);
    expect(clientDone.color).toBe('green');
  });

  it('4. Returns identical LHPP monitoring data for MANAGER and ADMIN_KANTOR', async () => {
    const [mgrRes, admRes] = await Promise.all([
      request(app).get('/api/v1/lhpp/monitoring').set(auth(managerToken)),
      request(app).get('/api/v1/lhpp/monitoring').set(auth(adminToken))
    ]);
    expect(mgrRes.status).toBe(200);
    expect(admRes.status).toBe(200);
    expect(mgrRes.body.total).toBe(admRes.body.total);
    expect(mgrRes.body.summary).toEqual(admRes.body.summary);
  });

  it('5. Expands PIMPINAN alias in notifyRoles() so MANAGER receives notifications & validates audit-log dates', async () => {
    // Verify MANAGER alias in notifyRoles({ roles: ['MANAGER'] }) notifies active PIMPINAN DB users
    const marker = `Stage4-Notify-${Date.now()}`;
    await notifyRoles({
      roles: ['MANAGER'],
      type: 'TEST_MANAGER_ALIAS',
      title: marker,
      body: 'Verifikasi ekspansi alias MANAGER -> PIMPINAN'
    });

    const { rows } = await query(
      `SELECT user_id FROM notifications WHERE title = $1 AND user_id = $2`,
      [marker, pimpinanUser.id]
    );
    expect(rows.length).toBeGreaterThanOrEqual(1);

    // Invalid date on audit-logs returns 400 instead of 500
    const badDate = await request(app)
      .get('/api/v1/audit-logs?from=not-a-date')
      .set(auth(managerToken));
    expect(badDate.status).toBe(400);
  });
});
