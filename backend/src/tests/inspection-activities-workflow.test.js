import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const activityPayload = (objectId, inspectionTypeCode, plannedDate, plannedStartTime = null, notes = null) => ({
  objectId,
  inspectionTypeCode,
  plannedDate,
  plannedStartTime,
  notes
});

describe('Aktivitas Pemeriksaan Mandiri, Penjadwalan Marketing & BAP Awal', () => {
  let marketingToken;
  let pimpinanToken;
  let adminKantorToken;
  let inspectorToken;
  let inspectorId;
  let categoryId;
  let clientId;
  let orderId;

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  const makeToken = (user, role) =>
    jwt.sign({ sub: user.id, role, fullName: user.full_name, tokenVersion: 1 }, env.jwtSecret, {
      expiresIn: '1h'
    });

  const activityByType = async (orderIdValue, type) => {
    const { rows } = await query(
      `SELECT * FROM inspection_activities WHERE order_id = $1 AND inspection_type_code = $2 ORDER BY created_at ASC`,
      [orderIdValue, type]
    );
    return rows;
  };

  beforeAll(async () => {
    const { rows: users } = await query('SELECT id, role, full_name FROM users WHERE is_active = true');
    const admin = users.find((u) => u.role === 'ADMIN_SISTEM');
    const marketing = users.find((u) => u.role === 'MARKETING');
    const pimpinan = users.find((u) => u.role === 'PIMPINAN');
    const { rows: newInspectorRows } = await query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active)
       VALUES ($1, '$2b$10$abcdefghijklmnopqrstuu', 'Inspector Aktivitas Uji', 'INSPECTOR', true)
       ON CONFLICT (email) DO UPDATE SET is_active = true
       RETURNING id, role, full_name`,
      [`inspector.activities.${Date.now()}@upayariksadaya.com`]
    );
    const inspector = newInspectorRows[0];
    await query(
      `INSERT INTO inspectors (user_id, employee_no) VALUES ($1, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [inspector.id, `EMP-ACT-${Date.now()}`]
    );

    const { rows: kantorRows } = await query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active)
       VALUES ('adminkantor.activities@upayariksadaya.com', '$2b$10$abcdefghijklmnopqrstuu', 'Admin Kantor Aktivitas', 'ADMIN_KANTOR', true)
       ON CONFLICT (email) DO UPDATE SET is_active = true, role = 'ADMIN_KANTOR'
       RETURNING id, full_name`
    );
    const kantor = kantorRows[0];

    marketingToken = makeToken(marketing, 'MARKETING');
    pimpinanToken = makeToken(pimpinan, 'PIMPINAN');
    adminKantorToken = makeToken(kantor, 'ADMIN_KANTOR');
    inspectorToken = makeToken(inspector, inspector.role);
    inspectorId = inspector.id;

    const { rows: categories } = await query('SELECT id FROM object_categories ORDER BY id ASC LIMIT 1');
    categoryId = categories[0].id;

    // Pastikan Ahli K3 memiliki kompetensi aktif pada bidang unit yang diuji.
    await query(
      `INSERT INTO inspector_competencies (inspector_id, category_id, certificate_no, valid_from, valid_until)
       VALUES ($1, $2, $3, DATE '2020-01-01', DATE '2035-12-31')
       ON CONFLICT (inspector_id, category_id, certificate_no) DO NOTHING`,
      [inspectorId, categoryId, `SKP-ACT-${Date.now()}`]
    );

    // Pastikan tersedia template inspeksi aktif untuk memulai pemeriksaan & BAP awal.
    const { rows: activeTpl } = await query(
      `SELECT tv.id FROM inspection_templates t
       JOIN inspection_template_versions tv ON tv.template_id = t.id
       WHERE t.category_id = $1 AND tv.status = 'AKTIF' LIMIT 1`,
      [categoryId]
    );
    if (!activeTpl[0]) {
      const { rows: tpl } = await query(
        `INSERT INTO inspection_templates (category_id, name, created_by)
         VALUES ($1, $2, $3) RETURNING id`,
        [categoryId, `Template Aktivitas ${Date.now()}`, admin.id]
      );
      const { rows: ver } = await query(
        `INSERT INTO inspection_template_versions (template_id, version, status, is_validated, published_at, created_by)
         VALUES ($1, 1, 'AKTIF', true, now(), $2) RETURNING id`,
        [tpl[0].id, admin.id]
      );
      await query(
        `INSERT INTO inspection_template_items (version_id, seq, section, label, input_type, is_required)
         VALUES ($1, 1, 'Pemeriksaan Visual', 'Kondisi umum unit', 'CHOICE', true)`,
        [ver[0].id]
      );
    }

    const { rows: client } = await query(
      `INSERT INTO clients (name, npwp, address, phone, email, is_active)
       VALUES ($1, $2, 'Kawasan Industri Aktivitas', '021-77770001', 'aktivitas@klien.test', true)
       RETURNING id`,
      [`PT Klien Aktivitas ${Date.now()}`, `09.${Date.now().toString().slice(-8)}`]
    );
    clientId = client[0].id;
  });

  it('membuat satu Booking tanpa masa berlaku wajib dan menjadwalkan aktivitas per unit', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber: `PO-URD-ACT-${Date.now()}`,
        poDate: '2026-01-02',
        inspectionTypeCode: 'BERKALA',
        clientId,
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        units: [
          { categoryId, name: 'Forklift Unit A', serialNumber: `ACT-A-${Date.now()}` },
          { categoryId, name: 'Mobile Crane Unit B', serialNumber: `ACT-B-${Date.now()}` }
        ]
      });

    expect(res.status).toBe(201);
    orderId = res.body.order.id;
    expect(res.body.order.valid_from).toBeNull();
    expect(res.body.order.valid_until).toBeNull();

    const detail = await request(app).get(`/api/v1/orders/${orderId}`).set(auth(marketingToken));
    expect(detail.status).toBe(200);
    expect(detail.body.objects).toHaveLength(2);
    expect(detail.body.activities).toHaveLength(0);

    const [unitA, unitB] = detail.body.objects;

    const first = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send(activityPayload(unitA.id, 'PERTAMA', '2026-02-10', '08:00'));
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    expect(first.body.activity.inspection_type_code).toBe('PERTAMA');

    const second = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send(activityPayload(unitB.id, 'BERKALA', '2026-03-12'));
    expect(second.status).toBe(201);
    expect(second.body.activity.schedule_status).toBe('DISETUJUI');
    expect(second.body.activity.status).toBe('TERJADWAL');

    const third = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send(activityPayload(unitA.id, 'KHUSUS', '2026-06-15', '08:30'));
    expect(third.status).toBe(201);

    const detail2 = await request(app).get(`/api/v1/orders/${orderId}`).set(auth(marketingToken));
    const types = detail2.body.activities.map((a) => a.inspection_type_code);
    expect(new Set(types).size).toBe(3);
    expect(detail2.body.activities).toHaveLength(3);

    const calendar = await request(app)
      .get('/api/v1/schedules/activities?from=2026-02-01&to=2026-06-30')
      .set(auth(marketingToken));
    expect(calendar.status, JSON.stringify(calendar.body)).toBe(200);
    expect(calendar.body.items.map((item) => item.order_id)).toContain(orderId);
    expect(calendar.body.items.some((item) => item.object_name === 'Forklift Unit A')).toBe(true);

    const duplicate = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send(activityPayload(unitA.id, 'PERTAMA', '2026-04-10', '08:00'));
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE_ACTIVITY');
  });

  it('menyimpan nomor SPK dan jenis pemeriksaan tanpa tanggal masa berlaku', async () => {
    const serialNumber = `ACT-SPK-${Date.now()}`;
    const missingNumber = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'SPK',
        inspectionTypeCode: 'KHUSUS',
        clientId,
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'EMAIL',
        units: [{ categoryId, name: 'Unit SPK', serialNumber }]
      });
    expect(missingNumber.status).toBe(400);
    expect(missingNumber.body.error.code).toBe('BOOKING_DOCUMENT_REQUIRED');

    const created = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'SPK',
        poNumber: `SPK-ACT-${Date.now()}`,
        inspectionTypeCode: 'KHUSUS',
        clientId,
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'EMAIL',
        units: [{ categoryId, name: 'Unit SPK', serialNumber }]
      });

    expect(created.status).toBe(201);
    expect(created.body.order.booking_document_type).toBe('SPK');
    expect(created.body.order.inspection_type_code).toBe('KHUSUS');
    expect(created.body.order.po_number).toMatch(/^SPK-ACT-/);
    expect(created.body.order.valid_from).toBeNull();
    expect(created.body.order.valid_until).toBeNull();
  });

  it('mengizinkan Booking Non PO tanpa nomor dokumen dan menyimpan jenis pemeriksaan khusus', async () => {
    const created = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'NON_PO',
        inspectionTypeCode: 'KHUSUS',
        serviceType: 'PEMERIKSAAN_KHUSUS',
        clientId,
        units: [{
          categoryId,
          name: 'Unit Non PO',
          serialNumber: `ACT-NON-PO-${Date.now()}`
        }]
      });

    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.order.booking_document_type).toBe('NON_PO');
    expect(created.body.order.po_number).toBeNull();
    expect(created.body.order.source).toBe('LAINNYA');
    expect(created.body.order.inspection_type_code).toBe('KHUSUS');
    expect(created.body.order.service_type).toBe('PEMERIKSAAN_KHUSUS');
  });

  it('mencatat perubahan jadwal tanpa end time dan menolak perubahan oleh Admin Kantor', async () => {
    const activity = (await activityByType(orderId, 'KHUSUS'))[0];
    const adminKantorAttempt = await request(app)
      .patch(`/api/v1/orders/${orderId}/activities/${activity.id}/schedule`)
      .set(auth(adminKantorToken))
      .send({ plannedDate: '2026-07-01', plannedStartTime: '08:30' });
    expect(adminKantorAttempt.status).toBe(403);

    const reschedule = await request(app)
      .patch(`/api/v1/orders/${orderId}/activities/${activity.id}/schedule`)
      .set(auth(marketingToken))
      .send({
        plannedDate: '2026-07-01',
        plannedStartTime: '08:30',
        reason: 'Permintaan perubahan jadwal dari PIC klien'
      });
    expect(reschedule.status).toBe(200);

    const { rows: history } = await query(
      `SELECT action, note, snapshot FROM inspection_activity_history
       WHERE activity_id = $1 ORDER BY id ASC`,
      [activity.id]
    );
    expect(history.some((h) => h.action === 'SCHEDULE_CHANGED')).toBe(true);
    const changed = history.find((h) => h.action === 'SCHEDULE_CHANGED');
    expect(changed.snapshot.previous.startAt).toBeTruthy();
    expect(changed.note).toContain('PIC klien');

    const historyResponse = await request(app)
      .get(`/api/v1/orders/${orderId}/activity-history`)
      .set(auth(marketingToken));
    expect(historyResponse.status).toBe(200);
    expect(historyResponse.body.items.some((item) => item.action === 'SCHEDULE_CHANGED')).toBe(true);

    const unauthorizedHistory = await request(app)
      .get(`/api/v1/orders/${orderId}/activity-history`)
      .set(auth(inspectorToken));
    expect(unauthorizedHistory.status).toBe(403);
  });

  it('Marketing menetapkan jadwal langsung; Manager dan Admin Kantor tidak mengubah alur jadwal', async () => {
    const berkala = (await activityByType(orderId, 'BERKALA'))[0];

    // Manager murni monitoring (read-only) — dilarang melakukan mutasi persetujuan jadwal
    const managerAttempt = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${berkala.id}/approval`)
      .set(auth(pimpinanToken))
      .send({ decision: 'DISETUJUI' });
    expect(managerAttempt.status).toBe(403);

    const noReason = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${berkala.id}/approval`)
      .set(auth(adminKantorToken))
      .send({ decision: 'DITOLAK', reason: 'Admin Kantor tidak mengelola jadwal aktivitas' });
    expect(noReason.status).toBe(403);

    const khusus = (await activityByType(orderId, 'KHUSUS'))[0];
    expect(khusus.schedule_status).toBe('DISETUJUI');
    expect(khusus.status).toBe('TERJADWAL');

    const assigned = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${khusus.id}/assign`)
      .set(auth(marketingToken))
      .send({ inspectorId });
    expect(assigned.status).toBe(200);
    expect(assigned.body.activity.inspector_id).toBe(inspectorId);

    const inspectorAttempt = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${khusus.id}/approval`)
      .set(auth(inspectorToken))
      .send({ decision: 'DISETUJUI' });
    expect(inspectorAttempt.status).toBe(403);

    // Manager tidak memiliki wewenang teknis/dokumen.
    const statusAttempt = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(auth(pimpinanToken))
      .send({ status: 'SELESAI' });
    expect(statusAttempt.status).toBe(403);

    const { rows: history } = await query(
      `SELECT action, schedule_status FROM inspection_activity_history WHERE activity_id = $1 ORDER BY id ASC`,
      [berkala.id]
    );
    expect(history.some((h) => h.action === 'SCHEDULE_REJECTED')).toBe(false);
  });

  it('menjaga progres unit tetap mandiri setelah satu jadwal disetujui dan lainnya ditolak', async () => {
    const { rows: units } = await query(
      `SELECT oo.object_id, oo.unit_status, t.name
       FROM order_objects oo JOIN test_objects t ON t.id = oo.object_id
       WHERE oo.order_id = $1 ORDER BY t.name ASC`,
      [orderId]
    );
    const activeStatuses = units.map((u) => u.unit_status);
    expect(activeStatuses).toContain('TERJADWAL');
    expect(activeStatuses).toContain('DITUGASKAN');
    // Unit yang sudah ditugaskan tetap memiliki status mandiri dari unit yang baru dijadwalkan.
    expect(new Set(activeStatuses).size).toBeGreaterThan(1);
  });

  it('Admin Kantor tidak dapat menggantikan Marketing untuk menetapkan Inspector', async () => {
    const khusus = (await activityByType(orderId, 'KHUSUS'))[0];

    const adminKantorAssign = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${khusus.id}/assign`)
      .set(auth(adminKantorToken))
      .send({ inspectorId });
    expect(adminKantorAssign.status).toBe(403);
    expect(khusus.inspector_id).toBe(inspectorId);
  });

  it('Inspector dapat memproses BAP sebelum checklist selesai tanpa menandai pemeriksaan selesai', async () => {
    const khusus = (await activityByType(orderId, 'KHUSUS'))[0];

    const prepared = await request(app)
      .post('/api/v1/bap/prepare')
      .set(auth(inspectorToken))
      .send({ orderId, activityId: khusus.id });
    expect(prepared.status).toBe(201);
    expect(prepared.body.bap.status).toBe('DRAF');
    expect(prepared.body.bap.bap_no).toBeTruthy();

    const { rows: inspectionRows } = await query(
      'SELECT status, activity_id FROM inspections WHERE activity_id = $1',
      [khusus.id]
    );
    expect(inspectionRows[0].status).toBe('DRAF');

    const { rows: activityRows } = await query('SELECT status FROM inspection_activities WHERE id = $1', [
      khusus.id
    ]);
    expect(activityRows[0].status).not.toBe('SELESAI');

    const { rows: unitRows } = await query(
      `SELECT unit_status FROM order_objects WHERE order_id = $1 AND object_id = $2`,
      [orderId, khusus.object_id]
    );
    expect(unitRows[0].unit_status).not.toBe('SELESAI');
  });

  it('memulai pemeriksaan berdasarkan aktivitas dan menandai aktivitas sedang diperiksa', async () => {
    const khusus = (await activityByType(orderId, 'KHUSUS'))[0];
    const res = await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspectorToken))
      .send({ activityId: khusus.id });
    expect(res.status).toBe(201);
    expect(res.body.inspection.activity_id).toBe(khusus.id);

    const { rows } = await query('SELECT status FROM inspection_activities WHERE id = $1', [khusus.id]);
    expect(rows[0].status).toBe('SEDANG_DIPERIKSA');
  });

  it('LHPP dapat diperbaiki dan diajukan ulang setelah dikembalikan Admin Kantor', async () => {
    const khusus = (await activityByType(orderId, 'KHUSUS'))[0];
    const { rows: inspRows } = await query('SELECT id FROM inspections WHERE activity_id = $1', [khusus.id]);
    const inspectionId = inspRows[0].id;

    const { rows: lhppRows } = await query(
      `INSERT INTO lhpp_documents (inspection_id, lhpp_no, status, version, method_summary, prepared_by)
       VALUES ($1, $2, 'SIAP_PREVIEW', 1, 'Metode pemeriksaan awal sesuai standar K3', $3)
       ON CONFLICT (inspection_id) DO UPDATE SET status = 'SIAP_PREVIEW'
       RETURNING id`,
      [inspectionId, `LHPP/ACT/${Date.now()}`, inspectorId]
    );
    const lhppId = lhppRows[0].id;

    const returned = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/return`)
      .set(auth(adminKantorToken))
      .send({ note: 'Lengkapi hasil pengukuran dan perbaiki narasi kesimpulan teknis.' });
    expect(returned.status).toBe(200);
    expect(returned.body.lhpp.status).toBe('DIKEMBALIKAN');

    const edited = await request(app)
      .put(`/api/v1/lhpp/${lhppId}/draft`)
      .set(auth(inspectorToken))
      .send({
        methodSummary: 'Metode pemeriksaan telah diperbaiki sesuai catatan Admin Kantor',
        recommendations: 'Lakukan pengujian ulang pada periode berikutnya'
      });
    expect(edited.status).toBe(200);

    await query('UPDATE inspections SET inspected_at = COALESCE(inspected_at, now()) WHERE id = $1', [
      inspectionId
    ]);
    const uploaded = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/document`)
      .set(auth(inspectorToken))
      .attach('file', Buffer.from('%PDF-1.4\n% synthetic workflow test document\n'), {
        filename: 'lhpp-revisi.pdf',
        contentType: 'application/pdf'
      });
    expect(uploaded.status, JSON.stringify(uploaded.body)).toBe(201);

    const resubmitted = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/submit-finalization`)
      .set(auth(inspectorToken));
    expect(resubmitted.status, JSON.stringify(resubmitted.body)).toBe(200);
    expect(resubmitted.body.lhpp.status).toBe('MENUNGGU_REVIEW_ADMIN');
    expect(resubmitted.body.lhpp.version).toBe(2);

    const { rows: history } = await query(
      `SELECT action FROM lhpp_revisions WHERE lhpp_id = $1 ORDER BY id ASC`,
      [lhppId]
    );
    expect(history.some((h) => h.action === 'RETURNED')).toBe(true);
    expect(history.some((h) => h.action === 'RESUBMITTED_TO_ADMIN')).toBe(true);
  });

  it('menyimpan fase kerja Lapangan/Kantor di server dan menegakkan validasi mode kantor', async () => {
    const khusus = (await activityByType(orderId, 'KHUSUS'))[0];
    const { rows } = await query('SELECT id FROM inspections WHERE activity_id = $1', [khusus.id]);
    const inspectionId = rows[0].id;
    // Test sebelumnya telah mengirim LHPP untuk aktivitas KHUSUS sehingga inspeksi terkunci TERKIRIM.
    // Buka kembali ke DRAF untuk memverifikasi perilaku fase kerja pada draf inspeksi aktif.
    await query(`UPDATE inspections SET status = 'DRAF', submitted_at = NULL WHERE id = $1`, [inspectionId]);

    // Fase awal draf adalah lapangan, dan nilainya datang dari server (bukan localStorage).
    const initial = await request(app)
      .get(`/api/v1/inspections/${inspectionId}`)
      .set(auth(inspectorToken));
    expect(initial.status).toBe(200);
    expect(initial.body.inspection.work_phase).toBe('FIELD');

    // Fase kantor yang dipilih inspector harus bertahan setelah draf disimpan.
    const saved = await request(app)
      .put(`/api/v1/inspections/${inspectionId}/draft`)
      .set(auth(inspectorToken))
      .send({ workPhase: 'OFFICE' });
    expect(saved.status).toBe(200);

    const office = await request(app)
      .get(`/api/v1/inspections/${inspectionId}`)
      .set(auth(inspectorToken));
    expect(office.body.inspection.work_phase).toBe('OFFICE');

    // Mode kantor wajib lengkap: klaim handoffToWord tidak boleh melewati validasi.
    const requiredItems = office.body.items.filter((item) => item.is_required);
    const blocked = await request(app)
      .post(`/api/v1/inspections/${inspectionId}/submit`)
      .set(auth(inspectorToken))
      .send({ conclusion: 'MEMENUHI_SYARAT', workPhase: 'OFFICE', handoffToWord: true });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.code).toBe(
      requiredItems.length > 0 ? 'INCOMPLETE_FORM' : 'SIGNATURES_REQUIRED'
    );

    // Fase lapangan dengan serah-terima Word memang boleh melewati butir tabel,
    // tetapi tetap berhenti pada validasi tanda tangan dan tercatat sebagai FIELD.
    const backToField = await request(app)
      .put(`/api/v1/inspections/${inspectionId}/draft`)
      .set(auth(inspectorToken))
      .send({ workPhase: 'FIELD' });
    expect(backToField.status).toBe(200);

    const handoff = await request(app)
      .post(`/api/v1/inspections/${inspectionId}/submit`)
      .set(auth(inspectorToken))
      .send({ conclusion: 'MEMENUHI_SYARAT', workPhase: 'FIELD', handoffToWord: true });
    expect(handoff.status).toBe(400);
    expect(handoff.body.error.code).toBe('SIGNATURES_REQUIRED');

    const { rows: stateRows } = await query(
      'SELECT work_phase, word_handoff_at FROM inspections WHERE id = $1',
      [inspectionId]
    );
    expect(stateRows[0].work_phase).toBe('FIELD');
    expect(stateRows[0].word_handoff_at).toBeNull();
  });

  it('tidak membuka ulang pemeriksaan yang sudah dikirim oleh Inspector sebelumnya', async () => {
    const khusus = (await activityByType(orderId, 'KHUSUS'))[0];
    const { rows: [inspection] } = await query(
      'SELECT id, inspector_id, status FROM inspections WHERE activity_id = $1', [khusus.id]
    );
    const { rows: [other] } = await query(
      "SELECT id FROM users WHERE role IN ('INSPECTOR', 'AHLI_K3') AND id <> $1 LIMIT 1", [inspectorId]
    );
    try {
      await query("UPDATE inspections SET status = 'TERKIRIM', inspector_id = $2 WHERE id = $1", [inspection.id, other.id]);
      const response = await request(app).post('/api/v1/inspections/start')
        .set(auth(inspectorToken)).send({ activityId: khusus.id }).expect(409);
      expect(response.body.error.code).toBe('INSPECTION_ALREADY_SUBMITTED');
      const dashboard = await request(app).get('/api/v1/dashboard/summary').set(auth(inspectorToken)).expect(200);
      expect(dashboard.body.assignedUnits.find((unit) => unit.activity_id === khusus.id))
        .toMatchObject({ inspection_submitted_by_another: true, inspection_id: null });
      const { rows: [current] } = await query('SELECT inspector_id, status FROM inspections WHERE id = $1', [inspection.id]);
      expect(current).toMatchObject({ status: 'TERKIRIM', inspector_id: other.id });
    } finally {
      await query('UPDATE inspections SET status = $2, inspector_id = $3 WHERE id = $1',
        [inspection.id, inspection.status, inspection.inspector_id]);
    }
  });

  it('menolak penutupan PO dengan aktivitas terbuka walau semua unit siap distribusi', async () => {
    const { rows } = await query('SELECT object_id,unit_status FROM order_objects WHERE order_id=$1', [orderId]);
    try {
      await query("UPDATE order_objects SET unit_status='SIAP_DISTRIBUSI' WHERE order_id=$1", [orderId]);
      const res = await request(app).patch(`/api/v1/orders/${orderId}/status`)
        .set(auth(adminKantorToken)).send({status:'SELESAI'});
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('PO_UNITS_INCOMPLETE');
      const detail = await request(app).get(`/api/v1/orders/${orderId}`).set(auth(marketingToken));
      expect(detail.body.unitProgress.totalUnits).toBe(rows.length);
      expect(detail.body.unitProgress.canCompletePo).toBe(false);
    } finally {
      for (const row of rows) await query('UPDATE order_objects SET unit_status=$3 WHERE order_id=$1 AND object_id=$2',
        [orderId,row.object_id,row.unit_status]);
    }
  });
  it('menampilkan tanggal aktivitas tanpa jam pada ringkasan Inspector', async () => {
    const berkala = (await activityByType(orderId, 'BERKALA'))[0];
    await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${berkala.id}/assign`)
      .set(auth(marketingToken))
      .send({ inspectorId })
      .expect(200);

    const dashboard = await request(app).get('/api/v1/dashboard/summary').set(auth(inspectorToken)).expect(200);
    expect(dashboard.body.assignedUnits.find((unit) => unit.activity_id === berkala.id))
      .toMatchObject({ planned_date: '2026-03-12', start_at: null, end_at: null });
  });

});
