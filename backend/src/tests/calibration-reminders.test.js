import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { calibrationDispatchUuid } from '../services/calibration-tools.js';
import { dispatchDueReminders } from '../modules/reminders/routes.js';
import { seedDatabase } from '../../seeds/seed.js';

const TEST_PW = 'TestPassURD2026!';

async function loginAs(email, password) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.accessToken;
}

describe('Calibration tool expiration visibility & reminders for Manager', () => {
  let managerToken;
  let adminToken;
  let superToken;
  let originalCalibrationRow = null;
  const expiredToolCode = 'CAL-MGR-EXP-01';
  const validToolCode = 'CAL-MGR-OK-02';
  const testTools = [
    {
      code: expiredToolCode,
      name: 'QA Earth Tester Kedaluwarsa',
      brand: 'Kyoritsu QA',
      serialNo: 'QA-ET-01',
      category: 'ILPP',
      certNo: 'KAL-QA-EXP-001',
      calibrationLab: 'Lab Kalibrasi QA',
      calibratedAt: '2024-01-01',
      validUntil: '2025-01-01'
    },
    {
      code: validToolCode,
      name: 'QA Thickness Gauge Aktif',
      brand: 'Olympus QA',
      serialNo: 'QA-TG-02',
      category: 'PAA',
      certNo: 'KAL-QA-OK-002',
      calibrationLab: 'Lab Kalibrasi QA',
      calibratedAt: '2026-06-01',
      validUntil: '2028-06-01'
    }
  ];

  beforeAll(async () => {
    await seedDatabase({ password: TEST_PW });
    managerToken = await loginAs('pimpinan@upayariksadaya.com', TEST_PW);
    adminToken = await loginAs('admin.kantor@upayariksadaya.com', TEST_PW);
    superToken = await loginAs('admin.sistem@upayariksadaya.com', TEST_PW);

    const existing = await query(`SELECT value, description, updated_by FROM system_settings WHERE key = 'calibration_tools'`);
    originalCalibrationRow = existing.rows[0] || null;

    await query(
      `INSERT INTO system_settings (key, value, description, updated_by, updated_at)
       VALUES ('calibration_tools', $1, 'QA Calibration Tools', NULL, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [JSON.stringify({ items: testTools })]
    );

    const targetId = calibrationDispatchUuid(expiredToolCode, '2025-01-01');
    await query(`DELETE FROM reminder_dispatches WHERE target_type = 'KALIBRASI' AND target_id = $1`, [targetId]);
    await query(`DELETE FROM notifications WHERE type LIKE 'REMINDER_KALIBRASI_%' AND body LIKE $1`, [`%${expiredToolCode}%`]);
  });

  afterAll(async () => {
    const targetId = calibrationDispatchUuid(expiredToolCode, '2025-01-01');
    await query(`DELETE FROM reminder_dispatches WHERE target_type = 'KALIBRASI' AND target_id = $1`, [targetId]);
    await query(`DELETE FROM notifications WHERE type LIKE 'REMINDER_KALIBRASI_%' AND body LIKE $1`, [`%${expiredToolCode}%`]);

    if (originalCalibrationRow) {
      await query(
        `UPDATE system_settings SET value = $1, description = $2, updated_by = $3, updated_at = now() WHERE key = 'calibration_tools'`,
        [originalCalibrationRow.value, originalCalibrationRow.description, originalCalibrationRow.updated_by]
      );
    } else {
      await query(`DELETE FROM system_settings WHERE key = 'calibration_tools'`);
    }
  });

  it('returns calibrationItems and calibrationSummary in GET /api/v1/reminders for Manager', async () => {
    const res = await request(app)
      .get('/api/v1/reminders')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.calibrationItems)).toBe(true);
    expect(res.body.calibrationSummary).toMatchObject({
      total: 2,
      expired: 1,
      valid: 1,
      needsAttention: 1
    });
    expect(res.body.calibrationItems[0].code).toBe(expiredToolCode);
    expect(res.body.calibrationItems[0].validityStatus).toBe('EXPIRED');
    expect(res.body.calibrationItems[1].code).toBe(validToolCode);
    expect(res.body.calibrationItems[1].validityStatus).toBe('VALID');
  });

  it('includes calibration metrics and tools in Manager dashboard summary', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.metrics.calibrationTotal).toBe(2);
    expect(res.body.metrics.calibrationExpired).toBe(1);
    expect(res.body.metrics.calibrationNeedsAttention).toBe(1);
    expect(res.body.calibrationTools[0].code).toBe(expiredToolCode);
  });

  it('dispatches idempotent KALIBRASI reminder notifications to Manager/Pimpinan', async () => {
    const first = await dispatchDueReminders();
    const calEvents = first.filter((d) => d.targetType === 'KALIBRASI' && d.targetId === expiredToolCode);
    expect(calEvents.length).toBe(1);
    expect(calEvents[0].stage).toBe('H0');

    const notifRes = await query(
      `SELECT n.type, n.title, n.link, u.role
       FROM notifications n
       JOIN users u ON u.id = n.user_id
       WHERE n.type = 'REMINDER_KALIBRASI_H0' AND n.body LIKE $1`,
      [`%${expiredToolCode}%`]
    );
    expect(notifRes.rows.length).toBeGreaterThan(0);
    expect(notifRes.rows.some((r) => ['PIMPINAN', 'MANAGER'].includes(r.role))).toBe(true);
    expect(notifRes.rows[0].link).toBe('/app/reminders?tab=calibration');

    // Second run must not duplicate dispatch
    const second = await dispatchDueReminders();
    const duplicateEvents = second.filter((d) => d.targetType === 'KALIBRASI' && d.targetId === expiredToolCode);
    expect(duplicateEvents.length).toBe(0);
  });

  it('keeps calibration tools read-only for Manager while readable via system-settings', async () => {
    const getRes = await request(app)
      .get('/api/v1/system-settings/calibration-tools')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.items.length).toBe(2);

    const postRes = await request(app)
      .post('/api/v1/system-settings/calibration-tools')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        code: 'CAL-MGR-NOPE',
        name: 'Forbidden Tool',
        brand: 'Test',
        category: 'PAA',
        certNo: 'CERT-1',
        validUntil: '2027-01-01'
      });
    expect(postRes.status).toBe(403);

    const adminGet = await request(app)
      .get('/api/v1/system-settings/calibration-tools')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminGet.status).toBe(200);

    const superGet = await request(app)
      .get('/api/v1/system-settings/calibration-tools')
      .set('Authorization', `Bearer ${superToken}`);
    expect(superGet.status).toBe(200);
  });
});
