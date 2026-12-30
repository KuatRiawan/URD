import { approveLhpp } from './approve-lhpp.js';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { app } from '../app.js';
import { query, afterCommit, withTransaction } from '../database/pool.js';
import { env } from '../config/env.js';
import {
  buildLhppTimeline,
  computeDistributionDuration,
  computeDinasDistributionDuration,
  computeDistributionPhase,
  computeInspectorDuration,
  computeSuketProcessDuration,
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



describe('1. Unit Tests: Duration SLA Calculator & Distribution Phase (Asia/Jakarta)', () => {
  it('handles missing inspectedAt as BELUM_DIMULAI without fabricating dates', () => {
    const res = computeInspectorDuration({ inspectedAt: null, status: 'DRAF' });
    expect(res.status).toBe('BELUM_DIMULAI');
    expect(res.label).toBe('Belum Dimulai');
    expect(res.color).toBe('neutral');
    expect(res.days).toBeNull();
    expect(res.stopped).toBe(false);
  });

  it.each([[1,'green'],[10,'green'],[11,'yellow'],[20,'yellow'],[21,'red']])(
    'Inspector day %i is %s when submitted and not in open revision', (days, color) => {
      const firstSubmittedAt = new Date(Date.UTC(2026,0,1 + days));
      const duration = computeInspectorDuration({
        inspectedAt: '2026-01-01', firstSubmittedAt, status: 'MENUNGGU_REVIEW_ADMIN', now: '2026-08-01'
      });
      expect(duration).toMatchObject({days, color, stopped:true, hasOpenRevision:false});
      expect(computeInspectorDuration({inspectedAt:'2026-01-01',now:'2026-01-01'}).days).toBe(1);
    }
  );

  it('keeps Inspector clock running during open revision and flags >20 days RED', () => {
    const duration = computeInspectorDuration({
      inspectedAt: '2026-01-01',
      firstSubmittedAt: '2026-01-05',
      status: 'REVISI_INSPECTOR',
      revisions: [
        { action: 'ADMIN_RETURNED_FOR_REVISION', created_at: '2026-01-06T02:00:00Z', note: 'Perbaiki lampiran' }
      ],
      now: '2026-02-01'
    });
    expect(duration.stopped).toBe(false);
    expect(duration.hasOpenRevision).toBe(true);
    expect(duration.color).toBe('red');
    expect(duration.status).toBe('TERLAMBAT');
    expect(duration.openRevisionDays).toBeGreaterThan(20);
    expect(duration.initialDays).toBe(4);
    expect(duration.totalRevisionDays).toBe(duration.openRevisionDays);
    expect(duration.totalProcessDays).toBe(31);
  });

  it.each([[1,'green'],[30,'green'],[31,'yellow'],[60,'yellow'],[61,'red']])(
    'Dinas day %i is %s from the actual dispatch date', (days, color) => {
      const now = new Date(Date.UTC(2026,0,1 + days));
      expect(computeDinasDistributionDuration({sentAt:'2026-01-01',status:'DIKIRIM',now}))
        .toMatchObject({days,color});
    }
  );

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
    expect(res.days).toBe(7);
    expect(res.initialDays).toBe(5);
    expect(res.totalRevisionDays).toBe(2);
    expect(res.openRevisionDays).toBe(0);
    expect(res.totalProcessDays).toBe(8);
    expect(res.firstSubmittedAt).toBe('2026-12-06');
    expect(res.revisionPeriods).toHaveLength(1);
    expect(res.revisionPeriods[0].reason).toBe('Lengkapi data uji');
    expect(res.revisionPeriods[0].days).toBe(2);
  });

  it('enforces exact Disnaker Suket & Admin distribution SLA boundaries (1-20 green, 21-30 yellow, >30 red)', () => {
    expect(computeDistributionDuration({ sentAt: null, status: 'BELUM_DIKIRIM' })).toMatchObject({
      status: 'BELUM_DIKIRIM',
      label: 'Belum Dikirim',
      color: 'neutral',
      days: null
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-10-21' })).toMatchObject({
      days: 20,
      status: 'NORMAL',
      color: 'green'
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-10-22' })).toMatchObject({
      days: 21,
      status: 'PERLU_PERHATIAN',
      color: 'yellow'
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-10-31' })).toMatchObject({
      days: 30,
      status: 'PERLU_PERHATIAN',
      color: 'yellow'
    });
    expect(computeDistributionDuration({ sentAt: '2026-10-01', status: 'DIKIRIM', now: '2026-11-01' })).toMatchObject({
      days: 31,
      status: 'TERLAMBAT',
      color: 'red'
    });

    expect(computeSuketProcessDuration({ submittedDate: null, status: 'BERKAS_DISIAPKAN' })).toMatchObject({
      status: 'BELUM_DIAJUKAN',
      color: 'neutral',
      days: null,
      stopped: false
    });
    expect(computeSuketProcessDuration({ submittedDate: '2026-10-01', status: 'DIAJUKAN', now: '2026-10-21' })).toMatchObject({
      days: 20,
      status: 'NORMAL',
      color: 'green',
      stopped: false
    });
    expect(computeSuketProcessDuration({ submittedDate: '2026-10-01', status: 'DALAM_PROSES', now: '2026-10-31' })).toMatchObject({
      days: 30,
      status: 'PERLU_PERHATIAN',
      color: 'yellow',
      stopped: false
    });
    expect(computeSuketProcessDuration({ submittedDate: '2026-10-01', status: 'DALAM_PROSES', now: '2026-11-01' })).toMatchObject({
      days: 31,
      status: 'TERLAMBAT',
      color: 'red',
      stopped: false
    });
    expect(
      computeSuketProcessDuration({
        submittedDate: '2026-10-01',
        issuedDate: '2026-10-15',
        status: 'TERBIT',
        now: '2026-12-15'
      })
    ).toMatchObject({
      days: 14,
      status: 'NORMAL',
      color: 'green',
      stopped: true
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
  let act3Id;
  let prepareLhppDraft;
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
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [unit1Id, unit2Id]
      });
    expect(ordRes.status).toBe(201);
    orderId = ordRes.body.order.id;

    // Marketing schedules and assigns. Manager only monitors.
    const baseMs = Date.now() + 86400000 * 30 + (crypto.randomInt(10, 120) * 86400000);
    for (const [idx, objId] of [[0, unit1Id], [1, unit2Id], [2, unit1Id]]) {
      const startAt = new Date(baseMs + idx * 86400000).toISOString();
      const endAt = new Date(baseMs + idx * 86400000 + 7200000).toISOString();
      const actRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities`)
        .set('Authorization', `Bearer ${marketingToken}`)
        .send({ objectId: objId, inspectionTypeCode: idx === 2 ? 'KHUSUS' : 'BERKALA', plannedStartAt: startAt, plannedEndAt: endAt });
      expect(actRes.status).toBe(201);
      const actId = actRes.body.activity.id;
      if (idx === 0) act1Id = actId;
      else if (idx === 1) act2Id = actId;
      else act3Id = actId;

      // Jalur persetujuan jadwal sudah dihapus — jadwal langsung aktif tanpa persetujuan
      const mgrRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities/${actId}/approval`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ decision: 'DISETUJUI' });
      expect(mgrRes.status).toBe(404);

      const asgRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities/${actId}/assign`)
        .set('Authorization', `Bearer ${marketingToken}`)
        .send({ inspectorId: inspector1.id });
      expect(asgRes.status).toBe(200);
    }

    const samplePng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    prepareLhppDraft = async (objectId, activityId, targetOrderId = orderId) => {
      const startRes = await request(app)
        .post('/api/v1/inspections/start')
        .set('Authorization', `Bearer ${inspector1Token}`)
        .send({ orderId: targetOrderId, objectId, activityId });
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
        }).expect(200);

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
        await query('DELETE FROM lhpp_documents WHERE inspection_id IN (SELECT id FROM inspections WHERE order_id IN (SELECT id FROM orders WHERE client_id = $1))', [clientId]);
        await query('DELETE FROM bap_documents WHERE order_id IN (SELECT id FROM orders WHERE client_id = $1)', [clientId]);
        await query('DELETE FROM inspections WHERE order_id IN (SELECT id FROM orders WHERE client_id = $1)', [clientId]);
        await query('DELETE FROM inspection_activities WHERE order_id IN (SELECT id FROM orders WHERE client_id = $1)', [clientId]);
        await query('DELETE FROM orders WHERE client_id = $1', [clientId]);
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

  it('keeps offline preparation read-only across two activities and accepts a categorized photo for the selected draft', async () => {
    const auth = 'Bearer ' + inspector1Token;
    const getUnits = async () => {
      const response = await request(app).get('/api/v1/dashboard/summary').set('Authorization', auth).expect(200);
      return response.body.assignedUnits.filter(unit => unit.object_id === unit1Id);
    };
    const units = await getUnits();
    expect(units.map(unit => unit.activity_id)).toEqual(expect.arrayContaining([act1Id, act3Id]));
    expect(units.find(unit => unit.activity_id === act3Id).inspection_id).toBeNull();
    const first = units.find(unit => unit.activity_id === act1Id);
    await request(app).get('/api/v1/inspections/' + first.inspection_id).set('Authorization', auth).expect(200);
    expect((await getUnits()).find(unit => unit.activity_id === act3Id).inspection_id).toBeNull();
    const draft = await request(app).post('/api/v1/inspections/start').set('Authorization', auth)
      .send({ activityId: act3Id }).expect(201);
    const draftId = draft.body.inspection.id;
    const category = await request(app).post('/api/v1/inspections/' + draftId + '/doc-categories').set('Authorization', auth)
      .send({ title: 'Foto Kategori QA' }).expect(201);
    await request(app).put('/api/v1/inspections/' + draftId + '/draft').set('Authorization', auth)
      .send({ results: [], conclusionNotes: 'Draf QA offline' }).expect(200);
    const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    await request(app).post('/api/v1/inspections/' + draftId + '/photos').set('Authorization', auth)
      .field('caption', 'Foto QA offline').field('docCategoryId', category.body.category.id)
      .attach('photo', photo, 'offline.png').expect(201);
    const detail = await request(app).get('/api/v1/inspections/' + draftId).set('Authorization', auth).expect(200);
    expect(detail.body.inspection.conclusion_notes).toBe('Draf QA offline');
    expect(detail.body.photos).toEqual(expect.arrayContaining([expect.objectContaining({ docCategoryId:category.body.category.id, caption:'Foto QA offline' })]));
    expect((await getUnits()).find(unit => unit.activity_id === act3Id).inspection_id).toBe(draftId);
    const docx = await request(app).get('/api/v1/inspections/' + draftId + '/lhpp/docx').set('Authorization', auth).expect(200);
    expect(docx.headers['content-disposition']).toMatch(/filename="LHPP_.+_Forklift-Unit-1-.+_Draf-.+\.docx"/);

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

  it('menolak registrasi Suket dari LHPP yang belum disahkan', async () => {
    const res = await request(app).post('/api/v1/suket')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ objectId: unit2Id, lhppId: lhpp2Id, status: 'DIAJUKAN' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LHPP_NOT_APPROVED');
  });

  it('executes Stage 1 -> Revision Loop -> Stage 2 -> Stage 3 -> Stage 4 & 5 with multi-unit isolation', async () => {
    await request(app).post(`/api/v1/lhpp/${lhpp1Id}/document`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .attach('file', Buffer.from('PK\x03\x04invalid'), 'invalid.docx').expect(400);
    const { body: SAMPLE_DOCX_BUFFER } = await request(app)
      .get(`/api/v1/lhpp/${lhpp1Id}/docx`)
      .set('Authorization', `Bearer ${inspector1Token}`).buffer(true).parse((res, cb) => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      }).expect(200);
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

    // Older releases stored explicit submissions as SIAP_PREVIEW.
    await query('UPDATE lhpp_documents SET status = $1 WHERE id = $2', ['SIAP_PREVIEW', lhpp1Id]);
    await query(
      `INSERT INTO lhpp_revisions (lhpp_id, version, action, snapshot, actor_id)
       SELECT id, version, 'SUBMIT_FINALIZATION', '{}'::jsonb, $2 FROM lhpp_documents WHERE id = $1`,
      [lhpp1Id, inspector1.id]
    );
    await query('UPDATE lhpp_documents SET submitted_to_admin_at = NULL WHERE id = $1', [lhpp1Id]);
    const legacyQueue = await request(app)
      .get('/api/v1/lhpp')
      .query({ status: 'MENUNGGU_REVIEW_ADMIN', orderId })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(legacyQueue.body.items.map(({ id, status }) => ({ id, status })))
      .toEqual([{ id: lhpp1Id, status: 'MENUNGGU_REVIEW_ADMIN' }]);
    const workQueue = await request(app)
      .get('/api/v1/dashboard/work-queue')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(workQueue.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'LHPP_REVIEW', link: `/app/lhpp?lhppId=${lhpp1Id}` })
    ]));
    await request(app)
      .get(`/api/v1/lhpp/${lhpp1Id}/uploaded-document`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await query('UPDATE lhpp_documents SET submitted_to_admin_at = $2 WHERE id = $1', [lhpp1Id, firstSubmittedAt]);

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
    const firstPage = await request(app).get('/api/v1/lhpp/monitoring')
      .query({limit:1, q:'PO-WF'}).set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(firstPage.body.items).toHaveLength(1);
    expect(firstPage.body.facets.categories.some(c => c.id === u1Row.category_id)).toBe(true);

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

    const ownerDetail = await request(app).get(`/api/v1/lhpp/${lhpp1Id}`)
      .set('Authorization', `Bearer ${inspector1Token}`).expect(200);
    const fieldPhoto = ownerDetail.body.lhpp.photos.find(photo => photo.ownerType === 'INSPECTION_FINDING');
    expect(fieldPhoto).toBeDefined();
    const reviewerDetail = await request(app).get(`/api/v1/lhpp/${lhpp1Id}`)
      .set('Authorization', `Bearer ${specialistAk3Token}`).expect(200);
    expect(reviewerDetail.body.lhpp.photos.map(photo => photo.id)).not.toContain(fieldPhoto.id);
    await request(app).get(`/api/v1/dashboard/files/${fieldPhoto.id}`)
      .set('Authorization', `Bearer ${specialistAk3Token}`).expect(403);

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

    const { rows: baps } = await query('SELECT id FROM bap_documents WHERE order_id=$1 AND object_id=$2', [orderId, unit1Id]);
    expect(baps).toHaveLength(1);
    const bap = await request(app).get(`/api/v1/bap/${baps[0].id}/pdf`)
      .set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(bap.headers['content-disposition']).toMatch(/filename="BAP_.+_Forklift-Unit-1-.+\.pdf"/);
    const text = await extractPdfAsciiText(bap.body);
    expect.soft(text).toContain('BERITA ACARA RIKSA UJI');
    expect.soft(text).toContain('WF-U1-');
    expect.soft(text).not.toContain('WF-U2-');

    const reopen = await request(app).post(`/api/v1/bap/${baps[0].id}/reopen`)
      .set('Authorization', `Bearer ${adminToken}`).send({ reason: 'Koreksi setelah pengesahan' });
    expect(reopen.status).toBe(409);
    expect(reopen.body.error.code).toBe('LHPP_ALREADY_PUBLISHED');
    const future = await request(app).patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ destination: 'KLIEN', status: 'DIKIRIM', sentAt: '2099-01-01' });
    expect(future.status).toBe(400);
    expect(future.body.error.code).toBe('FUTURE_SENT_DATE');
    const code = ak3Ok.body.lhpp.verification_code;
    const verify = await request(app).get(`/api/v1/verify/${code}`);
    expect.soft(verify.status).toBe(200);
    expect.soft(verify.body.documentNo).toBe(ak3Ok.body.lhpp.lhpp_no);
    expect.soft(verify.body.documentHash).toBe(crypto.createHash('sha256').update(SAMPLE_DOCX_BUFFER).digest('hex'));
    const original = '/api/v1/lhpp/' + lhpp1Id + '/uploaded-document';
    const download = () => request(app).get(original).set('Authorization','Bearer ' + adminToken);
    await download().expect(200);
    await query('UPDATE lhpp_documents SET document_hash=$1 WHERE id=$2',['0'.repeat(64),lhpp1Id]);
    try {
      const mismatch = await download().expect(409);
      expect(mismatch.body.error.code).toBe('LHPP_HASH_MISMATCH');
      await request(app).get('/api/v1/dashboard/files/' + ak3Ok.body.lhpp.source_file_id)
        .set('Authorization','Bearer ' + adminToken).expect(409);
    } finally {
      await query('UPDATE lhpp_documents SET document_hash=$1 WHERE id=$2',[verify.body.documentHash,lhpp1Id]);
    }
    const locked = await request(app)
      .patch(`/api/v1/lhpp/${lhpp1Id}/photos/${crypto.randomUUID()}`)
      .set('Authorization', `Bearer ${adminToken}`).send({caption: 'Ubah setelah sah'});
    expect.soft(locked.status).toBe(409);

    // Verify revision history count preserved all submissions/returns
    const detailAfterAk3 = await request(app)
      .get(`/api/v1/lhpp/${lhpp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detailAfterAk3.body.lhpp.revisions.length).toBeGreaterThanOrEqual(6);

    // Stage 4: Separate Client vs Dinas distribution + date-change reason enforcement
    const beforeFailure = await query(
      'SELECT status, client_sent_at FROM lhpp_documents WHERE id=$1', [lhpp1Id]);
    const effects = [];
    await expect(withTransaction(async db => {
      afterCommit(db, () => effects.push('unexpected'));
      await db.query("UPDATE lhpp_documents SET client_sent_at=current_date WHERE id=$1", [lhpp1Id]);
      await db.query('SELECT 1/0');
    })).rejects.toMatchObject({code:'22012'});
    await withTransaction(async db => afterCommit(db, () => effects.push('ok')));
    await new Promise(resolve => setImmediate(resolve));
    expect(effects).toEqual(['ok']);
    expect((await query('SELECT status, client_sent_at FROM lhpp_documents WHERE id=$1', [lhpp1Id])).rows)
      .toEqual(beforeFailure.rows);
    await request(app).patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({destination:'KLIEN', status:'DITERIMA', sentAt:'2026-12-05'}).expect(400);
    await request(app).patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({destination:'KLIEN', status:'DITERIMA', sentAt:'2026-12-05', referenceNo:'SIM'}).expect(409);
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

    const { rows: queue } = await query(
      `SELECT id,target_destination,status,dispatch_date::text AS day FROM document_distributions
       WHERE document_type='LHPP' AND document_id=$1 ORDER BY target_destination`, [lhpp1Id]);
    expect(queue).toHaveLength(2);
    expect(queue[0]).toMatchObject({target_destination:'DISNAKER', status:'SIAP_DIKIRIM', day:null});
    expect(queue[1]).toMatchObject({target_destination:'KLIEN', status:'DIKIRIM', day:'2026-12-05'});

    const repeat = () => request(app).patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({destination:'KLIEN', status:'DIKIRIM', sentAt:'2026-12-05T00:00:00+07:00', referenceNo:'RESI-CLI-01'});
    const retried = await Promise.all([repeat(), repeat()]);
    expect.soft(retried.map(r => r.status)).toEqual([200, 200]);
    const history = await query('SELECT new_sent_at::text AS day FROM lhpp_distribution_history WHERE lhpp_id=$1', [lhpp1Id]);
    expect.soft(history.rows).toEqual([{day:'2026-12-05'}]);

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
    const dispatch = body => request(app).patch('/api/v1/distributions/' + queue[0].id + '/status')
      .set('Authorization', 'Bearer ' + adminToken).send(body);
    const shipment = {status:'DIKIRIM', trackingReference:'DISNAKER-01'};
    await dispatch(shipment).expect(400);
    await dispatch({...shipment,dispatchDate:'2026-12-08'}).expect(200);
    const synced = await request(app).get('/api/v1/lhpp/' + lhpp1Id)
      .set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(synced.body.lhpp).toMatchObject({dinas_distribution_status:'DIKIRIM', client_distribution_status:'DITERIMA'});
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
    const receipts = distDinas.body.lhpp.distributionHistory.filter(h => h.new_status === 'DITERIMA');
    expect(receipts).toHaveLength(2);
    expect(receipts.every(h => h.recipient_name && h.created_at && h.actor_id)).toBe(true);
    expect(receipts.some(h => h.reason === 'Koreksi tanggal aktual terima ekspedisi')).toBe(true);
    expect(distDinas.body.lhpp.dinasDistributionDuration).toEqual(
      computeDinasDistributionDuration({status:'DITERIMA',sentAt:'2026-12-08'}));
    await request(app).patch(`/api/v1/lhpp/${lhpp1Id}/distribution`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({destination:'DINAS', status:'DIKIRIM', sentAt:'2026-12-08'}).expect(409);
    const metrics = await request(app).get('/api/v1/dashboard/summary')
      .set('Authorization','Bearer '+adminToken).expect(200);
    expect(metrics.body.metrics.suketUnregistered).toBeGreaterThan(0);
    await request(app).get('/api/v1/distributions').set('Authorization','Bearer '+inspector1Token).expect(403);
    expect(distDinas.body.lhpp.status).toBe('SELESAI_DISTRIBUSI');
    expect(toJakartaDateKey(distDinas.body.lhpp.client_sent_at)).toBe('2026-12-06');

    expect((await request(app).get(`/api/v1/verify/${code}`)).status).toBe(200);

    const delivery = () => request(app).post(`/api/v1/lhpp/${lhpp1Id}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({deliveredAt:'2026-12-06T02:00:00Z',channel:'KURIR',recipientName:'PIC Simulasi'});
    const both = await Promise.all([delivery(),delivery()]);
    expect(both.map(r => r.status)).toEqual([201,201]);
    expect(both[0].body.delivery.id).toBe(both[1].body.delivery.id);
    const logged = await query('SELECT count(*)::int AS n FROM delivery_logs WHERE lhpp_id=$1',[lhpp1Id]);
    expect(logged.rows[0].n).toBe(1);
    const monitor = params => request(app).get('/api/v1/lhpp/monitoring')
      .set('Authorization', `Bearer ${adminToken}`).query(params);
    await monitor({dateFrom:'2026-02-30'}).expect(400);
    await monitor({dateFrom:'2026-12-15',dateTo:'2026-12-01'}).expect(400);
    const exact = await monitor({dateFrom:u1Row.inspectorDuration.startedAt,dateTo:u1Row.inspectorDuration.startedAt});
    expect(exact.body.items.some(r=>r.id===lhpp1Id)).toBe(true);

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
    const flag = (token, value) => request(app).patch('/api/v1/suket/' + suketId + '/review')
      .set('Authorization', 'Bearer ' + token).send({perlu_dicek:value});
    await flag(managerToken,true).expect(403);
    await flag(adminToken,'false').expect(400);
    await Promise.all([flag(adminToken,true).expect(200),flag(adminToken,true).expect(200)]);
    const flagged = await request(app).get('/api/v1/suket/monitoring?perlu_dicek=true&q=REG-SK-2026-99')
      .set('Authorization','Bearer ' + adminToken).expect(200);
    expect(flagged.body.items[0]).toMatchObject({id:suketId,perlu_dicek:true,status:createRes.body.suket.status});
    const marks = await query("SELECT * FROM suket_status_history WHERE suket_id=$1 AND note='Perlu dicek'",[suketId]);
    expect(marks.rows).toHaveLength(1);
    await flag(adminToken,false).expect(200);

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
    expect(row.processDuration).toMatchObject({
      days: 8,
      status: 'NORMAL',
      color: 'green',
      stopped: true
    });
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

    // Verify 422 ACTIVE_MANAGER_REQUIRED when no active Manager exists (restore only previously active IDs)
    const { rows: prevActiveMgrs } = await query(
      `SELECT id FROM users WHERE role IN ('MANAGER', 'PIMPINAN') AND is_active = true AND archived_at IS NULL`
    );
    const prevActiveMgrIds = prevActiveMgrs.map((r) => r.id);
    if (prevActiveMgrIds.length > 0) {
      await query(`UPDATE users SET is_active = false WHERE id = ANY($1::uuid[])`, [prevActiveMgrIds]);
    }
    try {
      const noMgrRes = await request(app)
        .get(`/api/v1/orders/${orderId}/assignment-letter.pdf`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(noMgrRes.status).toBe(422);
      expect(noMgrRes.body.error?.code).toBe('ACTIVE_MANAGER_REQUIRED');
    } finally {
      if (prevActiveMgrIds.length > 0) {
        await query(`UPDATE users SET is_active = true WHERE id = ANY($1::uuid[])`, [prevActiveMgrIds]);
      }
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

  it('requires every active LHPP and both final unit BAPs independently of dispatch', async () => {
    const auth = 'Bearer ' + adminToken;
    const order = async () => (await query('SELECT status FROM orders WHERE id=$1',[orderId])).rows[0].status;
    const finalize = async objectId => {
      const {rows:[bap]} = await query('SELECT id,status FROM bap_documents WHERE order_id=$1 AND object_id=$2',[orderId,objectId]);
      if (bap.status === 'FINAL') return;
      await request(app).put('/api/v1/bap/' + bap.id + '/draft').set('Authorization',auth)
        .send({scopeItems:['Pemeriksaan Visual'],isCompliant:true}).expect(200);
      for (const signerRole of ['AHLI_K3','PERWAKILAN_KLIEN']) {
        const signerAuth = signerRole === 'PERWAKILAN_KLIEN' ? 'Bearer ' + inspector1Token : auth;
        const signed = await request(app).post('/api/v1/bap/' + bap.id + '/signatures').set('Authorization',signerAuth)
          .send({signerRole, signerName:'Petugas Uji', signerTitle:'Petugas Uji',
            dataUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='});
        expect([200,201]).toContain(signed.status);
      }
      const response = await request(app).post('/api/v1/bap/' + bap.id + '/finalize')
        .set('Authorization',auth).send({notes:'Uji kelengkapan unit'});
      expect(response.status, JSON.stringify(response.body.error)).toBe(200);
    };
    const progress = async () => {
      const dashboard = await request(app).get('/api/v1/dashboard/summary')
        .set('Authorization',auth).expect(200);
      return dashboard.body.recentOrders.find(o => o.id === orderId).unitProgress;
    };
    await finalize(unit1Id);
    await approveLhpp(lhpp2Id,adminToken);
    await finalize(unit2Id);
    expect(await order()).not.toBe('SELESAI');
    expect(await progress()).toMatchObject({totalUnits:2,completed:1});
    await request(app).patch('/api/v1/orders/' + orderId + '/units/' + unit1Id)
      .set('Authorization',auth).send({unitStatus:'SELESAI'}).expect(409);
    const third = await prepareLhppDraft(unit1Id,act3Id);
    expect(third.lhppId).not.toBe(lhpp1Id);
    await approveLhpp(third.lhppId,adminToken);
    expect(await order()).toBe('SELESAI');
    expect(await progress()).toMatchObject({totalUnits:2,completed:2});
    const bast = await request(app).get('/api/v1/distributions/orders/' + orderId + '/bast/pdf')
      .set('Authorization',auth).expect(200);
    const content = (await extractPdfAsciiText(bast.body)).replace(/\s/g,'');
    const reports = await query('SELECT lhpp_no FROM lhpp_documents WHERE id=ANY($1::uuid[])',
      [[lhpp1Id,lhpp2Id,third.lhppId]]);
    expect(reports.rows).toHaveLength(3);
    for (const row of reports.rows) expect(content).toContain(row.lhpp_no);
    expect(content.match(/WF-U1-/g)).toHaveLength(1);
    const result = await query('SELECT status FROM inspection_activities WHERE order_id=$1',[orderId]);
    expect(result.rows.map(a=>a.status)).toEqual(['SELESAI','SELESAI','SELESAI']);
    expect((await query('SELECT status FROM lhpp_documents WHERE id=$1',[third.lhppId])).rows[0].status)
      .toBe('MENUNGGU_DISTRIBUSI_ADMIN');
  });

  it('keeps managers read-only for LHPP even with active SKP', async () => {
    const { rows: sysAdmins } = await query("SELECT * FROM users WHERE role = 'ADMIN_SISTEM' AND is_active = true LIMIT 1");
    const sysAdminToken = sysAdmins[0] ? makeToken(sysAdmins[0]) : makeToken({ id: adminKantor.id, role: 'ADMIN_SISTEM', full_name: 'SysAdmin' });

    const pwHash = await bcrypt.hash('TestPass123!', 4);
    const sfx = crypto.randomBytes(3).toString('hex');
    const createMgr = async (name, prefix) => {
      const id = crypto.randomUUID();
      await query(
        `INSERT INTO users (id, full_name, email, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, 'PIMPINAN', true)`,
        [id, name, `${prefix}.${sfx}@test.local`, pwHash]
      );
      createdUserIds.push(id);
      const { rows } = await query('SELECT * FROM users WHERE id = $1', [id]);
      return rows[0];
    };

    const mgrNoSkp = await createMgr(`Manager Tanpa SKP ${sfx}`, 'mgrnoskp');
    const mgrWithSkp = await createMgr(`Manager Ber-SKP ${sfx}`, 'mgrskp');
    const mgrNoSkpToken = makeToken(mgrNoSkp);
    const mgrWithSkpToken = makeToken(mgrWithSkp);

    // Admin Sistem registers active PAA SKP (category 1) for mgrWithSkp via API
    const addCompRes = await request(app)
      .post(`/api/v1/inspectors/${mgrWithSkp.id}/competencies`)
      .set('Authorization', `Bearer ${sysAdminToken}`)
      .send({
        categoryId: 1,
        certificateNo: `SKP-MGR-PAA-${sfx}`,
        validFrom: '2024-01-01',
        validUntil: '2029-12-31'
      });
    expect(addCompRes.status).toBe(201);

    // /auth/me exposes Manager's SKP competencies
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${mgrWithSkpToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.inspector?.competencies?.some((c) => c.certificateNo === `SKP-MGR-PAA-${sfx}`)).toBe(true);

    // Create a fresh PO & activity on unit2 (category 1 PAA) since orderId is already SELESAI
    const mgrOrdRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        clientId,
        poNumber: `PO-MGR-${sfx}`,
        poDate: '2026-12-05',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        bookingDocumentType: 'PO',
        inspectionTypeCode: 'BERKALA',
        objectIds: [unit2Id]
      });
    expect(mgrOrdRes.status).toBe(201);
    const mgrOrderId = mgrOrdRes.body.order.id;

    const actStart = new Date(Date.now() + 86400000 * 185).toISOString();
    const actEnd = new Date(Date.now() + 86400000 * 185 + 7200000).toISOString();
    const actRes = await request(app)
      .post(`/api/v1/orders/${mgrOrderId}/activities`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({
        objectId: unit2Id,
        inspectionTypeCode: 'BERKALA',
        plannedStartAt: actStart,
        plannedEndAt: actEnd
      });
    expect([200, 201]).toContain(actRes.status);
    const mgrActId = actRes.body.activity.id;

    await request(app)
      .post(`/api/v1/orders/${mgrOrderId}/activities/${mgrActId}/assign`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ inspectorId: inspector1.id })
      .expect(200);

    const mgrDraft = await prepareLhppDraft(unit2Id, mgrActId, mgrOrderId);
    const previewRes = await request(app)
      .get(`/api/v1/lhpp/${mgrDraft.lhppId}/pdf`)
      .set('Authorization', `Bearer ${inspector1Token}`);
    expect(previewRes.status).toBe(200);

    await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/document`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .attach('file', previewRes.body, 'LHPP-MgrTest.pdf')
      .expect(201);

    await query("UPDATE inspections SET inspected_at = NULL, general_data = general_data - 'inspection_date' WHERE id = $1", [mgrDraft.inspId]);
    await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/submit-to-admin`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .send({})
      .expect(400);
    await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/submit-finalization`)
      .set('Authorization', `Bearer ${inspector1Token}`)
      .send({ note: 'Siap direview Admin', inspectionDate: '2025-12-18' })
      .expect(200);
    const { rows: [datedInspection] } = await query(
      'SELECT inspected_at, general_data FROM inspections WHERE id = $1', [mgrDraft.inspId]
    );
    expect(datedInspection.general_data.inspection_date).toBe('2025-12-18');
    expect(new Date(datedInspection.inspected_at).toISOString()).toBe('2025-12-17T17:00:00.000Z');

    // Manager STILL cannot perform Admin Kantor review
    await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/admin-review`)
      .set('Authorization', `Bearer ${mgrWithSkpToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: mgrWithSkp.id })
      .expect(403);

    // eligible-ak3 lists mgrWithSkp (active matching SKP), NOT mgrNoSkp
    const eligMgr = await request(app)
      .get(`/api/v1/lhpp/eligible-ak3?lhppId=${mgrDraft.lhppId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const eligIds = eligMgr.body.items.map((x) => x.id);
    expect(eligIds).toContain(mgrWithSkp.id);
    expect(eligIds).not.toContain(mgrNoSkp.id);

    // Admin cannot assign mgrNoSkp
    const badAssign = await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: mgrNoSkp.id });
    expect(badAssign.status).toBe(400);
    expect(badAssign.body.error?.code).toBe('AK3_COMPETENCY_INVALID');

    // Admin CAN assign mgrWithSkp (active matching PAA competency)
    const goodAssign = await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/admin-review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', specialistAk3Id: mgrWithSkp.id });
    expect(goodAssign.status).toBe(200);
    expect(goodAssign.body.lhpp.status).toBe('MENUNGGU_PENGESAHAN_AK3');
    expect(goodAssign.body.lhpp.specialist_ak3_id).toBe(mgrWithSkp.id);

    // Unassigned mgrNoSkp is STILL blocked from approve/return
    for (const action of ['ak3-return', 'ak3-approve']) {
      await request(app)
        .post(`/api/v1/lhpp/${mgrDraft.lhppId}/${action}`)
        .set('Authorization', `Bearer ${mgrNoSkpToken}`)
        .send({ note: 'Uji batas kewenangan tanpa SKP' })
        .expect(403);
    }

    // Assigned competent mgrWithSkp CAN approve LHPP and snapshot is persisted
    const mgrApprove = await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrWithSkpToken}`)
      .send({ note: 'Disahkan oleh Manager pemegang SKP PAA aktif' });
    expect(mgrApprove.status).toBe(200);
    expect(mgrApprove.body.lhpp.status).toBe('MENUNGGU_DISTRIBUSI_ADMIN');
    expect(mgrApprove.body.lhpp.ak3_approver_role).toBe('PIMPINAN');
    expect(mgrApprove.body.lhpp.ak3_certificate_no).toBe(`SKP-MGR-PAA-${sfx}`);
    expect(mgrApprove.body.lhpp.ak3_competency_category_code).toBe('PAA');
    expect(mgrApprove.body.lhpp.ak3_approved_version).toBe(1);

    // Double approval is rejected
    await request(app)
      .post(`/api/v1/lhpp/${mgrDraft.lhppId}/ak3-approve`)
      .set('Authorization', `Bearer ${mgrWithSkpToken}`)
      .send({ note: 'Coba sahkan ulang' })
      .expect(409);
  });
});
