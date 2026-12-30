import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';
import { loadCandidates } from '../services/client-reminders.js';

const sfx = crypto.randomBytes(3).toString('hex');
const sign = (u) => jwt.sign({ sub: u.id, role: u.role, email: u.email }, env.jwtSecret, { expiresIn: '2h' });

describe('Unified Suket & Pengiriman Workflow (Opsi 1)', () => {
  const createdUsers = [];
  let adminKantor, marketing, inspector, manager;
  let adminToken, mktToken, inspToken, mgrToken;
  let clientId, objectId, objectId2, orderId, lhppId, lhppId2, suketId, suketId2;
  const suketNo1 = `566/WF-${sfx}/2026`;
  const suketNo2 = `566/WF2-${sfx}/2026`;

  beforeAll(async () => {
    const pw = await bcrypt.hash('SuketWf!1', 4);
    const makeUser = async (prefix, role) => {
      const id = crypto.randomUUID();
      const { rows } = await query(
        `INSERT INTO users (id, email, username, full_name, role, password_hash, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING *`,
        [id, `${prefix}.${sfx}@suketwf.local`, `${prefix}_${sfx}`, `QA ${prefix} ${sfx}`, role, pw]
      );
      createdUsers.push(id);
      return rows[0];
    };

    adminKantor = await makeUser('sw_adm', 'ADMIN_KANTOR');
    marketing = await makeUser('sw_mkt', 'MARKETING');
    inspector = await makeUser('sw_insp', 'INSPECTOR');
    manager = await makeUser('sw_mgr', 'PIMPINAN');

    adminToken = sign(adminKantor);
    mktToken = sign(marketing);
    inspToken = sign(inspector);
    mgrToken = sign(manager);

    const { rows: [client] } = await query(
      `INSERT INTO clients (name, address, email, created_by)
       VALUES ($1, 'Jl. Suket Terpadu No. 1', $2, $3) RETURNING id`,
      [`PT QA SuketWF ${sfx}`, `pic.${sfx}@suketwf.local`, marketing.id]
    );
    clientId = client.id;

    const { rows: [obj1] } = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, 1, 'Forklift WF 1', $2, $3) RETURNING id`,
      [clientId, `SN-WF1-${sfx}`, marketing.id]
    );
    objectId = obj1.id;

    const { rows: [obj2] } = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, 1, 'Forklift WF 2', $2, $3) RETURNING id`,
      [clientId, `SN-WF2-${sfx}`, marketing.id]
    );
    objectId2 = obj2.id;

    const ordRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        clientId,
        poNumber: `PO-SW-${sfx}`,
        poDate: '2026-12-20',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [objectId, objectId2]
      });
    expect(ordRes.status).toBe(201);
    orderId = ordRes.body.order.id;

    const { rows: [tpl] } = await query(
      `SELECT itv.id FROM inspection_template_versions itv
       JOIN inspection_templates it ON it.id = itv.template_id
       WHERE it.category_id = 1 AND itv.status = 'AKTIF'
       ORDER BY itv.version DESC LIMIT 1`
    );

    const seedPublishedLhpp = async (objId, label) => {
      const actRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities`)
        .set('Authorization', `Bearer ${mktToken}`)
        .send({
          objectId: objId,
          inspectionTypeCode: 'BERKALA',
          plannedStartAt: '2026-12-20T02:00:00Z',
          plannedEndAt: '2026-12-20T04:00:00Z'
        });
      expect([200, 201]).toContain(actRes.status);
      const actId = actRes.body.activity.id;
      const { rows: [insp] } = await query(
        `INSERT INTO inspections (order_id, object_id, activity_id, inspector_id, template_version_id, status, conclusion, inspected_at, general_data)
         VALUES ($1, $2, $3, $4, $5, 'TERKIRIM', 'MEMENUHI_SYARAT', '2026-12-20T02:00:00Z', '{"inspection_date":"2026-12-20"}'::jsonb)
         RETURNING id`,
        [orderId, objId, actId, inspector.id, tpl.id]
      );
      const { rows: [lhpp] } = await query(
        `INSERT INTO lhpp_documents (inspection_id, lhpp_no, status, ak3_approved_at, approved_at, published_at, submitted_to_admin_at, prepared_by)
         VALUES ($1, $2, 'MENUNGGU_DISTRIBUSI_ADMIN', '2026-12-21T03:00:00Z', '2026-12-21T03:00:00Z', '2026-12-21T03:00:00Z', '2026-12-20T06:00:00Z', $3)
         RETURNING id`,
        [insp.id, `LHPP-SW-${label}-${sfx}`, inspector.id]
      );
      return lhpp.id;
    };

    lhppId = await seedPublishedLhpp(objectId, '1');
    lhppId2 = await seedPublishedLhpp(objectId2, '2');
  });

  afterAll(async () => {
    const lhppIds = [lhppId, lhppId2].filter(Boolean);
    if (lhppIds.length) {
      await query('DELETE FROM suket_status_history WHERE suket_id IN (SELECT id FROM suket_documents WHERE lhpp_id = ANY($1::uuid[]))', [lhppIds]);
      await query('DELETE FROM suket_documents WHERE lhpp_id = ANY($1::uuid[])', [lhppIds]);
      await query('DELETE FROM lhpp_distribution_history WHERE lhpp_id = ANY($1::uuid[])', [lhppIds]);
    }
    if (orderId) {
      await query('DELETE FROM document_distributions WHERE order_id = $1', [orderId]);
      await query('DELETE FROM lhpp_documents WHERE id = ANY($1::uuid[])', [lhppIds]);
      await query('DELETE FROM inspections WHERE order_id = $1', [orderId]);
      await query('DELETE FROM inspection_activities WHERE order_id = $1', [orderId]);
      await query('DELETE FROM order_revisions WHERE order_id = $1', [orderId]);
      await query('DELETE FROM order_objects WHERE order_id = $1', [orderId]);
      await query('DELETE FROM orders WHERE id = $1', [orderId]);
    }
    const objIds = [objectId, objectId2].filter(Boolean);
    if (objIds.length) {
      await query('DELETE FROM test_objects WHERE id = ANY($1::uuid[])', [objIds]);
    }
    if (clientId) {
      await query('DELETE FROM clients WHERE id = $1', [clientId]);
    }
    if (createdUsers.length) {
      await query('DELETE FROM notifications WHERE user_id = ANY($1::uuid[])', [createdUsers]).catch(() => {});
      await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUsers]).catch(() =>
        query('UPDATE users SET is_active = false, archived_at = now() WHERE id = ANY($1::uuid[])', [createdUsers])
      );
    }
  });

  it('enforces RBAC on workflow list and mutations', async () => {
    const mktList = await request(app).get('/api/v1/suket/workflow').set('Authorization', `Bearer ${mktToken}`);
    expect(mktList.status).toBe(403);

    const inspList = await request(app).get('/api/v1/suket/workflow').set('Authorization', `Bearer ${inspToken}`);
    expect(inspList.status).toBe(403);

    const mgrList = await request(app).get('/api/v1/suket/workflow').set('Authorization', `Bearer ${mgrToken}`);
    expect(mgrList.status).toBe(200);
    expect(mgrList.body).toHaveProperty('counts');

    const mgrSubmit = await request(app)
      .post('/api/v1/suket/workflow/submit-dinas')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ items: [{ lhppId, objectId }], submittedDate: '2026-12-22' });
    expect(mgrSubmit.status).toBe(403);

    const mktPay = await request(app)
      .post('/api/v1/suket/workflow/payment')
      .set('Authorization', `Bearer ${mktToken}`)
      .send({ suketIds: [crypto.randomUUID()], paymentStatus: 'SUDAH_DIBAYAR' });
    expect(mktPay.status).toBe(403);

    const inspDeliver = await request(app)
      .post('/api/v1/suket/workflow/deliver-client')
      .set('Authorization', `Bearer ${inspToken}`)
      .send({ suketIds: [crypto.randomUUID()], distributedDate: '2026-12-25' });
    expect(inspDeliver.status).toBe(403);
  });

  it('runs the full linear flow: SIAP_AJUKAN -> PROSES_DISNAKER -> TERBIT (wajib No. Suket) -> BELUM_BAYAR gate -> SUDAH_DIBAYAR -> TERKIRIM', async () => {
    // 1. Both published LHPPs appear in SIAP_AJUKAN
    const initial = await request(app)
      .get('/api/v1/suket/workflow?stage=SIAP_AJUKAN&q=' + encodeURIComponent(`PO-SW-${sfx}`))
      .set('Authorization', `Bearer ${adminToken}`);
    expect(initial.status).toBe(200);
    expect(initial.body.items).toHaveLength(2);
    expect(initial.body.counts.siapAjukan).toBe(2);

    // 2. Batch submit both units to Disnaker
    const subRes = await request(app)
      .post('/api/v1/suket/workflow/submit-dinas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          { lhppId, objectId },
          { lhppId: lhppId2, objectId: objectId2 }
        ],
        submittedDate: '2026-12-22',
        issuer: 'Disnakertrans Jawa Barat'
      });
    expect(subRes.status).toBe(200);
    expect(subRes.body.updatedCount).toBe(2);
    suketId = subRes.body.items.find((x) => x.lhpp_id === lhppId).id;
    suketId2 = subRes.body.items.find((x) => x.lhpp_id === lhppId2).id;

    // 3. Reject TERBIT without Nomor Suket (400)
    const missingNo = await request(app)
      .patch(`/api/v1/suket/${suketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'TERBIT',
        suketNo: '',
        issuedDate: '2026-12-24',
        validUntil: '2027-01-10'
      });
    expect(missingNo.status).toBe(400);
    expect(missingNo.body.error.code).toBe('SUKET_TERBIT_INCOMPLETE');

    // 4. Record TERBIT with valid Nomor Suket (valid_until within 30 days to verify reminder candidate)
    const issuedRes1 = await request(app)
      .patch(`/api/v1/suket/${suketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'TERBIT',
        suketNo: suketNo1,
        issuedDate: '2026-12-24',
        validUntil: '2027-01-15',
        issuer: 'Disnakertrans Jawa Barat'
      });
    expect(issuedRes1.status).toBe(200);
    expect(issuedRes1.body.suket.payment_status).toBe('BELUM_BAYAR');

    // 5. Duplicate Nomor Suket returns 409 DUPLICATE_SUKET_NO
    const dupRes = await request(app)
      .patch(`/api/v1/suket/${suketId2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'TERBIT',
        suketNo: suketNo1,
        issuedDate: '2026-12-24',
        validUntil: '2027-12-24'
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_SUKET_NO');

    // Record second unit with unique Nomor Suket
    const issuedRes2 = await request(app)
      .patch(`/api/v1/suket/${suketId2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'TERBIT',
        suketNo: suketNo2,
        issuedDate: '2026-12-24',
        validUntil: '2027-12-24'
      });
    expect(issuedRes2.status).toBe(200);

    // Reminder engine picks up issued Suket expiring within 30 days
    const candidates = await loadCandidates();
    expect(candidates.some((c) => c.object_id === objectId)).toBe(true);

    // 6. Payment gate: cannot deliver client while BELUM_BAYAR
    const blockedDeliver = await request(app)
      .post('/api/v1/suket/workflow/deliver-client')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ suketIds: [suketId], distributedDate: '2026-12-25' });
    expect(blockedDeliver.status).toBe(409);
    expect(blockedDeliver.body.error.code).toBe('PAYMENT_REQUIRED');

    // 7. Mark first unit as SUDAH_DIBAYAR
    const payRes = await request(app)
      .post('/api/v1/suket/workflow/payment')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        suketIds: [suketId],
        paymentStatus: 'SUDAH_DIBAYAR',
        paymentDate: '2026-12-25',
        paymentNotes: 'INV-001'
      });
    expect(payRes.status).toBe(200);
    expect(payRes.body.items[0].payment_status).toBe('SUDAH_DIBAYAR');

    const readyCheck = await request(app)
      .get('/api/v1/suket/workflow?stage=SIAP_KIRIM&q=' + encodeURIComponent(`PO-SW-${sfx}`))
      .set('Authorization', `Bearer ${adminToken}`);
    expect(readyCheck.status).toBe(200);
    expect(readyCheck.body.items).toHaveLength(1);
    expect(readyCheck.body.items[0].suket_id).toBe(suketId);
    expect(readyCheck.body.counts.belumBayar).toBe(1);

    // 8. Deliver first unit to client
    const deliverRes = await request(app)
      .post('/api/v1/suket/workflow/deliver-client')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        suketIds: [suketId],
        distributedDate: '2026-12-26',
        recipientName: 'Bu Dina'
      });
    expect(deliverRes.status).toBe(200);

    const { rows: [lhppAfter] } = await query('SELECT status, client_distribution_status, dinas_distribution_status FROM lhpp_documents WHERE id = $1', [lhppId]);
    expect(lhppAfter.client_distribution_status).toBe('DITERIMA');
    expect(lhppAfter.dinas_distribution_status).toBe('DITERIMA');
    expect(lhppAfter.status).toBe('SELESAI_DISTRIBUSI');

    // 9. Cannot revert payment status to BELUM_BAYAR after already sent to client
    const revertPay = await request(app)
      .post('/api/v1/suket/workflow/payment')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ suketIds: [suketId], paymentStatus: 'BELUM_BAYAR' });
    expect(revertPay.status).toBe(409);
    expect(revertPay.body.error.code).toBe('SUKET_ALREADY_SENT');
  });
});
