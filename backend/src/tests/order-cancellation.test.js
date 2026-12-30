import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';

describe('Order / Booking Cancellation from Marketing', () => {
  const stamp = Date.now();
  let marketingToken;
  let adminToken;
  let managerToken;
  let marketingId;
  let inspectorId;
  let clientId;
  let locationId;
  let categoryId;

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  async function createOrderWithActivity(suffix, { assignInspector = true } = {}) {
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber: `PO-CXL-${stamp}-${suffix}`,
        poDate: '2026-12-30',
        inspectionTypeCode: 'BERKALA',
        serviceType: 'PEMERIKSAAN_BERKALA',
        clientId,
        locationId,
        requestedDate: '2027-01-20',
        units: [
          {
            categoryId,
            name: `Forklift Cancel QA ${suffix}`,
            serialNumber: `SN-CXL-${stamp}-${suffix}`,
            capacity: '3 Ton',
            quantity: 1
          }
        ]
      });

    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;
    const objectId = orderRes.body.objects?.[0]?.id || orderRes.body.order_objects?.[0]?.object_id;

    let activityId = null;
    if (assignInspector) {
      const { rows: oo } = await query('SELECT object_id FROM order_objects WHERE order_id = $1 LIMIT 1', [orderId]);
      const objId = objectId || oo[0].object_id;
      const actRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities`)
        .set(auth(marketingToken))
        .send({
          objectId: objId,
          inspectionTypeCode: 'BERKALA',
          plannedDate: '2027-01-20',
          plannedStartTime: '09:00',
          inspectorIds: [inspectorId],
          confirmationStatus: 'CONFIRMED'
        });
      expect(actRes.status).toBe(201);
      activityId = actRes.body.activity.id;
    }

    return { orderId, activityId };
  }

  beforeAll(async () => {
    const makeUser = async (prefix, role) => {
      const { rows } = await query(
        `INSERT INTO users (email, password_hash, full_name, role, is_active)
         VALUES ($1, '$2b$10$abcdefghijklmnopqrstuu', $2, $3, true)
         RETURNING id, full_name, role`,
        [`${prefix}.${stamp}@upayariksadaya.com`, `${prefix} QA`, role]
      );
      const token = jwt.sign(
        { sub: rows[0].id, role, fullName: rows[0].full_name, tokenVersion: 1 },
        env.jwtSecret,
        { expiresIn: '1h' }
      );
      return { user: rows[0], token };
    };

    const mkt = await makeUser('mkt.cancel', 'MARKETING');
    const adm = await makeUser('adm.cancel', 'ADMIN_KANTOR');
    const mgr = await makeUser('mgr.cancel', 'PIMPINAN');
    const insp = await makeUser('insp.cancel', 'INSPECTOR');

    marketingId = mkt.user.id;
    marketingToken = mkt.token;
    adminToken = adm.token;
    managerToken = mgr.token;
    inspectorId = insp.user.id;

    await query(
      'INSERT INTO inspectors (user_id, employee_no) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING',
      [inspectorId, `EMP-CXL-${stamp}`]
    );

    const { rows: cats } = await query('SELECT id FROM object_categories ORDER BY id ASC LIMIT 1');
    categoryId = cats[0].id;

    const clientRes = await request(app)
      .post('/api/v1/clients')
      .set(auth(marketingToken))
      .send({
        name: `PT Cancel Test ${stamp}`,
        address: 'Jl. Cancel No. 1',
        phone: '021-5550999',
        email: `cancel.${stamp}@example.com`
      });
    expect(clientRes.status).toBe(201);
    clientId = clientRes.body.client.id;

    const locRes = await request(app)
      .post(`/api/v1/clients/${clientId}/locations`)
      .set(auth(marketingToken))
      .send({
        name: 'Plant Cancel',
        address: 'Jl. Industri No. 9',
        provinceId: '32',
        regencyId: '3216'
      });
    expect(locRes.status).toBe(201);
    locationId = locRes.body.location.id;
  });

  it('rejects Marketing attempting non-cancellation status change with 403', async () => {
    const { orderId } = await createOrderWithActivity('NONCXL', { assignInspector: false });
    const res = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(auth(marketingToken))
      .send({ status: 'TERJADWAL', note: 'Coba ubah ke terjadwal' });

    expect(res.status).toBe(403);
    expect(res.body.error?.code).toBe('FORBIDDEN');
  });

  it('requires a cancellation reason of at least 5 characters', async () => {
    const { orderId } = await createOrderWithActivity('NOREASON', { assignInspector: false });

    const emptyRes = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(auth(marketingToken))
      .send({ status: 'DIBATALKAN', note: '' });
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.error?.code).toBe('CANCEL_REASON_REQUIRED');

    const shortRes = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(auth(marketingToken))
      .send({ status: 'DIBATALKAN', note: 'abc' });
    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error?.code).toBe('CANCEL_REASON_REQUIRED');
  });

  it('cascades cancellation to units, activities, assignments, history, and notifies inspector', async () => {
    const { orderId, activityId } = await createOrderWithActivity('CASCADE', { assignInspector: true });
    const reason = 'Klien membatalkan jadwal riksa uji bulan ini';

    const cancelRes = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(auth(marketingToken))
      .send({ status: 'DIBATALKAN', note: reason });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.order.status).toBe('DIBATALKAN');
    expect(cancelRes.body.order.cancel_reason).toBe(reason);

    const { rows: ooRows } = await query('SELECT unit_status, cancel_reason FROM order_objects WHERE order_id = $1', [orderId]);
    expect(ooRows.length).toBeGreaterThan(0);
    expect(ooRows.every((r) => r.unit_status === 'DIBATALKAN' && r.cancel_reason === reason)).toBe(true);

    const { rows: actRows } = await query('SELECT status, cancel_reason FROM inspection_activities WHERE id = $1', [activityId]);
    expect(actRows[0].status).toBe('DIBATALKAN');
    expect(actRows[0].cancel_reason).toBe(reason);

    const { rows: histRows } = await query(
      `SELECT action, to_status, note FROM inspection_activity_history WHERE activity_id = $1 AND action = 'CANCELLED'`,
      [activityId]
    );
    expect(histRows.length).toBe(1);
    expect(histRows[0].to_status).toBe('DIBATALKAN');
    expect(histRows[0].note).toBe(reason);

    const { rows: asgRows } = await query('SELECT status, reject_reason FROM assignments WHERE order_id = $1', [orderId]);
    expect(asgRows.length).toBeGreaterThan(0);
    expect(asgRows.every((r) => r.status === 'DIBATALKAN' && r.reject_reason === reason)).toBe(true);

    const { rows: notifRows } = await query(
      `SELECT type, title, body FROM notifications WHERE user_id = $1 AND type = 'ORDER_CANCELLED' AND link = $2`,
      [inspectorId, `/app/orders?orderId=${orderId}`]
    );
    expect(notifRows.length).toBe(1);
    expect(notifRows[0].body).toContain(reason);

    const { rows: selfNotif } = await query(
      `SELECT 1 FROM notifications WHERE user_id = $1 AND type = 'ORDER_CANCELLED' AND link = $2`,
      [marketingId, `/app/orders?orderId=${orderId}`]
    );
    expect(selfNotif.length).toBe(0);
  });

  it('blocks cancellation when order already has a finalized BAP document (409)', async () => {
    const { orderId } = await createOrderWithActivity('FINALBAP', { assignInspector: true });
    const { rows: oo } = await query('SELECT object_id FROM order_objects WHERE order_id = $1 LIMIT 1', [orderId]);
    const objectId = oo[0].object_id;

    const { rows: inspRows } = await query(
      `INSERT INTO inspections (order_id, object_id, inspector_id, status)
       VALUES ($1, $2, $3, 'TERKIRIM')
       RETURNING id`,
      [orderId, objectId, inspectorId]
    );
    await query(
      `INSERT INTO bap_documents (order_id, object_id, inspection_id, bap_no, status, finalized_at)
       VALUES ($1, $2, $3, $4, 'FINAL', now())
       ON CONFLICT (order_id, object_id) DO UPDATE
       SET inspection_id = EXCLUDED.inspection_id,
           status = 'FINAL',
           finalized_at = now()`,
      [orderId, objectId, inspRows[0].id, `BAP-CXL-${stamp}`]
    );

    const res = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(auth(adminToken))
      .send({ status: 'DIBATALKAN', note: 'Mencoba batal setelah BAP final' });

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('ORDER_HAS_FINAL_DOCUMENTS');
  });

  it('blocks Pimpinan from cancelling orders with 403 MANAGER_READ_ONLY', async () => {
    const { orderId } = await createOrderWithActivity('PIMPINAN', { assignInspector: false });
    const res = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(auth(managerToken))
      .send({ status: 'DIBATALKAN', note: 'Percobaan pembatalan oleh pimpinan' });

    expect(res.status).toBe(403);
    expect(res.body.error?.code).toBe('MANAGER_READ_ONLY');
  });
});
