import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { formatDocumentNumber, getAutoNumbering } from '../services/system-settings-service.js';

const TEST_PW = 'TestPassURD2026!';
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function login(email) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password: TEST_PW });
  expect(res.status).toBe(200);
  return res.body;
}

describe('Final Audit 2026-12-28 Regression Suite', () => {
  let adminKantor;
  let adminSistem;
  let marketing;
  let inspector;
  let inspectorId;
  let clientId;
  let categoryId;
  let templateVersionId;
  let fixtureObjectId;
  let createdSuketIds = [];
  let createdOrderIds = [];

  beforeAll(async () => {
    adminKantor = await login('admin.kantor@upayariksadaya.com');
    adminSistem = await login('admin.sistem@upayariksadaya.com');
    marketing = await login('marketing@upayariksadaya.com');
    inspector = await login('ahlik3.paa@upayariksadaya.com');
    inspectorId = inspector.user.id;

    const catRes = await query('SELECT id FROM object_categories ORDER BY id LIMIT 1');
    categoryId = catRes.rows[0].id;
    const verRes = await query('SELECT id FROM inspection_template_versions ORDER BY created_at LIMIT 1');
    templateVersionId = verRes.rows[0].id;

    const suffix = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const clientRes = await query(
      'INSERT INTO clients (name) VALUES ($1) RETURNING id',
      [`QA Audit 2026-12-28 ${suffix}`]
    );
    clientId = clientRes.rows[0].id;
    const objRes = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [clientId, categoryId, `Unit Audit ${suffix}`, `SN-AUDIT-${suffix}`, adminSistem.user.id]
    );
    fixtureObjectId = objRes.rows[0].id;
  });

  afterAll(async () => {
    // Synthetic QA fixtures only; remove in dependency order.
    for (const id of createdOrderIds) {
      await query('DELETE FROM orders WHERE id = $1', [id]).catch(() => {});
    }
    for (const id of createdSuketIds) {
      await query('DELETE FROM suket_documents WHERE id = $1', [id]).catch(() => {});
    }
    await query('DELETE FROM test_objects WHERE id = $1', [fixtureObjectId]).catch(() => {});
    await query('DELETE FROM clients WHERE id = $1', [clientId]).catch(() => {});
  });

  describe('Suket K3 document integrity', () => {
    it('rejects TERBIT creation without number, issued date, or valid until', async () => {
      const res = await request(app)
        .post('/api/v1/suket')
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({
          objectId: fixtureObjectId,
          status: 'TERBIT',
          suketNo: `QA-SUKET-${crypto.randomUUID()}`,
          validUntil: '2027-01-31'
        });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('SUKET_TERBIT_INCOMPLETE');
    });

    it('rejects validUntil earlier than issuedDate on create', async () => {
      const res = await request(app)
        .post('/api/v1/suket')
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({
          objectId: fixtureObjectId,
          status: 'TERBIT',
          suketNo: `QA-SUKET-${crypto.randomUUID()}`,
          issuedDate: '2026-12-31',
          validUntil: '2026-12-01'
        });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('SUKET_INVALID_VALIDITY');
    });

    it('locks TERBIT identity fields and rejects reverting status after TERBIT', async () => {
      const created = await request(app)
        .post('/api/v1/suket')
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({
          objectId: fixtureObjectId,
          status: 'BERKAS_DISIAPKAN',
          applicationNo: `QA-APP-${crypto.randomUUID()}`,
          statusNotes: 'QA draf awal'
        });
      expect(created.status).toBe(201);
      const suketId = created.body.suket.id;
      createdSuketIds.push(suketId);

      const suketNo = `QA/SUKET/${crypto.randomBytes(4).toString('hex')}`;

      // Missing issuedDate when transitioning to TERBIT
      const incomplete = await request(app)
        .patch(`/api/v1/suket/${suketId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ status: 'TERBIT', suketNo, validUntil: '2027-12-31' });
      expect(incomplete.status).toBe(400);
      expect(incomplete.body.error.code).toBe('SUKET_TERBIT_INCOMPLETE');

      // Inconsistent dates
      const invalidDates = await request(app)
        .patch(`/api/v1/suket/${suketId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ status: 'TERBIT', suketNo, issuedDate: '2026-06-10', validUntil: '2026-06-01' });
      expect(invalidDates.status).toBe(400);
      expect(invalidDates.body.error.code).toBe('SUKET_INVALID_VALIDITY');

      // Valid TERBIT transition
      const issued = await request(app)
        .patch(`/api/v1/suket/${suketId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ status: 'TERBIT', suketNo, issuedDate: '2026-06-10', validUntil: '2027-06-10' });
      expect(issued.status).toBe(200);
      expect(issued.body.suket.status).toBe('TERBIT');

      // Revert status is forbidden
      const revert = await request(app)
        .patch(`/api/v1/suket/${suketId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ status: 'DALAM_PROSES' });
      expect(revert.status).toBe(409);
      expect(revert.body.error.code).toBe('SUKET_STATUS_FINAL');

      // Identity fields are locked after TERBIT
      const changeNo = await request(app)
        .patch(`/api/v1/suket/${suketId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ suketNo: `${suketNo}-CHANGED` });
      expect(changeNo.status).toBe(409);
      expect(changeNo.body.error.code).toBe('SUKET_TERBIT_FIELDS_LOCKED');

      const changeDate = await request(app)
        .patch(`/api/v1/suket/${suketId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ issuedDate: '2026-06-11' });
      expect(changeDate.status).toBe(409);
      expect(changeDate.body.error.code).toBe('SUKET_TERBIT_FIELDS_LOCKED');

      // Non-identity fields remain editable
      const noteUpdate = await request(app)
        .patch(`/api/v1/suket/${suketId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ statusNotes: 'Catatan tambahan setelah terbit' });
      expect(noteUpdate.status).toBe(200);
      expect(noteUpdate.body.suket.status_notes).toBe('Catatan tambahan setelah terbit');
    });

    it('returns 404 SUKET_NOT_FOUND when uploading a scan for a missing Suket', async () => {
      const res = await request(app)
        .post(`/api/v1/suket/${crypto.randomUUID()}/scan`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .attach('file', TINY_PNG, 'scan-missing.png');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('SUKET_NOT_FOUND');
    });
  });

  describe('Order unit status and legacy schedule guards', () => {
    let unitOrderId;
    let secondOrderId;

    beforeAll(async () => {
      const suffix = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const orderRes = await query(
        `INSERT INTO orders (order_no, po_number, client_id, service_type, source, status, valid_from, valid_until, created_by)
         VALUES ($1, $2, $3, 'PEMERIKSAAN_PERTAMA', 'DOKUMEN_PO', 'TERDAFTAR', '2026-01-01', '2026-12-31', $4)
         RETURNING id`,
        [`QA-UNIT-${suffix}`, `PO-QA-UNIT-${suffix}`, clientId, adminSistem.user.id]
      );
      unitOrderId = orderRes.rows[0].id;
      createdOrderIds.push(unitOrderId);
      await query(
        'INSERT INTO order_objects (order_id, object_id) VALUES ($1, $2)',
        [unitOrderId, fixtureObjectId]
      );

      const otherRes = await query(
        `INSERT INTO orders (order_no, po_number, client_id, service_type, source, status, valid_from, valid_until, created_by)
         VALUES ($1, $2, $3, 'PEMERIKSAAN_PERTAMA', 'DOKUMEN_PO', 'TERJADWAL', '2026-01-01', '2026-12-31', $4)
         RETURNING id`,
        [`QA-CONFLICT-${suffix}`, `PO-QA-CONFLICT-${suffix}`, clientId, adminSistem.user.id]
      );
      secondOrderId = otherRes.rows[0].id;
      createdOrderIds.push(secondOrderId);

      // Existing schedule + active assignment for the inspector on secondOrderId.
      await query(
        `INSERT INTO schedules (order_id, start_at, end_at, created_by)
         VALUES ($1, '2026-05-10T01:00:00Z', '2026-05-10T03:00:00Z', $2)`,
        [secondOrderId, adminSistem.user.id]
      );
      await query(
        `INSERT INTO assignments (order_id, inspector_id, status)
         VALUES ($1, $2, 'MENUNGGU')`,
        [secondOrderId, inspectorId]
      );
      await query(
        `INSERT INTO assignments (order_id, inspector_id, status)
         VALUES ($1, $2, 'DITERIMA')`,
        [unitOrderId, inspectorId]
      );
    });

    it('rejects directly setting derived unit statuses', async () => {
      const res = await request(app)
        .patch(`/api/v1/orders/${unitOrderId}/units/${fixtureObjectId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ unitStatus: 'TERJADWAL' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('UNIT_STATUS_DERIVED');
    });

    it('rejects assigning a non-inspector user to a unit', async () => {
      const res = await request(app)
        .patch(`/api/v1/orders/${unitOrderId}/units/${fixtureObjectId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ inspectorId: marketing.user.id });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_INSPECTOR');
    });

    it('still enforces document completeness before manual SELESAI', async () => {
      const res = await request(app)
        .patch(`/api/v1/orders/${unitOrderId}/units/${fixtureObjectId}`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ unitStatus: 'SELESAI' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('UNIT_DOCUMENTS_PENDING');
    });

    it('enforces PO validity on legacy POST /orders/:id/schedule', async () => {
      const res = await request(app)
        .post(`/api/v1/orders/${unitOrderId}/schedule`)
        .set('Authorization', `Bearer ${adminSistem.accessToken}`)
        .send({
          startAt: '2027-01-05T01:00:00Z',
          endAt: '2027-01-05T03:00:00Z'
        });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('SCHEDULE_OUTSIDE_PO_VALIDITY');
    });

    it('detects assigned inspector conflicts on legacy POST /orders/:id/schedule', async () => {
      const res = await request(app)
        .post(`/api/v1/orders/${unitOrderId}/schedule`)
        .set('Authorization', `Bearer ${adminSistem.accessToken}`)
        .send({
          startAt: '2026-05-10T02:00:00Z',
          endAt: '2026-05-10T04:00:00Z'
        });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INSPECTOR_SCHEDULE_CONFLICT');
    });
  });

  describe('Portal access security and document filtering', () => {
    let portalClientId;
    let orderId;
    let draftObjectId;
    let publishedObjectId;
    let portalToken;
    let bapFinalCode;
    let lhppFinalCode;

    beforeAll(async () => {
      const suffix = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      bapFinalCode = `BAP-FINAL-PUB-${suffix}`;
      lhppFinalCode = `LHPP-FINAL-PUB-${suffix}`;
      const clientRes = await query(
        'INSERT INTO clients (name) VALUES ($1) RETURNING id',
        [`QA Portal ${suffix}`]
      );
      portalClientId = clientRes.rows[0].id;

      const orderRes = await query(
        `INSERT INTO orders (order_no, po_number, client_id, service_type, source, status, valid_from, valid_until, created_by)
         VALUES ($1, $2, $3, 'PEMERIKSAAN_PERTAMA', 'DOKUMEN_PO', 'TERDAFTAR', '2026-01-01', '2026-12-31', $4)
         RETURNING id`,
        [`QA-PORTAL-${suffix}`, `PO-QA-PORTAL-${suffix}`, portalClientId, adminSistem.user.id]
      );
      orderId = orderRes.rows[0].id;
      createdOrderIds.push(orderId);

      const obj1 = await query(
        `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
         VALUES ($1, $2, 'Unit Draf Portal', $3, $4) RETURNING id`,
        [portalClientId, categoryId, `SN-PORTAL-DRAFT-${suffix}`, adminSistem.user.id]
      );
      const obj2 = await query(
        `INSERT INTO test_objects (client_id, category_id, name, serial_number, created_by)
         VALUES ($1, $2, 'Unit Terbit Portal', $3, $4) RETURNING id`,
        [portalClientId, categoryId, `SN-PORTAL-PUB-${suffix}`, adminSistem.user.id]
      );
      draftObjectId = obj1.rows[0].id;
      publishedObjectId = obj2.rows[0].id;
      await query(
        `INSERT INTO order_objects (order_id, object_id, unit_status)
         VALUES ($1, $2, 'LHPP_DRAF'), ($1, $3, 'LHPP_TERBIT')`,
        [orderId, draftObjectId, publishedObjectId]
      );

      const insp1 = await query(
        `INSERT INTO inspections (order_id, object_id, template_version_id, inspector_id, conclusion)
         VALUES ($1, $2, $3, $4, 'MEMENUHI_SYARAT') RETURNING id`,
        [orderId, draftObjectId, templateVersionId, inspectorId]
      );
      const insp2 = await query(
        `INSERT INTO inspections (order_id, object_id, template_version_id, inspector_id, conclusion)
         VALUES ($1, $2, $3, $4, 'MEMENUHI_SYARAT') RETURNING id`,
        [orderId, publishedObjectId, templateVersionId, inspectorId]
      );

      // Unit 1: still in draft; sensitive fields must not leak.
      await query(
        `INSERT INTO bap_documents (order_id, object_id, inspection_id, bap_no, status, verification_code)
         VALUES ($1, $2, $3, $4, 'DRAF', $5)`,
        [orderId, draftObjectId, insp1.rows[0].id, `BAP-DRAFT-${suffix}`, `BAP-DRAFT-SEC-${suffix}`]
      );
      await query(
        `INSERT INTO lhpp_documents (inspection_id, lhpp_no, status, verification_code)
         VALUES ($1, $2, 'DRAF', $3)`,
        [insp1.rows[0].id, `LHPP-DRAFT-${suffix}`, `LHPP-DRAFT-SEC-${suffix}`]
      );

      // Unit 2: final BAP + published LHPP; those fields are visible to the client.
      await query(
        `INSERT INTO bap_documents (order_id, object_id, inspection_id, bap_no, status, verification_code)
         VALUES ($1, $2, $3, $4, 'FINAL', $5)`,
        [orderId, publishedObjectId, insp2.rows[0].id, `BAP-FINAL-${suffix}`, bapFinalCode]
      );
      await query(
        `INSERT INTO lhpp_documents (inspection_id, lhpp_no, status, verification_code)
         VALUES ($1, $2, 'TERBIT', $3)`,
        [insp2.rows[0].id, `LHPP-FINAL-${suffix}`, lhppFinalCode]
      );

      const tokenRes = await request(app)
        .post('/api/v1/portal/tokens')
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({ clientId: portalClientId, label: `QA Portal ${suffix}` });
      expect(tokenRes.status).toBe(201);
      portalToken = tokenRes.body.portalToken.token;
      expect(portalToken).toBeTruthy();
    });

    it('exposes only final BAP and published LHPP fields through the public portal', async () => {
      const res = await request(app).get(`/api/v1/portal/access/${portalToken}`);
      expect(res.status).toBe(200);
      const order = res.body.orders.find((o) => o.id === orderId);
      expect(order).toBeTruthy();
      const draftUnit = order.objects.find((u) => u.objectId === draftObjectId);
      const publishedUnit = order.objects.find((u) => u.objectId === publishedObjectId);

      expect(draftUnit.bapNo).toBeNull();
      expect(draftUnit.bapStatus).toBeNull();
      expect(draftUnit.bapVerificationCode).toBeNull();
      expect(draftUnit.lhppNo).toBeNull();
      expect(draftUnit.lhppStatus).toBeNull();
      expect(draftUnit.lhppVerificationCode).toBeNull();
      expect(draftUnit.conclusion).toBeNull();

      expect(publishedUnit.bapStatus).toBe('FINAL');
      expect(publishedUnit.bapVerificationCode).toBe(bapFinalCode);
      expect(publishedUnit.lhppStatus).toBe('TERBIT');
      expect(publishedUnit.lhppVerificationCode).toBe(lhppFinalCode);
      expect(publishedUnit.conclusion).toBe('MEMENUHI_SYARAT');
    });

    it('does not accept legacy plaintext-only portal tokens', async () => {
      const plaintext = `legacy-plaintext-${crypto.randomUUID()}`;
      await query(
        `INSERT INTO client_portal_tokens (client_id, token, token_hash, label, is_active)
         VALUES ($1, $2, NULL, 'Legacy Plaintext QA', true)`,
        [portalClientId, plaintext]
      );
      const res = await request(app).get(`/api/v1/portal/access/${plaintext}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('PORTAL_NOT_FOUND');
    });

    it('accepts legacy migrated rows that only contain a SHA-256 token_hash', async () => {
      const plaintext = `legacy-hashed-${crypto.randomUUID()}`;
      const tokenHash = crypto.createHash('sha256').update(plaintext).digest('hex');
      await query(
        `INSERT INTO client_portal_tokens (client_id, token, token_hash, label, is_active)
         VALUES ($1, NULL, $2, 'Legacy Hashed QA', true)`,
        [portalClientId, tokenHash]
      );
      const res = await request(app).get(`/api/v1/portal/access/${plaintext}`);
      expect(res.status).toBe(200);
      expect(res.body.client.id).toBe(portalClientId);
    });
  });

  describe('Settings numbering and notification endpoints', () => {
    it('merges partial auto_numbering updates and normalizes legacy {SEQ} tokens', async () => {
      const before = await getAutoNumbering();
      try {
        const res = await request(app)
          .put('/api/v1/system-settings/keys/auto_numbering')
          .set('Authorization', `Bearer ${adminSistem.accessToken}`)
          .send({ value: { order_prefix: 'QA-PO/{YEAR}/{SEQ}' } });
        expect(res.status).toBe(200);
        expect(res.body.setting.value.order_prefix).toBe('QA-PO/{YEAR}/{COUNTER}');
        expect(res.body.setting.value.lhpp_prefix).toBe(before.lhpp_prefix);
        expect(res.body.setting.value.bap_prefix).toBe(before.bap_prefix);
      } finally {
        const restore = await request(app)
          .put('/api/v1/system-settings/keys/auto_numbering')
          .set('Authorization', `Bearer ${adminSistem.accessToken}`)
          .send({ value: before });
        expect(restore.status).toBe(200);
      }
    });

    it('rejects unknown tokens in LHPP numbering patterns', async () => {
      const res = await request(app)
        .put('/api/v1/system-settings/keys/auto_numbering')
        .set('Authorization', `Bearer ${adminSistem.accessToken}`)
        .send({ value: { lhpp_prefix: 'LHPP/{UNKNOWN}/{COUNTER}' } });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_NUMBERING_PATTERN');
    });

    it('formats the year boundary with the Jakarta calendar for non-LHPP documents', async () => {
      const before = await getAutoNumbering();
      const value = await formatDocumentNumber('bap', {
        counter: 9,
        categoryCode: 'PAA',
        date: '2026-12-31T17:30:00Z'
      });
      expect(value).toBe(
        before.bap_prefix
          .replaceAll('{YEAR}', '2027')
          .replaceAll('{MONTH}', '01')
          .replaceAll('{ROMAN_MONTH}', 'I')
          .replaceAll('{BIDANG_CODE}', 'PAA')
          .replaceAll('{COUNTER}', '0009')
      );
    });

    it('returns 404 NOTIFICATION_NOT_FOUND when marking an unknown notification as read', async () => {
      const res = await request(app)
        .patch(`/api/v1/notifications/${crypto.randomUUID()}/read`)
        .set('Authorization', `Bearer ${marketing.accessToken}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOTIFICATION_NOT_FOUND');
    });

    it('blocks Admin from using an Inspector saved signature on BAP', async () => {
      const { rows } = await query(
        `SELECT id FROM bap_documents WHERE status <> 'FINAL' ORDER BY created_at DESC LIMIT 1`
      );
      const bapRow = rows[0];
      expect(bapRow).toBeTruthy();
      const res = await request(app)
        .post(`/api/v1/bap/${bapRow.id}/signatures`)
        .set('Authorization', `Bearer ${adminKantor.accessToken}`)
        .send({
          signerRole: 'AHLI_K3',
          signerName: 'Inspector Uji',
          useSavedSignature: true
        });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('removes legacy /schedules/approvals queue endpoint', async () => {
      const res = await request(app)
        .get('/api/v1/schedules/approvals')
        .set('Authorization', `Bearer ${adminSistem.accessToken}`);
      expect(res.status).toBe(404);
    });
  });
});
