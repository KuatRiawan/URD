import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';

const sfx = crypto.randomBytes(3).toString('hex');
const sign = (u) => jwt.sign({ sub: u.id, role: u.role, email: u.email }, env.jwtSecret, { expiresIn: '2h' });

describe('Stage 5.1 — AK3 Direct-to-Users FK, Manager Competency & Full Workflow Regression', () => {
  const createdUsers = [];
  const createdClients = [];
  const createdObjects = [];
  const createdOrders = [];
  const createdInspections = [];
  const createdLhpps = [];

  let sysAdmin, adminKantor, marketing;
  let inspectorOwner, inspectorAk3, inspectorNoSkp;
  let managerAk3, managerOtherAk3, managerNoSkp;
  let sysToken, adminToken, mktToken, ownerToken, inspAk3Token, inspNoSkpToken;
  let mgrAk3Token, mgrOtherAk3Token, mgrNoSkpToken;
  let mgrCompPaaId, inspCompPaaId;

  beforeAll(async () => {
    const pw = await bcrypt.hash('Stage51Pass!1', 4);
    const makeUser = async (prefix, role) => {
      const id = crypto.randomUUID();
      const email = `${prefix}.${sfx}@stage51.local`;
      const { rows } = await query(
        `INSERT INTO users (id, email, username, full_name, role, password_hash, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true)
         RETURNING *`,
        [id, email, `${prefix}_${sfx}`, `QA ${prefix} ${sfx}`, role, pw]
      );
      createdUsers.push(id);
      return rows[0];
    };

    sysAdmin = await makeUser('s51_sys', 'ADMIN_SISTEM');
    adminKantor = await makeUser('s51_adm', 'ADMIN_KANTOR');
    marketing = await makeUser('s51_mkt', 'MARKETING');
    inspectorOwner = await makeUser('s51_own', 'INSPECTOR');
    inspectorAk3 = await makeUser('s51_iak3', 'INSPECTOR');
    inspectorNoSkp = await makeUser('s51_inoskp', 'INSPECTOR');
    managerAk3 = await makeUser('s51_mak3', 'PIMPINAN');
    managerOtherAk3 = await makeUser('s51_moth', 'PIMPINAN');
    managerNoSkp = await makeUser('s51_mnoskp', 'PIMPINAN');

    sysToken = sign(sysAdmin);
    adminToken = sign(adminKantor);
    mktToken = sign(marketing);
    ownerToken = sign(inspectorOwner);
    inspAk3Token = sign(inspectorAk3);
    inspNoSkpToken = sign(inspectorNoSkp);
    mgrAk3Token = sign(managerAk3);
    mgrOtherAk3Token = sign(managerOtherAk3);
    mgrNoSkpToken = sign(managerNoSkp);
  });

  async function createDraftLhpp(categoryId = 1, label = 'u1') {
    const { rows: [cli] } = await query(
      `INSERT INTO clients (name, address, created_by)
       VALUES ($1, 'Jl. QA Stage 5.1', $2) RETURNING id`,
      [`PT S51 ${label} ${sfx}`, marketing.id]
    );
    createdClients.push(cli.id);

    const { rows: [obj] } = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [cli.id, categoryId, `Unit S51 ${label} ${sfx}`, `SER-${label}-${sfx}`, marketing.id]
    );
    createdObjects.push(obj.id);

    const ordRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        clientId: cli.id,
        poNumber: `PO-S51-${label}-${sfx}`,
        poDate: '2026-12-01',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [obj.id]
      });
    expect(ordRes.status).toBe(201);
    const orderId = ordRes.body.order.id;
    createdOrders.push(orderId);

    const actRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        objectId: obj.id,
        inspectionTypeCode: 'BERKALA',
        plannedStartAt: new Date(Date.now() + 86400000 * 10).toISOString(),
        plannedEndAt: new Date(Date.now() + 86400000 * 10 + 7200000).toISOString()
      });
    expect([200, 201]).toContain(actRes.status);
    const activityId = actRes.body.activity.id;

    let { rows: [tpl] } = await query(
      `SELECT itv.id FROM inspection_template_versions itv
       JOIN inspection_templates it ON it.id = itv.template_id
       WHERE it.category_id = $1 AND itv.status = 'AKTIF'
       ORDER BY itv.version DESC LIMIT 1`,
      [categoryId]
    );
    if (!tpl) {
      ({ rows: [tpl] } = await query(
        `SELECT itv.id FROM inspection_template_versions itv
         WHERE itv.status = 'AKTIF'
         ORDER BY itv.version DESC LIMIT 1`
      ));
    }

    const { rows: [insp] } = await query(
      `INSERT INTO inspections (order_id, object_id, activity_id, inspector_id, template_version_id, status, conclusion, inspected_at, general_data)
       VALUES ($1, $2, $3, $4, $5, 'TERKIRIM', 'MEMENUHI_SYARAT', '2026-12-10T02:00:00Z', '{"inspection_date":"2026-12-10"}'::jsonb)
       RETURNING id`,
      [orderId, obj.id, activityId, inspectorOwner.id, tpl.id]
    );
    createdInspections.push(insp.id);

    const { rows: [lhpp] } = await query(
      `INSERT INTO lhpp_documents (inspection_id, version, status, prepared_by)
       VALUES ($1, 1, 'DRAF', $2) RETURNING id`,
      [insp.id, inspectorOwner.id]
    );
    createdLhpps.push(lhpp.id);

    const pdfRes = await request(app)
      .get(`/api/v1/lhpp/${lhpp.id}/pdf`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/lhpp/${lhpp.id}/document`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('file', pdfRes.body, `LHPP-S51-${label}-${sfx}.pdf`)
      .expect(201);

    return { orderId, objectId: obj.id, activityId, inspectionId: insp.id, lhppId: lhpp.id };
  }

  afterAll(async () => {
    for (const id of createdLhpps) {
      await query('DELETE FROM lhpp_distribution_history WHERE lhpp_id = $1', [id]).catch(() => {});
      await query('DELETE FROM document_distributions WHERE lhpp_id = $1', [id]).catch(() => {});
      await query('DELETE FROM lhpp_revisions WHERE lhpp_id = $1', [id]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE id = $1', [id]).catch(() => {});
    }
    for (const id of createdInspections) {
      await query('DELETE FROM inspections WHERE id = $1', [id]).catch(() => {});
    }
    for (const id of createdOrders) {
      await query('DELETE FROM inspection_activities WHERE order_id = $1', [id]).catch(() => {});
      await query('DELETE FROM order_objects WHERE order_id = $1', [id]).catch(() => {});
      await query('DELETE FROM orders WHERE id = $1', [id]).catch(() => {});
    }
    for (const id of createdObjects) {
      await query('DELETE FROM test_objects WHERE id = $1', [id]).catch(() => {});
    }
    for (const id of createdClients) {
      await query('DELETE FROM clients WHERE id = $1', [id]).catch(() => {});
    }
    for (const uid of createdUsers) {
      await query('UPDATE inspector_competencies SET is_active = false WHERE inspector_id = $1', [uid]).catch(() => {});
      await query('UPDATE users SET is_active = false, archived_at = COALESCE(archived_at, now()) WHERE id = $1', [uid]).catch(() => {});
    }
  });

  it('1. FK references users(id); Manager holds multiple competencies with ZERO row in inspectors', async () => {
    const { rows: fkRows } = await query(
      `SELECT conname, pg_get_constraintdef(oid) AS def
       FROM pg_constraint
       WHERE conrelid = 'inspector_competencies'::regclass
         AND conname = 'inspector_competencies_inspector_id_fkey'`
    );
    expect(fkRows[0]?.def).toContain('REFERENCES users(id)');

    // Register 2 competencies on Manager directly
    const r1 = await request(app)
      .post(`/api/v1/inspectors/${managerAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-S51-MGR-PAA-${sfx}`,
        scope: 'Pesawat Angkat & Angkut',
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);
    mgrCompPaaId = r1.body.competency.id;

    await request(app)
      .post(`/api/v1/inspectors/${managerAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 2,
        certificateNo: `SKP-S51-MGR-PTP-${sfx}`,
        scope: 'Pesawat Tenaga & Produksi',
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);

    // Manager profile PATCH employeeNo must NOT create an inspectors row either
    await request(app)
      .patch(`/api/v1/inspectors/${managerAk3.id}`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({ employeeNo: `NIP-MGR-${sfx}` })
      .expect(200);

    // Verify ZERO row in inspectors for managerAk3
    const { rows: mgrInspRows } = await query(
      'SELECT count(*)::int AS cnt FROM inspectors WHERE user_id = $1',
      [managerAk3.id]
    );
    expect(mgrInspRows[0].cnt).toBe(0);

    // Verify employee_id persisted on users
    const { rows: mgrUserRows } = await query(
      'SELECT employee_id FROM users WHERE id = $1',
      [managerAk3.id]
    );
    expect(mgrUserRows[0].employee_id).toBe(`NIP-MGR-${sfx}`);

    // Register 2 competencies on Inspector, update, deactivate, reject duplicate (409)
    const i1 = await request(app)
      .post(`/api/v1/inspectors/${inspectorAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-S51-INSP-PAA-${sfx}`,
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);
    inspCompPaaId = i1.body.competency.id;

    const i2 = await request(app)
      .post(`/api/v1/inspectors/${inspectorAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 3,
        certificateNo: `SKP-S51-INSP-PUBT-${sfx}`,
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);

    await request(app)
      .patch(`/api/v1/inspectors/${inspectorAk3.id}/competencies/${i2.body.competency.id}`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({ isActive: false, scope: 'Dinonaktifkan QA' })
      .expect(200);

    const dupRes = await request(app)
      .post(`/api/v1/inspectors/${inspectorAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-S51-INSP-PAA-${sfx}`,
        validUntil: '2029-12-31'
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error?.code).toBe('DUPLICATE_RECORD');

    // Verify no cross-contamination in GET /inspectors?includeManagers=1
    const listRes = await request(app)
      .get('/api/v1/inspectors?includeManagers=1')
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(200);
    const mgrItem = listRes.body.items.find((x) => x.id === managerAk3.id);
    const inspItem = listRes.body.items.find((x) => x.id === inspectorAk3.id);
    expect(mgrItem.competencies.map((c) => c.certificateNo).sort()).toEqual([
      `SKP-S51-MGR-PAA-${sfx}`,
      `SKP-S51-MGR-PTP-${sfx}`
    ]);
    expect(inspItem.competencies.map((c) => c.certificateNo).sort()).toEqual([
      `SKP-S51-INSP-PAA-${sfx}`,
      `SKP-S51-INSP-PUBT-${sfx}`
    ]);
  });

  it('2. Section 5 A–E: Inspector & Manager AK3 approval, non-SKP 403, wrong category 400/403, full Admin distribution', async () => {
    // Also give managerOtherAk3 category 1 so we can test unassigned rejection
    await request(app)
      .post(`/api/v1/inspectors/${managerOtherAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-S51-OTH-PAA-${sfx}`,
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);

    // --- A. Inspector with SKP on matching category (PAA = 1) ---
    const dInsp = await createDraftLhpp(1, 'insp_ok');
    await request(app)
      .post(`/api/v1/lhpp/${dInsp.lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Submit for Inspector AK3' })
      .expect(200);

    await request(app)
      .post(`/api/v1/lhpp/${dInsp.lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: inspectorAk3.id })
      .expect(200);

    // Inspector without SKP & Manager without SKP -> 403
    await request(app)
      .post(`/api/v1/lhpp/${dInsp.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${inspNoSkpToken}`)
      .send({ note: 'No SKP insp' })
      .expect(403);
    await request(app)
      .post(`/api/v1/lhpp/${dInsp.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrNoSkpToken}`)
      .send({ note: 'No SKP mgr' })
      .expect(403);

    // Unassigned competent Manager -> 403 AK3_NOT_ASSIGNED
    const unassRes = await request(app)
      .post(`/api/v1/lhpp/${dInsp.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrOtherAk3Token}`)
      .send({ note: 'Unassigned hijack' });
    expect(unassRes.status).toBe(403);
    expect(unassRes.body.error?.code).toBe('AK3_NOT_ASSIGNED');

    // Assigned Inspector with valid SKP approves -> 200
    const inspOk = await request(app)
      .post(`/api/v1/lhpp/${dInsp.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${inspAk3Token}`)
      .send({ note: 'OK Inspector AK3', expectedVersion: 1 })
      .expect(200);
    expect(inspOk.body.lhpp.status).toBe('MENUNGGU_DISTRIBUSI_ADMIN');
    expect(inspOk.body.lhpp.ak3_approver_role).toBe('INSPECTOR');

    // --- B. Manager with SKP (and 0 inspectors rows) + E. Full Admin distribution ---
    const dMgr = await createDraftLhpp(1, 'mgr_ok');
    await request(app)
      .post(`/api/v1/lhpp/${dMgr.lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Submit for Manager AK3' })
      .expect(200);

    const elig = await request(app)
      .get(`/api/v1/lhpp/eligible-ak3?lhppId=${dMgr.lhppId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(elig.body.items.map((x) => x.id)).toContain(managerAk3.id);
    expect(elig.body.items.map((x) => x.id)).toContain(inspectorAk3.id);
    expect(elig.body.items.map((x) => x.id)).not.toContain(managerNoSkp.id);
    expect(elig.body.items.map((x) => x.id)).not.toContain(inspectorNoSkp.id);

    await request(app)
      .post(`/api/v1/lhpp/${dMgr.lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: managerAk3.id })
      .expect(200);

    const mgrOk = await request(app)
      .post(`/api/v1/lhpp/${dMgr.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'OK Manager AK3', expectedVersion: 1 })
      .expect(200);
    expect(mgrOk.body.lhpp.status).toBe('MENUNGGU_DISTRIBUSI_ADMIN');
    expect(mgrOk.body.lhpp.ak3_approver_role).toBe('PIMPINAN');
    expect(mgrOk.body.lhpp.ak3_certificate_no).toBe(`SKP-S51-MGR-PAA-${sfx}`);

    // Admin distributes to KLIEN & DINAS -> SELESAI_DISTRIBUSI
    const sentAt = new Date().toISOString().slice(0, 10);
    for (const destination of ['KLIEN', 'DINAS']) {
      await request(app)
        .patch(`/api/v1/lhpp/${dMgr.lhppId}/distribution`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ destination, status: 'DIKIRIM', sentAt, referenceNo: `REF-${destination}-${sfx}` })
        .expect(200);
      await request(app)
        .patch(`/api/v1/lhpp/${dMgr.lhppId}/distribution`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ destination, status: 'DITERIMA', sentAt, notes: `Diterima ${destination}` })
        .expect(200);
    }
    const finalRes = await request(app)
      .get(`/api/v1/lhpp/${dMgr.lhppId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(finalRes.body.lhpp.status).toBe('SELESAI_DISTRIBUSI');

    // Wrong category assignment blocked (400 AK3_COMPETENCY_INVALID) for both Inspector & Manager
    const dWrong = await createDraftLhpp(4, 'wrong_cat');
    await request(app)
      .post(`/api/v1/lhpp/${dWrong.lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Submit Listrik' })
      .expect(200);
    for (const badId of [inspectorAk3.id, managerAk3.id]) {
      const r = await request(app)
        .post(`/api/v1/lhpp/${dWrong.lhppId}/admin-review`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'APPROVE', specialistAk3Id: badId });
      expect(r.status).toBe(400);
      expect(r.body.error?.code).toBe('AK3_COMPETENCY_INVALID');
    }
  });

  it('3. Section 5 F: All 6 negative cases including inactive, expired, pre-QC, double approve, and stale version', async () => {
    const dNeg = await createDraftLhpp(1, 'neg_cases');

    // 1) Pre-QC approval -> 409 ADMIN_REVIEW_REQUIRED
    await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Submit v1' })
      .expect(200);
    const preQc = await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Before QC' });
    expect(preQc.status).toBe(409);
    expect(preQc.body.error?.code).toBe('ADMIN_REVIEW_REQUIRED');

    // Admin forwards v1 to managerAk3
    await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: managerAk3.id })
      .expect(200);

    // 2) Inactive competency after assignment -> 403 AK3_COMPETENCY_FORBIDDEN
    await query('UPDATE inspector_competencies SET is_active = false WHERE id = $1', [mgrCompPaaId]);
    const inact = await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'While inactive' });
    expect(inact.status).toBe(403);
    expect(inact.body.error?.code).toBe('AK3_COMPETENCY_FORBIDDEN');

    // 3) Expired certificate after assignment -> 403 AK3_COMPETENCY_FORBIDDEN
    await query("UPDATE inspector_competencies SET is_active = true, valid_until = '2020-01-01' WHERE id = $1", [mgrCompPaaId]);
    const exp = await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'While expired' });
    expect(exp.status).toBe(403);
    expect(exp.body.error?.code).toBe('AK3_COMPETENCY_FORBIDDEN');

    // Restore valid_until and cycle v1 -> return -> resubmit v2 -> stale expectedVersion
    await query("UPDATE inspector_competencies SET valid_until = '2029-12-31' WHERE id = $1", [mgrCompPaaId]);
    await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/ak3-return`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Revisi angka uji beban v1', expectedVersion: 1 })
      .expect(200);
    await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Resubmit v2' })
      .expect(200);
    await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: managerAk3.id })
      .expect(200);

    // 4) Stale version (expectedVersion: 1 on v2) -> 409 VERSION_CONFLICT
    const stale = await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Stale v1 approval', expectedVersion: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.error?.code).toBe('VERSION_CONFLICT');

    // Correct expectedVersion: 2 -> 200
    const okV2 = await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Approved v2', expectedVersion: 2 })
      .expect(200);
    expect(okV2.body.lhpp.ak3_approved_version).toBe(2);

    // 5) Double approval -> 409
    await request(app)
      .post(`/api/v1/lhpp/${dNeg.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Double', expectedVersion: 2 })
      .expect(409);

    // 6) Verify Inspector competency deactivated also loses approval eligibility
    await query('UPDATE inspector_competencies SET is_active = false WHERE id = $1', [inspCompPaaId]);
    const eligAfter = await request(app)
      .get(`/api/v1/lhpp/eligible-ak3?lhppId=${dNeg.lhppId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(eligAfter.body.items.map((x) => x.id)).not.toContain(inspectorAk3.id);
    // Restore
    await query('UPDATE inspector_competencies SET is_active = true WHERE id = $1', [inspCompPaaId]);
  });
});
