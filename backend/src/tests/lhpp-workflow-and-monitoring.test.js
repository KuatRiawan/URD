import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import {
  buildLhppTimeline,
  computeDistributionDuration,
  computeDistributionPhase,
  computeInspectorDuration,
  diffJakartaDays,
  toJakartaDateKey
} from '../services/duration-sla.js';

function makeToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      fullName: user.full_name || 'Test User',
      tokenVersion: user.token_version ?? 1
    },
    env.jwtSecret,
    { expiresIn: '1h' }
  );
}

async function extractPdfAsciiText(pdfBuffer) {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const pdfjsPath = pathToFileURL(
    path.resolve(testDir, '../../../frontend/node_modules/pdfjs-dist/legacy/build/pdf.mjs')
  ).href;
  const pdfjs = await import(pdfjsPath);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBuffer), verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    pages.push(tc.items.map((it) => it.str).join(' '));
  }
  return pages.join(' ').replace(/\s+/g, ' ').trim();
}

const SAMPLE_DOCX_BUFFER = Buffer.from('PK\x03\x04TestDocxPayloadURDWorkflow');

describe('1. Unit Tests: Duration SLA Calculator & Distribution Phase (Asia/Jakarta)', () => {
  it('handles missing inspectedAt as BELUM_DIMULAI without fabricating dates', () => {
    const res = computeInspectorDuration({ inspectedAt: null, status: 'DRAF' });
    expect(res.status).toBe('BELUM_DIMULAI');
    expect(res.label).toBe('Belum Dimulai');
    expect(res.color).toBe('neutral');
    expect(res.days).toBeNull();
    expect(res.stopped).toBe(false);
  });

  it('enforces exact Inspector SLA day boundaries (1-10 green, 11-20 yellow, 21+ red)', () => {
    const baseStart = '2026-12-01';
    expect(computeInspectorDuration({ inspectedAt: baseStart, now: '2026-12-01' }).days).toBe(1);
    expect(computeInspectorDuration({ inspectedAt: baseStart, now: '2026-12-02' })).toMatchObject({
      days: 1,
      status: 'NORMAL',
      color: 'green'
    });
    expect(computeInspectorDuration({ inspectedAt: baseStart, now: '2026-12-11' })).toMatchObject({
      days: 10,
      status: 'NORMAL',
      color: 'green'
    });
    expect(computeInspectorDuration({ inspectedAt: baseStart, now: '2026-12-12' })).toMatchObject({
      days: 11,
      status: 'PERLU_PERHATIAN',
      color: 'yellow'
    });
    expect(computeInspectorDuration({ inspectedAt: baseStart, now: '2026-12-21' })).toMatchObject({
      days: 20,
      status: 'PERLU_PERHATIAN',
      color: 'yellow'
    });
    expect(computeInspectorDuration({ inspectedAt: baseStart, now: '2026-12-22' })).toMatchObject({
      days: 21,
      status: 'TERLAMBAT',
      color: 'red'
    });
  });

  it('normalizes timestamps consistently using Asia/Jakarta calendar dates', () => {
    // 2026-12-01T17:30:00Z == 2026-12-02 00:30 WIB
    expect(toJakartaDateKey('2026-12-01T17:30:00Z')).toBe('2026-12-02');
    expect(diffJakartaDays('2026-12-01T17:30:00Z', '2026-12-12T05:00:00Z')).toBe(10);
  });

  it('stops Inspector timer on submission and tracks revision periods separately while keeping firstSubmittedAt', () => {
    const res = computeInspectorDuration({
      inspectedAt: '2026-12-01',
      submittedToAdminAt: '2026-12-09',
      firstSubmittedAt: '2026-12-06',
      status: 'MENUNGGU_REVIEW_ADMIN',
      revisions: [
        { action: 'ADMIN_RETURNED_FOR_REVISION', created_at: '2026-12-07T02:00:00Z', note: 'Lengkapi data uji' },
        { action: 'RESUBMITTED_TO_ADMIN', created_at: '2026-12-09T03:00:00Z' }
      ],
      now: '2027-01-15'
    });
    expect(res.stopped).toBe(true);
    expect(res.days).toBe(8);
    expect(res.initialDays).toBe(5);
    expect(res.firstSubmittedAt).toBe('2026-12-06');
    expect(res.revisionPeriods).toHaveLength(1);
    expect(res.revisionPeriods[0].reason).toBe('Lengkapi data uji');
    expect(res.revisionPeriods[0].days).toBe(2);
  });

  it('enforces exact Admin distribution SLA boundaries (1-30 green, 31-60 yellow, 61+ red) and unset = BELUM_DIKIRIM', () => {
    expect(computeDistributionDuration({ sentAt: null, status: 'BELUM_DIKIRIM' })).toMatchObject({
      status: 'BELUM_DIKIRIM',
      label: 'Belum Dikirim',
      color: 'neutral',
      days: null
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-10-31' })).toMatchObject({
      days: 30,
      status: 'NORMAL',
      color: 'green'
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-11-01' })).toMatchObject({
      days: 31,
      status: 'PERLU_PERHATIAN',
      color: 'yellow'
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-11-30' })).toMatchObject({
      days: 60,
      status: 'PERLU_PERHATIAN',
      color: 'yellow'
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-12-01' })).toMatchObject({
      days: 61,
      status: 'TERLAMBAT',
      color: 'red'
    });
  });

  it('distinguishes Client-only, Dinas-only, Both, In-Progress, and Completed distribution phases cleanly', () => {
    expect(computeDistributionPhase({ status: 'MENUNGGU_PENGESAHAN_AK3' }).code).toBe('BELUM_SIAP_DISTRIBUSI');
    expect(computeDistributionPhase({ status: 'MENUNGGU_DISTRIBUSI_ADMIN' }).code).toBe('BELUM_DIKIRIM');
    expect(
      computeDistributionPhase({
        status: 'DISTRIBUSI_PROSES',
        client_distribution_status: 'DIKIRIM',
        dinas_distribution_status: 'BELUM_DIKIRIM'
      }).code
    ).toBe('DIKIRIM_KLIEN');
    expect(
      computeDistributionPhase({
        status: 'DISTRIBUSI_PROSES',
        client_distribution_status: 'BELUM_DIKIRIM',
        dinas_distribution_status: 'DIKIRIM'
      }).code
    ).toBe('DIKIRIM_DINAS');
    expect(
      computeDistributionPhase({
        status: 'DISTRIBUSI_PROSES',
        client_distribution_status: 'DIKIRIM',
        dinas_distribution_status: 'DIKIRIM'
      }).code
    ).toBe('DIKIRIM_KEDUANYA');
    expect(
      computeDistributionPhase({
        status: 'SELESAI_DISTRIBUSI',
        client_distribution_status: 'DITERIMA',
        dinas_distribution_status: 'DITERIMA'
      })
    ).toMatchObject({ code: 'SELESAI_DISTRIBUSI', isComplete: true });
  });

  it('builds conditional 10-stage timeline excluding incomplete stages when appropriate', () => {
    const timeline = buildLhppTimeline({
      inspected_at: '2026-12-01T02:00:00Z',
      submitted_to_admin_at: '2026-12-02T02:00:00Z',
      admin_reviewed_at: '2026-12-03T02:00:00Z',
      admin_review_status: 'DISETUJUI',
      specialist_ak3_name: 'Ahli K3 A',
      forwarded_to_ak3_at: '2026-12-03T02:00:00Z',
      ak3_approved_at: '2026-12-04T02:00:00Z',
      ak3_approval_status: 'DISAHKAN',
      client_sent_at: '2026-12-05',
      client_distribution_status: 'DIKIRIM',
      dinas_sent_at: null,
      dinas_distribution_status: 'BELUM_DIKIRIM'
    });
    expect(timeline.stages.some((s) => s.key === 'INSPECTION_STARTED')).toBe(true);
    expect(timeline.stages.some((s) => s.key === 'SENT_TO_CLIENT')).toBe(true);
    expect(timeline.stages.some((s) => s.key === 'SENT_TO_DINAS')).toBe(false);
    expect(timeline.stages.some((s) => s.key === 'DISTRIBUTION_COMPLETED')).toBe(false);
  });
});

describe('2. Integration Tests: 5-Stage LHPP Workflow, Monitoring, Sertifikat, Manager Focus & Surat Tugas', () => {
  const createdUserIds = [];
  let adminKantor;
  let adminToken;
  let marketingUser;
  let marketingToken;
  let managerUser;
  let managerToken;
  let inspector1;
  let inspector1Token;
  let specialistAk3;
  let specialistAk3Token;
  let expiredAk3;

  let clientId;
  let orderId;
  let unit1Id;
  let unit2Id;
  let act1Id;
  let act2Id;
  let lhpp1Id;
  let lhpp2Id;
  let suketId;

  beforeAll(async () => {
    const { rows: users } = await query('SELECT * FROM users WHERE is_active = true');
    adminKantor = users.find((u) => u.role === 'ADMIN_KANTOR') || users.find((u) => u.role === 'ADMIN_SISTEM');
    marketingUser = users.find((u) => u.role === 'MARKETING') || adminKantor;
    managerUser = users.find((u) => u.role === 'PIMPINAN' || u.role === 'MANAGER');

    const pwHash = await bcrypt.hash('TestPass123!', 4);
    const suffix = crypto.randomBytes(3).toString('hex');

    const createTempUser = async (fullName, role, emailPrefix) => {
      const id = crypto.randomUUID();
      await query(
        `INSERT INTO users (id, full_name, email, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, $5, true)`,
        [id, fullName, `${emailPrefix}.${suffix}@test.local`, pwHash, role]
      );
      createdUserIds.push(id);
      const { rows } = await query('SELECT * FROM users WHERE id = $1', [id]);
      return rows[0];
    };

    inspector1 = await createTempUser(`Inspector Satu ${suffix}`, 'AHLI_K3', 'insp1');
    specialistAk3 = await createTempUser(`Ahli K3 Spesialis ${suffix}`, 'AHLI_K3', 'ak3spec');
    expiredAk3 = await createTempUser(`Ahli K3 Expired ${suffix}`, 'AHLI_K3', 'ak3exp');

    if (!managerUser) {
      managerUser = await createTempUser(`Manager Utama ${suffix}`, 'PIMPINAN', 'mgr1');
    }
    await createTempUser(`Manager Kedua ${suffix}`, 'PIMPINAN', 'mgr2');

    // Ensure inspector rows + competencies
    for (const u of [inspector1, specialistAk3, expiredAk3]) {
      await query('INSERT INTO inspectors (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [u.id]);
    }

    await query(
      `INSERT INTO inspector_competencies (inspector_id, category_id, certificate_no, valid_from, valid_until)
       VALUES ($1, 1, $2, '2024-01-01', '2029-12-31')`,
      [inspector1.id, `SKP-INSP1-${suffix}`]
    );
    await query(
      `INSERT INTO inspector_competencies (inspector_id, category_id, certificate_no, valid_from, valid_until)
       VALUES ($1, 1, $2, '2024-01-01', '2029-12-31')`,
      [specialistAk3.id, `SKP-SPEC-${suffix}`]
    );
    await query(
      `INSERT INTO inspector_competencies (inspector_id, category_id, certificate_no, valid_from, valid_until)
       VALUES ($1, 1, $2, '2020-01-01', '2022-12-31')`,
      [expiredAk3.id, `SKP-EXP-${suffix}`]
    );

    adminToken = makeToken(adminKantor);
    marketingToken = makeToken(marketingUser);
    managerToken = makeToken(managerUser);
    inspector1Token = makeToken(inspector1);
    specialistAk3Token = makeToken(specialistAk3);

    // Setup Client + PO with 2 units
    const cliRes = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `PT Workflow URD ${suffix}`,
        industry: 'Manufaktur',
        address: 'Jl. Industri Raya Kav 8, Cikarang',
        city: 'Bekasi'
      });
    expect(cliRes.status).toBe(201);
    clientId = cliRes.body.client.id;

    const u1Res = await request(app)
      .post('/api/v1/objects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        categoryId: 1,
        name: `Forklift Unit 1 ${suffix}`,
        brand: 'Toyota',
        model: '8FD30',
        serialNumber: `WF-U1-${suffix}`,
        capacity: '3',
        capacityUnit: 'Ton',
        installLocation: 'Gudang 1'
      });
    unit1Id = u1Res.body.object.id;

    const u2Res = await request(app)
      .post('/api/v1/objects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        categoryId: 1,
        name: `Forklift Unit 2 ${suffix}`,
        brand: 'Komatsu',
        model: 'FD30',
        serialNumber: `WF-U2-${suffix}`,
        capacity: '3',
        capacityUnit: 'Ton',
        installLocation: 'Gudang 2'
      });
    unit2Id = u2Res.body.object.id;

    const ordRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        clientId,
        poNumber: `PO-WF-${suffix}`,
        poDate: '2026-12-01',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        objectIds: [unit1Id, unit2Id]
      });
    expect(ordRes.status).toBe(201);
    orderId = ordRes.body.order.id;

    // Schedule activities on distinct days + Manager approves + Admin assigns inspector1
    const baseMs = Date.now() + 86400000 * 30 + (crypto.randomInt(10, 120) * 86400000);
    for (const [idx, objId] of [[0, unit1Id], [1, unit2Id]]) {
      const startAt = new Date(baseMs + idx * 86400000).toISOString();
      const endAt = new Date(baseMs + idx * 86400000 + 7200000).toISOString();
      const actRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ objectId: objId, inspectionTypeCode: 'BERKALA', plannedStartAt: startAt, plannedEndAt: endAt });
      expect(actRes.status).toBe(201);
      const actId = actRes.body.activity.id;
      if (idx === 0) act1Id = actId;
      else act2Id = actId;

      const mgrRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities/${actId}/approval`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ decision: 'DISETUJUI' });
      expect(mgrRes.status).toBe(200);

      const asgRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities/${actId}/assign`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ inspectorId: inspector1.id });
      expect(asgRes.status).toBe(200);
    }

    const samplePng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    const prepareLhppDraft = async (objectId, activityId) => {
      const startRes = await request(app)
        .post('/api/v1/inspections/start')
        .set('Authorization', `Bearer ${inspector1Token}`)
        .send({ orderId, objectId, activityId });
      expect([200, 201]).toContain(startRes.status);
      const inspId = startRes.body.inspection.id;

      const detailRes = await request(app)
        .get(`/api/v1/inspections/${inspId}`)
        .set('Authorization', `Bearer ${inspector1Token}`);
      const resultsPayload = (detailRes.body.items || []).map((it) => ({
        itemId: it.id,
        choiceValue: it.input_type === 'CHOICE' ? 'SESUAI' : null,
        numberValue: it.input_type === 'NUMBER' ? (it.min_value ?? 10) : null,
        textValue: it.input_type === 'TEXT' ? 'Baik' : null,
        note: 'OK'
      }));
      await request(app)
        .put(`/api/v1/inspections/${inspId}/draft`)
        .set('Authorization', `Bearer ${inspector1Token}`)
        .send({
          conclusion: 'MEMENUHI_SYARAT',
          conclusionNotes: 'Laik operasi.',
          results: resultsPayload
        });

      await request(app)
        .post(`/api/v1/inspections/${inspId}/signatures`)
        .set('Authorization', `Bearer ${inspector1Token}`)
        .send({
          signerRole: 'AHLI_K3',
          signerName: inspector1.full_name,
          signerTitle: 'Inspector K3',
          dataUrl: `data:image/png;base64,${samplePng.toString('base64')}`
        });
      await request(app)
        .post(`/api/v1/inspections/${inspId}/signatures`)
        .set('Authorization', `Bearer ${inspector1Token}`)
        .send({
          signerRole: 'PERWAKILAN_KLIEN',
          signerName: 'PIC Klien',
          signerTitle: 'HSE',
          dataUrl: `data:image/png;base64,${samplePng.toString('base64')}`
        });
      for (let p = 1; p <= 2; p++) {
        await request(app)
          .post(`/api/v1/inspections/${inspId}/photos`)
          .set('Authorization', `Bearer ${inspector1Token}`)
          .field('caption', `Foto Unit #${p}`)
          .attach('photo', samplePng, `foto-${p}.png`);
      }

      const subRes = await request(app)
        .post(`/api/v1/inspections/${inspId}/submit`)
        .set('Authorization', `Bearer ${inspector1Token}`);
      expect(subRes.status).toBe(200);
      return { inspId, lhppId: subRes.body.lhpp?.id };
    };

    const r1 = await prepareLhppDraft(unit1Id, act1Id);
    const r2 = await prepareLhppDraft(unit2Id, act2Id);
    lhpp1Id = r1.lhppId;
    lhpp2Id = r2.lhppId;
    expect(lhpp1Id).toBeTruthy();
    expect(lhpp2Id).toBeTruthy();
  });

  afterAll(async () => {
    try {
      if (clientId) {
        await query('DELETE FROM suket_documents WHERE object_id IN (SELECT id FROM test_objects WHERE client_id = $1)', [clientId]);
        await query('DELETE FROM lhpp_documents WHERE inspection_id IN (SELECT id FROM inspections WHERE order_id = $1)', [orderId]);
        await query('DELETE FROM inspections WHERE order_id = $1', [orderId]);
        await query('DELETE FROM inspection_activities WHERE order_id = $1', [orderId]);
        await query('DELETE FROM orders WHERE id = $1', [orderId]);
        await query('DELETE FROM test_objects WHERE client_id = $1', [clientId]);
        await query('DELETE FROM clients WHERE id = $1', [clientId]);
      }
      if (createdUserIds.length > 0) {
        await query('DELETE FROM notifications WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
        await query('DELETE FROM inspector_competencies WHERE inspector_id = ANY($1::uuid[])', [createdUserIds]);
        await query('DELETE FROM inspectors WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
        await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
    } catch {
      // Ignore cleanup errors if test aborted mid-way
    }
  });

  it('enforces negative RBAC & illegal state transitions on draft LHPP', async () => {
    // Admin cannot review draft before Inspector sends it
    const badReview = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: specialistAk3.id });
    expect([400, 409]).toContain(badReview.status);

    // AK3 cannot approve draft before Admin review
    const badAk3 = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/ak3-approve`)
      .set('Authorization', `Bearer ${specialistAk3Token}`)
      .send({});
    expect([400, 409]).toContain(badAk3.status);

    // Manager is blocked from any LHPP mutation
    const mgrReview = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/admin-review`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: specialistAk3.id });
    expect(mgrReview.status).toBe(403);
  });

  it('executes Stage 1 -> Revision Loop -> Stage 2 -> Stage 3 -> Stage 4 & 5 with multi-unit isolation', async () => {
    // Upload LHPP Word file and submit Stage 1
    const up1 = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/document`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .attach('file', SAMPLE_DOCX_BUFFER, 'LHPP-Unit1-v1.docx');
    expect([200, 201]).toContain(up1.status);

    const sub1 = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/submit-to-admin`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .send({ note: 'Pengiriman pertama Unit 1' });
    expect(sub1.status).toBe(200);
    expect(sub1.body.lhpp.status).toBe('MENUNGGU_REVIEW_ADMIN');
    const firstSubmittedAt = sub1.body.lhpp.first_submitted_at;
    expect(firstSubmittedAt).toBeTruthy();

    // Unit 1 stopped; Unit 2 remains DRAF and unstopped
    const monCheck = await request(app)
      .get(`/api/v1/lhpp/monitoring?q=PO-WF`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(monCheck.status).toBe(200);
    const u1Row = monCheck.body.items.find((r) => r.id === lhpp1Id);
    const u2Row = monCheck.body.items.find((r) => r.id === lhpp2Id);
    expect(u1Row.inspectorDuration.stopped).toBe(true);
    expect(u2Row.status).toBe('SIAP_PREVIEW');
    expect(u2Row.inspectorDuration.stopped).toBe(false);

    // Expired AK3 is NOT listed in eligible-ak3 and is rejected if forced
    const eligRes = await request(app)
      .get(`/api/v1/lhpp/eligible-ak3?lhppId=${lhpp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(eligRes.status).toBe(200);
    const eligIds = eligRes.body.items.map((x) => x.id);
    expect(eligIds).toContain(specialistAk3.id);
    expect(eligIds).not.toContain(expiredAk3.id);

    const badExpAk3 = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: expiredAk3.id });
    expect([400, 422]).toContain(badExpAk3.status);
    expect(badExpAk3.body.error?.code).toBe('AK3_COMPETENCY_INVALID');

    // Stage 2: Admin returns for revision (must provide >=5 chars note)
    const retNoNote = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'RETURN', note: 'no' });
    expect([400, 422]).toContain(retNoNote.status);

    const retAdm = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'RETURN', note: 'Tambahkan sertifikat kalibrasi beban' });
    expect(retAdm.status).toBe(200);
    expect(retAdm.body.lhpp.status).toBe('REVISI_INSPECTOR');

    // Inspector uploads v2 and resubmits; first_submitted_at preserved
    const up2 = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/document`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .attach('file', SAMPLE_DOCX_BUFFER, 'LHPP-Unit1-v2.docx');
    expect([200, 201]).toContain(up2.status);

    const resub = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/submit-to-admin`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .send({ note: 'Revisi kalibrasi ditambahkan' });
    expect(resub.status).toBe(200);
    expect(resub.body.lhpp.status).toBe('MENUNGGU_REVIEW_ADMIN');
    expect(resub.body.lhpp.first_submitted_at).toBe(firstSubmittedAt);

    // Stage 2: Admin approves & designates qualified specialistAk3
    const admApp = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: specialistAk3.id, note: 'Lolos QC Admin' });
    expect(admApp.status).toBe(200);
    expect(admApp.body.lhpp.status).toBe('MENUNGGU_PENGESAHAN_AK3');
    expect(admApp.body.lhpp.specialist_ak3_id).toBe(specialistAk3.id);

    // Non-designated Inspector & Admin & Manager blocked from AK3 approve
    const wrongAk3 = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/ak3-approve`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .send({});
    expect(wrongAk3.status).toBe(403);

    const adminForgeAk3 = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/ak3-approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(adminForgeAk3.status).toBe(403);

    // Stage 3: Designated specialistAk3 returns, Inspector resubmits, Admin re-forwards, specialistAk3 approves
    const ak3Ret = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/ak3-return`)
      .set('Authorization', `Bearer ${specialistAk3Token}`)
      .send({ note: 'Perjelas hasil pengujian beban statis' });
    expect(ak3Ret.status).toBe(200);
    expect(ak3Ret.body.lhpp.status).toBe('REVISI_INSPECTOR');

    await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/submit-to-admin`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .send({ note: 'Perbaikan narasi beban statis' });
    await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: specialistAk3.id });

    const ak3Ok = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/ak3-approve`)
      .set('Authorization', `Bearer ${specialistAk3Token}`)
      .send({ note: 'Memenuhi syarat K3 sesuai Permenaker' });
    expect(ak3Ok.status).toBe(200);
    expect(ak3Ok.body.lhpp.status).toBe('MENUNGGU_DISTRIBUSI_ADMIN');
    expect(ak3Ok.body.lhpp.ak3_approved_at).toBeTruthy();

    // Verify revision history count preserved all submissions/returns
    const detailAfterAk3 = await request(app)
      .get(`/api/v1/lhpp/${lhpp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detailAfterAk3.body.lhpp.revisions.length).toBeGreaterThanOrEqual(6);

    // Stage 4: Separate Client vs Dinas distribution + date-change reason enforcement
    const distClient = await request(app)
      .patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        destination: 'KLIEN',
        status: 'DIKIRIM',
        sentAt: '2026-12-05',
        referenceNo: 'RESI-CLI-01'
      });
    expect(distClient.status).toBe(200);
    expect(distClient.body.lhpp.status).toBe('DISTRIBUSI_PROSES');
    expect(distClient.body.lhpp.client_distribution_status).toBe('DIKIRIM');
    expect(distClient.body.lhpp.dinas_distribution_status).toBe('BELUM_DIKIRIM');
    expect(distClient.body.lhpp.dinas_sent_at).toBeNull();

    // Changing existing client sent date without reason rejected
    const changeNoReason = await request(app)
      .patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        destination: 'KLIEN',
        status: 'DIKIRIM',
        sentAt: '2026-12-06'
      });
    expect([400, 422]).toContain(changeNoReason.status);
    expect(changeNoReason.body.error?.code).toBe('DATE_CHANGE_REASON_REQUIRED');

    // Changing with reason succeeds
    const changeWithReason = await request(app)
      .patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        destination: 'KLIEN',
        status: 'DITERIMA',
        sentAt: '2026-12-06',
        reason: 'Koreksi tanggal aktual terima ekspedisi'
      });
    expect(changeWithReason.status).toBe(200);

    // Sending to Dinas leaves Client date untouched
    const distDinas = await request(app)
      .patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        destination: 'DINAS',
        status: 'DITERIMA',
        sentAt: '2026-12-08',
        referenceNo: 'DISNAKER-01'
      });
    expect(distDinas.status).toBe(200);
    expect(distDinas.body.lhpp.status).toBe('SELESAI_DISTRIBUSI');
    expect(toJakartaDateKey(distDinas.body.lhpp.client_sent_at)).toBe('2026-12-06');

    // Final Monitoring check with timeline & summary
    const monFinal = await request(app)
      .get(`/api/v1/lhpp/monitoring?distributionStatus=SELESAI_DISTRIBUSI&q=WF-U1`)
      .set('Authorization', `Bearer ${marketingToken}`);
    expect(monFinal.status).toBe(200);
    expect(monFinal.body.items.length).toBeGreaterThanOrEqual(1);
    expect(monFinal.body.items[0].distributionPhase.isComplete).toBe(true);
    expect(monFinal.body.items[0].timeline.stages.length).toBeGreaterThanOrEqual(8);
  });

  it('tracks Certificate Submission (Suket Monitoring) & suket_status_history without duplicating tables', async () => {
    const createRes = await request(app)
      .post('/api/v1/suket')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        objectId: unit1Id,
        lhppId: lhpp1Id,
        applicationNo: 'REG-SK-2026-99',
        status: 'DIAJUKAN',
        submittedDate: '2026-12-02',
        issuer: 'Disnakertrans Jawa Barat',
        requirementNotes: 'Berkas pengajuan lengkap'
      });
    expect(createRes.status).toBe(201);
    suketId = createRes.body.suket.id;

    // Manager blocked from mutation
    const mgrPatch = await request(app)
      .patch(`/api/v1/suket/${suketId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'TERBIT' });
    expect(mgrPatch.status).toBe(403);

    // Setting status TERBIT without validUntil is rejected (400 SUKET_TERBIT_INCOMPLETE)
    const missingValidUntil = await request(app)
      .patch(`/api/v1/suket/${suketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'TERBIT',
        suketNo: '560/SK-99/DISNAKER/2026',
        issuedDate: '2026-12-10'
      });
    expect(missingValidUntil.status).toBe(400);
    expect(missingValidUntil.body.error?.code).toBe('SUKET_TERBIT_INCOMPLETE');

    const updRes = await request(app)
      .patch(`/api/v1/suket/${suketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'TERBIT',
        suketNo: '560/SK-99/DISNAKER/2026',
        issuedDate: '2026-12-10',
        validUntil: '2027-12-10',
        receivedDate: '2026-12-11',
        distributedDate: '2026-12-12',
        distributionStatus: 'DITERIMA_KLIEN'
      });
    expect(updRes.status).toBe(200);

    const monRes = await request(app)
      .get(`/api/v1/suket/monitoring?q=REG-SK-2026-99`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(monRes.status).toBe(200);
    expect(monRes.body.items).toHaveLength(1);
    const row = monRes.body.items[0];
    expect(row.process_days).toBe(8);
    expect(row.suket_no).toBe('560/SK-99/DISNAKER/2026');
    expect(row.distribution_status).toBe('DITERIMA_KLIEN');
    expect(row.history.length).toBeGreaterThanOrEqual(2);
  });

  it('verifies Surat Tugas PDF shows GENERAL MANAGER + Jabatan=INSPECTOR + zero SKP numbers, while keeping DB SKP intact', async () => {
    const pdfRes = await request(app)
      .get(`/api/v1/orders/${orderId}/assignment-letter.pdf`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    const extractedText = await extractPdfAsciiText(pdfRes.body);
    expect(extractedText).toContain('GENERAL MANAGER');
    expect(extractedText).not.toContain('DIREKTUR');
    expect(extractedText).toContain('Jabatan');
    expect(extractedText).toContain('INSPECTOR');
    expect(extractedText).not.toContain('No. SKP');
    expect(extractedText).not.toContain('SKP-INSP1-');

    // Verify deterministic first active Manager selection
    const { rows: activeMgrs } = await query(
      `SELECT id, full_name FROM users WHERE role IN ('MANAGER', 'PIMPINAN') AND is_active = true ORDER BY created_at ASC, id ASC LIMIT 2`
    );
    expect(activeMgrs.length).toBeGreaterThanOrEqual(2);
    expect(extractedText).toContain(activeMgrs[0].full_name);

    // Verify DB SKP remains untouched
    const { rows: dbSkp } = await query(
      'SELECT certificate_no FROM inspector_competencies WHERE inspector_id = $1',
      [inspector1.id]
    );
    expect(dbSkp[0]?.certificate_no).toMatch(/^SKP-INSP1-/);

    // Verify 422 ACTIVE_MANAGER_REQUIRED when no active Manager exists (restored cleanly in finally)
    await query(`UPDATE users SET is_active = false WHERE role IN ('MANAGER', 'PIMPINAN')`);
    try {
      const noMgrRes = await request(app)
        .get(`/api/v1/orders/${orderId}/assignment-letter.pdf`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(noMgrRes.status).toBe(422);
      expect(noMgrRes.body.error?.code).toBe('ACTIVE_MANAGER_REQUIRED');
    } finally {
      await query(`UPDATE users SET is_active = true WHERE role IN ('MANAGER', 'PIMPINAN')`);
    }
  });

  it('provides Manager Dashboard fieldOperations telemetry cleanly without write capabilities', async () => {
    const dashRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.fieldOperations).toBeTruthy();
    expect(dashRes.body.fieldOperations.summary).toHaveProperty('total');
    expect(dashRes.body.fieldOperations.summary).toHaveProperty('notStarted');
    expect(dashRes.body.fieldOperations.summary).toHaveProperty('inProgress');
    expect(dashRes.body.fieldOperations.summary).toHaveProperty('completed');
    expect(dashRes.body.fieldOperations.summary).toHaveProperty('delayed');
    expect(Array.isArray(dashRes.body.fieldOperations.inspectorDurationSummary)).toBe(true);
    expect(Array.isArray(dashRes.body.fieldOperations.units)).toBe(true);
  });
});
