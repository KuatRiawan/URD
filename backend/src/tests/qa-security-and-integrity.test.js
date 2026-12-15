import { beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { logger } from '../services/logger.js';
import { saveUploadedFile, validateFileMagicBytes } from '../storage/file-storage.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

describe('QA Security, IDOR, Upload Integrity & Error Contract Regression', () => {
  let marketingToken;
  let adminKantorToken;
  let pimpinanToken;
  let inspectorToken;
  let superAdminToken;
  let inspectorId;
  let sampleLhpp;

  beforeAll(async () => {
    const login = async (email) => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email, password: 'TestPassURD2026!' });
      expect(res.status).toBe(200);
      return res.body;
    };

    marketingToken = (await login('marketing@upayariksadaya.com')).accessToken;
    adminKantorToken = (await login('admin.kantor@upayariksadaya.com')).accessToken;
    pimpinanToken = (await login('pimpinan@upayariksadaya.com')).accessToken;
    superAdminToken = (await login('admin.sistem@upayariksadaya.com')).accessToken;
    const inspAuth = await login('ahlik3.paa@upayariksadaya.com');
    inspectorToken = inspAuth.accessToken;
    inspectorId = inspAuth.user.id;

    // Pastikan Inspector punya tanda tangan & ada minimal satu LHPP milik inspector ini
    await request(app)
      .post('/api/v1/auth/signature')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({
        dataUrl: `data:image/png;base64,${TINY_PNG.toString('base64')}`,
        signerTitle: 'Ahli K3 Spesialis'
      });

    const lhppRows = await query(
      `SELECT l.id, l.inspection_id, l.status
       FROM lhpp_documents l
       JOIN inspections i ON i.id = l.inspection_id
       WHERE i.inspector_id = $1
       ORDER BY l.created_at DESC
       LIMIT 1`,
      [inspectorId]
    );
    sampleLhpp = lhppRows.rows[0] || null;
    if (!sampleLhpp) {
      // Pastikan test tetap mandiri meski suite sebelumnya me-reset database
      const inspRow = await query(
        `SELECT id FROM inspections WHERE inspector_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [inspectorId]
      );
      let targetInspId = inspRow.rows[0]?.id || null;
      if (!targetInspId) {
        const assignRow = await query(
          `SELECT a.order_id, oo.object_id
           FROM assignments a
           JOIN order_objects oo ON oo.order_id = a.order_id
           WHERE a.inspector_id = $1
           LIMIT 1`,
          [inspectorId]
        );
        if (assignRow.rows[0]) {
          const st = await request(app)
            .post('/api/v1/inspections/start')
            .set('Authorization', `Bearer ${inspectorToken}`)
            .send({ orderId: assignRow.rows[0].order_id, objectId: assignRow.rows[0].object_id });
          targetInspId = st.body?.inspection?.id || null;
        }
      }
      if (targetInspId) {
        const insLhpp = await query(
          `INSERT INTO lhpp_documents (inspection_id, status)
           VALUES ($1, 'DRAF')
           ON CONFLICT (inspection_id) DO UPDATE SET updated_at = now()
           RETURNING id, inspection_id, status`,
          [targetInspId]
        );
        sampleLhpp = insLhpp.rows[0] || null;
      }
    }
  });

  it('DEF-001: Blocks Marketing from downloading private Inspector signature & sensitive technical attachments', async () => {
    const sigRows = await query(
      `SELECT id FROM file_attachments
       WHERE owner_type = 'USER_SIGNATURE' AND owner_id = $1 AND deleted_at IS NULL
       LIMIT 1`,
      [inspectorId]
    );
    expect(sigRows.rows.length).toBeGreaterThan(0);
    const sigId = sigRows.rows[0].id;

    const mktRes = await request(app)
      .get(`/api/v1/dashboard/files/${sigId}`)
      .set('Authorization', `Bearer ${marketingToken}`);
    expect(mktRes.status).toBe(403);

    const ownerRes = await request(app)
      .get(`/api/v1/dashboard/files/${sigId}`)
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.headers['x-content-type-options']).toBe('nosniff');
  });

  it('DEF-001b: Allows assigned Inspector to access own LHPP_SOURCE file via /dashboard/files/:id while denying Marketing', async () => {
    expect(sampleLhpp).toBeTruthy();
    const doc = new Document({
      sections: [{ children: [new Paragraph({ children: [new TextRun('QA LHPP Source Test')] })] }]
    });
    const docxBuf = await Packer.toBuffer(doc);
    const saved = await saveUploadedFile({
      buffer: docxBuf,
      originalName: 'qa-source-check.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ownerType: 'LHPP_SOURCE',
      ownerId: sampleLhpp.id,
      uploadedBy: inspectorId
    });

    const inspRes = await request(app)
      .get(`/api/v1/dashboard/files/${saved.id}`)
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(inspRes.status).toBe(200);

    const mktRes = await request(app)
      .get(`/api/v1/dashboard/files/${saved.id}`)
      .set('Authorization', `Bearer ${marketingToken}`);
    expect(mktRes.status).toBe(403);
  });

  it('DEF-002: Rejects spoofed HTML/script payload disguised as PNG or PDF via magic-byte inspection', () => {
    expect(() =>
      validateFileMagicBytes(Buffer.from('<script>alert(1)</script>'), 'image/png')
    ).toThrow(/tidak sesuai dengan format/i);

    expect(() =>
      validateFileMagicBytes(Buffer.from('not-a-pdf-payload'), 'application/pdf')
    ).toThrow(/tidak sesuai dengan format/i);

    expect(() =>
      validateFileMagicBytes(
        Buffer.from('plain text masquerading as docx'),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
    ).toThrow(/tidak sesuai dengan format/i);

    // Valid headers must succeed
    expect(() => validateFileMagicBytes(TINY_PNG, 'image/png')).not.toThrow();
    expect(() => validateFileMagicBytes(VALID_PDF, 'application/pdf')).not.toThrow();
  });

  it('DEF-002b: Rejects spoofed PNG avatar upload over HTTP with 400 INVALID_FILE_CONTENT', async () => {
    const res = await request(app)
      .post('/api/v1/auth/avatar')
      .set('Authorization', `Bearer ${marketingToken}`)
      .attach('avatar', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'evil.png',
        contentType: 'image/png'
      });

    expect(res.status).toBe(400);
    expect(res.body?.error?.code).toBe('INVALID_FILE_CONTENT');
  });

  it('DEF-003 & DEF-005: Returns 400 INVALID_ID for malformed UUIDs and includes X-Request-Id header', async () => {
    const logError = vi.spyOn(logger, 'error');
    const rOrders = await request(app)
      .get('/api/v1/orders/not-a-valid-uuid')
      .set('Authorization', `Bearer ${adminKantorToken}`);
    expect(rOrders.status).toBe(400);
    expect(rOrders.body?.error?.code).toBe('INVALID_ID');
    expect(rOrders.headers['x-request-id']).toBeTruthy();

    const rFiles = await request(app)
      .get('/api/v1/dashboard/files/not-a-valid-uuid')
      .set('Authorization', `Bearer ${adminKantorToken}`);
    expect(rFiles.status).toBe(400);
    expect(rFiles.body?.error?.code).toBe('INVALID_ID');
    expect(logError).not.toHaveBeenCalledWith('http.unhandled_error', expect.anything());
    logError.mockRestore();
  });

  it('RBAC Role Separation: Blocks Pimpinan from finalizing LHPP and blocks Admin from uploading LHPP source document', async () => {
    expect(sampleLhpp).toBeTruthy();
    const pimFin = await request(app)
      .post(`/api/v1/lhpp/${sampleLhpp.id}/finalize`)
      .set('Authorization', `Bearer ${pimpinanToken}`)
      .send({ note: 'Coba finalisasi dari pimpinan' });
    expect(pimFin.status).toBe(403);

    const adminUpload = await request(app)
      .post(`/api/v1/lhpp/${sampleLhpp.id}/document`)
      .set('Authorization', `Bearer ${adminKantorToken}`)
      .attach('file', VALID_PDF, { filename: 'admin.pdf', contentType: 'application/pdf' });
    expect(adminUpload.status).toBe(403);

    const superAdminUpload = await request(app)
      .post(`/api/v1/lhpp/${sampleLhpp.id}/document`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .attach('file', VALID_PDF, { filename: 'sa.pdf', contentType: 'application/pdf' });
    expect(superAdminUpload.status).toBe(403);
  });
});
