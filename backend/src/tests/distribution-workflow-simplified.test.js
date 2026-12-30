import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { readFileSync } from 'node:fs';
import { pool, query } from '../database/pool.js';
import { syncDeliveredUnitStatus } from '../services/delivered-unit.js';
import { formatBookingRef } from '../utils/booking-ref.js';

const sfx = crypto.randomBytes(3).toString('hex');
const sign = (u) => jwt.sign({ sub: u.id, role: u.role, email: u.email }, env.jwtSecret, { expiresIn: '2h' });

describe('Simplified 3-Step Distribution Workflow (Dinas -> Suket -> Klien)', () => {
  const createdUsers = [];
  let adminKantor, marketing, inspector, manager;
  let adminToken, mktToken, inspToken, mgrToken;
  let clientId, objectId, orderId, activityId, inspectionId, bapId, lhppId;
  let dinasDistId, clientLhppDistId, createdSuketId;

  beforeAll(async () => {
    const pw = await bcrypt.hash('DistFlow!1', 4);
    const makeUser = async (prefix, role) => {
      const id = crypto.randomUUID();
      const { rows } = await query(
        `INSERT INTO users (id, email, username, full_name, role, password_hash, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING *`,
        [id, `${prefix}.${sfx}@distflow.local`, `${prefix}_${sfx}`, `QA ${prefix} ${sfx}`, role, pw]
      );
      createdUsers.push(id);
      return rows[0];
    };

    adminKantor = await makeUser('df_adm', 'ADMIN_KANTOR');
    marketing = await makeUser('df_mkt', 'MARKETING');
    inspector = await makeUser('df_insp', 'INSPECTOR');
    manager = await makeUser('df_mgr', 'PIMPINAN');

    adminToken = sign(adminKantor);
    mktToken = sign(marketing);
    inspToken = sign(inspector);
    mgrToken = sign(manager);

    const { rows: [client] } = await query(
      `INSERT INTO clients (name, address, created_by)
       VALUES ($1, 'Jl. Distribusi QA No. 1', $2) RETURNING id`,
      [`PT QA DistFlow ${sfx}`, marketing.id]
    );
    clientId = client.id;

    const { rows: [obj] } = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, 1, 'Forklift QA DistFlow', $2, $3) RETURNING id`,
      [clientId, `SN-DF-${sfx}`, marketing.id]
    );
    objectId = obj.id;

    const ordRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        clientId,
        poNumber: `PO-DF-${sfx}`,
        poDate: '2026-12-28',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [objectId]
      });
    expect(ordRes.status).toBe(201);
    orderId = ordRes.body.order.id;

    const actRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        objectId,
        inspectionTypeCode: 'BERKALA',
        plannedStartAt: '2026-12-28T02:00:00Z',
        plannedEndAt: '2026-12-28T04:00:00Z'
      });
    expect([200, 201]).toContain(actRes.status);
    activityId = actRes.body.activity.id;

    const { rows: [tpl] } = await query(
      `SELECT itv.id FROM inspection_template_versions itv
       JOIN inspection_templates it ON it.id = itv.template_id
       WHERE it.category_id = 1 AND itv.status = 'AKTIF'
       ORDER BY itv.version DESC LIMIT 1`
    );

    const { rows: [insp] } = await query(
      `INSERT INTO inspections (order_id, object_id, activity_id, inspector_id, template_version_id, status, conclusion, inspected_at, general_data)
       VALUES ($1, $2, $3, $4, $5, 'TERKIRIM', 'MEMENUHI_SYARAT', '2026-12-28T02:00:00Z', '{"inspection_date":"2026-12-28"}'::jsonb)
       RETURNING id`,
      [orderId, objectId, activityId, inspector.id, tpl.id]
    );
    inspectionId = insp.id;

    const { rows: [bap] } = await query(
      `INSERT INTO bap_documents (bap_no, inspection_id, order_id, object_id, status, conclusion, finalized_at, finalized_by)
       VALUES ($1, $2, $3, $4, 'FINAL', 'MEMENUHI_SYARAT', now(), $5) RETURNING id`,
      [`BAP/DF/${sfx}`, inspectionId, orderId, objectId, inspector.id]
    );
    bapId = bap.id;

    const { rows: [lhpp] } = await query(
      `INSERT INTO lhpp_documents (
         inspection_id, bap_id, lhpp_no, status, version, prepared_by,
         requires_client_distribution, requires_dinas_distribution,
         client_distribution_status, dinas_distribution_status
       )
       VALUES ($1, $2, $3, 'MENUNGGU_DISTRIBUSI_ADMIN', 1, $4, true, true, 'BELUM_DIKIRIM', 'BELUM_DIKIRIM')
       RETURNING id`,
      [inspectionId, bapId, `LHPP/DF/${sfx}`, inspector.id]
    );
    lhppId = lhpp.id;

    const { rows: [dinasRow] } = await query(
      `INSERT INTO document_distributions (
         document_type, document_id, document_no, order_id, object_id,
         target_destination, recipient_name, dispatch_media, status, dispatched_by, dispatch_date
       )
       VALUES ('LHPP', $1, $2, $3, $4, 'DISNAKER', 'Seksi Pengawasan K3 Disnaker', 'LANGSUNG', 'SIAP_DIKIRIM', $5, NULL)
       RETURNING id`,
      [lhppId, `LHPP/DF/${sfx}`, orderId, objectId, adminKantor.id]
    );
    dinasDistId = dinasRow.id;

    const { rows: [clientRow] } = await query(
      `INSERT INTO document_distributions (
         document_type, document_id, document_no, order_id, object_id,
         target_destination, recipient_name, dispatch_media, status, dispatched_by, dispatch_date
       )
       VALUES ('LHPP', $1, $2, $3, $4, 'KLIEN', $5, 'PORTAL', 'SIAP_DIKIRIM', $6, NULL)
       RETURNING id`,
      [lhppId, `LHPP/DF/${sfx}`, orderId, objectId, `PT QA DistFlow ${sfx}`, adminKantor.id]
    );
    clientLhppDistId = clientRow.id;
  });

  afterAll(async () => {
    if (createdSuketId) {
      await query('DELETE FROM suket_status_history WHERE suket_id = $1', [createdSuketId]).catch(() => {});
      await query('DELETE FROM suket_documents WHERE id = $1', [createdSuketId]).catch(() => {});
    }
    if (lhppId) {
      await query('DELETE FROM suket_status_history WHERE suket_id IN (SELECT id FROM suket_documents WHERE lhpp_id = $1)', [lhppId]).catch(() => {});
      await query('DELETE FROM suket_documents WHERE lhpp_id = $1', [lhppId]).catch(() => {});
      await query('DELETE FROM lhpp_distribution_history WHERE lhpp_id = $1', [lhppId]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE id = $1', [lhppId]).catch(() => {});
    }
    if (orderId) {
      await query('DELETE FROM document_distributions WHERE order_id = $1', [orderId]).catch(() => {});
    }
    if (bapId) await query('DELETE FROM bap_documents WHERE id = $1', [bapId]).catch(() => {});
    if (inspectionId) await query('DELETE FROM inspections WHERE id = $1', [inspectionId]).catch(() => {});
    if (activityId) await query('DELETE FROM inspection_activities WHERE id = $1', [activityId]).catch(() => {});
    if (orderId) {
      await query('DELETE FROM order_objects WHERE order_id = $1', [orderId]).catch(() => {});
      await query('DELETE FROM order_status_history WHERE order_id = $1', [orderId]).catch(() => {});
      await query('DELETE FROM orders WHERE id = $1', [orderId]).catch(() => {});
    }
    if (objectId) await query('DELETE FROM test_objects WHERE id = $1', [objectId]).catch(() => {});
    if (clientId) await query('DELETE FROM clients WHERE id = $1', [clientId]).catch(() => {});
    for (const uid of createdUsers) {
      await query('DELETE FROM audit_logs WHERE user_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM users WHERE id = $1', [uid]).catch(() => {});
    }
  });

  const readUnit = async db => (await db.query(
    'SELECT unit_status, updated_at FROM order_objects WHERE order_id=$1 AND object_id=$2',
    [orderId, objectId]
  )).rows[0];

  it('Suket mandiri tidak menutup Booking alat yang sama', async () => {
    const before = await readUnit(pool);
    const res = await request(app).post('/api/v1/suket')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ objectId, suketNo: `QA-standalone-${sfx}`, status: 'TERBIT',
        issuedDate: '2026-12-28', validUntil: '2027-12-28',
        distributedDate: '2026-12-29', distributionStatus: 'DIKIRIM' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    try {
      expect(await readUnit(pool)).toEqual(before);
    } finally {
      await query('DELETE FROM suket_status_history WHERE suket_id=$1', [res.body.suket.id]);
      await query('DELETE FROM suket_documents WHERE id=$1', [res.body.suket.id]);
    }
  });

  it('GET /api/v1/distributions mengembalikan field pengayaan lhpp_source_file_* dan suket_*', async () => {
    const res = await request(app)
      .get('/api/v1/distributions')
      .query({ objectId })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const dinasItem = res.body.items.find((d) => d.id === dinasDistId);
    expect(dinasItem).toBeTruthy();
    expect(dinasItem).toHaveProperty('lhpp_source_file_id');
    expect(dinasItem).toHaveProperty('suket_id');
    expect(dinasItem).toHaveProperty('suket_status');
    expect(dinasItem).toHaveProperty('suket_no');
  });

  it('POST /api/v1/distributions/:id/suket-issued menolak role non-admin dengan 403', async () => {
    const payload = {
      suketNo: `566/SUKET-DF/${sfx}`,
      issuedDate: '2026-12-28',
      validUntil: '2027-12-28',
      issuer: 'Disnakertrans QA'
    };
    await request(app).post(`/api/v1/distributions/${dinasDistId}/suket-issued`).set('Authorization', `Bearer ${mgrToken}`).send(payload).expect(403);
    await request(app).post(`/api/v1/distributions/${dinasDistId}/suket-issued`).set('Authorization', `Bearer ${inspToken}`).send(payload).expect(403);
    await request(app).post(`/api/v1/distributions/${dinasDistId}/suket-issued`).set('Authorization', `Bearer ${mktToken}`).send(payload).expect(403);
  });

  it('POST /api/v1/distributions/:id/suket-issued membuat Suket TERBIT, menandai Dinas DITERIMA, dan sinkron ke LHPP', async () => {
    const suketNo = `566/SUKET-DF/${sfx}`;
    const res = await request(app)
      .post(`/api/v1/distributions/${dinasDistId}/suket-issued`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        suketNo,
        issuedDate: '2026-12-28',
        validUntil: '2027-12-28',
        issuer: 'Disnakertrans Provinsi Jawa Barat',
        notes: 'Suket terbit dan diambil langsung'
      })
      .expect(200);

    expect(res.body.suket.status).toBe('TERBIT');
    expect(res.body.suket.suket_no).toBe(suketNo);
    expect(res.body.distribution.status).toBe('DITERIMA');
    createdSuketId = res.body.suket.id;

    const { rows: [lhppRow] } = await query(
      'SELECT dinas_distribution_status FROM lhpp_documents WHERE id = $1',
      [lhppId]
    );
    expect(lhppRow.dinas_distribution_status).toBe('DITERIMA');

    // Upsert update on same distribution updates existing Suket without duplicate
    const updatedSuketNo = `566/SUKET-DF-REV/${sfx}`;
    const res2 = await request(app)
      .post(`/api/v1/distributions/${dinasDistId}/suket-issued`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        suketNo: updatedSuketNo,
        issuedDate: '2026-12-28',
        validUntil: '2027-12-28',
        issuer: 'Disnakertrans Provinsi Jawa Barat'
      })
      .expect(200);
    expect(res2.body.suket.id).toBe(createdSuketId);
    expect(res2.body.suket.suket_no).toBe(updatedSuketNo);
  });

  it('PATCH /api/v1/distributions/:id/status ke KLIEN menolak DITERIMA tanpa bukti (400), lalu mendukung 1-step DITERIMA & auto-sync Suket', async () => {
    // Reject empty evidence
    const errRes = await request(app)
      .patch(`/api/v1/distributions/${clientLhppDistId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'DITERIMA',
        dispatchDate: '2026-12-28',
        dispatchMedia: 'LANGSUNG'
      })
      .expect(400);
    expect(errRes.body.error?.code).toBe('DELIVERY_EVIDENCE_REQUIRED');

    // Direct 1-step SIAP_DIKIRIM -> DITERIMA with recipient note
    const okRes = await request(app)
      .patch(`/api/v1/distributions/${clientLhppDistId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'DITERIMA',
        dispatchDate: '2026-12-28',
        dispatchMedia: 'LANGSUNG',
        notes: 'Diterima langsung oleh Bpk. Budi (HSE)'
      })
      .expect(200);
    expect(okRes.body.distribution.status).toBe('DITERIMA');

    const { rows: [lhppRow] } = await query(
      'SELECT client_distribution_status, status FROM lhpp_documents WHERE id = $1',
      [lhppId]
    );
    expect(lhppRow.client_distribution_status).toBe('DITERIMA');
    expect(lhppRow.status).toBe('SELESAI_DISTRIBUSI');

    const { rows: [suketRow] } = await query(
      'SELECT distribution_status FROM suket_documents WHERE id = $1',
      [createdSuketId]
    );
    expect(suketRow.distribution_status).toBe('DITERIMA_KLIEN');

    const { rows: [unitRow] } = await query(
      'SELECT unit_status FROM order_objects WHERE order_id = $1 AND object_id = $2',
      [orderId, objectId]
    );
    expect(unitRow.unit_status).toBe('SELESAI');
    expect(formatBookingRef('PO-TEST-001', 'ORD/202612/0014')).toBe('PO-TEST-001 / ORD/202612/0014');
    expect(formatBookingRef('', 'ORD/202612/0014')).toBe('ORD/202612/0014');
    expect(formatBookingRef('ORD/202612/0014', 'ORD/202612/0014')).toBe('ORD/202612/0014');
  });

  it.each(['booking batal', 'aktivitas batal', 'aktivitas kedua', 'BAP draf', 'LHPP draf', 'belum terkirim', 'Suket terkirim', 'lengkap'])(
    'migrasi 065 aman dan idempoten untuk %s', async scenario => {
      const sql = readFileSync(new URL('../../migrations/065_sync_completed_unit_status.sql', import.meta.url), 'utf8');
      const db = await pool.connect();
      try {
        await db.query('BEGIN');
        await db.query("UPDATE order_objects SET unit_status='SIAP_DISTRIBUSI' WHERE order_id=$1 AND object_id=$2", [orderId, objectId]);
        if (scenario === 'booking batal') await db.query("UPDATE orders SET status='DIBATALKAN' WHERE id=$1", [orderId]);
        if (scenario === 'aktivitas batal') await db.query("UPDATE inspection_activities SET status='DIBATALKAN' WHERE id=$1", [activityId]);
        if (scenario === 'aktivitas kedua') await db.query(
          `INSERT INTO inspection_activities (order_id, order_object_id, object_id, inspection_type_code, sequence_no, created_by)
           SELECT order_id, order_object_id, object_id, inspection_type_code, sequence_no+1, created_by
           FROM inspection_activities WHERE id=$1`, [activityId]);
        if (scenario === 'BAP draf') await db.query("UPDATE bap_documents SET status='DRAF' WHERE id=$1", [bapId]);
        if (scenario === 'LHPP draf') await db.query("UPDATE lhpp_documents SET status='DRAF' WHERE id=$1", [lhppId]);
        if (['belum terkirim', 'Suket terkirim'].includes(scenario)) {
          await db.query("UPDATE lhpp_documents SET status='DISTRIBUSI_PROSES' WHERE id=$1", [lhppId]);
          if (scenario === 'belum terkirim') {
            await db.query("UPDATE suket_documents SET distribution_status='BELUM_DIKIRIM' WHERE id=$1", [createdSuketId]);
          }
        }
        const expected = ['lengkap', 'Suket terkirim'].includes(scenario) ? 'SELESAI' : 'SIAP_DISTRIBUSI';
        await db.query('SAVEPOINT runtime');
        await syncDeliveredUnitStatus(db, { lhppId, objectId, actorId: adminKantor.id });
        expect((await readUnit(db)).unit_status).toBe(expected);
        await db.query('ROLLBACK TO SAVEPOINT runtime');
        await db.query(sql);
        expect((await readUnit(db)).unit_status).toBe(expected);
        expect((await db.query(sql)).rowCount).toBe(0);
      } finally {
        await db.query('ROLLBACK');
        db.release();
      }
    }
  );

  it('Opsi A: POST /api/v1/suket DIAJUKAN & PATCH TERBIT otomatis menyinkronkan pengiriman Disnaker dan LHPP', async () => {
    const { rows: [obj2] } = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, 1, 'Crane QA Opsi A', $2, $3) RETURNING id`,
      [clientId, `SN-DFA-${sfx}`, marketing.id]
    );
    const ord2Res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        clientId,
        poNumber: `PO-DFA-${sfx}`,
        poDate: '2026-12-28',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [obj2.id]
      });
    expect(ord2Res.status).toBe(201);
    const order2Id = ord2Res.body.order.id;
    const act2Res = await request(app)
      .post(`/api/v1/orders/${order2Id}/activities`)
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        objectId: obj2.id,
        inspectionTypeCode: 'BERKALA',
        plannedStartAt: '2026-12-28T06:00:00Z',
        plannedEndAt: '2026-12-28T08:00:00Z'
      });
    expect([200, 201]).toContain(act2Res.status);
    const act2Id = act2Res.body.activity.id;
    const { rows: [tpl] } = await query(
      `SELECT itv.id FROM inspection_template_versions itv
       JOIN inspection_templates it ON it.id = itv.template_id
       WHERE it.category_id = 1 AND itv.status = 'AKTIF'
       ORDER BY itv.version DESC LIMIT 1`
    );
    const { rows: [insp2] } = await query(
      `INSERT INTO inspections (order_id, object_id, activity_id, inspector_id, template_version_id, status, conclusion, inspected_at, general_data)
       VALUES ($1, $2, $3, $4, $5, 'TERKIRIM', 'MEMENUHI_SYARAT', '2026-12-28T03:00:00Z', '{"inspection_date":"2026-12-28"}'::jsonb)
       RETURNING id`,
      [order2Id, obj2.id, act2Id, inspector.id, tpl.id]
    );
    const { rows: [bap2] } = await query(
      `INSERT INTO bap_documents (bap_no, inspection_id, order_id, object_id, status, conclusion, finalized_at, finalized_by)
       VALUES ($1, $2, $3, $4, 'FINAL', 'MEMENUHI_SYARAT', now(), $5) RETURNING id`,
      [`BAP/DFA/${sfx}`, insp2.id, order2Id, obj2.id, inspector.id]
    );
    const { rows: [lhpp2] } = await query(
      `INSERT INTO lhpp_documents (
         inspection_id, bap_id, lhpp_no, status, version, prepared_by,
         requires_client_distribution, requires_dinas_distribution,
         client_distribution_status, dinas_distribution_status
       )
       VALUES ($1, $2, $3, 'MENUNGGU_DISTRIBUSI_ADMIN', 1, $4, true, true, 'BELUM_DIKIRIM', 'BELUM_DIKIRIM')
       RETURNING id`,
      [insp2.id, bap2.id, `LHPP/DFA/${sfx}`, inspector.id]
    );

    let suket2Id;
    try {
      const createRes = await request(app)
        .post('/api/v1/suket')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          objectId: obj2.id,
          lhppId: lhpp2.id,
          applicationNo: `APP-DFA-${sfx}`,
          status: 'DIAJUKAN',
          submittedDate: '2026-12-28',
          issuer: 'Disnakertrans QA Opsi A'
        })
        .expect(201);
      suket2Id = createRes.body.suket.id;

      const { rows: [dinasAfterSubmit] } = await query(
        `SELECT status FROM document_distributions
         WHERE document_type = 'LHPP' AND document_id = $1 AND target_destination = 'DISNAKER'`,
        [lhpp2.id]
      );
      expect(dinasAfterSubmit.status).toBe('DIKIRIM');

      const { rows: [lhppAfterSubmit] } = await query(
        'SELECT dinas_distribution_status FROM lhpp_documents WHERE id = $1',
        [lhpp2.id]
      );
      expect(lhppAfterSubmit.dinas_distribution_status).toBe('DIKIRIM');

      await request(app)
        .patch(`/api/v1/suket/${suket2Id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'TERBIT',
          suketNo: `566/OPSI-A/${sfx}`,
          issuedDate: '2026-12-28',
          validUntil: '2027-12-28'
        })
        .expect(200);

      const { rows: [dinasAfterIssued] } = await query(
        `SELECT status FROM document_distributions
         WHERE document_type = 'LHPP' AND document_id = $1 AND target_destination = 'DISNAKER'`,
        [lhpp2.id]
      );
      expect(dinasAfterIssued.status).toBe('DITERIMA');

      const { rows: [lhppAfterIssued] } = await query(
        'SELECT dinas_distribution_status FROM lhpp_documents WHERE id = $1',
        [lhpp2.id]
      );
      expect(lhppAfterIssued.dinas_distribution_status).toBe('DITERIMA');
    } finally {
      if (suket2Id) {
        await query('DELETE FROM suket_status_history WHERE suket_id = $1', [suket2Id]).catch(() => {});
        await query('DELETE FROM suket_documents WHERE id = $1', [suket2Id]).catch(() => {});
      }
      await query('DELETE FROM document_distributions WHERE document_id = $1', [lhpp2.id]).catch(() => {});
      await query('DELETE FROM lhpp_distribution_history WHERE lhpp_id = $1', [lhpp2.id]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE id = $1', [lhpp2.id]).catch(() => {});
      await query('DELETE FROM bap_documents WHERE id = $1', [bap2.id]).catch(() => {});
      await query('DELETE FROM inspections WHERE id = $1', [insp2.id]).catch(() => {});
      await query('DELETE FROM inspection_activities WHERE id = $1', [act2Id]).catch(() => {});
      await query('DELETE FROM order_objects WHERE order_id = $1 AND object_id = $2', [order2Id, obj2.id]).catch(() => {});
      await query('DELETE FROM order_revisions WHERE order_id = $1', [order2Id]);
      await query('DELETE FROM order_status_history WHERE order_id = $1', [order2Id]);
      await query('DELETE FROM orders WHERE id = $1', [order2Id]);
      await query('DELETE FROM test_objects WHERE id = $1', [obj2.id]).catch(() => {});
    }
  });
});
