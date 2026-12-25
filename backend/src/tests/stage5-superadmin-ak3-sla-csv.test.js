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
import { computeInspectorDuration } from '../services/duration-sla.js';
import { formatDocumentNumber } from '../services/system-settings-service.js';
import { escapeCsvCell, sanitizeCsvCell } from '../utils/csv.js';
import { assertSafeExternalUrl, assertSafeSmtpHost } from '../utils/network-safety.js';

const sfx = crypto.randomBytes(3).toString('hex');
const sign = (u) => jwt.sign({ sub: u.id, role: u.role, email: u.email }, env.jwtSecret, { expiresIn: '2h' });

describe('Stage 5 — Super Admin, AK3 Competency, SLA Revision, CSV & Security', () => {
  const createdUsers = [];
  const createdBackupIds = [];
  const createdBackupFiles = [];
  const createdTemplateIds = [];
  let sysAdmin, adminKantor, marketing, inspectorOwner, inspectorAk3, managerAk3, managerNoSkp, archivedUser;
  let sysToken, adminToken, mktToken, ownerToken, inspAk3Token, mgrAk3Token, mgrNoSkpToken;
  let clientId, objectId, orderId, activityId, inspectionId, lhppId;

  beforeAll(async () => {
    const pw = await bcrypt.hash('Stage5Pass!1', 4);
    const makeUser = async (prefix, role, active = true, archivedAt = null) => {
      const id = crypto.randomUUID();
      const email = `${prefix}.${sfx}@stage5.local`;
      const { rows } = await query(
        `INSERT INTO users (id, email, username, full_name, role, password_hash, is_active, archived_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [id, email, `${prefix}_${sfx}`, `QA ${prefix} ${sfx}`, role, pw, active, archivedAt]
      );
      createdUsers.push(id);
      return rows[0];
    };

    sysAdmin = await makeUser('s5_sys', 'ADMIN_SISTEM');
    adminKantor = await makeUser('s5_adm', 'ADMIN_KANTOR');
    marketing = await makeUser('s5_mkt', 'MARKETING');
    inspectorOwner = await makeUser('s5_own', 'INSPECTOR');
    inspectorAk3 = await makeUser('s5_iak3', 'INSPECTOR');
    managerAk3 = await makeUser('s5_mak3', 'PIMPINAN');
    managerNoSkp = await makeUser('s5_mnoskp', 'PIMPINAN');
    archivedUser = await makeUser('s5_arch', 'MARKETING', false, new Date().toISOString());

    sysToken = sign(sysAdmin);
    adminToken = sign(adminKantor);
    mktToken = sign(marketing);
    ownerToken = sign(inspectorOwner);
    inspAk3Token = sign(inspectorAk3);
    mgrAk3Token = sign(managerAk3);
    mgrNoSkpToken = sign(managerNoSkp);

    // Register competencies:
    // inspectorAk3: active PAA (category 1)
    await request(app)
      .post(`/api/v1/inspectors/${inspectorAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-INSP-PAA-${sfx}`,
        scope: 'Pesawat Angkat',
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);

    // managerAk3: active PAA (category 1) + inactive PTP (category 2)
    await request(app)
      .post(`/api/v1/inspectors/${managerAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-MGR-PAA-${sfx}`,
        scope: 'Pesawat Angkat & Angkut',
        isActive: true,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);

    await request(app)
      .post(`/api/v1/inspectors/${managerAk3.id}/competencies`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        categoryId: 2,
        certificateNo: `SKP-MGR-PTP-OFF-${sfx}`,
        isActive: false,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      })
      .expect(201);

    // Create client with spreadsheet formula payload to test CSV neutralization
    const { rows: [cli] } = await query(
      `INSERT INTO clients (name, address, created_by)
       VALUES ($1, 'Jl. QA Stage 5', $2) RETURNING id`,
      [`=CMD|' /C calc'!A0 PT Stage5 ${sfx}`, marketing.id]
    );
    clientId = cli.id;

    const { rows: [obj] } = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, 1, $2, $3, $4) RETURNING id`,
      [clientId, `+SUM(1,2) Crane ${sfx}`, `@SER-${sfx}`, marketing.id]
    );
    objectId = obj.id;

    const ordRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        clientId,
        poNumber: `PO-S5-${sfx}`,
        poDate: '2026-12-01',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [objectId]
      });
    expect(ordRes.status).toBe(201);
    orderId = ordRes.body.order.id;

    // Add 2nd activity on the same unit to test multi-activity CSV row deduplication
    const act1 = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        objectId,
        inspectionTypeCode: 'BERKALA',
        plannedStartAt: new Date(Date.now() + 86400000 * 30).toISOString(),
        plannedEndAt: new Date(Date.now() + 86400000 * 30 + 7200000).toISOString()
      });
    expect([200, 201]).toContain(act1.status);
    activityId = act1.body.activity.id;

    const act2 = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set('Authorization', `Bearer ${mktToken}`)
      .send({
        objectId,
        inspectionTypeCode: 'PERTAMA',
        plannedStartAt: new Date(Date.now() + 86400000 * 35).toISOString(),
        plannedEndAt: new Date(Date.now() + 86400000 * 35 + 7200000).toISOString()
      });
    expect([200, 201]).toContain(act2.status);

    const { rows: [tpl] } = await query(
      `SELECT itv.id FROM inspection_template_versions itv
       JOIN inspection_templates it ON it.id = itv.template_id
       WHERE it.category_id = 1 AND itv.status = 'AKTIF'
       ORDER BY itv.version DESC LIMIT 1`
    );

    const { rows: [insp] } = await query(
      `INSERT INTO inspections (order_id, object_id, activity_id, inspector_id, template_version_id, status, conclusion, inspected_at, general_data)
       VALUES ($1, $2, $3, $4, $5, 'TERKIRIM', 'MEMENUHI_SYARAT', '2026-11-01T02:00:00Z', '{"inspection_date":"2026-11-01"}'::jsonb)
       RETURNING id`,
      [orderId, objectId, activityId, inspectorOwner.id, tpl.id]
    );
    inspectionId = insp.id;

    const { rows: [lhpp] } = await query(
      `INSERT INTO lhpp_documents (inspection_id, version, status, prepared_by)
       VALUES ($1, 1, 'DRAF', $2) RETURNING id`,
      [inspectionId, inspectorOwner.id]
    );
    lhppId = lhpp.id;
  });

  afterAll(async () => {
    for (const id of createdBackupIds) {
      await query('DELETE FROM database_backups WHERE id = $1', [id]).catch(() => {});
    }
    for (const fp of createdBackupFiles) {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    for (const id of createdTemplateIds) {
      await query('DELETE FROM lhpp_template_versions WHERE template_id = $1', [id]).catch(() => {});
      await query('DELETE FROM lhpp_templates WHERE id = $1', [id]).catch(() => {});
    }
    if (lhppId) {
      await query('DELETE FROM lhpp_revisions WHERE lhpp_id = $1', [lhppId]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE id = $1', [lhppId]).catch(() => {});
    }
    if (inspectionId) {
      await query('DELETE FROM inspections WHERE id = $1', [inspectionId]).catch(() => {});
    }
    if (orderId) {
      await query('DELETE FROM inspection_activities WHERE order_id = $1', [orderId]).catch(() => {});
      await query('DELETE FROM order_objects WHERE order_id = $1', [orderId]).catch(() => {});
      await query('DELETE FROM orders WHERE id = $1', [orderId]).catch(() => {});
    }
    if (objectId) await query('DELETE FROM test_objects WHERE id = $1', [objectId]).catch(() => {});
    if (clientId) await query('DELETE FROM clients WHERE id = $1', [clientId]).catch(() => {});
    for (const uid of createdUsers) {
      await query('UPDATE users SET is_active = false WHERE id = $1', [uid]).catch(() => {});
    }
  });

  it('1. CSV sanitizer neutralizes spreadsheet formulas while preserving numbers and "-"', () => {
    expect(sanitizeCsvCell('=1+1')).toBe("'=1+1");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('-1+1')).toBe("'-1+1");
    expect(sanitizeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeCsvCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeCsvCell('\r=1+1')).toBe("'\r=1+1");
    expect(sanitizeCsvCell('-')).toBe('-');
    expect(sanitizeCsvCell(-12.5)).toBe('-12.5');
    expect(sanitizeCsvCell('-42')).toBe('-42');
    expect(sanitizeCsvCell('PT Upaya Riksa Daya')).toBe('PT Upaya Riksa Daya');
    expect(escapeCsvCell('=1+1')).toBe('"\'=1+1"');
  });

  it('2. GET /dashboard/export-recap.csv produces zero duplicates for multi-activity unit and neutralizes formulas', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/export-recap.csv')
      .query({ search: `PO-S5-${sfx}` })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const lines = res.text.trim().split('\n');
    expect(lines.length).toBe(3); // 1 header + 2 distinct activities (no Cartesian join fan-out)
    expect(res.text).toContain(`"'=CMD|' /C calc'!A0 PT Stage5 ${sfx}"`);
    expect(res.text).toContain(`"'+SUM(1,2) Crane ${sfx}"`);
    expect(res.text).toContain(`"'@SER-${sfx}"`);
  });

  it('3. SLA revision keeps clock running when returned and escalates open revision >20d to RED', () => {
    const open = computeInspectorDuration({
      inspectedAt: '2026-01-01',
      firstSubmittedAt: '2026-01-04',
      status: 'REVISI_INSPECTOR',
      revisions: [
        { action: 'ADMIN_RETURNED_FOR_REVISION', created_at: '2026-01-05T02:00:00Z', note: 'Lengkapi foto' }
      ],
      now: '2026-02-10'
    });
    expect(open.stopped).toBe(false);
    expect(open.hasOpenRevision).toBe(true);
    expect(open.color).toBe('red');
    expect(open.status).toBe('TERLAMBAT');
    expect(open.initialDays).toBe(3);
    expect(open.openRevisionDays).toBe(36);
    expect(open.totalRevisionDays).toBe(36);
    expect(open.totalProcessDays).toBe(40);
    expect(open.days).toBe(39);

    // Consecutive returns do not leave days as null
    const multiRet = computeInspectorDuration({
      inspectedAt: '2026-01-01',
      firstSubmittedAt: '2026-01-03',
      status: 'REVISI_INSPECTOR',
      revisions: [
        { action: 'ADMIN_RETURNED_FOR_REVISION', created_at: '2026-01-04T02:00:00Z', note: 'Rev 1' },
        { action: 'AK3_RETURNED', created_at: '2026-01-08T02:00:00Z', note: 'Rev 2' }
      ],
      now: '2026-01-10'
    });
    expect(multiRet.revisionPeriods).toHaveLength(2);
    expect(multiRet.revisionPeriods[0].days).toBe(4);
    expect(multiRet.revisionPeriods[0].isOpen).toBe(false);
    expect(multiRet.revisionPeriods[1].days).toBe(2);
    expect(multiRet.revisionPeriods[1].isOpen).toBe(true);
  });

  it('4. AK3 competency workflow: Inspector return -> resubmit -> Manager approve with snapshot & negative checks', async () => {
    // Users cannot modify own competencies (403)
    await request(app)
      .post(`/api/v1/inspectors/${inspectorAk3.id}/competencies`)
      .set('Authorization', `Bearer ${inspAk3Token}`)
      .send({ categoryId: 1, certificateNo: 'HACK-01', validUntil: '2029-12-31' })
      .expect(403);

    // Marketing cannot list managers or read SKP certificate numbers/notes
    const mktInsRes = await request(app)
      .get('/api/v1/inspectors?includeManagers=1')
      .set('Authorization', `Bearer ${mktToken}`)
      .expect(200);
    expect(mktInsRes.body.items.some((u) => ['PIMPINAN', 'MANAGER'].includes(u.role))).toBe(false);
    const anyComp = mktInsRes.body.items.flatMap((u) => u.competencies || [])[0];
    if (anyComp) {
      expect(anyComp.certificateNo).toBeUndefined();
      expect(anyComp.skpFileId).toBeUndefined();
    }

    // Upload real LHPP PDF and submit to Admin
    const pdfRes = await request(app)
      .get(`/api/v1/lhpp/${lhppId}/pdf`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/document`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('file', pdfRes.body, `LHPP-S5-${sfx}.pdf`)
      .expect(201);

    // Cannot approve before Admin QC
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${inspAk3Token}`)
      .send({ note: 'Pre-QC attempt' })
      .expect(409);

    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Submit v1' })
      .expect(200);

    // eligible-ak3 includes BOTH inspectorAk3 and managerAk3, excludes managerNoSkp
    const eligRes = await request(app)
      .get(`/api/v1/lhpp/eligible-ak3?lhppId=${lhppId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const eligIds = eligRes.body.items.map((x) => x.id);
    expect(eligIds).toContain(inspectorAk3.id);
    expect(eligIds).toContain(managerAk3.id);
    expect(eligIds).not.toContain(managerNoSkp.id);

    // Admin forwards to inspectorAk3
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: inspectorAk3.id })
      .expect(200);

    // ManagerAk3 (competent but NOT assigned to this LHPP) and managerNoSkp cannot hijack approval
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Unauthorized hijack' })
      .expect(403);
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrNoSkpToken}`)
      .send({ note: 'Manager tanpa SKP' })
      .expect(403);

    // inspectorAk3 returns for revision
    const retRes = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/ak3-return`)
      .set('Authorization', `Bearer ${inspAk3Token}`)
      .send({ note: 'Perbaiki tabel pengukuran beban puncak.' })
      .expect(200);
    expect(retRes.body.lhpp.status).toBe('REVISI_INSPECTOR');

    // Inspector resubmits v2
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Resubmit v2' })
      .expect(200);

    // Admin forwards v2 to managerAk3
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: managerAk3.id })
      .expect(200);

    // managerAk3 work-queue marks LHPP_AK3_APPROVAL as assignedToMe: true
    const wqRes = await request(app)
      .get('/api/v1/dashboard/work-queue')
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .expect(200);
    const task = wqRes.body.items.find((i) => i.id === `lhpp-ak3-${lhppId}`);
    expect(task?.assignedToMe).toBe(true);
    expect(task?.actionLabel).toBe('Tinjau & Sahkan LHPP');

    // managerAk3 approves v2 -> snapshot persisted
    const appRes = await request(app)
      .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Sah secara teknis.' })
      .expect(200);
    const approved = appRes.body.lhpp;
    expect(approved.status).toBe('MENUNGGU_DISTRIBUSI_ADMIN');
    expect(approved.ak3_approver_name).toBe(managerAk3.full_name);
    expect(approved.ak3_approver_role).toBe('PIMPINAN');
    expect(approved.ak3_certificate_no).toBe(`SKP-MGR-PAA-${sfx}`);
    expect(approved.ak3_competency_category_code).toBe('PAA');
    expect(approved.ak3_approved_version).toBe(2);
    expect(approved.data_snapshot?.approval?.certificate_no).toBe(`SKP-MGR-PAA-${sfx}`);
    expect(approved.data_snapshot?.approval?.approver_role).toBe('PIMPINAN');

    // Double approval rejected
    await request(app)
      .post(`/api/v1/lhpp/${lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrAk3Token}`)
      .send({ note: 'Double approve' })
      .expect(409);
  });

  it('5. Security: SSRF blocked, unknown setting key rejected, archived user blocked, ADMIN_KANTOR has no audit logs', async () => {
    expect(() => assertSafeExternalUrl('http://127.0.0.1:8080/send')).toThrow();
    expect(() => assertSafeExternalUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => assertSafeExternalUrl('http://10.0.0.5/hook')).toThrow();
    expect(() => assertSafeSmtpHost('localhost')).toThrow();
    expect(() => assertSafeSmtpHost('192.168.1.10')).toThrow();
    expect(assertSafeExternalUrl('https://api.fonnte.com/send')).toBe('https://api.fonnte.com/send');

    await request(app)
      .post('/api/v1/system-settings/test-whatsapp')
      .set('Authorization', `Bearer ${sysToken}`)
      .send({ config: { provider: 'FONNTE', apiUrl: 'http://127.0.0.1:9999/steal', api_key: 'abc' } })
      .expect(400);

    await request(app)
      .post('/api/v1/system-settings/test-email')
      .set('Authorization', `Bearer ${sysToken}`)
      .send({ config: { host: '127.0.0.1', port: 25, user: 'u', pass: 'p' } })
      .expect(400);

    await request(app)
      .put('/api/v1/system-settings/keys/evil_arbitrary_key')
      .set('Authorization', `Bearer ${sysToken}`)
      .send({ value: { hack: true } })
      .expect(400);

    // Archived user rejected by authenticate middleware
    const archToken = sign(archivedUser);
    await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${archToken}`)
      .expect(401);

    // External avatarUrl rejected
    await request(app)
      .put('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ fullName: inspectorOwner.full_name, avatarUrl: 'https://evil.example/track.png' })
      .expect(400);

    // ADMIN_KANTOR summary does not leak global audit logs
    const admDash = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(admDash.body.recentAudits).toBeUndefined();
    expect(admDash.body.metrics.totalAuditLogs).toBeUndefined();
    expect(admDash.body.recentActivities).toEqual([]);

    // Non-inspector employeeId edit does not pollute inspectors table
    await request(app)
      .patch(`/api/v1/users/${marketing.id}`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({ employeeId: `MKT-${sfx}` })
      .expect(200);
    const { rows: polluted } = await query('SELECT 1 FROM inspectors WHERE user_id = $1', [marketing.id]);
    expect(polluted.length).toBe(0);
  });

  it('6. Backups verify fails honestly on tamper/missing file & download returns 404 when missing', async () => {
    const createRes = await request(app)
      .post('/api/v1/system-settings/backups')
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(201);
    const backup = createRes.body.backup;
    createdBackupIds.push(backup.id);
    const fp = path.resolve(env.storageDir, 'backups', path.basename(backup.filename));
    createdBackupFiles.push(fp);
    expect(fs.existsSync(fp)).toBe(true);

    // Valid checksum passes
    const okVerify = await request(app)
      .post(`/api/v1/system-settings/backups/${backup.id}/verify`)
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(200);
    expect(okVerify.body.verified).toBe(true);

    // Tampered file fails honestly
    fs.appendFileSync(fp, '\n-- tampered\n');
    const badVerify = await request(app)
      .post(`/api/v1/system-settings/backups/${backup.id}/verify`)
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(200);
    expect(badVerify.body.verified).toBe(false);
    expect(badVerify.body.reason).toBe('CHECKSUM_MISMATCH');

    // Missing file fails verify AND download returns 404 (never silently regenerates)
    fs.unlinkSync(fp);
    const missVerify = await request(app)
      .post(`/api/v1/system-settings/backups/${backup.id}/verify`)
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(200);
    expect(missVerify.body.verified).toBe(false);
    expect(missVerify.body.reason).toBe('FILE_MISSING');
    expect(fs.existsSync(fp)).toBe(false);

    await request(app)
      .get(`/api/v1/system-settings/backups/${backup.id}/download`)
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(404);
  });

  it('7. Password change/reset revokes active refresh sessions, LHPP template CRUD works, {SEQ} numbering works', async () => {
    const num = await formatDocumentNumber('lhpp', { counter: 7, categoryCode: 'PAA', date: new Date('2026-03-01') });
    expect(num).toContain('0007');

    // Domain delete returns 404 for missing code
    await request(app)
      .delete(`/api/v1/equipment-types/domains/NONEXISTENT_${sfx}`)
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(404);

    // Admin password reset revokes refresh_sessions
    const tokHash = crypto.createHash('sha256').update(`sess-${sfx}`).digest('hex');
    await query(
      `INSERT INTO refresh_sessions (user_id, family_id, token_hash, expires_at)
       VALUES ($1, gen_random_uuid(), $2, now() + interval '7 days')`,
      [managerNoSkp.id, tokHash]
    );
    await request(app)
      .patch(`/api/v1/users/${managerNoSkp.id}`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({ password: 'NewStrongPass!99' })
      .expect(200);
    const { rows: [sess] } = await query('SELECT revoked_at FROM refresh_sessions WHERE token_hash = $1', [tokHash]);
    expect(sess.revoked_at).not.toBeNull();

    // LHPP template create -> get -> update -> version
    const tCreate = await request(app)
      .post('/api/v1/lhpp-templates')
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        code: `TPL-S5-${sfx.toUpperCase()}`,
        name: `Template Uji Stage 5 ${sfx}`,
        domainCode: 'PAPA',
        outputFormat: 'BOTH',
        initialTitle: `Judul Awal Template Stage 5 ${sfx}`,
        regulationReference: 'Permenaker RI No. 8 Tahun 2020'
      })
      .expect(201);
    const tplId = tCreate.body.template.id;
    createdTemplateIds.push(tplId);

    const tGet = await request(app)
      .get(`/api/v1/lhpp-templates/${tplId}`)
      .set('Authorization', `Bearer ${sysToken}`)
      .expect(200);
    expect(tGet.body.template.id).toBe(tplId);

    await request(app)
      .put(`/api/v1/lhpp-templates/${tplId}`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        name: `Template Uji Updated ${sfx}`,
        domainCode: 'PAPA',
        outputFormat: 'PDF'
      })
      .expect(200);

    await request(app)
      .post(`/api/v1/lhpp-templates/${tplId}/versions`)
      .set('Authorization', `Bearer ${sysToken}`)
      .send({
        title: `Versi 2 Template Stage 5 ${sfx}`,
        sections: [],
        fieldMappings: [],
        changelog: 'Pembaruan uji'
      })
      .expect(201);
  });
});
