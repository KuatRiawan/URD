import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import JSZip from 'jszip';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { pool, query } from '../database/pool.js';
import { generateBapPdfBuffer } from '../services/pdf-generator.js';
import { generateBapDocxBuffer, generateLhppDocxBuffer } from '../services/docx-generator.js';
import { fetchFullLhppContext } from '../modules/lhpp/routes.js';
import { isDocxTemplateCompatibleWithUnit } from '../services/lhpp-template-service.js';

async function extractPdfText(pdfBuffer) {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const pdfjsPath = pathToFileURL(
    path.resolve(testDir, '../../../frontend/node_modules/pdfjs-dist/legacy/build/pdf.mjs')
  ).href;
  const pdfjs = await import(pdfjsPath);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBuffer), verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    pages.push(tc.items.map((it) => it.str).join(' '));
  }
  return pages.join(' ').replace(/\s+/g, ' ').trim();
}

describe('BAP Notes, Editable Date, Official Template Alignment & LHPP Template Compatibility', () => {
  let adminToken;
  let inspectorToken;
  let inspectorId;
  let clientId;
  let objectId;
  let orderId;
  let inspectionId;
  let bapId;
  const tag = `BAPREG-${Date.now()}`;

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin.sistem@upayariksadaya.com', password: 'TestPassURD2026!' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.accessToken;

    const inspLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ahlik3.paa@upayariksadaya.com', password: 'TestPassURD2026!' });
    expect(inspLogin.status).toBe(200);
    inspectorToken = inspLogin.body.accessToken;
    inspectorId = inspLogin.body.user.id;

    const catRes = await query("SELECT id FROM object_categories WHERE code = 'PAA' LIMIT 1");
    const catId = catRes.rows[0].id;
    const tplRes = await query(
      `SELECT v.id FROM inspection_template_versions v
       JOIN inspection_templates t ON t.id = v.template_id
       WHERE t.category_id = $1 AND v.status = 'AKTIF'
       ORDER BY v.version DESC LIMIT 1`,
      [catId]
    );
    const tplVerId = tplRes.rows[0].id;

    const cRes = await query(
      `INSERT INTO clients (name, address, phone)
       VALUES ($1, 'Jl. Uji Regresi No. 10, Bekasi', '021-5550101')
       RETURNING id`,
      [`PT Uji BAP ${tag}`]
    );
    clientId = cRes.rows[0].id;

    const oRes = await query(
      `INSERT INTO test_objects (client_id, category_id, name, serial_number, capacity, install_location)
       VALUES ($1, $2, 'Overhead Crane', $3, '10 Ton', 'Workshop A')
       RETURNING id`,
      [clientId, catId, `SN-${tag}`]
    );
    objectId = oRes.rows[0].id;

    const ordRes = await query(
      `INSERT INTO orders (order_no, po_number, client_id, service_type, source, status, created_by)
       VALUES ($1, $2, $3, 'PEMERIKSAAN_BERKALA', 'LANGSUNG', 'DIJADWALKAN', $4)
       RETURNING id`,
      [`ORD-${tag}`, `PO-${tag}`, clientId, inspectorId]
    );
    orderId = ordRes.rows[0].id;

    await query(
      `INSERT INTO order_objects (order_id, object_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [orderId, objectId]
    );

    const inspRes = await query(
      `INSERT INTO inspections (order_id, object_id, template_version_id, inspector_id, status)
       VALUES ($1, $2, $3, $4, 'DRAF')
       RETURNING id`,
      [orderId, objectId, tplVerId, inspectorId]
    );
    inspectionId = inspRes.rows[0].id;

    // Simulasi bug lama: document_data.notes = "" terlanjur tersimpan saat BAP dibuat
    const bapRes = await query(
      `INSERT INTO bap_documents (
         bap_no, inspection_id, order_id, object_id, status, inspection_date,
         scope_items, notes, inspector_signer_name, client_signer_name, document_data, created_by
       )
       VALUES ($1, $2, $3, $4, 'DRAF', '2026-12-30',
               '["Pemeriksaan Visual","Uji Fungsi"]'::jsonb,
               NULL, 'Heru Dwi Cahyono', 'Kuat Riawan',
               '{"notes":"","object_name":"Overhead Crane"}'::jsonb,
               $5)
       RETURNING id`,
      [`BAP-${tag}`, inspectionId, orderId, objectId, inspectorId]
    );
    bapId = bapRes.rows[0].id;
  });

  afterAll(async () => {
    if (bapId) await query('DELETE FROM bap_revisions WHERE bap_id = $1', [bapId]);
    if (bapId) await query('DELETE FROM bap_documents WHERE id = $1', [bapId]);
    if (inspectionId) await query('DELETE FROM inspections WHERE id = $1', [inspectionId]);
    if (orderId) await query('DELETE FROM order_objects WHERE order_id = $1', [orderId]);
    if (orderId) await query('DELETE FROM orders WHERE id = $1', [orderId]);
    if (objectId) await query('DELETE FROM test_objects WHERE id = $1', [objectId]);
    if (clientId) await query('DELETE FROM clients WHERE id = $1', [clientId]);
  });

  it('persists Inspector BAP notes and edited inspectionDate without document_data.notes masking or UTC shift', async () => {
    const saveRes = await request(app)
      .put(`/api/v1/bap/${bapId}/draft`)
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({
        inspectionDate: '2026-12-22',
        scopeItems: ['Pemeriksaan Visual', 'Uji Fungsi', 'Uji Beban'],
        isCompliant: null,
        conclusion: null,
        inspectionNotes: 'Catatan lapangan wajib tersimpan dan tampil di BAP.',
        documentData: {
          object_name: 'Overhead Crane',
          notes: '' // even if legacy payload sent empty notes in documentData
        }
      });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.bap.notes).toBe('Catatan lapangan wajib tersimpan dan tampil di BAP.');
    expect(saveRes.body.bap.inspection_notes).toBe('Catatan lapangan wajib tersimpan dan tampil di BAP.');
    expect(saveRes.body.bap.inspection_date).toBe('2026-12-22');
    expect(saveRes.body.bap.document_data.notes).toBeUndefined();

    const getRes = await request(app)
      .get(`/api/v1/bap/${bapId}`)
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.bap.notes).toBe('Catatan lapangan wajib tersimpan dan tampil di BAP.');
    expect(getRes.body.bap.inspection_notes).toBe('Catatan lapangan wajib tersimpan dan tampil di BAP.');
    expect(getRes.body.bap.inspection_date).toBe('2026-12-22');

    const pdf = await request(app)
      .get(`/api/v1/bap/${bapId}/pdf`)
      .set('Authorization', `Bearer ${inspectorToken}`)
      .expect(200);
    expect(await extractPdfText(pdf.body)).toContain('Catatan lapangan wajib tersimpan dan tampil di BAP.');


    // Clearing notes sets notes back to empty cleanly
    const clearRes = await request(app)
      .put(`/api/v1/bap/${bapId}/draft`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inspectionDate: '2026-12-22',
        scopeItems: ['Pemeriksaan Visual'],
        notes: ''
      });
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.bap.notes).toBe('');
    expect(clearRes.body.bap.inspection_notes).toBe('');
  });

  it('renders BAP PDF and DOCX matching the official URD paper template (bidang heading, no (PAA), no TTD timestamp, exact prose)', async () => {
    const sampleBap = {
      bap_no: `BAP-${tag}`,
      inspection_date: '2026-12-22',
      category_code: 'PAA',
      category_name: 'Pesawat Angkat dan Angkut',
      object_name: 'Overhead Crane',
      client_name: 'PT Uji BAP Resmi',
      client_address: 'Jl. Jababeka III No. 10 Bekasi',
      manufacturer: 'Konecranes',
      manufacture_year: '2022',
      serial_number: `SN-${tag}`,
      capacity: '10 Ton',
      install_location: 'Gudang Utama',
      scope_items: ['Pemeriksaan Visual', 'Uji Fungsi'],
      conclusion: null,
      notes: 'Periksa limit switch hoist sebelum uji beban.',
      inspector_signer_name: 'Heru Dwi Cahyono',
      inspector_signed_at: '2026-12-30T02:36:00.000Z',
      client_signer_name: 'Kuat Riawan',
      client_signed_at: '2026-12-31T02:02:00.000Z'
    };

    const pdfBuf = await generateBapPdfBuffer(sampleBap);
    const pdfText = await extractPdfText(pdfBuf);
    expect(pdfText).toContain('BERITA ACARA RIKSA UJI');
    expect(pdfText).toContain('PESAWAT ANGKAT DAN ANGKUT');
    expect(pdfText).toContain('Selasa, Tanggal 22 Bulan Desember Tahun 2026');
    expect(pdfText).toContain('telah dilaksanakan pekerjaan pemeriksaan dan pengujian (riksa uji)');
    expect(pdfText).toContain('Overhead Crane');
    expect(pdfText).not.toContain('Overhead Crane (PAA)');
    expect(pdfText).not.toContain('TTD:');
    expect(pdfText).not.toContain('Kesimpulan teknis definitif sedang menunggu');
    expect(pdfText).not.toContain('Berita acara disiapkan/ditandatangani di lapangan');
    expect(pdfText).toContain('Periksa limit switch hoist sebelum uji beban.');
    expect(pdfText).toContain('tanpa ada pengaruh dari pihak manapun.');

    const docxBuf = await generateBapDocxBuffer(sampleBap);
    const docxZip = await JSZip.loadAsync(docxBuf);
    const docxXml = await docxZip.file('word/document.xml').async('string');
    const docxText = docxXml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    expect(docxText).toContain('BERITA ACARA RIKSA UJI');
    expect(docxText).toContain('PESAWAT ANGKAT DAN ANGKUT');
    expect(docxText).toContain('Selasa, Tanggal 22 Bulan Desember Tahun 2026');
    expect(docxText).not.toContain('Overhead Crane (PAA)');
    expect(docxText).not.toContain('Ditandatangani:');
    expect(docxText).not.toContain('DITANDATANGANI SECARA ELEKTRONIK');
    expect(docxText).not.toContain('Kesimpulan teknis definitif sedang menunggu');
    expect(docxText).not.toContain('Berita acara disiapkan/ditandatangani di lapangan');
    expect(docxText).toContain('Periksa limit switch hoist sebelum uji beban.');

    // Empty notes leaves no forced boilerplate sentence
    const emptyNotePdf = await extractPdfText(await generateBapPdfBuffer({ ...sampleBap, notes: '' }));
    expect(emptyNotePdf).not.toContain('Berita acara disiapkan/ditandatangani di lapangan');
    expect(emptyNotePdf).not.toContain('Pemeriksaan dan pengujian telah dilaksanakan sesuai standar K3.');
  });

  it('keeps the end of a long Inspector note in the BAP PDF', async () => {
    const pdf = await generateBapPdfBuffer({
      bap_no: 'BAP-QA-001',
      object_name: 'Overhead Crane',
      notes: 'Catatan pemeriksaan lanjutan. '.repeat(105) + 'AKHIR CATATAN REGRESI'
    });
    expect(await extractPdfText(pdf)).toContain('AKHIR CATATAN REGRESI');
  });

  it('keeps the matching group template when exporting a crane report', async () => {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const {rows: [group]} = await db.query("SELECT id, domain_code FROM equipment_groups WHERE domain_code='PAPA' LIMIT 1");
      await db.query('UPDATE test_objects SET equipment_group_id=$1 WHERE id=$2', [group.id, objectId]);
      const {rows: [template]} = await db.query(
        'INSERT INTO lhpp_templates(code,name,domain_code,equipment_group_id) VALUES ($1,$2,$3,$4) RETURNING id',
        [tag, 'QA Crane Group', group.domain_code, group.id]
      );
      const {rows: [file]} = await db.query(
        `INSERT INTO file_attachments(owner_type,owner_id,original_name,mime_type,size_bytes,storage_key)
        VALUES ('LHPP_TEMPLATE_DOCX', $1, 'QA Crane.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 1, $2)
        RETURNING id`,
        [template.id, tag + '.docx']
      );
      const {rows: [version]} = await db.query(
        `INSERT INTO lhpp_template_versions(template_id,version_number,version_code,title,docx_template_file_id)
        VALUES ($1,1,'QA','QA Crane Group',$2) RETURNING id`,
        [template.id, file.id]
      );
      await db.query('UPDATE lhpp_templates SET active_version_id=$1 WHERE id=$2',[version.id, template.id]);
      const {rows: [report]} = await db.query(
        'INSERT INTO lhpp_documents(inspection_id,template_version_id) VALUES ($1,$2) RETURNING id',
        [inspectionId, version.id]
      );
      const templateKey = tag + '.docx';
      expect((await fetchFullLhppContext(db, report.id)).template_docx_storage_key).toBe(templateKey);

      await db.query('UPDATE lhpp_documents SET template_version_id=NULL WHERE id=$1', [report.id]);
      expect((await fetchFullLhppContext(db, report.id)).template_docx_storage_key).toBe(templateKey);
    } finally {
      await db.query('ROLLBACK');
      db.release();
    }
  });

  it('prevents Forklift DOCX template from matching Overhead Crane and generates clean Overhead Crane LHPP DOCX', async () => {
    const forkliftTplRow = {
      code: 'TPL-LHPP-PAPA-FORKLIFT-ASLI-FORKLIFT',
      name: 'LHPP Forklift',
      template_docx_file_name: 'LHPP-Forklift.docx',
      equipment_type_id: 'a1000000-0000-0000-0000-000000000001',
      equipment_name_id: 'a1000000-0000-0000-0000-000000000001',
      equipment_group_id: null,
      equipment_subtype_id: null
    };
    expect(isDocxTemplateCompatibleWithUnit(forkliftTplRow, { objectName: 'Overhead Crane', equipmentTypeId: null })).toBe(false);
    expect(isDocxTemplateCompatibleWithUnit(forkliftTplRow, { objectName: 'Forklift', equipmentTypeId: null })).toBe(true);
    expect(isDocxTemplateCompatibleWithUnit(forkliftTplRow, { objectName: 'Overhead Crane', equipmentTypeId: 'a1000000-0000-0000-0000-000000000099' })).toBe(false);
    expect(isDocxTemplateCompatibleWithUnit({ code: 'TPL-GENERIC-PAA', name: 'LHPP Umum PAA' }, { objectName: 'Overhead Crane' })).toBe(true);

    const craneDocxBuf = await generateLhppDocxBuffer({
      lhpp_no: 'DRAF',
      order_no: 'ORD/202612/0012',
      category_code: 'PAA',
      category_name: 'Pesawat Angkat dan Angkut',
      object_name: 'Overhead Crane',
      client_name: 'PT Jotun',
      client_address: 'Jl. Jababeka Bekasi',
      serial_number: 'OC-2026-01',
      capacity: '10 Ton',
      install_location: 'Workshop 2',
      inspection_date: '2026-12-29',
      inspector_name: 'Heru Dwi Cahyono',
      results: [],
      findings: [],
      photos: []
    });
    const zip = await JSZip.loadAsync(craneDocxBuf);
    const xml = await zip.file('word/document.xml').async('string');
    const text = xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    expect(text).toContain('Overhead Crane');
    expect(text).toContain('PT Jotun');
    expect(text).not.toContain('PT PANATA JAYA MANDIRI');
    expect(text).not.toContain('PENGUKURAN DEFLEKSI PADA FORK');
  });
});
