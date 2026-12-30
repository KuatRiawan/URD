import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { query } from '../database/pool.js';

const SAMPLE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('BAP Batch PIC Signature (Opsi 1 — 1 Unit = 1 BAP)', () => {
  let adminToken;
  let adminUserId;
  let inspectorAToken;
  let inspectorAId;
  let inspectorBToken;
  let order1Id;
  let order2Id;
  let objectIds = [];
  let order1Bap1Id;
  let order1Bap2Id;
  let order2BapId;

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin.sistem@upayariksadaya.com', password: 'TestPassURD2026!' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.accessToken;
    adminUserId = adminLogin.body.user.id;

    const inspALogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ahlik3.paa@upayariksadaya.com', password: 'TestPassURD2026!' });
    expect(inspALogin.status).toBe(200);
    inspectorAToken = inspALogin.body.accessToken;
    inspectorAId = inspALogin.body.user.id;

    const inspBLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ahlik3.listrik@upayariksadaya.com', password: 'TestPassURD2026!' });
    expect(inspBLogin.status).toBe(200);
    inspectorBToken = inspBLogin.body.accessToken;

    const clientId = (await query('SELECT id FROM clients LIMIT 1')).rows[0].id;
    const catId = (await query("SELECT id FROM object_categories WHERE code = 'PAA' LIMIT 1")).rows[0].id;
    const ts = Date.now();

    const makeObject = async (suffix) => {
      const { rows } = await query(
        `INSERT INTO test_objects (client_id, category_id, name, serial_number, brand, capacity, created_by)
         VALUES ($1, $2, $3, $4, 'Toyota', '3 Ton', $5)
         RETURNING id`,
        [clientId, catId, `Forklift Batch ${suffix}`, `SN-BATCH-${ts}-${suffix}`, adminUserId]
      );
      objectIds.push(rows[0].id);
      return rows[0].id;
    };

    const obj1 = await makeObject('A1');
    const obj2 = await makeObject('A2');
    const obj3 = await makeObject('B1');

    order1Id = (await query(
      `INSERT INTO orders (order_no, po_number, client_id, service_type, source, status, created_by)
       VALUES ($1, $2, $3, 'PEMERIKSAAN_PERTAMA', 'DOKUMEN_PO', 'DITUGASKAN', $4)
       RETURNING id`,
      [`ORD-BS1-${ts}`, `PO-BS1-${ts}`, clientId, adminUserId]
    )).rows[0].id;

    order2Id = (await query(
      `INSERT INTO orders (order_no, po_number, client_id, service_type, source, status, created_by)
       VALUES ($1, $2, $3, 'PEMERIKSAAN_PERTAMA', 'DOKUMEN_PO', 'DITUGASKAN', $4)
       RETURNING id`,
      [`ORD-BS2-${ts}`, `PO-BS2-${ts}`, clientId, adminUserId]
    )).rows[0].id;

    for (const [ordId, objId] of [[order1Id, obj1], [order1Id, obj2], [order2Id, obj3]]) {
      await query(
        `INSERT INTO order_objects (order_id, object_id, scope_items, inspector_id)
         VALUES ($1, $2, $3::jsonb, $4)`,
        [ordId, objId, JSON.stringify(['Pemeriksaan Visual', 'Uji Fungsi']), inspectorAId]
      );
    }

    await query(
      `INSERT INTO assignments (order_id, inspector_id, status) VALUES ($1, $2, 'DITERIMA'), ($3, $2, 'DITERIMA')`,
      [order1Id, inspectorAId, order2Id]
    );

    const prep1 = await request(app)
      .post('/api/v1/bap/prepare')
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({ orderId: order1Id, objectId: obj1 });
    expect(prep1.status).toBe(201);
    order1Bap1Id = prep1.body.bap.id;

    const prep2 = await request(app)
      .post('/api/v1/bap/prepare')
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({ orderId: order1Id, objectId: obj2 });
    expect(prep2.status).toBe(201);
    order1Bap2Id = prep2.body.bap.id;

    const prep3 = await request(app)
      .post('/api/v1/bap/prepare')
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({ orderId: order2Id, objectId: obj3 });
    expect(prep3.status).toBe(201);
    order2BapId = prep3.body.bap.id;

    // Lengkapi kesimpulan + TTD Inspector hanya pada BAP #1 agar BAP #1 otomatis final sementara BAP #2 tetap DRAF
    await request(app)
      .put(`/api/v1/bap/${order1Bap1Id}/draft`)
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({
        scopeItems: ['Pemeriksaan Visual', 'Uji Fungsi'],
        isCompliant: true,
        conclusion: 'MEMENUHI_SYARAT'
      });
    await request(app)
      .post(`/api/v1/bap/${order1Bap1Id}/signatures`)
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({
        signerRole: 'AHLI_K3',
        signerName: 'Inspector Batch Test',
        dataUrl: SAMPLE_PNG
      });
  });

  afterAll(async () => {
    const orders = [order1Id, order2Id].filter(Boolean);
    if (orders.length) {
      await query('DELETE FROM document_distributions WHERE order_id = ANY($1::uuid[])', [orders]).catch(() => {});
      await query('DELETE FROM orders WHERE id = ANY($1::uuid[])', [orders]).catch(() => {});
    }
    if (objectIds.length) {
      await query('DELETE FROM test_objects WHERE id = ANY($1::uuid[])', [objectIds]).catch(() => {});
    }
  });

  it('GET /api/v1/bap/:id mengembalikan siblingDraftBaps dalam Booking yang sama', async () => {
    const res = await request(app)
      .get(`/api/v1/bap/${order1Bap1Id}`)
      .set('Authorization', `Bearer ${inspectorAToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.siblingDraftBaps)).toBe(true);
    expect(res.body.siblingDraftBaps.map((s) => s.id)).toEqual([order1Bap2Id]);
  });

  it('menolak batch lintas Booking (400 MIXED_ORDER_BAP) tanpa memutasi data', async () => {
    const res = await request(app)
      .post('/api/v1/bap/batch-signatures')
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({
        bapIds: [order1Bap1Id, order2BapId],
        signerName: 'Pak Budi HSE',
        dataUrl: SAMPLE_PNG
      });

    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('MIXED_ORDER_BAP');

    const { rows } = await query(
      'SELECT client_signed_at FROM bap_documents WHERE id = ANY($1::uuid[])',
      [[order1Bap1Id, order2BapId]]
    );
    expect(rows.every((r) => r.client_signed_at === null)).toBe(true);
  });

  it('menolak Inspector lain yang tidak ditugaskan (403 FORBIDDEN)', async () => {
    const res = await request(app)
      .post('/api/v1/bap/batch-signatures')
      .set('Authorization', `Bearer ${inspectorBToken}`)
      .send({
        bapIds: [order1Bap1Id, order1Bap2Id],
        signerName: 'Pak Budi HSE',
        dataUrl: SAMPLE_PNG
      });

    expect(res.status).toBe(403);
  });

  it('menerapkan TTD PIC ke banyak unit dalam 1 Booking dengan lampiran, revisi, dan audit terpisah', async () => {
    const res = await request(app)
      .post('/api/v1/bap/batch-signatures')
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({
        bapIds: [order1Bap1Id, order1Bap2Id],
        signerName: 'Pak Budi HSE',
        signerTitle: 'HSE Manager',
        dataUrl: SAMPLE_PNG
      });

    expect(res.status).toBe(201);
    expect(res.body.signedCount).toBe(2);
    expect(res.body.finalizedCount).toBe(1);
    expect(res.body.orderId).toBe(order1Id);

    const { rows: bapRows } = await query(
      'SELECT id, status, client_signer_name, client_signature_file_id FROM bap_documents WHERE id = ANY($1::uuid[])',
      [[order1Bap1Id, order1Bap2Id]]
    );
    const byId = new Map(bapRows.map((r) => [r.id, r]));
    expect(byId.get(order1Bap1Id).status).toBe('FINAL');
    expect(byId.get(order1Bap2Id).status).toBe('DRAF');
    expect(byId.get(order1Bap1Id).client_signer_name).toBe('Pak Budi HSE');
    expect(byId.get(order1Bap2Id).client_signer_name).toBe('Pak Budi HSE');
    expect(byId.get(order1Bap1Id).client_signature_file_id).not.toBe(
      byId.get(order1Bap2Id).client_signature_file_id
    );

    const { rows: revRows } = await query(
      "SELECT bap_id, action FROM bap_revisions WHERE bap_id = ANY($1::uuid[]) AND action = 'SIGNED'",
      [[order1Bap1Id, order1Bap2Id]]
    );
    expect(revRows.length).toBe(2);

    const { rows: auditRows } = await query(
      "SELECT entity_id FROM audit_logs WHERE entity = 'bap_documents' AND action = 'BAP_SIGN_PERWAKILAN_KLIEN' AND entity_id = ANY($1::text[])",
      [[order1Bap1Id, order1Bap2Id]]
    );
    expect(auditRows.length).toBeGreaterThanOrEqual(2);
  });

  it('menolak ADMIN_SISTEM dan ADMIN_KANTOR menandatangani sebagai PIC perusahaan (403)', async () => {
    const adminKantorLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin.kantor@upayariksadaya.com', password: 'TestPassURD2026!' });
    expect(adminKantorLogin.status).toBe(200);
    const adminKantorToken = adminKantorLogin.body.accessToken;

    for (const token of [adminToken, adminKantorToken]) {
      const batchRes = await request(app)
        .post('/api/v1/bap/batch-signatures')
        .set('Authorization', `Bearer ${token}`)
        .send({
          bapIds: [order1Bap2Id],
          signerName: 'Pak Budi HSE',
          dataUrl: SAMPLE_PNG
        });
      expect(batchRes.status).toBe(403);

      const singleRes = await request(app)
        .post(`/api/v1/bap/${order1Bap2Id}/signatures`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          signerRole: 'PERWAKILAN_KLIEN',
          signerName: 'Pak Budi HSE',
          dataUrl: SAMPLE_PNG
        });
      expect(singleRes.status).toBe(403);
      expect(singleRes.body.error?.code).toBe('PIC_SIGNATURE_INSPECTOR_ONLY');
    }
  });

  it('menolak batch yang menyertakan BAP berstatus FINAL (409 BAP_LOCKED)', async () => {
    const res = await request(app)
      .post('/api/v1/bap/batch-signatures')
      .set('Authorization', `Bearer ${inspectorAToken}`)
      .send({
        bapIds: [order1Bap1Id, order1Bap2Id],
        signerName: 'Pak Budi HSE',
        dataUrl: SAMPLE_PNG
      });

    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('BAP_LOCKED');
  });
});
