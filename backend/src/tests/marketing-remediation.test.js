import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';

describe('Marketing Remediation Comprehensive Integration Suite', () => {
  let marketingToken;
  let marketingUser;
  let inspectorId;
  let categoryId;
  let clientId;
  let locationId;
  let orderId;
  let nonPoOrderId;
  let unit1Id;
  let unit2Id;
  let activity1Id;
  let attachmentId;
  let poNumber;
  let serial1;
  let serial2;

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const { rows: mktRows } = await query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active)
       VALUES ($1, '$2b$10$abcdefghijklmnopqrstuu', 'Marketing Remediation QA', 'MARKETING', true)
       ON CONFLICT (email) DO UPDATE SET is_active = true, role = 'MARKETING'
       RETURNING id, full_name, role`,
      [`marketing.remediation.${Date.now()}@upayariksadaya.com`]
    );
    marketingUser = mktRows[0];
    marketingToken = jwt.sign(
      { sub: marketingUser.id, role: 'MARKETING', fullName: marketingUser.full_name, tokenVersion: 1 },
      env.jwtSecret,
      { expiresIn: '1h' }
    );

    const { rows: inspRows } = await query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active)
       VALUES ($1, '$2b$10$abcdefghijklmnopqrstuu', 'Inspector Remediation QA', 'INSPECTOR', true)
       ON CONFLICT (email) DO UPDATE SET is_active = true, role = 'INSPECTOR'
       RETURNING id, full_name`,
      [`inspector.remediation.${Date.now()}@upayariksadaya.com`]
    );
    inspectorId = inspRows[0].id;
    await query(
      'INSERT INTO inspectors (user_id, employee_no) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING',
      [inspectorId, `EMP-REM-${Date.now()}`]
    );

    const { rows: cats } = await query('SELECT id FROM object_categories ORDER BY id ASC LIMIT 1');
    categoryId = cats[0].id;
  });

  it('1. Persists internalNotes on client create/update and validates region pair on location', async () => {
    const uniqueSuffix = Date.now();
    const createClient = await request(app)
      .post('/api/v1/clients')
      .set(auth(marketingToken))
      .send({
        name: `PT Remediate Marketing ${uniqueSuffix}`,
        industry: 'Manufaktur',
        address: 'Jl. Industri Raya No. 1',
        phone: '021-5550101',
        email: `qa.${uniqueSuffix}@remediate.example.com`,
        internalNotes: 'Catatan internal awal Marketing'
      });

    expect(createClient.status).toBe(201);
    expect(createClient.body.client.internal_notes).toBe('Catatan internal awal Marketing');
    clientId = createClient.body.client.id;

    // Update internalNotes
    const updateClient = await request(app)
      .patch(`/api/v1/clients/${clientId}`)
      .set(auth(marketingToken))
      .send({
        name: `PT Remediate Marketing ${uniqueSuffix}`,
        internalNotes: 'Catatan internal diperbarui'
      });
    expect(updateClient.status).toBe(200);
    expect(updateClient.body.client.internal_notes).toBe('Catatan internal diperbarui');

    // Mismatched provinceId / regencyId rejected with 400 INVALID_REGION
    const badRegion = await request(app)
      .post(`/api/v1/clients/${clientId}/locations`)
      .set(auth(marketingToken))
      .send({
        name: 'Plant Salah Wilayah',
        address: 'Jl. Test 123',
        provinceId: '31',
        regencyId: '3216'
      });
    expect(badRegion.status).toBe(400);
    expect(badRegion.body.error.code).toBe('INVALID_REGION');

    // Valid region pair auto-fills city from regency name
    const goodLoc = await request(app)
      .post(`/api/v1/clients/${clientId}/locations`)
      .set(auth(marketingToken))
      .send({
        name: 'Plant Cikarang',
        address: 'Kawasan Jababeka Blok B2',
        provinceId: '32',
        regencyId: '3216'
      });
    expect(goodLoc.status).toBe(201);
    expect(goodLoc.body.location.city).toBe('Kabupaten Bekasi');
    locationId = goodLoc.body.location.id;

    // Search clients by region name returns this client
    const searchByRegion = await request(app)
      .get('/api/v1/clients')
      .set(auth(marketingToken))
      .query({ q: 'Bekasi' });
    expect(searchByRegion.status).toBe(200);
    expect(searchByRegion.body.items.some((c) => c.id === clientId)).toBe(true);
  });

  it('2. Creates Booking with PEMERIKSAAN_KHUSUS, rejects duplicate PO & empty PO for PO_SP', async () => {
    const suffix = Date.now();
    poNumber = `PO-REM-${suffix}`;
    serial1 = `SN-REM-1-${suffix}`;
    serial2 = `SN-REM-2-${suffix}`;

    // Reject blank PO number for PO_SP
    const missingPo = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber: '   ',
        inspectionTypeCode: 'KHUSUS',
        clientId,
        serviceType: 'PEMERIKSAAN_KHUSUS',
        units: [{ categoryId, name: 'Crane Khusus', serialNumber: serial1 }]
      });
    expect(missingPo.status).toBe(400);
    expect(missingPo.body.error.code).toBe('BOOKING_DOCUMENT_REQUIRED');

    // Valid multi-unit Booking
    const created = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber,
        poDate: '2026-12-20',
        inspectionTypeCode: 'KHUSUS',
        clientId,
        locationId,
        serviceType: 'PEMERIKSAAN_KHUSUS',
        units: [
          { categoryId, name: 'Crane Unit 1', serialNumber: serial1 },
          { categoryId, name: 'Crane Unit 2', serialNumber: serial2 }
        ]
      });
    expect(created.status).toBe(201);
    orderId = created.body.order.id;

    // Duplicate PO rejected
    const dupPo = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber,
        inspectionTypeCode: 'KHUSUS',
        clientId,
        serviceType: 'PEMERIKSAAN_KHUSUS',
        units: [{ categoryId, name: 'Crane Duplikat', serialNumber: `DUP-${suffix}` }]
      });
    expect(dupPo.status).toBe(409);
    expect(dupPo.body.error.code).toBe('DUPLICATE_BOOKING_DOCUMENT');

    // Non-PO Booking allowed without number
    const nonPo = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'NON_PO',
        inspectionTypeCode: 'BERKALA',
        clientId,
        serviceType: 'PEMERIKSAAN_BERKALA',
        units: [{ categoryId, name: 'Forklift Non PO', serialNumber: `NPO-${suffix}` }]
      });
    expect(nonPo.status).toBe(201);
    nonPoOrderId = nonPo.body.order.id;

    const detail = await request(app).get(`/api/v1/orders/${orderId}`).set(auth(marketingToken));
    expect(detail.status).toBe(200);
    unit1Id = detail.body.objects.find((o) => o.serial_number === serial1).id;
    unit2Id = detail.body.objects.find((o) => o.serial_number === serial2).id;
  });

  it('3. Uploads and downloads PO attachment via authenticated /dashboard/files/:id', async () => {
    const upload = await request(app)
      .post(`/api/v1/orders/${orderId}/po-attachment`)
      .set(auth(marketingToken))
      .attach('file', Buffer.from('%PDF-1.4\n% synthetic po doc\n'), {
        filename: 'po-remediation.pdf',
        contentType: 'application/pdf'
      });
    expect(upload.status).toBe(201);
    attachmentId = upload.body.attachment.id;

    const download = await request(app)
      .get(`/api/v1/dashboard/files/${attachmentId}`)
      .set(auth(marketingToken));
    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toContain('application/pdf');
  });

  it('4. PATCH /orders/:id syncs inspection_type_code and rejects clearing PO on PO_SP', async () => {
    const clearPo = await request(app)
      .patch(`/api/v1/orders/${orderId}`)
      .set(auth(marketingToken))
      .send({ poNumber: '  ' });
    expect(clearPo.status).toBe(400);
    expect(clearPo.body.error.code).toBe('BOOKING_DOCUMENT_REQUIRED');

    const update = await request(app)
      .patch(`/api/v1/orders/${orderId}`)
      .set(auth(marketingToken))
      .send({ serviceType: 'PEMERIKSAAN_BERKALA', notes: 'Updated notes' });
    expect(update.status).toBe(200);
    expect(update.body.order.service_type).toBe('PEMERIKSAAN_BERKALA');
    expect(update.body.order.inspection_type_code).toBe('BERKALA');
  });

  it('5. Activity scheduling returns YYYY-MM-DD, supports Marketing conflict check, fixes notification text/link, and enriches GET /orders', async () => {
    // GET /equipment-types/inspection-types returns both keys
    const inspTypes = await request(app)
      .get('/api/v1/equipment-types/inspection-types')
      .set(auth(marketingToken));
    expect(inspTypes.status).toBe(200);
    expect(Array.isArray(inspTypes.body.inspectionTypes)).toBe(true);
    expect(Array.isArray(inspTypes.body.items)).toBe(true);
    expect(inspTypes.body.items.length).toBeGreaterThanOrEqual(3);

    // Reject assigning inspector without schedule date
    const unschedAssign = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send({ objectId: unit1Id, inspectionTypeCode: 'BERKALA', inspectorId });
    expect(unschedAssign.status).toBe(409);
    expect(unschedAssign.body.error.code).toBe('SCHEDULE_REQUIRED');

    // Create scheduled activity
    const actRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send({
        objectId: unit1Id,
        inspectionTypeCode: 'BERKALA',
        plannedDate: '2027-02-15',
        plannedStartTime: '09:00'
      });
    expect(actRes.status).toBe(201);
    expect(actRes.body.activity.planned_date).toBe('2027-02-15');
    expect(actRes.body.activity.po_number).toBe(poNumber);
    activity1Id = actRes.body.activity.id;

    // Assign inspector
    const assignRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${activity1Id}/assign`)
      .set(auth(marketingToken))
      .send({ inspectorId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.activity.planned_date).toBe('2027-02-15');

    // Verify notification has real PO number (no undefined) and valid /app/schedule link
    const { rows: notifRows } = await query(
      `SELECT title, body, link FROM notifications
       WHERE user_id = $1 AND type = 'ASSIGNMENT_NEW'
       ORDER BY created_at DESC LIMIT 1`,
      [inspectorId]
    );
    expect(notifRows[0]).toBeDefined();
    expect(notifRows[0].body).toContain(poNumber);
    expect(notifRows[0].body).not.toContain('undefined');
    expect(notifRows[0].link).toBe('/app/schedule');

    // Verify GET /orders includes activity schedule & inspector
    const listRes = await request(app)
      .get('/api/v1/orders')
      .set(auth(marketingToken))
      .query({ q: poNumber });
    expect(listRes.status).toBe(200);
    const listed = listRes.body.items.find((o) => o.id === orderId);
    expect(listed).toBeDefined();
    expect(listed.planned_date).toBe('2027-02-15');
    expect(listed.activity_count).toBeGreaterThanOrEqual(1);
    expect(listed.assignments.some((a) => a.inspectorId === inspectorId)).toBe(true);

    // Marketing can query /schedules/conflicts and detect activity conflict
    const conflictRes = await request(app)
      .get('/api/v1/schedules/conflicts')
      .set(auth(marketingToken))
      .query({
        inspectorId,
        plannedDate: '2027-02-15',
        plannedStartTime: '09:00',
        excludeOrderId: nonPoOrderId
      });
    expect(conflictRes.status).toBe(200);
    expect(conflictRes.body.hasConflict).toBe(true);

    // Reschedule returns YYYY-MM-DD and preserves history
    const reschedRes = await request(app)
      .patch(`/api/v1/orders/${orderId}/activities/${activity1Id}/schedule`)
      .set(auth(marketingToken))
      .send({
        plannedDate: '2027-02-20',
        plannedStartTime: '10:30',
        reason: 'Penyesuaian jadwal PIC pabrik'
      });
    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.activity.planned_date).toBe('2027-02-20');

    // Cancel activity cleans up assignment & records audit
    const cancelRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${activity1Id}/cancel`)
      .set(auth(marketingToken))
      .send({ reason: 'Unit sedang perawatan besar' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.activity.status).toBe('DIBATALKAN');

    const { rows: asgAfter } = await query(
      "SELECT status FROM assignments WHERE order_id = $1 AND inspector_id = $2",
      [orderId, inspectorId]
    );
    expect(asgAfter[0].status).toBe('DIBATALKAN');

    const { rows: auditRows } = await query(
      "SELECT action FROM audit_logs WHERE entity_id = $1 AND action = 'ORDER_ACTIVITY_CANCEL'",
      [activity1Id]
    );
    expect(auditRows.length).toBeGreaterThanOrEqual(1);
  });

  it('6. Enforces RBAC, duplicate serial check, and minimum 1 unit per Booking', async () => {
    // Marketing cannot directly mutate unitStatus or inspectorId
    const statusBypass = await request(app)
      .patch(`/api/v1/orders/${orderId}/units/${unit1Id}`)
      .set(auth(marketingToken))
      .send({ unitStatus: 'SELESAI' });
    expect(statusBypass.status).toBe(403);

    const inspBypass = await request(app)
      .patch(`/api/v1/orders/${orderId}/units/${unit1Id}`)
      .set(auth(marketingToken))
      .send({ inspectorId });
    expect(inspBypass.status).toBe(403);

    // Duplicate serial number on unit update returns 409
    const dupSn = await request(app)
      .patch(`/api/v1/orders/${orderId}/units/${unit1Id}`)
      .set(auth(marketingToken))
      .send({ serialNumber: serial2 });
    expect(dupSn.status).toBe(409);
    expect(dupSn.body.error.code).toBe('DUPLICATE_SERIAL_NUMBER');

    // Deleting last remaining unit on nonPoOrderId rejected with 400
    const nonPoDetail = await request(app)
      .get(`/api/v1/orders/${nonPoOrderId}`)
      .set(auth(marketingToken));
    const soleUnitId = nonPoDetail.body.objects[0].id;
    const delLast = await request(app)
      .delete(`/api/v1/orders/${nonPoOrderId}/units/${soleUnitId}`)
      .set(auth(marketingToken));
    expect(delLast.status).toBe(400);
    expect(delLast.body.error.code).toBe('MIN_ONE_UNIT_REQUIRED');

    // Deleting one of two units succeeds cleanly
    const delOne = await request(app)
      .delete(`/api/v1/orders/${orderId}/units/${unit2Id}`)
      .set(auth(marketingToken));
    expect(delOne.status).toBe(200);
  });
});
