import request from 'supertest';
import jwt from 'jsonwebtoken';
import JSZip from 'jszip';
import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';
import { ensureBapsForOrderUnits } from '../modules/bap/routes.js';

const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
  'hex'
);
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG.toString('base64')}`;

async function makeMinimalDocxBuffer() {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'
  );
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>LHPP QA</w:t></w:r></w:p></w:body></w:document>'
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('Inspector Remediation Comprehensive Integration Suite', () => {
  const auth = (token) => ({ Authorization: `Bearer ${token}` });
  const sign = (user) =>
    jwt.sign({ sub: user.id, role: user.role, fullName: user.full_name, tokenVersion: 1 }, env.jwtSecret, {
      expiresIn: '1h'
    });

  let marketingToken;
  let adminToken;
  let inspAToken;
  let inspBToken;
  let inspA;
  let inspB;
  let categoryId;
  let clientId;
  let orderId;
  let unit1Id;
  let unit2Id;
  let act1Id;
  let act2Id;
  let insp1Id;
  let insp2Id;
  let bap1Id;
  let lhpp1Id;
  let photo1Id;
  let catBId;
  let originalClientName;

  beforeAll(async () => {
    const suffix = Date.now();
    const createUser = async (prefix, role, fullName) => {
      const { rows } = await query(
        `INSERT INTO users (email, password_hash, full_name, role, is_active, signer_title)
         VALUES ($1, '$2b$10$abcdefghijklmnopqrstuu', $2, $3, true, 'Ahli K3 Spesialis')
         ON CONFLICT (email) DO UPDATE SET is_active = true, role = $3
         RETURNING id, full_name, role`,
        [`${prefix}.${suffix}@upayariksadaya.com`, fullName, role]
      );
      return rows[0];
    };

    const mkt = await createUser('insp.rem.mkt', 'MARKETING', 'MKT Inspector QA');
    const adm = await createUser('insp.rem.adm', 'ADMIN_KANTOR', 'ADM Inspector QA');
    inspA = await createUser('insp.rem.a', 'INSPECTOR', 'Inspector Alpha QA');
    inspB = await createUser('insp.rem.b', 'AHLI_K3', 'Inspector Beta QA');

    for (const u of [inspA, inspB]) {
      await query(
        `INSERT INTO inspectors (user_id, employee_no) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`,
        [u.id, `EMP-${u.id.slice(0, 8)}`]
      );
    }

    marketingToken = sign(mkt);
    adminToken = sign(adm);
    inspAToken = sign(inspA);
    inspBToken = sign(inspB);

    const { rows: cats } = await query('SELECT id FROM object_categories ORDER BY id ASC LIMIT 1');
    categoryId = cats[0].id;

    // Save digital signature for Inspector A
    const sigRes = await request(app)
      .post('/api/v1/auth/signature')
      .set(auth(inspAToken))
      .send({ dataUrl: TINY_PNG_DATA_URL, signerTitle: 'Ahli K3 PAA' });
    expect(sigRes.status).toBe(200);

    // Marketing creates Booking with 2 units & NO inspector assigned yet
    originalClientName = `PT Inspector Rem QA ${suffix}`;
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber: `PO-INSP-REM-${suffix}`,
        poDate: '2026-12-20',
        serviceType: 'PEMERIKSAAN_BERKALA',
        inspectionTypeCode: 'BERKALA',
        newClient: {
          name: originalClientName,
          industry: 'Manufaktur',
          address: 'Jl. Industri QA 99',
          phone: '081234567890'
        },
        units: [
          { categoryId, name: 'Crane Alpha QA', serialNumber: `SN-INSP-A-${suffix}`, brand: 'Demag', model: 'DH-5', manufactureYear: 2022, capacity: '5 Ton' },
          { categoryId, name: 'Crane Beta QA', serialNumber: `SN-INSP-B-${suffix}`, brand: 'Kone', model: 'CX-10', manufactureYear: 2023, capacity: '10 Ton' }
        ]
      });
    expect(orderRes.status).toBe(201);
    orderId = orderRes.body.order.id;
    clientId = orderRes.body.order.client_id;

    const { rows: objRows } = await query(
      `SELECT object_id FROM order_objects WHERE order_id = $1 ORDER BY object_id ASC`,
      [orderId]
    );
    unit1Id = objRows[0].object_id;
    unit2Id = objRows[1].object_id;
  });

  it('1. Blocks INSPECTOR from mutating Booking units via PATCH /orders/:id/units/:objectId', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/${orderId}/units/${unit1Id}`)
      .set(auth(inspAToken))
      .send({ name: 'Hijacked Name', inspectorId: inspA.id });
    expect(res.status).toBe(403);
  });

  it('2. ensureBapsForOrderUnits never creates BAP or stamps random inspector on unassigned units', async () => {
    await ensureBapsForOrderUnits({ query }, { orderId });
    const { rows: beforeBaps } = await query('SELECT id FROM bap_documents WHERE order_id = $1', [orderId]);
    expect(beforeBaps).toHaveLength(0);

    // Calling GET /bap as Inspector A must also not claim unassigned units
    const listRes = await request(app).get('/api/v1/bap').set(auth(inspAToken));
    expect(listRes.status).toBe(200);
    const { rows: afterGetBaps } = await query('SELECT id FROM bap_documents WHERE order_id = $1', [orderId]);
    expect(afterGetBaps).toHaveLength(0);
  });

  it('3. Assigning Inspector A to Unit 1 & Inspector B to Unit 2 auto-creates synced 1:1 BAPs & enforces multi-unit isolation', async () => {
    const a1 = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send({
        objectId: unit1Id,
        inspectionTypeCode: 'BERKALA',
        plannedDate: '2026-12-28',
        plannedStartTime: '09:00',
        inspectorId: inspA.id
      });
    expect(a1.status).toBe(201);
    act1Id = a1.body.activity.id;

    const a2 = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set(auth(marketingToken))
      .send({
        objectId: unit2Id,
        inspectionTypeCode: 'BERKALA',
        plannedDate: '2026-12-28',
        plannedStartTime: '11:00',
        inspectorId: inspB.id
      });
    expect(a2.status).toBe(201);
    act2Id = a2.body.activity.id;

    // Both units should now have 1:1 auto-created BAP bound to their assigned inspector
    const { rows: bapRows } = await query(
      `SELECT b.id, b.object_id, b.inspector_signer_name, i.inspector_id, b.inspector_signature_file_id
       FROM bap_documents b
       JOIN inspections i ON i.id = b.inspection_id
       WHERE b.order_id = $1`,
      [orderId]
    );
    expect(bapRows).toHaveLength(2);
    const bap1 = bapRows.find((b) => b.object_id === unit1Id);
    const bap2 = bapRows.find((b) => b.object_id === unit2Id);
    expect(bap1.inspector_id).toBe(inspA.id);
    expect(bap1.inspector_signature_file_id).toBeTruthy();
    expect(bap2.inspector_id).toBe(inspB.id);
    bap1Id = bap1.id;

    // Inspector A cannot start Unit 2 (assigned to Inspector B)
    const hijackStart = await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspAToken))
      .send({ orderId, objectId: unit2Id });
    expect(hijackStart.status).toBe(403);

    // Inspector A cannot prepare BAP for Unit 2
    const hijackBap = await request(app)
      .post('/api/v1/bap/prepare')
      .set(auth(inspAToken))
      .send({ orderId, objectId: unit2Id });
    expect(hijackBap.status).toBe(403);

    // Start Unit 1 as Inspector A and Unit 2 as Inspector B
    const s1 = await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspAToken))
      .send({ activityId: act1Id });
    expect(s1.status).toBe(201);
    insp1Id = s1.body.inspection.id;

    const s2 = await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspBToken))
      .send({ activityId: act2Id });
    expect(s2.status).toBe(201);
    insp2Id = s2.body.inspection.id;

    // Inspector A gets 403 downloading Inspector B's BAP PDF/DOCX
    const pdfLeak = await request(app).get(`/api/v1/inspections/${insp2Id}/bap/pdf`).set(auth(inspAToken));
    expect(pdfLeak.status).toBe(403);
    const docxLeak = await request(app).get(`/api/v1/inspections/${insp2Id}/bap/docx`).set(auth(inspAToken));
    expect(docxLeak.status).toBe(403);

    // GET /inspectors as Inspector A returns ONLY self
    const selfRes = await request(app).get('/api/v1/inspectors').set(auth(inspAToken));
    expect(selfRes.status).toBe(200);
    expect(selfRes.body.items).toHaveLength(1);
    expect(selfRes.body.items[0].id).toBe(inspA.id);

    // GET /clients/:id as Inspector A hides auditLogs
    const clientRes = await request(app).get(`/api/v1/clients/${clientId}`).set(auth(inspAToken));
    expect(clientRes.status).toBe(200);
    expect(clientRes.body.auditLogs).toEqual([]);
  });

  it('4. Protects PIC client signature against INSPECTOR role alias & rejects useSavedSignature for PIC', async () => {
    // Reject useSavedSignature for PIC client
    const badMode = await request(app)
      .post(`/api/v1/bap/${bap1Id}/signatures`)
      .set(auth(inspAToken))
      .send({ signerRole: 'PIC_KLIEN', signerName: 'PIC Fake', useSavedSignature: true });
    expect(badMode.status).toBe(400);

    // Record real PIC signature first
    const picRes = await request(app)
      .post(`/api/v1/inspections/${insp1Id}/signatures`)
      .set(auth(inspAToken))
      .send({
        signerRole: 'PIC_KLIEN',
        signerName: 'Bapak PIC Asli',
        signerTitle: 'Manager Pabrik',
        dataUrl: TINY_PNG_DATA_URL
      });
    expect(picRes.status).toBe(201);

    // Now Inspector signs with alias signerRole: 'INSPECTOR'
    const inspSig = await request(app)
      .post(`/api/v1/inspections/${insp1Id}/signatures`)
      .set(auth(inspAToken))
      .send({
        signerRole: 'INSPECTOR',
        signerName: 'Inspector Alpha QA',
        signerTitle: 'Ahli K3 PAA',
        useSavedSignature: true
      });
    expect(inspSig.status).toBe(201);

    const { rows } = await query(
      'SELECT inspector_signer_name, client_signer_name FROM bap_documents WHERE id = $1',
      [bap1Id]
    );
    expect(rows[0].inspector_signer_name).toBe('Inspector Alpha QA');
    expect(rows[0].client_signer_name).toBe('Bapak PIC Asli');
  });

  it('5. Enforces image-only MIME, magic bytes, cross-inspection category isolation & Data Umum null-reset', async () => {
    // Create category on Inspector B's inspection
    const catB = await request(app)
      .post(`/api/v1/inspections/${insp2Id}/doc-categories`)
      .set(auth(inspBToken))
      .send({ title: 'Kategori Unit B' });
    expect(catB.status).toBe(201);
    catBId = catB.body.category.id;

    // Upload valid PNG photo on Inspector A's inspection
    const upOk = await request(app)
      .post(`/api/v1/inspections/${insp1Id}/photos`)
      .set(auth(inspAToken))
      .attach('photo', TINY_PNG, { filename: 'ok.png', contentType: 'image/png' });
    expect(upOk.status).toBe(201);
    photo1Id = upOk.body.photo.id;

    // Reject cross-inspection docCategoryId injection
    const crossCat = await request(app)
      .patch(`/api/v1/inspections/${insp1Id}/photos/${photo1Id}`)
      .set(auth(inspAToken))
      .send({ docCategoryId: catBId });
    expect(crossCat.status).toBe(404);

    // Reject spoofed magic bytes on replace
    const badMagic = await request(app)
      .put(`/api/v1/inspections/${insp1Id}/photos/${photo1Id}/replace`)
      .set(auth(inspAToken))
      .attach('photo', Buffer.from('not-an-image-script'), { filename: 'fake.png', contentType: 'image/png' });
    expect(badMagic.status).toBe(400);

    // Reject PDF on photo replace
    const badPdf = await request(app)
      .put(`/api/v1/inspections/${insp1Id}/photos/${photo1Id}/replace`)
      .set(auth(inspAToken))
      .attach('photo', Buffer.from('%PDF-1.4\n'), { filename: 'doc.pdf', contentType: 'application/pdf' });
    expect(badPdf.status).toBe(400);

    // Data Umum override -> does NOT mutate clients.name; null reset strips key from DB
    const ovr = await request(app)
      .put(`/api/v1/inspections/${insp1Id}/draft`)
      .set(auth(inspAToken))
      .send({
        results: [],
        generalData: { owner_name: 'PT Override LHPP', inspection_date: '2026-12-24' }
      });
    expect(ovr.status).toBe(200);

    const { rows: cRows } = await query('SELECT name FROM clients WHERE id = $1', [clientId]);
    expect(cRows[0].name).toBe(originalClientName);

    const clr = await request(app)
      .put(`/api/v1/inspections/${insp1Id}/draft`)
      .set(auth(inspAToken))
      .send({
        results: [],
        generalData: { owner_name: null }
      });
    expect(clr.status).toBe(200);
    const { rows: iRows } = await query('SELECT general_data FROM inspections WHERE id = $1', [insp1Id]);
    expect(iRows[0].general_data).not.toHaveProperty('owner_name');
  });

  it('6. Submits inspection & LHPP to Admin Kantor, locks post-submit photo edits, notifies Admin, and checks USER_SIGNATURE preview', async () => {
    const subInsp = await request(app)
      .post(`/api/v1/inspections/${insp1Id}/submit`)
      .set(auth(inspAToken))
      .send({});
    expect(subInsp.status).toBe(200);
    lhpp1Id = subInsp.body.lhpp?.id;
    expect(lhpp1Id).toBeTruthy();

    // Admin Kantor can view Inspector A's saved signature file used on BAP
    const { rows: sigRows } = await query(
      'SELECT inspector_signature_file_id FROM bap_documents WHERE id = $1',
      [bap1Id]
    );
    const adminSigPreview = await request(app)
      .get(`/api/v1/dashboard/files/${sigRows[0].inspector_signature_file_id}`)
      .set(auth(adminToken));
    expect(adminSigPreview.status).toBe(200);

    // Upload valid DOCX source & submit LHPP to Admin Kantor
    const docxBuf = await makeMinimalDocxBuffer();
    const upDoc = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/document`)
      .set(auth(inspAToken))
      .attach('file', docxBuf, {
        filename: 'lhpp-qa.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    expect(upDoc.status).toBe(201);

    const subLhpp = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/submit-to-admin`)
      .set(auth(inspAToken))
      .send({ inspectionDate: '2026-12-24' });
    expect(subLhpp.status).toBe(200);
    expect(subLhpp.body.lhpp.status).toBe('MENUNGGU_REVIEW_ADMIN');

    // Inspection stays locked TERKIRIM
    const { rows: inspAfter } = await query('SELECT status FROM inspections WHERE id = $1', [insp1Id]);
    expect(inspAfter[0].status).toBe('TERKIRIM');

    // Post-submit LHPP photo upload is BLOCKED with 409 LHPP_LOCKED
    const lockedPhoto = await request(app)
      .post(`/api/v1/lhpp/${lhpp1Id}/photos`)
      .set(auth(inspAToken))
      .attach('photo', TINY_PNG, { filename: 'late.png', contentType: 'image/png' });
    expect(lockedPhoto.status).toBe(409);

    // Admin Kantor received LHPP_SUBMITTED_TO_ADMIN notification
    const { rows: notifs } = await query(
      `SELECT id FROM notifications WHERE type = 'LHPP_SUBMITTED_TO_ADMIN' AND link = $1`,
      [`/app/lhpp?lhppId=${lhpp1Id}`]
    );
    expect(notifs.length).toBeGreaterThanOrEqual(1);
  });

  it('7. Prevents duplicate inspections when auto-BAP runs on activity creation before POST /inspections/start (BUG-INSP-25)', async () => {
    const suffix = Date.now();
    const ordRes = await request(app)
      .post('/api/v1/orders')
      .set(auth(marketingToken))
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber: `PO-NO-DUP-${suffix}`,
        poDate: '2026-12-25',
        serviceType: 'PEMERIKSAAN_BERKALA',
        inspectionTypeCode: 'BERKALA',
        newClient: {
          name: `PT No Dup Insp ${suffix}`,
          industry: 'Manufaktur',
          address: 'Jl. Single Row No. 1',
          phone: '081200001122'
        },
        units: [
          {
            categoryId,
            name: 'Hoist Single Insp QA',
            serialNumber: `SN-NODUP-${suffix}`,
            brand: 'Kito',
            model: 'ER2-05',
            manufactureYear: 2024,
            capacity: '5 Ton'
          }
        ]
      });
    expect(ordRes.status).toBe(201);
    const dupOrderId = ordRes.body.order.id;

    const detRes = await request(app).get(`/api/v1/orders/${dupOrderId}`).set(auth(marketingToken));
    const dupObjectId = detRes.body.objects[0].id;

    // Marketing creates activity with Inspector A assigned -> triggers ensureBapsForOrderUnits
    const actRes = await request(app)
      .post(`/api/v1/orders/${dupOrderId}/activities`)
      .set(auth(marketingToken))
      .send({
        objectId: dupObjectId,
        inspectionTypeCode: 'BERKALA',
        plannedDate: '2026-12-25',
        plannedStartTime: '09:00',
        inspectorId: inspA.id
      });
    expect(actRes.status).toBe(201);
    const dupActivityId = actRes.body.activity.id;

    // Inspector A starts inspection using activityId
    const startRes = await request(app)
      .post('/api/v1/inspections/start')
      .set(auth(inspAToken))
      .send({ orderId: dupOrderId, objectId: dupObjectId, activityId: dupActivityId });
    expect(startRes.status).toBe(201);
    const startedInspection = startRes.body.inspection;

    const { rows: inspRows } = await query(
      `SELECT id, activity_id, status FROM inspections WHERE order_id = $1 AND object_id = $2`,
      [dupOrderId, dupObjectId]
    );
    expect(inspRows.length).toBe(1);
    expect(inspRows[0].id).toBe(startedInspection.id);
    expect(inspRows[0].activity_id).toBe(dupActivityId);

    const { rows: bapRows } = await query(
      `SELECT id, inspection_id FROM bap_documents WHERE order_id = $1 AND object_id = $2`,
      [dupOrderId, dupObjectId]
    );
    expect(bapRows.length).toBe(1);
    expect(bapRows[0].inspection_id).toBe(startedInspection.id);
  });
});
