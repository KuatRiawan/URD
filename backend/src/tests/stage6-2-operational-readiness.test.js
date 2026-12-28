import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';
import { buildReminderMessage } from '../services/client-reminders.js';
import { buildLhppDataSnapshot, resolveLhppTemplate } from '../services/lhpp-template-service.js';
import { sendEmail, sendWhatsApp } from '../services/notifier.js';
import {
  DEFAULT_AUTO_NUMBERING,
  formatDocumentNumber,
  invalidateSettingsCache,
  normalizeAutoNumbering
} from '../services/system-settings-service.js';

const sfx = crypto.randomBytes(3).toString('hex');
const sign = (u) => jwt.sign({ sub: u.id, role: u.role, email: u.email }, env.jwtSecret, { expiresIn: '2h' });

describe('Stage 6.2 — Operational Readiness, Numbering, Distribution, Integrations & AK3 Matrix', () => {
  const createdUsers = [];
  const createdOrderIds = [];
  const createdClientIds = [];
  const createdBackupIds = [];
  const createdBackupFiles = [];

  let sysAdmin, adminKantor, marketing, inspectorOwner, inspectorAk3, managerAk3, managerNoSkp, inactiveUser;
  let sysToken, adminToken, mktToken, ownerToken, inspAk3Token, mgrAk3Token, mgrNoSkpToken, inactiveToken;
  let clientId, objectId, orderId, activityId, inspectionId, bapId, lhppId;

  beforeAll(async () => {
    const pw = await bcrypt.hash('Stage62Pass!1', 4);
    const makeUser = async (prefix, role, active = true) => {
      const id = crypto.randomUUID();
      const email = `${prefix}.${sfx}@stage62.local`;
      const { rows } = await query(
        `INSERT INTO users (id, email, username, full_name, role, password_hash, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [id, email, `${prefix}_${sfx}`, `QA ${prefix} ${sfx}`, role, pw, active]
      );
      createdUsers.push(id);
      return rows[0];
    };

    sysAdmin = await makeUser('s62_sys', 'ADMIN_SISTEM');
    adminKantor = await makeUser('s62_adm', 'ADMIN_KANTOR');
    marketing = await makeUser('s62_mkt', 'MARKETING');
    inspectorOwner = await makeUser('s62_own', 'INSPECTOR');
    inspectorAk3 = await makeUser('s62_iak3', 'INSPECTOR');
    managerAk3 = await makeUser('s62_mak3', 'PIMPINAN');
    managerNoSkp = await makeUser('s62_mnoskp', 'PIMPINAN');
    inactiveUser = await makeUser('s62_inact', 'PIMPINAN', false);

    sysToken = sign(sysAdmin);
    adminToken = sign(adminKantor);
    mktToken = sign(marketing);
    ownerToken = sign(inspectorOwner);
    inspAk3Token = sign(inspectorAk3);
    mgrAk3Token = sign(managerAk3);
    mgrNoSkpToken = sign(managerNoSkp);
    inactiveToken = sign(inactiveUser);

    // Inspector AK3: active PAA (category 1)
    await request(app)
      .post(`/api/v1/inspectors/${inspectorAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-S62-INSP-PAA-${sfx}`,
        scope: 'Pesawat Angkat & Angkut',
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2030-12-31'
      })
      .expect(201);

    // Manager AK3: active PAA (category 1) + expired PTP (category 2)
    await request(app)
      .post(`/api/v1/inspectors/${managerAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-S62-MGR-PAA-${sfx}`,
        scope: 'Pesawat Angkat & Angkut',
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2030-12-31'
      })
      .expect(201);

    await request(app)
      .post(`/api/v1/inspectors/${managerAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 2,
        certificateNo: `SKP-S62-MGR-PTP-EXP-${sfx}`,
        scope: 'Pesawat Tenaga & Produksi (Expired)',
        isActive: true,
        validFrom: '2020-01-01',
        validUntil: '2022-12-31'
      })
      .expect(201);

    // Synthetic client, object, order, activity, inspection, BAP, LHPP
    const cRes = await query(
      `INSERT INTO clients (name, address, created_by)
       VALUES ($1, 'Jl. QA Stage 6.2 No. 1', $2) RETURNING id`,
      [`PT QA Stage62 ${sfx}`, marketing.id]
    );
    clientId = cRes.rows[0].id;
    createdClientIds.push(clientId);

    const oRes = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, 1, 'Crane QA Stage 6.2', $2, $3) RETURNING id`,
      [clientId, `SN-S62-${sfx}`, marketing.id]
    );
    objectId = oRes.rows[0].id;

    const ordRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        clientId,
        poNumber: `PO-S62-${sfx}`,
        poDate: '2026-12-28',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [objectId]
      });
    expect(ordRes.status).toBe(201);
    orderId = ordRes.body.order.id;
    createdOrderIds.push(orderId);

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

    const inspRes = await query(
      `INSERT INTO inspections (order_id, object_id, activity_id, inspector_id, template_version_id, status, conclusion, inspected_at, general_data)
       VALUES ($1, $2, $3, $4, $5, 'TERKIRIM', 'MEMENUHI_SYARAT', '2026-12-28T02:00:00Z', '{"inspection_date":"2026-12-28"}'::jsonb)
       RETURNING id`,
      [orderId, objectId, activityId, inspectorOwner.id, tpl.id]
    );
    inspectionId = inspRes.rows[0].id;

    const bapRes = await query(
      `INSERT INTO bap_documents (bap_no, inspection_id, order_id, object_id, status, conclusion, finalized_at, finalized_by)
       VALUES ($1, $2, $3, $4, 'FINAL', 'MEMENUHI_SYARAT', now(), $5) RETURNING id`,
      [`BAP/S62/${sfx}`, inspectionId, orderId, objectId, inspectorOwner.id]
    );
    bapId = bapRes.rows[0].id;

    const lhppRes = await query(
      `INSERT INTO lhpp_documents (inspection_id, bap_id, lhpp_no, status, version, prepared_by)
       VALUES ($1, $2, $3, 'DRAF', 1, $4) RETURNING id`,
      [inspectionId, bapId, `LHPP/S62/${sfx}`, inspectorOwner.id]
    );
    lhppId = lhppRes.rows[0].id;
  });

  afterAll(async () => {
    for (const id of createdBackupIds) {
      await query('DELETE FROM database_backups WHERE id = $1', [id]).catch(() => {});
    }
    for (const f of createdBackupFiles) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    if (orderId) {
      await query('DELETE FROM document_distributions WHERE order_id = $1', [orderId]).catch(() => {});
    }
    if (lhppId) {
      await query('DELETE FROM lhpp_distribution_history WHERE lhpp_id = $1', [lhppId]).catch(() => {});
      await query('DELETE FROM lhpp_revisions WHERE lhpp_id = $1', [lhppId]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE id = $1', [lhppId]).catch(() => {});
    }
    if (bapId) {
      await query('DELETE FROM bap_documents WHERE id = $1', [bapId]).catch(() => {});
    }
    if (inspectionId) {
      await query('DELETE FROM inspections WHERE id = $1', [inspectionId]).catch(() => {});
    }
    if (activityId) {
      await query('DELETE FROM inspection_activities WHERE id = $1', [activityId]).catch(() => {});
    }
    for (const oid of createdOrderIds) {
      await query('DELETE FROM order_objects WHERE order_id = $1', [oid]).catch(() => {});
      await query('DELETE FROM order_status_history WHERE order_id = $1', [oid]).catch(() => {});
      await query('DELETE FROM orders WHERE id = $1', [oid]).catch(() => {});
    }
    if (objectId) {
      await query('DELETE FROM test_objects WHERE id = $1', [objectId]).catch(() => {});
    }
    for (const cid of createdClientIds) {
      await query('DELETE FROM clients WHERE id = $1', [cid]).catch(() => {});
    }
    for (const uid of createdUsers) {
      await query('DELETE FROM inspector_competencies WHERE inspector_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM notifications WHERE user_id = $1', [uid]).catch(() => {});
      await query('DELETE FROM users WHERE id = $1', [uid]).catch(() => {});
    }
  });

  describe('1. Document Numbering Normalization & Concurrency', () => {
    it('normalizeAutoNumbering mengonversi skema legacy tanpa {COUNTER} menjadi pola valid untuk seluruh 6 dokumen', () => {
      const legacy = {
        po_prefix: 'PO-URD',
        bap_prefix: 'BAP-URD',
        po_pattern: 'PO-URD-{YYYY}-{SEQ:4}',
        bap_pattern: 'BAP-URD-{YYYY}{MM}-{SEQ:4}',
        lhpp_prefix: 'LHPP-URD',
        lhpp_pattern: 'LHPP-URD-{CAT}-{YYYY}-{SEQ:4}',
        suket_prefix: '560/URD/SUKET-K3',
        suket_pattern: '560/URD/SUKET-K3/{YYYY}/{SEQ:4}'
      };
      const normalized = normalizeAutoNumbering(legacy);
      for (const key of Object.keys(DEFAULT_AUTO_NUMBERING)) {
        expect(normalized[key]).toContain('{COUNTER}');
      }
      expect(normalized.order_prefix).toBe('PO-URD-{YEAR}-{COUNTER}');
      expect(normalized.bap_prefix).toBe('BAP-URD-{YEAR}{MONTH}-{COUNTER}');
      expect(normalized.lhpp_prefix).toBe('LHPP-URD-{BIDANG_CODE}-{YEAR}-{COUNTER}');
      expect(normalized.suket_prefix).toBe('560/URD/SUKET-K3/{YEAR}/{COUNTER}');
    });

    it('GET /api/v1/system-settings mengembalikan 6 pola penomoran valid dengan token {COUNTER}', async () => {
      invalidateSettingsCache();
      const res = await request(app)
        .get('/api/v1/system-settings')
        .set('Authorization', `Bearer ${sysToken}`)
        .expect(200);

      const numbering = res.body.settings?.auto_numbering?.value;
      expect(numbering).toBeTruthy();
      for (const key of Object.keys(DEFAULT_AUTO_NUMBERING)) {
        expect(numbering[key]).toContain('{COUNTER}');
      }
    });

    it('20 generasi nomor konkuren untuk bap/lhpp/order/assignment/bast (dan format suket) menghasilkan 0 duplikat', async () => {
      const seqMap = {
        bap: 'bap_no_seq',
        lhpp: 'lhpp_no_seq',
        order: 'order_no_seq',
        assignment: 'order_no_seq',
        bast: 'order_no_seq'
      };
      for (const [docType, seqName] of Object.entries(seqMap)) {
        const numbers = await Promise.all(
          Array.from({ length: 20 }, async () => {
            const { rows } = await query(`SELECT nextval('${seqName}') AS seq`);
            return formatDocumentNumber(docType, {
              counter: rows[0].seq,
              categoryCode: 'PAA',
              date: new Date('2026-12-28T00:00:00Z')
            });
          })
        );
        expect(new Set(numbers).size).toBe(20);
      }
      // Suket numbers are assigned externally by Disnaker; verify formatDocumentNumber uniqueness for sequential inputs
      const suketNumbers = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          formatDocumentNumber('suket', { counter: i + 1, date: new Date('2026-12-28T00:00:00Z') })
        )
      );
      expect(new Set(suketNumbers).size).toBe(20);
    });

    it('5 pembuatan Booking konkuren menghasilkan 5 order_no unik tanpa duplikat', async () => {
      const concObjIds = [];
      for (let idx = 0; idx < 5; idx += 1) {
        const { rows: [o] } = await query(
          `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
           VALUES ($1, 1, $2, $3, $4) RETURNING id`,
          [clientId, `Unit Conc ${idx}`, `SN-C-${sfx}-${idx}`, marketing.id]
        );
        concObjIds.push(o.id);
      }

      const responses = await Promise.all(
        concObjIds.map((oid, idx) =>
          request(app)
            .post('/api/v1/orders')
            .set('Authorization', `Bearer ${mktToken}`)
            .send({
              clientId,
              bookingDocumentType: 'PO',
              poNumber: `PO-CONC-S62-${sfx}-${idx}`,
              poDate: '2026-12-28',
              serviceType: 'PEMERIKSAAN_BERKALA',
              source: 'DOKUMEN_PO',
              inspectionTypeCode: 'BERKALA',
              objectIds: [oid]
            })
        )
      );
      const ok = responses.filter((r) => r.status === 201);
      expect(ok).toHaveLength(5);
      const orderNos = ok.map((r) => r.body.order?.order_no);
      expect(new Set(orderNos).size).toBe(5);
      for (const r of ok) {
        createdOrderIds.push(r.body.order.id);
      }
      await query('DELETE FROM order_objects WHERE object_id = ANY($1::uuid[])', [concObjIds]).catch(() => {});
      await query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [ok.map((r) => r.body.order.id)]).catch(() => {});
      await query('DELETE FROM test_objects WHERE id = ANY($1::uuid[])', [concObjIds]).catch(() => {});
    });

    it('GET /api/v1/distributions/orders/:orderId/bast/pdf mengembalikan PDF valid (200)', async () => {
      const res = await request(app)
        .get(`/api/v1/distributions/orders/${orderId}/bast/pdf`)
        .set('Authorization', `Bearer ${adminToken}`)
        .buffer(true)
        .parse((resStream, cb) => {
          const chunks = [];
          resStream.on('data', (c) => chunks.push(c));
          resStream.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    });
  });

  describe('2. Full AK3 & RBAC Approval Security Matrix (Backend-Enforced)', () => {
    it('menolak pengesahan AK3 sebelum lolos QC Admin Kantor', async () => {
      const res = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${mgrAk3Token}`)
        .send({ expectedVersion: 1 });
      expect([400, 403, 409]).toContain(res.status);
    });

    it('menolak akun nonaktif mengakses endpoint pengesahan', async () => {
      const res = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${inactiveToken}`)
        .send({ expectedVersion: 1 });
      expect([401, 403]).toContain(res.status);
    });

    it('Admin meneruskan LHPP lolos QC → tolak Manager tanpa SKP, tolak SKP expired, tolak kategori salah, tolak versi lama, izinkan Manager ber-SKP valid, tolak double approval', async () => {
      // Attach LHPP PDF & submit to Admin via real endpoints
      const pdfRes = await request(app)
        .get(`/api/v1/lhpp/${lhppId}/pdf`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/document`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .attach('file', pdfRes.body, `LHPP-S62-${sfx}.pdf`)
        .expect(201);
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/submit-to-admin`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ note: 'Submit Stage 6.2 v1' })
        .expect(200);

      // Forward to managerAk3 (valid PAA SKP)
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/admin-review`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          decision: 'APPROVE',
          specialistAk3Id: managerAk3.id,
          note: 'QC Admin lolos Stage 6.2'
        })
        .expect(200);

      // Manager without SKP -> 403
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${mgrNoSkpToken}`)
        .send({ expectedVersion: 1 })
        .expect(403);

      // Inspector with valid SKP but NOT assigned -> 403
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${inspAk3Token}`)
        .send({ expectedVersion: 1 })
        .expect(403);

      // Stale expectedVersion -> 409
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${mgrAk3Token}`)
        .send({ expectedVersion: 99 })
        .expect(409);

      // Deactivate category 1 SKP (leaving only expired category 2 SKP) -> 403
      await query(
        `UPDATE inspector_competencies SET is_active = false WHERE inspector_id = $1 AND category_id = 1`,
        [managerAk3.id]
      );
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${mgrAk3Token}`)
        .send({ expectedVersion: 1 })
        .expect(403);

      // Active flag TRUE but EXPIRED valid_until on category 1 -> 403
      await query(
        `UPDATE inspector_competencies
         SET is_active = true, valid_until = '2022-12-31'
         WHERE inspector_id = $1 AND category_id = 1`,
        [managerAk3.id]
      );
      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${mgrAk3Token}`)
        .send({ expectedVersion: 1 })
        .expect(403);

      // Restore active & non-expired PAA competency and approve
      await query(
        `UPDATE inspector_competencies
         SET is_active = true, valid_until = '2030-12-31'
         WHERE inspector_id = $1 AND category_id = 1`,
        [managerAk3.id]
      );
      const approveRes = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${mgrAk3Token}`)
        .send({ expectedVersion: 1, note: 'Disahkan Manager AK3 Stage 6.2' })
        .expect(200);
      expect(approveRes.body.lhpp.ak3_approver_role).toBe('PIMPINAN');

      // Double approval -> rejected (400/409)
      const dupRes = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${mgrAk3Token}`)
        .send({ expectedVersion: 1 });
      expect([400, 409]).toContain(dupRes.status);
    });

    it('Inspector dengan SKP valid & penugasan sesuai dapat mengesahkan LHPP', async () => {
      // Reset LHPP cleanly to MENUNGGU_REVIEW_ADMIN then forward to inspectorAk3
      await query(
        `UPDATE lhpp_documents
         SET status = 'MENUNGGU_REVIEW_ADMIN',
             ak3_approval_status = NULL,
             ak3_approved_by = NULL,
             ak3_approved_at = NULL,
             specialist_ak3_id = NULL,
             published_at = NULL
         WHERE id = $1`,
        [lhppId]
      );

      await request(app)
        .post(`/api/v1/lhpp/${lhppId}/admin-review`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          decision: 'APPROVE',
          specialistAk3Id: inspectorAk3.id,
          note: 'QC Admin lolos untuk Inspector AK3'
        })
        .expect(200);

      const res = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
        .set('Authorization', `Bearer ${inspAk3Token}`)
        .send({ expectedVersion: 1, note: 'Disahkan Inspector AK3 Stage 6.2' })
        .expect(200);
      expect(res.body.lhpp.ak3_approver_role).toBe('INSPECTOR');
    });
  });

  describe('3. Distribution P0 Validation, Duplicate Guard & Enriched Audit Trail', () => {
    let distId;

    it('auto-distribusi aktif setelah pengesahan AK3, menolak duplikat (409), menolak resi kosong (400), menyimpan DIKIRIM + audit lengkap, dan DITERIMA', async () => {
      // Verify auto-created SIAP_DIKIRIM row exists from ak3-approve
      const listRes = await request(app)
        .get('/api/v1/distributions')
        .query({ objectId })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const clientLhppRow = (listRes.body.items || []).find(
        (d) => d.document_type === 'LHPP' && d.target_destination === 'KLIEN'
      );
      expect(clientLhppRow).toBeTruthy();
      distId = clientLhppRow.id;
      const expectedDocNo = clientLhppRow.document_no;
      const expectedRecipient = clientLhppRow.recipient_name;

      // Duplicate distribution guard -> 409
      const dupRes = await request(app)
        .post('/api/v1/distributions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          documentType: 'LHPP',
          documentId: lhppId,
          documentNo: expectedDocNo,
          orderId,
          objectId,
          targetDestination: 'KLIEN',
          recipientName: expectedRecipient,
          dispatchMedia: 'KURIR_FISIK'
        })
        .expect(409);
      expect(dupRes.body.error?.code).toBe('DISTRIBUTION_DUPLICATE');

      // Empty tracking reference & notes for KURIR_FISIK -> 400
      await request(app)
        .patch(`/api/v1/distributions/${distId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'DIKIRIM',
          dispatchDate: '2026-12-28',
          dispatchMedia: 'KURIR_FISIK'
        })
        .expect(400);

      // Valid DIKIRIM
      const sentRes = await request(app)
        .patch(`/api/v1/distributions/${distId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'DIKIRIM',
          dispatchDate: '2026-12-28',
          dispatchMedia: 'KURIR_FISIK',
          trackingReference: `RESI-S62-${sfx}`,
          notes: 'Dikirim via kurir ekspres'
        })
        .expect(200);
      expect(sentRes.body.distribution.status).toBe('DIKIRIM');
      expect(sentRes.body.distribution.tracking_reference).toBe(`RESI-S62-${sfx}`);

      // Verify enriched audit_logs entry
      const { rows: auditRows } = await query(
        `SELECT summary FROM audit_logs
         WHERE action = 'DOCUMENT_DISTRIBUTION_UPDATE' AND entity_id = $1
         ORDER BY id DESC LIMIT 1`,
        [distId]
      );
      expect(auditRows[0]).toBeTruthy();
      expect(auditRows[0].summary).toMatchObject({
        previousStatus: 'SIAP_DIKIRIM',
        status: 'DIKIRIM',
        documentType: 'LHPP',
        documentNo: expectedDocNo,
        targetDestination: 'KLIEN',
        recipientName: expectedRecipient,
        dispatchMedia: 'KURIR_FISIK',
        dispatchDate: '2026-12-28',
        trackingReference: `RESI-S62-${sfx}`
      });

      // Confirm DITERIMA
      const recvRes = await request(app)
        .patch(`/api/v1/distributions/${distId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'DITERIMA',
          dispatchDate: '2026-12-28',
          dispatchMedia: 'KURIR_FISIK',
          trackingReference: `RESI-S62-${sfx}`,
          notes: 'Diterima resepsionis'
        })
        .expect(200);
      expect(recvRes.body.distribution.status).toBe('DITERIMA');
    });
  });

  describe('4. External Integration Resilience (Mocked — Zero Live Outbound)', () => {
    it('sendEmail retry, dedupe, and exhaust failure; sendWhatsApp blocks SSRF private IP', async () => {
      let calls = 0;
      const flakyTransport = {
        sendMail: async () => {
          calls += 1;
          if (calls === 1) throw new Error('ETIMEDOUT');
          return { messageId: 's62-ok' };
        }
      };
      const smtpCfg = { host: 'smtp.example.com', port: 587, secure: false, user: 'u', pass: 'p', from: 'urd@example.com' };
      const r1 = await sendEmail(
        { to: 'qa@example.com', subject: 'S62', text: 'Test', idempotencyKey: `s62-em-${sfx}` },
        { smtpConfig: smtpCfg, transport: flakyTransport, maxRetries: 2, baseDelayMs: 0 }
      );
      expect(r1).toEqual({ sent: true, mode: 'TERKIRIM' });
      expect(calls).toBe(2);

      // Dedupe prevents repeat send
      const r2 = await sendEmail(
        { to: 'qa@example.com', subject: 'S62', text: 'Test', idempotencyKey: `s62-em-${sfx}` },
        { smtpConfig: smtpCfg, transport: flakyTransport, maxRetries: 2, baseDelayMs: 0 }
      );
      expect(r2.deduplicated).toBe(true);
      expect(calls).toBe(2);

      // Exhaust retries throws
      const deadTransport = {
        sendMail: async () => {
          throw new Error('SMTP_DOWN');
        }
      };
      await expect(
        sendEmail(
          { to: 'qa@example.com', subject: 'S62 Fail', text: 'Test', idempotencyKey: `s62-fail-${sfx}` },
          { smtpConfig: smtpCfg, transport: deadTransport, maxRetries: 1, baseDelayMs: 0 }
        )
      ).rejects.toThrow('SMTP_DOWN');

      // SSRF private IP blocked on WhatsApp
      await expect(
        sendWhatsApp(
          { to: '6281234567890', message: 'Test', idempotencyKey: `s62-ssrf-${sfx}` },
          {
            waConfig: { provider: 'FONNTE', apiUrl: 'http://127.0.0.1:9999/send', token: 'tok' },
            maxRetries: 0
          }
        )
      ).rejects.toThrow();
    });

    it('POST /system-settings/test-email dan test-whatsapp mencatat audit log (mode TEST_ENV)', async () => {
      await request(app)
        .post('/api/v1/system-settings/test-email')
        .set('Authorization', `Bearer ${sysToken}`)
        .send({
          recipient: 'qa@example.com',
          config: { host: 'smtp.example.com', port: 587, secure: false, user: 'qa', pass: 'secret123', from: 'qa@example.com' }
        })
        .expect(200);

      const { rows: emailAudit } = await query(
        `SELECT action FROM audit_logs WHERE action = 'SYSTEM_TEST_EMAIL' ORDER BY id DESC LIMIT 1`
      );
      expect(emailAudit[0]?.action).toBe('SYSTEM_TEST_EMAIL');

      await request(app)
        .post('/api/v1/system-settings/test-whatsapp')
        .set('Authorization', `Bearer ${sysToken}`)
        .send({
          config: { provider: 'FONNTE', api_url: 'https://api.fonnte.com/send', api_key: 'tok12345678', sender_number: '081234567890' }
        })
        .expect(200);

      const { rows: waAudit } = await query(
        `SELECT action FROM audit_logs WHERE action = 'SYSTEM_TEST_WHATSAPP' ORDER BY id DESC LIMIT 1`
      );
      expect(waAudit[0]?.action).toBe('SYSTEM_TEST_WHATSAPP');
    });

    it('buildReminderMessage mendukung skema flat SuperAdminConsole dan skema nested lama', () => {
      const group = {
        stage: 'H30',
        units: [
          {
            client_name: 'PT Contoh Klien',
            contact_name: 'Budi',
            object_name: 'Crane 10T',
            serial_number: 'SN-CR-10',
            category_code: 'PAA',
            days_remaining: 30,
            valid_until: '2027-01-27'
          }
        ]
      };
      const flatMsg = buildReminderMessage(group, {
        templates: {
          h30_message: 'Halo {COMPANY_NAME}: {OBJECT_NAME} ({SERIAL_NUMBER}) berakhir {VALID_UNTIL}.'
        }
      });
      expect(flatMsg).toContain('PT Contoh Klien');
      expect(flatMsg).toContain('Crane 10T');
      expect(flatMsg).toContain('SN-CR-10');
      expect(flatMsg).not.toContain('{SERIAL_NUMBER}');

      const nestedMsg = buildReminderMessage(group, {
        templates: {
          h30: { whatsapp_body: 'Nested {client_name} - {object_name}' }
        }
      });
      expect(nestedMsg).toBe('Nested PT Contoh Klien - Crane 10T');
    });
  });

  describe('5. Hardened SQL Backup Dump (Sequences + Safe Replication Role + SHA-256)', () => {
    it('POST /backups menghasilkan SQL dump dengan setval() & session_replication_role aman dan lolos verify SHA-256', async () => {
      const createRes = await request(app)
        .post('/api/v1/system-settings/backups')
        .set('Authorization', `Bearer ${sysToken}`)
        .expect(201);

      const bk = createRes.body.backup;
      createdBackupIds.push(bk.id);
      const bkPath = path.resolve(env.storageDir, 'backups', bk.filename);
      createdBackupFiles.push(bkPath);

      const content = fs.readFileSync(bkPath, 'utf8');
      expect(content).toContain("pg_catalog.setval('public.");
      expect(content).toContain("EXCEPTION WHEN insufficient_privilege THEN NULL");

      const verifyRes = await request(app)
        .post(`/api/v1/system-settings/backups/${bk.id}/verify`)
        .set('Authorization', `Bearer ${sysToken}`)
        .expect(200);
      expect(verifyRes.body.verified).toBe(true);
    });
  });

  describe('6. LHPP Template Resolver Fallback & Null-Safe Snapshot', () => {
    it('resolveLhppTemplate memilih template spesifik bidang (mis. Forklift) saat equipment_type_id kosong dan menolak domain tak dikenal', async () => {
      const tpl = await resolveLhppTemplate(query, {
        domainCode: 'PAA',
        equipmentTypeId: null,
        equipmentSubtypeId: null,
        objectName: 'Forklift'
      });
      expect(tpl).toBeTruthy();
      expect(tpl.domain_code).toBe('PAPA');

      await expect(
        resolveLhppTemplate(query, {
          domainCode: 'UNKNOWN_DOMAIN_S62',
          equipmentTypeId: null,
          equipmentSubtypeId: null,
          objectName: 'Unknown'
        })
      ).rejects.toMatchObject({ code: 'TEMPLATE_NOT_CONFIGURED' });
    });

    it('buildLhppDataSnapshot aman saat templateVersion bernilai null', () => {
      const snap = buildLhppDataSnapshot(
        { client_id: 'c1', client_name: 'PT Uji', order_id: 'o1', object_id: 'obj1', inspection_id: 'i1' },
        null,
        null
      );
      expect(snap.template_version).toBeNull();
      expect(snap.client.name).toBe('PT Uji');
    });
  });

  describe('7. BAP Inspector Name Sync After Reassignment', () => {
    it('GET /bap dan GET /bap/:id menampilkan nama Inspector penugasan terbaru walau bap_documents masih menyimpan nama lama', async () => {
      // Simulate stale inspector_signer_name on DRAF BAP while activity/inspection belong to inspectorOwner
      await query(
        `UPDATE bap_documents
         SET status = 'DRAF',
             inspector_signer_name = 'Inspector Lama Stale',
             inspector_signature_file_id = NULL
         WHERE id = $1`,
        [bapId]
      );

      const listRes = await request(app)
        .get('/api/v1/bap')
        .query({ orderId })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const listRow = (listRes.body.items || []).find((row) => row.id === bapId);
      expect(listRow).toBeTruthy();
      expect(listRow.inspector_name).toBe(inspectorOwner.full_name);
      expect(listRow.inspector_signer_name).toBe(inspectorOwner.full_name);

      const detailRes = await request(app)
        .get(`/api/v1/bap/${bapId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(detailRes.body.bap.inspector_name).toBe(inspectorOwner.full_name);
      expect(detailRes.body.bap.inspector_signer_name).toBe(inspectorOwner.full_name);

      // Restore FINAL status for clean state
      await query(
        `UPDATE bap_documents SET status = 'FINAL', inspector_signer_name = $2 WHERE id = $1`,
        [bapId, inspectorOwner.full_name]
      );
    });
  });
});
