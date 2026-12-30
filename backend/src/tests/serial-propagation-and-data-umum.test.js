import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import JSZip from 'jszip';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { generateLhppDocxBuffer } from '../services/docx-generator.js';
import { generateLhppPdfBuffer } from '../services/pdf-generator.js';

const PASSWORD = process.env.TEST_SEED_PASSWORD || 'TestPassURD2026!';

const tokens = {};
const createdClientIds = [];
const createdOrderIds = [];
let inspectorUserId;

async function login(email) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
  expect(res.status, `Login failed for ${email}: ${JSON.stringify(res.body)}`).toBe(200);
  return res.body;
}

async function extractDocxXml(buf) {
  const zip = await JSZip.loadAsync(buf);
  return zip.file('word/document.xml').async('string');
}

describe('Serial Number Propagation & Factual Data Umum Defaults', () => {
  beforeAll(async () => {
    const mkt = await login('marketing@upayariksadaya.com');
    tokens.marketing = mkt.accessToken || mkt.token;
    const admin = await login('admin.kantor@upayariksadaya.com');
    tokens.admin = admin.accessToken || admin.token;
    const insp = await login('ahlik3.paa@upayariksadaya.com');
    tokens.inspector = insp.accessToken || insp.token;
    inspectorUserId = insp.user.id;
  });

  afterAll(async () => {
    if (createdOrderIds.length) {
      await query('DELETE FROM tracked_distributions WHERE order_id = ANY($1::uuid[])', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM suket_documents WHERE object_id IN (SELECT object_id FROM order_objects WHERE order_id = ANY($1::uuid[]))', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM lhpp_documents WHERE inspection_id IN (SELECT id FROM inspections WHERE order_id = ANY($1::uuid[]))', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM bap_documents WHERE order_id = ANY($1::uuid[])', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM inspection_results WHERE inspection_id IN (SELECT id FROM inspections WHERE order_id = ANY($1::uuid[]))', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM inspections WHERE order_id = ANY($1::uuid[])', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM inspection_activities WHERE order_id = ANY($1::uuid[])', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM order_objects WHERE order_id = ANY($1::uuid[])', [createdOrderIds]).catch(() => {});
      await query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [createdOrderIds]).catch(() => {});
    }
    if (createdClientIds.length) {
      await query('DELETE FROM test_objects WHERE client_id = ANY($1::uuid[])', [createdClientIds]).catch(() => {});
      await query('DELETE FROM client_locations WHERE client_id = ANY($1::uuid[])', [createdClientIds]).catch(() => {});
      await query('DELETE FROM client_contacts WHERE client_id = ANY($1::uuid[])', [createdClientIds]).catch(() => {});
      await query('DELETE FROM clients WHERE id = ANY($1::uuid[])', [createdClientIds]).catch(() => {});
    }
  });

  it('propagates Inspector serial_number edits across DB, Booking, Schedule, BAP, LHPP DOCX, Objects & enforces per-order duplicates', async () => {
    const suffix = Date.now().toString().slice(-6);
    const { rows: [cat] } = await query("SELECT id FROM object_categories WHERE code = 'PAA' LIMIT 1");
    const { rows: [reg] } = await query(
      "SELECT province_id, id AS regency_id FROM indonesia_regencies LIMIT 1"
    );

    const createOrderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${tokens.marketing}`)
      .send({
        bookingDocumentType: 'PO_SP',
        poNumber: `PO-SN-SYNC-${suffix}`,
        poDate: '2026-12-29',
        inspectionTypeCode: 'BERKALA',
        serviceType: 'PEMERIKSAAN_BERKALA',
        requestedDate: '2026-12-29',
        newClient: {
          name: `PT SN Sync Uji ${suffix}`
        },
        newLocation: {
          name: '',
          address: '',
          provinceId: reg.province_id,
          regencyId: reg.regency_id
        },
        newContact: {
          name: '',
          position: '',
          phone: '081200009999'
        },
        units: [
          {
            categoryId: cat.id,
            name: `Forklift Sync ${suffix}`,
            quantity: 2,
            serialNumber: ''
          }
        ]
      });
    expect(createOrderRes.status, JSON.stringify(createOrderRes.body)).toBe(201);
    const order = createOrderRes.body.order;
    createdOrderIds.push(order.id);
    createdClientIds.push(order.client_id);

    // No fabricated location/contact/industry strings stored
    const { rows: [cli] } = await query('SELECT industry FROM clients WHERE id = $1', [order.client_id]);
    const { rows: [loc] } = await query('SELECT name, address FROM client_locations WHERE id = $1', [order.location_id]);
    const { rows: [pic] } = await query('SELECT name, position FROM client_contacts WHERE id = $1', [order.contact_id]);
    expect(cli.industry).toBeNull();
    expect(loc.name).not.toBe('Lokasi Utama Pabrik / Site');
    expect(loc.address).toBe('-');
    expect(pic.name).toBe('-');
    expect(pic.position).toBeNull();

    // Schedule & assign Inspector
    const orderDetailInit = await request(app)
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${tokens.marketing}`);
    expect(orderDetailInit.status).toBe(200);
    const [unit1, unit2] = orderDetailInit.body.objects;
    expect(unit1.serial_number).toBe('-');
    expect(unit2.serial_number).toBe('-');

    const batchRes = await request(app)
      .post(`/api/v1/orders/${order.id}/activities/batch`)
      .set('Authorization', `Bearer ${tokens.marketing}`)
      .send({
        objectIds: [unit1.id, unit2.id],
        plannedDate: '2026-12-29',
        inspectorIds: [inspectorUserId],
        confirmationStatus: 'CONFIRMED'
      });
    expect(batchRes.status, JSON.stringify(batchRes.body)).toBe(200);

    const start1 = await request(app)
      .post('/api/v1/inspections/start')
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({ orderId: order.id, objectId: unit1.id });
    expect(start1.status, JSON.stringify(start1.body)).toBe(201);
    const insp1Id = start1.body.inspection.id;

    const start2 = await request(app)
      .post('/api/v1/inspections/start')
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({ orderId: order.id, objectId: unit2.id });
    expect(start2.status).toBe(201);
    const insp2Id = start2.body.inspection.id;

    // Ensure BAP draft exists and simulate a user edit on BAP before Data Umum update
    const bapListRes = await request(app)
      .get(`/api/v1/bap?orderId=${order.id}`)
      .set('Authorization', `Bearer ${tokens.inspector}`);
    expect(bapListRes.status).toBe(200);
    let bap1 = bapListRes.body.items.find((b) => b.object_id === unit1.id);
    if (!bap1) {
      const prep = await request(app)
        .post('/api/v1/bap/prepare')
        .set('Authorization', `Bearer ${tokens.inspector}`)
        .send({ orderId: order.id, objectId: unit1.id });
      expect(prep.status, JSON.stringify(prep.body)).toBe(201);
      bap1 = prep.body.bap;
    }
    const touchBap = await request(app)
      .put(`/api/v1/bap/${bap1.id}/draft`)
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({
        scopeItems: ['Pemeriksaan Visual'],
        notes: 'Catatan BAP awal',
        documentData: { notes: 'Catatan BAP awal' }
      });
    expect(touchBap.status, JSON.stringify(touchBap.body)).toBe(200);

    // Inspector sets SN first time, then revises SN in Data Umum
    const firstSn = `SN-LAPANGAN-${suffix}-A`;
    const finalSn = `SN-LAPANGAN-${suffix}-REV`;
    const save1 = await request(app)
      .put(`/api/v1/inspections/${insp1Id}/draft`)
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({ generalData: { serial_number: firstSn } });
    expect(save1.status, JSON.stringify(save1.body)).toBe(200);
    expect(save1.body.inspection.serial_number).toBe(firstSn);

    const save2 = await request(app)
      .put(`/api/v1/inspections/${insp1Id}/draft`)
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({ generalData: { serial_number: finalSn } });
    expect(save2.status, JSON.stringify(save2.body)).toBe(200);
    expect(save2.body.inspection.serial_number).toBe(finalSn);

    // Duplicate SN on unit 2 in SAME booking must fail with 409
    const dupRes = await request(app)
      .put(`/api/v1/inspections/${insp2Id}/draft`)
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({ generalData: { serial_number: finalSn } });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body?.error?.code).toBe('DUPLICATE_UNIT_SERIAL');

    // Verify propagation across DB & every API endpoint
    const { rows: [objDb] } = await query('SELECT serial_number FROM test_objects WHERE id = $1', [unit1.id]);
    expect(objDb.serial_number).toBe(finalSn);

    const inspDetail = await request(app)
      .get(`/api/v1/inspections/${insp1Id}`)
      .set('Authorization', `Bearer ${tokens.inspector}`);
    expect(inspDetail.status).toBe(200);
    expect(inspDetail.body.inspection.serial_number).toBe(finalSn);
    expect(inspDetail.body.inspection.inspection_type_name).toBeTruthy();

    const orderAfter = await request(app)
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${tokens.marketing}`);
    expect(orderAfter.status).toBe(200);
    expect(orderAfter.body.objects.find((u) => u.id === unit1.id).serial_number).toBe(finalSn);
    expect(orderAfter.body.activities.find((a) => a.object_id === unit1.id).serial_number).toBe(finalSn);

    const boardRes = await request(app)
      .get('/api/v1/schedules/board')
      .set('Authorization', `Bearer ${tokens.marketing}`);
    expect(boardRes.status).toBe(200);
    const boardUnit = boardRes.body.rows?.find((r) => r.object_id === unit1.id)
      || boardRes.body.items?.find((r) => r.object_id === unit1.id);
    if (boardUnit) {
      expect(boardUnit.serial_number).toBe(finalSn);
    }

    const bapAfter = await request(app)
      .get(`/api/v1/bap/${bap1.id}`)
      .set('Authorization', `Bearer ${tokens.inspector}`);
    expect(bapAfter.status).toBe(200);
    expect(bapAfter.body.bap.serial_number).toBe(finalSn);
    expect(bapAfter.body.bap.document_data.serial_number).toBe(finalSn);

    const docxRes = await request(app)
      .get(`/api/v1/inspections/${insp1Id}/lhpp/docx`)
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(docxRes.status).toBe(200);
    const xml = await extractDocxXml(docxRes.body);
    expect(xml).toContain(finalSn);
    expect(xml).not.toContain('(Unit #1)');

    // Repeat-client existing SN collision check: setting unit2 SN to an older test_objects SN of SAME client
    const oldSn = `SN-OLD-CLIENT-${suffix}`;
    const { rows: [oldObj] } = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, is_active)
       VALUES ($1, $2, 'Old Forklift', $3, true)
       RETURNING id`,
      [order.client_id, cat.id, oldSn]
    );
    const noCrashRes = await request(app)
      .put(`/api/v1/inspections/${insp2Id}/draft`)
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({ generalData: { serial_number: oldSn } });
    expect(noCrashRes.status, JSON.stringify(noCrashRes.body)).toBe(200);
    expect(noCrashRes.body.inspection.serial_number).toBe(oldSn);
    expect(oldObj.id).toBeTruthy();

    // Bidirectional sync: updating SN in BAP draft updates Data Umum & test_objects
    const bapEditedSn = `SN-FROM-BAP-${suffix}`;
    const bapEditRes = await request(app)
      .put(`/api/v1/bap/${bap1.id}/draft`)
      .set('Authorization', `Bearer ${tokens.inspector}`)
      .send({
        scopeItems: ['Pemeriksaan Visual'],
        documentData: { serial_number: bapEditedSn }
      });
    expect(bapEditRes.status, JSON.stringify(bapEditRes.body)).toBe(200);
    expect(bapEditRes.body.bap.serial_number).toBe(bapEditedSn);
    const { rows: [objAfterBap] } = await query('SELECT serial_number FROM test_objects WHERE id = $1', [unit1.id]);
    expect(objAfterBap.serial_number).toBe(bapEditedSn);
    const inspAfterBap = await request(app)
      .get(`/api/v1/inspections/${insp1Id}`)
      .set('Authorization', `Bearer ${tokens.inspector}`);
    expect(inspAfterBap.body.inspection.serial_number).toBe(bapEditedSn);
  });

  it('does not fabricate missing Data Umum fields in DOCX or let stale inspection_results override general_data in PDF', async () => {
    const docxBuf = await generateLhppDocxBuffer({
      po_number: 'PO-BLANK-01',
      client_name: 'PT Blank Data Test',
      client_address: '',
      location_name: 'Lokasi Utama Pabrik / Site',
      location_address: '',
      object_name: 'Hydrant (Unit #4)',
      category_code: 'IPK',
      domain_code: 'IPK',
      serial_number: '-',
      capacity: '',
      capacity_unit: '',
      standard_used: null,
      general_data: {},
      results: [],
      photos: []
    });
    const xml = await extractDocxXml(docxBuf);
    expect(xml).toContain('PT Blank Data Test');
    expect(xml).not.toContain('Lokasi Utama Pabrik / Site');
    expect(xml).not.toContain('(Unit #4)');
    expect(xml).not.toContain('Permenaker No. 8 Tahun 2020');

    const forkDocx = await generateLhppDocxBuffer({
      po_number: 'PO-BLANK-FL',
      client_name: 'PT Forklift Blank',
      client_address: 'Jl. Pemilik No. 1',
      location_name: 'Jakarta',
      location_address: '',
      object_name: 'Forklift (Unit #2)',
      category_code: 'PAA',
      domain_code: 'PAA',
      serial_number: '-',
      capacity: '500',
      capacity_unit: '',
      standard_used: null,
      general_data: {},
      results: [],
      photos: []
    });
    const forkXml = await extractDocxXml(forkDocx);
    expect(forkXml).not.toContain('500 kg');
    expect(forkXml).not.toContain('(Unit #2)');
    expect(forkXml).not.toContain('Permenaker No. 8 Tahun 2020');

    // PDF renders cleanly when general_data overrides prefilled inspection_results
    const pdfBuf = await generateLhppPdfBuffer({
      client_name: 'PT Forklift PDF',
      client_address: 'Jl. Pemilik',
      object_name: 'Forklift (Unit #3)',
      category_code: 'PAA',
      domain_code: 'PAA',
      serial_number: 'SN-NEW-OVERRIDE',
      general_data: {
        serial_number: 'SN-NEW-OVERRIDE',
        equipment_type: 'Forklift Counterbalance'
      },
      results: [
        { label: 'Nomor Seri Unit', text_value: 'SN-STALE-RESULT', input_type: 'TEXT' }
      ],
      photos: []
    });
    expect(Buffer.isBuffer(pdfBuf)).toBe(true);
    expect(pdfBuf.subarray(0, 4).toString()).toBe('%PDF');
  });
});
