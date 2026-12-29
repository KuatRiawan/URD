import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { saveUploadedFile } from '../storage/file-storage.js';
import { generateLhppDocxBuffer } from '../services/docx-generator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_ASSET_DIR = path.resolve(__dirname, '../assets/forklift-template');

// 1x1 PNG valid image buffer for lightweight signature/icon tests
const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const REAL_PHOTO_FILES = Array.from({ length: 20 }, (_, i) => {
  const num = String(i + 1).padStart(2, '0');
  const names = fs.readdirSync(TEMPLATE_ASSET_DIR).filter((f) => f.startsWith(`foto_${num}_`));
  return path.join(TEMPLATE_ASSET_DIR, names[0]);
});

function extractDocxXml(docxBuffer) {
  const tmpPath = path.join('/tmp', `urd-test-${Date.now()}-${Math.random().toString(36).slice(2)}.docx`);
  fs.writeFileSync(tmpPath, docxBuffer);
  try {
    const xml = execFileSync('unzip', ['-p', tmpPath, 'word/document.xml'], {
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024
    });
    const files = execFileSync('unzip', ['-Z1', tmpPath], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    return { xml, files };
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  }
}

function assertAllEightChaptersInOrder(xml) {
  const markers = [
    'I. DATA UMUM',
    'II. DATA TEKNIS',
    'III. PEMERIKSAAN VISUAL &amp; FUNGSI',
    'IV. PEMERIKSAAN DENGAN MESIN HIDUP',
    'V.   PENGUJIAN',
    'VI.   KESIMPULAN',
    'VII.   SYARAT - SYARAT',
    'VIII.   DOKUMENTASI'
  ];
  let lastIdx = -1;
  for (const m of markers) {
    const idx = xml.indexOf(m);
    expect(idx, `Chapter marker "${m}" must exist in DOCX XML`).toBeGreaterThan(-1);
    expect(idx, `Chapter marker "${m}" must appear after previous chapter`).toBeGreaterThan(lastIdx);
    lastIdx = idx;
  }
}

function assertCleanDocxXmlFormatting(xml) {
  // No raw newline characters collapsed inside Word <w:t> elements
  const textRuns = [...xml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)];
  const withNewlines = textRuns.filter((m) => /[\r\n]/.test(m[1]));
  expect(
    withNewlines.map((m) => m[1]),
    'DOCX <w:t> elements must never contain raw newline characters (use <w:p> or <w:br/>)'
  ).toEqual([]);

  // Fixed table layout must be declared
  expect(xml).toContain('w:tblLayout w:type="fixed"');
}

describe('8-Chapter LHPP DOCX Generation (Template-First & Dynamic BAB VIII)', () => {
  it('generates a complete 8-chapter Forklift DOCX with 20 real photos across custom categories, proportional images, and clean XML', async () => {
    const docCategories = [
      { id: 'cat-unit', title: '1. Tampak Unit Keseluruhan', displayOrder: 0 },
      { id: 'cat-fork', title: '2. Pemeriksaan Mast & Fork', displayOrder: 1 },
      { id: 'cat-hidrolik', title: '3. Sistem Hidrolik & Mesin', displayOrder: 2 },
      { id: 'cat-uji', title: '4. Dokumentasi Pengujian Beban', displayOrder: 3 }
    ];

    const customCaptions = [
      'Tampak depan unit forklift sebelum pemeriksaan',
      'Tampak samping kanan rangka dan ban',
      'Kondisi garpu dan pengait mast',
      'Plat nama identitas pabrikan unit',
      'Kondisi ban depan sisi kiri',
      'Kondisi ban belakang kemudi kanan',
      'Pemeriksaan keseluruhan alur tapak ban',
      'Pengujian NDT Magnetic Particle pada garpu',
      'Lampu penerangan kerja depan menyala',
      'Struktur pelindung atas operator (overhead guard)',
      'Kondisi jok dan sabuk pengaman operator',
      'Tuas kontrol pengangkatan dan kemiringan',
      'Silinder hidrolik lifting posisi naik',
      'Silinder hidrolik tilting bebas kebocoran',
      'Kompartemen mesin diesel dalam keadaan bersih',
      'Radiator dan selang pendingin mesin',
      'Uji fungsi pergerakan garpu tanpa beban',
      'Uji nyala lampu sein dan klakson mundur',
      'Pengujian beban angkat dengan beban uji',
      'Penempelan stiker tanda layak riksa uji'
    ];

    const photos = REAL_PHOTO_FILES.map((filePath, idx) => ({
      id: `p-${idx + 1}`,
      docCategoryId: docCategories[Math.floor(idx / 5)].id,
      displayOrder: idx % 5,
      caption: customCaptions[idx],
      buffer: fs.readFileSync(filePath)
    }));
    // Add a duplicate ID to verify deduplication guard
    photos.push({
      id: 'p-1',
      docCategoryId: 'cat-unit',
      caption: 'Duplikat yang harus diabaikan',
      buffer: SAMPLE_PNG_BUFFER
    });

    const buf = await generateLhppDocxBuffer({
      po_number: 'PO-URD-2026-088',
      client_name: 'PT Industri Nusantara',
      client_address: 'Kawasan Industri Cikarang Blok B2',
      user_name: 'Plant 2 Cikarang',
      user_address: 'Jl. Jababeka Raya No. 12',
      pic_name: 'Bapak Hendra',
      install_location: 'Gudang Logistik Utama',
      object_name: 'Forklift Diesel 3 Ton',
      equipment_type_name: 'Forklift Counterbalance',
      category_code: 'PAA',
      category_name: 'Pesawat Angkat dan Pesawat Angkut',
      serial_number: 'FL-2026-0091',
      brand: 'Toyota',
      model: '8FD30',
      manufacture_year: 2022,
      capacity: '3000',
      capacity_unit: 'kg',
      inspection_type_name: 'Pemeriksaan Berkala',
      inspected_at: '2026-12-08',
      inspector_name: 'Ir. Ahmad Fauzi',
      inspector_skp_no: 'SKP.560/PAA/2025',
      inspector_signature: SAMPLE_PNG_BUFFER,
      conclusion: null,
      results: [],
      findings: [],
      docCategories,
      photos
    });

    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.subarray(0, 2).toString()).toBe('PK');

    const { xml, files } = extractDocxXml(buf);
    assertAllEightChaptersInOrder(xml);
    assertCleanDocxXmlFormatting(xml);

    // BAB I PO & unit data populated
    expect(xml).toContain('PO-URD-2026-088');
    expect(xml).toContain('PT Industri Nusantara');
    expect(xml).toContain('Plant 2 Cikarang');
    expect(xml).toContain('Bapak Hendra');
    expect(xml).toContain('FL-2026-0091');
    expect(xml).toContain('Toyota / 8FD30');

    // BAB II-V official Forklift tables present & NOT fabricated
    expect(xml).toContain('SPESIFIKASI');
    expect(xml).toContain('PENGGERAK');
    expect(xml).toContain('Kerangka');
    expect(xml).toContain('Dinamo starter');
    expect(xml).toContain('Kebocoran-kebocoran :');
    expect(xml).toContain('Suara berisik pada tutup pelindung');
    expect(xml).toContain('MAGNETIC PARTICLE INSPECTION');
    expect(xml).toContain('PENGUKURAN DEFLEKSI PADA FORK');
    expect(xml).not.toContain('No Indication');
    expect(xml).not.toContain('>ACC<');
    expect(xml).not.toContain('dengan keadaan Normal dan Baik');

    // BAB VI does NOT fabricate passing conclusion
    expect(xml).toContain('dinyatakan .........................................');

    // BAB VIII contains all 20 manual captions in order WITHOUT printing category headers
    const bab8Xml = xml.slice(xml.indexOf('VIII.   DOKUMENTASI'));
    expect(bab8Xml).toContain('w:cantSplit');
    for (const cat of docCategories) {
      const escapedTitle = cat.title.replace(/&/g, '&amp;');
      expect(bab8Xml, `Category header "${cat.title}" must NOT be printed in BAB VIII`).not.toContain(escapedTitle);
    }
    let lastCapPos = -1;
    for (let i = 0; i < customCaptions.length; i += 1) {
      const cap = customCaptions[i];
      const capIdx = bab8Xml.indexOf(cap);
      expect(capIdx, `Caption "${cap}" must exist in BAB VIII`).toBeGreaterThan(lastCapPos);
      lastCapPos = capIdx;
      // Verify caption appears BEFORE a <w:drawing> following it (no photo above caption)
      const nextDrawingIdx = bab8Xml.indexOf('<w:drawing>', capIdx);
      expect(nextDrawingIdx, `Image drawing must follow caption "${cap}"`).toBeGreaterThan(capIdx);
    }
    expect(xml).not.toContain('Duplikat yang harus diabaikan');

    // Proportional image extents (varied dimensions, positive EMU)
    const extents = [...bab8Xml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].map((m) => ({
      cx: Number(m[1]),
      cy: Number(m[2])
    }));
    expect(extents.length).toBeGreaterThanOrEqual(20);
    for (const ext of extents) {
      expect(ext.cx).toBeGreaterThan(0);
      expect(ext.cy).toBeGreaterThan(0);
    }

    // Embedded media count should include the 20 BAB VIII images + cover/diagram/SKP/sig
    const mediaFiles = files.filter((f) => f.startsWith('word/media/'));
    expect(mediaFiles.length).toBeGreaterThanOrEqual(20);
  });

  it('generates equipment-specific 8-chapter DOCX for every non-forklift equipment domain without fixed photo categories', async () => {
    const imgBuf = fs.readFileSync(REAL_PHOTO_FILES[0]);
    const cases = [
      {
        name: 'Crane (PAA)',
        payload: { category_code: 'PAA', domain_code: 'PAPA', object_name: 'Overhead Crane 10 Ton' },
        expectedTechnical: 'Kapasitas Angkat Aman (SWL)',
        expectedTest: 'Pengujian Beban Dinamis'
      },
      {
        name: 'Bejana Tekan (PUBT)',
        payload: { category_code: 'PUBT', domain_code: 'PUBT', object_name: 'Air Pressure Tank 1000L' },
        expectedTechnical: 'Tekanan Desain (Design Pressure)',
        expectedTest: 'Ultrasonic Wall Thickness'
      },
      {
        name: 'Mesin Produksi (PTP)',
        payload: { category_code: 'PTP', domain_code: 'PTP', object_name: 'Mesin Produksi Panel' },
        expectedTechnical: 'Kecepatan Putaran Nominal',
        expectedTest: 'Tingkat Kebisingan'
      },
      {
        name: 'Motor Diesel (PTP)',
        payload: { category_code: 'PTP', domain_code: 'PTP', object_name: 'Motor Diesel Genset 500 kVA' },
        expectedTechnical: 'Kecepatan Putaran Nominal',
        expectedTest: 'Tingkat Kebisingan'
      },
      {
        name: 'Instalasi Penyalur Petir (IPP)',
        payload: { category_code: 'IPP', domain_code: 'ILPP', object_name: 'Instalasi Penyalur Petir ESE' },
        expectedTechnical: 'Radius Proteksi',
        expectedTest: 'Earth Grounding Resistance Test'
      },
      {
        name: 'Instalasi Listrik (LIS)',
        payload: { category_code: 'LIS', domain_code: 'ILPP', object_name: 'Panel LVMDP Instalasi Listrik' },
        expectedTechnical: 'Tipe &amp; Rating Pemutus Utama',
        expectedTest: 'Tahanan Isolasi'
      },
      {
        name: 'Fire Alarm (IPK)',
        payload: { category_code: 'IPK', domain_code: 'IPK', object_name: 'Sistem Fire Alarm MCFA' },
        expectedTechnical: 'Merk &amp; Tipe Panel MCFA',
        expectedTest: 'Smoke Detector'
      },
      {
        name: 'Elevator (LE)',
        payload: { category_code: 'LE', domain_code: 'ELEVATOR_ESKALATOR', object_name: 'Passenger Elevator 1000 kg' },
        expectedTechnical: 'Kecepatan Nominal',
        expectedTest: 'Uji Governor'
      }
    ];

    for (const c of cases) {
      const buf = await generateLhppDocxBuffer({
        po_number: 'PO-TEST-8BAB',
        general_data: {item_no:'TAG-UNIT-01'},
        client_name: 'PT Klien Uji Coba',
        serial_number: 'SN-TEST-01',
        inspector_name: 'Ir. Pemeriksa K3',
        inspector_signature: SAMPLE_PNG_BUFFER,
        conclusion: null,
        results: [],
        docCategories: [{ id: 'cat-1', title: 'Foto Kondisi Lapangan', displayOrder: 0 }],
        photos: [
          {
            id: 'img-1',
            docCategoryId: 'cat-1',
            displayOrder: 0,
            caption: 'Foto unit keseluruhan dari sisi depan',
            buffer: imgBuf
          }
        ],
        ...c.payload
      });
      const { xml } = extractDocxXml(buf);
      assertAllEightChaptersInOrder(xml);
      assertCleanDocxXmlFormatting(xml);
      expect(xml).toContain('TAG-UNIT-01');
      expect(xml).toContain('NO. DRAF');
      expect(xml).not.toContain('NO. PO-TEST-8BAB');
      if (c.payload.category_code !== 'PAA') {
        expect(xml).not.toContain('>Kapasitas Angkat<');
      }
      if (c.payload.category_code !== 'LE') {
        expect(xml).toContain('SKP ' + c.payload.category_code + ' 1');
        expect(xml).toContain('SKP ' + c.payload.category_code + ' 2');
      }
      expect(xml, `${c.name} technical table`).toContain(c.expectedTechnical);
      expect(xml, `${c.name} test table`).toContain(c.expectedTest);
      expect(xml, `${c.name} conclusion blank`).toContain('dinyatakan .........................................');
      expect(xml, `${c.name} no category header`).not.toContain('Foto Kondisi Lapangan');
      expect(xml, `${c.name} photo mapped`).toContain('Foto unit keseluruhan dari sisi depan');
    }
  });

  it('completes full 2-tab dynamic category/photo E2E workflow with 20 photos, saved signature reuse, PO isolation, and Office handoff', async () => {
    const pickUser = async (roleCode) => {
      const { rows } = await query(
        `SELECT id, full_name, role AS role_code, signature_file_id
         FROM users
         WHERE role = $1 AND is_active = true LIMIT 1`,
        [roleCode]
      );
      return rows[0];
    };

    const { rows: catRows } = await query("SELECT id FROM object_categories WHERE code = 'PAA' LIMIT 1");
    const categoryId = catRows[0].id;

    const { rows: compInspRows } = await query(
      `SELECT u.id, u.full_name, u.role AS role_code, u.signature_file_id
       FROM users u
       JOIN inspector_competencies ic ON ic.inspector_id = u.id
       WHERE u.role IN ('AHLI_K3', 'INSPECTOR') AND u.is_active = true
         AND ic.category_id = $1 AND ic.valid_until >= '2027-12-01'
       LIMIT 1`,
      [categoryId]
    );
    const inspector = compInspRows[0] || (await pickUser('AHLI_K3')) || (await pickUser('INSPECTOR'));
    if (inspector && !compInspRows[0]) {
      await query(
        `INSERT INTO inspector_competencies (inspector_id, category_id, certificate_no, valid_until)
         VALUES ($1, $2, $3, '2028-12-31')
         ON CONFLICT DO NOTHING`,
        [inspector.id, categoryId, `SKP-TEST-8BAB-${Date.now()}`]
      );
    }
    const adminKantor = await pickUser('ADMIN_KANTOR');
    const marketing = await pickUser('MARKETING');
    const pimpinan = await pickUser('PIMPINAN');
    expect(inspector).toBeTruthy();
    expect(adminKantor).toBeTruthy();

    const makeToken = (u, role) =>
      jwt.sign({ sub: u.id, role, fullName: u.full_name, tokenVersion: 1 }, env.jwtSecret, { expiresIn: '1h' });

    const inspToken = makeToken(inspector, inspector.role_code);
    const adminToken = makeToken(adminKantor, 'ADMIN_KANTOR');
    const mktToken = makeToken(marketing, 'MARKETING');
    const pimpToken = makeToken(pimpinan, 'PIMPINAN');

    const origSigFileId = inspector.signature_file_id;
    let tempSigId = null;

    try {
      // 1. Create client + Forklift unit + PO + approved schedule + assign inspector
      const suffix = Date.now();
      const clientRes = await request(app)
        .post('/api/v1/clients')
        .set({ Authorization: `Bearer ${mktToken}` })
        .send({ name: `PT Uji Alur 2Tab ${suffix}`, address: 'Jl. Industri Raya No. 88, Bekasi' });
      expect(clientRes.status).toBe(201);
      const clientId = clientRes.body.client.id;

      const origSerial = `FL-ORIG-${suffix}`;
      const poNo = `PO-2TAB-${suffix}`;
      const orderRes = await request(app)
        .post('/api/v1/orders')
        .set({ Authorization: `Bearer ${mktToken}` })
        .send({
          bookingDocumentType: 'PO_SP',
          inspectionTypeCode: 'BERKALA',
          clientId,
          poNumber: poNo,
          poDate: '2026-12-01',
          validFrom: '2026-12-01',
          validUntil: '2027-11-30',
          serviceType: 'PEMERIKSAAN_BERKALA',
          source: 'DOKUMEN_PO',
          units: [
            {
              categoryId,
              name: 'Forklift Diesel 3 Ton',
              brand: 'Komatsu',
              model: 'FD30T',
              serialNumber: origSerial,
              manufactureYear: 2021,
              capacity: '3000',
              capacityUnit: 'kg',
              installLocation: 'Gudang Lama'
            }
          ]
        });
      expect(orderRes.status, JSON.stringify(orderRes.body)).toBe(201);
      const orderId = orderRes.body.order.id;

      const orderDetail = await request(app)
        .get(`/api/v1/orders/${orderId}`)
        .set({ Authorization: `Bearer ${mktToken}` });
      expect(orderDetail.status).toBe(200);
      const objectId = orderDetail.body.objects[0].id;

      const dayOffset = (Math.floor(Date.now() / 1000) % 250) + 10;
      const schedStart = new Date(Date.UTC(2026, 11, 1 + dayOffset, 8, 0, 0)).toISOString();
      const schedEnd = new Date(Date.UTC(2026, 11, 1 + dayOffset, 17, 0, 0)).toISOString();
      const actCreate = await request(app)
        .post(`/api/v1/orders/${orderId}/activities`)
        .set({ Authorization: `Bearer ${mktToken}` })
        .send({
          objectId,
          inspectionTypeCode: 'BERKALA',
          plannedStartAt: schedStart,
          plannedEndAt: schedEnd
        });
      expect(actCreate.status, JSON.stringify(actCreate.body)).toBe(201);
      const activityId = actCreate.body.activity.id;

      // Jalur persetujuan jadwal sudah dihapus — jadwal langsung aktif tanpa persetujuan
      const approveRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities/${activityId}/approval`)
        .set({ Authorization: `Bearer ${pimpToken}` })
        .send({ decision: 'DISETUJUI' });
      expect(approveRes.status).toBe(404);

      const assignRes = await request(app)
        .post(`/api/v1/orders/${orderId}/activities/${activityId}/assign`)
        .set({ Authorization: `Bearer ${mktToken}` })
        .send({ inspectorId: inspector.id });
      expect(assignRes.status).toBe(200);

      // 2. Start inspection
      const startRes = await request(app)
        .post('/api/v1/inspections/start')
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ orderId, objectId, activityId });
      expect([200, 201]).toContain(startRes.status);
      const inspectionId = startRes.body.inspection.id;

      // 3. Edit BAB I generalData WITHOUT mutating PO or test_objects
      const draftRes = await request(app)
        .put(`/api/v1/inspections/${inspectionId}/draft`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({
          workPhase: 'FIELD',
          generalData: {
            install_location: 'Gudang Ekspedisi Baru',
            pic_name: 'Ibu Sari K3',
            usage_purpose: 'Angkat Muatan Logistik Pallet'
          }
        });
      expect(draftRes.status).toBe(200);

      const { rows: objCheck } = await query('SELECT serial_number, install_location FROM test_objects WHERE id = $1', [
        objectId
      ]);
      expect(objCheck[0].serial_number).toBe(origSerial);
      expect(objCheck[0].install_location).toBe('Gudang Lama');

      // 4. Dynamic category CRUD & reorder
      const catARes = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/doc-categories`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ title: 'Tampak Unit Awal' });
      expect(catARes.status).toBe(201);
      const catAId = catARes.body.category.id;

      const catBRes = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/doc-categories`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ title: 'Pemeriksaan Fork' });
      expect(catBRes.status).toBe(201);
      const catBId = catBRes.body.category.id;

      const catTempRes = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/doc-categories`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ title: 'Kategori Sementara' });
      expect(catTempRes.status).toBe(201);
      const catTempId = catTempRes.body.category.id;

      // Rename category A
      const renameA = await request(app)
        .patch(`/api/v1/inspections/${inspectionId}/doc-categories/${catAId}`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ title: 'Tampak Unit Forklift' });
      expect(renameA.status).toBe(200);
      expect(renameA.body.category.title).toBe('Tampak Unit Forklift');

      // Reorder B before A
      const reorderCats = await request(app)
        .patch(`/api/v1/inspections/${inspectionId}/doc-categories/reorder`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ orderedIds: [catBId, catAId, catTempId] });
      expect(reorderCats.status).toBe(200);

      // Upload a photo WITHOUT caption -> must stay empty '' (no auto-caption!)
      const noCapUpload = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/photos`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .field('docCategoryId', catTempId)
        .attach('photo', SAMPLE_PNG_BUFFER, { filename: 'IMG_20261208_112233.png', contentType: 'image/png' });
      expect(noCapUpload.status).toBe(201);
      expect(noCapUpload.body.photo.caption).toBe('');
      expect(noCapUpload.body.photo.orderId).toBe(orderId);
      expect(noCapUpload.body.photo.objectId).toBe(objectId);
      expect(noCapUpload.body.photo.activityId).toBe(activityId);

      // Delete temporary category -> soft-deletes only catTemp & its photo, preserves catA & catB
      const delTemp = await request(app)
        .delete(`/api/v1/inspections/${inspectionId}/doc-categories/${catTempId}`)
        .set({ Authorization: `Bearer ${inspToken}` });
      expect(delTemp.status).toBe(200);

      // Restore order A then B
      await request(app)
        .patch(`/api/v1/inspections/${inspectionId}/doc-categories/reorder`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ orderedIds: [catAId, catBId] });

      // Add 2 more dynamic categories (total 4 custom categories) & upload 20 real photos (3 + 7 + 5 + 5 = 20, includes odd counts)
      const catCRes = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/doc-categories`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ title: 'Komponen Hidrolik & Mesin' });
      expect(catCRes.status).toBe(201);
      const catCId = catCRes.body.category.id;

      const catDRes = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/doc-categories`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ title: 'Pengujian & Stiker' });
      expect(catDRes.status).toBe(201);
      const catDId = catDRes.body.category.id;

      const categoryDistribution = [
        ...Array(3).fill(catAId),
        ...Array(7).fill(catBId),
        ...Array(5).fill(catCId),
        ...Array(5).fill(catDId)
      ];

      const uploadedPhotos = [];
      for (let i = 0; i < 20; i += 1) {
        const res = await request(app)
          .post(`/api/v1/inspections/${inspectionId}/photos`)
          .set({ Authorization: `Bearer ${inspToken}` })
          .field('docCategoryId', categoryDistribution[i])
          .attach('photo', fs.readFileSync(REAL_PHOTO_FILES[i]), {
            filename: `upload_${i + 1}.jpg`,
            contentType: 'image/jpeg'
          });
        expect(res.status, `Upload photo ${i + 1} failed`).toBe(201);
        expect(res.body.photo.caption).toBe(''); // Never auto-captioned
        uploadedPhotos.push(res.body.photo);
      }

      // Edit caption on uploaded photos and test in-place replace preserving caption, category, & displayOrder
      const manualCaptionFirst = 'Foto 1 manual: Tampak depan forklift';
      const patchCap = await request(app)
        .patch(`/api/v1/inspections/${inspectionId}/photos/${uploadedPhotos[0].id}`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ caption: manualCaptionFirst });
      expect(patchCap.status).toBe(200);
      expect(patchCap.body.photo.caption).toBe(manualCaptionFirst);

      // Update captions on remaining 19 photos
      for (let i = 1; i < uploadedPhotos.length; i += 1) {
        const capText = `Dokumentasi lapangan manual nomor ${i + 1}`;
        const pRes = await request(app)
          .patch(`/api/v1/inspections/${inspectionId}/photos/${uploadedPhotos[i].id}`)
          .set({ Authorization: `Bearer ${inspToken}` })
          .send({ caption: capText });
        expect(pRes.status).toBe(200);
      }

      // Replace photo[0] in-place with another image and confirm caption/category/order preserved + storageKey updated
      const replaceRes = await request(app)
        .put(`/api/v1/inspections/${inspectionId}/photos/${uploadedPhotos[0].id}/replace`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .attach('photo', fs.readFileSync(REAL_PHOTO_FILES[1]), {
          filename: 'replacement.jpg',
          contentType: 'image/jpeg'
        });
      expect(replaceRes.status).toBe(200);
      expect(replaceRes.body.photo.caption).toBe(manualCaptionFirst);
      expect(replaceRes.body.photo.docCategoryId).toBe(catAId);
      expect(replaceRes.body.photo.storageKey).not.toBe(uploadedPhotos[0].storageKey);

      // Reorder photos inside category A (swap index 0 and 1, then restore)
      const catAPhotoIds = [uploadedPhotos[1].id, uploadedPhotos[0].id, uploadedPhotos[2].id];
      const reorderPhotosRes = await request(app)
        .patch(`/api/v1/inspections/${inspectionId}/photos/reorder`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ orderedIds: catAPhotoIds });
      expect(reorderPhotosRes.status).toBe(200);

      // 5. Verify saved profile signature guard & automatic attachment on submit
      await query('UPDATE users SET signature_file_id = NULL WHERE id = $1', [inspector.id]);
      const failSubmitNoSig = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/submit`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({ workPhase: 'FIELD', handoffToWord: true, fieldOnly: true, useSavedSignature: true });
      expect(failSubmitNoSig.status).toBe(400);

      // Save inspector profile signature using production storage service & attach to user
      const sigSaved = await saveUploadedFile({
        buffer: SAMPLE_PNG_BUFFER,
        originalName: 'ttd-profil.png',
        mimeType: 'image/png',
        ownerType: 'USER_SIGNATURE',
        ownerId: inspector.id,
        uploadedBy: inspector.id
      });
      tempSigId = sigSaved.id;
      await query('UPDATE users SET signature_file_id = $1 WHERE id = $2', [tempSigId, inspector.id]);

      // Now submit succeeds and auto-attaches saved profile signature without a 3rd signature tab!
      const submitRes = await request(app)
        .post(`/api/v1/inspections/${inspectionId}/submit`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send({
          workPhase: 'FIELD',
          handoffToWord: true,
          fieldOnly: true,
          useSavedSignature: true,
          generalData: {
            install_location: 'Gudang Ekspedisi Baru',
            pic_name: 'Ibu Sari K3',
            usage_purpose: 'Angkat Muatan Logistik Pallet'
          }
        });
      expect(submitRes.status, JSON.stringify(submitRes.body)).toBe(200);
      expect(submitRes.body.lhpp.status).toBe('DRAF');
      const lhppId = submitRes.body.lhpp.id;

      // 6. Download generated 8-chapter DOCX via HTTP API & verify all 20 photos + BAB I + BAB II-VII blank
      const docxRes = await request(app)
        .get(`/api/v1/inspections/${inspectionId}/lhpp/docx`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .buffer(true)
        .parse((res, cb) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      expect(docxRes.status).toBe(200);
      const { xml } = extractDocxXml(docxRes.body);
      assertAllEightChaptersInOrder(xml);
      assertCleanDocxXmlFormatting(xml);
      expect(xml).toContain(poNo);
      expect(xml).toContain('Gudang Ekspedisi Baru');
      expect(xml).toContain('Ibu Sari K3');
      expect(xml).toContain('Angkat Muatan Logistik Pallet');
      expect(xml).not.toContain('Tampak Unit Forklift');
      expect(xml).not.toContain('Pemeriksaan Fork');
      expect(xml).not.toContain('Komponen Hidrolik &amp; Mesin');
      expect(xml).not.toContain('Pengujian &amp; Stiker');
      expect(xml).toContain(manualCaptionFirst);
      expect(xml).toContain('Dokumentasi lapangan manual nomor 20');
      expect(xml).toContain('dinyatakan .........................................');

      // Also verify /api/v1/lhpp/:lhppId/docx works identically
      const lhppDocxRes = await request(app)
        .get(`/api/v1/lhpp/${lhppId}/docx`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .buffer(true)
        .parse((res, cb) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      expect(lhppDocxRes.status).toBe(200);

      // 7. Inspector uploads completed office Word doc & submits for Admin Kantor review
      const uploadWord = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/document`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .field('caption', 'LHPP lengkap BAB II-VII selesai di kantor')
        .attach('file', docxRes.body, {
          filename: 'LHPP-Selesai-Kantor.docx',
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
      expect(uploadWord.status).toBe(201);

      const submitReview = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/submit-finalization`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send();
      expect(submitReview.status).toBe(200);
      expect(submitReview.body.lhpp.status).toBe('MENUNGGU_REVIEW_ADMIN');

      // 8. Admin Kantor returns for revision -> Inspector resubmits -> photos intact
      const retRes = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/admin-review`)
        .set({ Authorization: `Bearer ${adminToken}` })
        .send({ decision: 'RETURN', note: 'Mohon lengkapi catatan pengukuran defleksi garpu pada BAB V.' });
      expect(retRes.status).toBe(200);
      expect(retRes.body.lhpp.status).toBe('REVISI_INSPECTOR');

      const lhppDetail = await request(app)
        .get(`/api/v1/lhpp/${lhppId}`)
        .set({ Authorization: `Bearer ${inspToken}` });
      expect(lhppDetail.status).toBe(200);
      expect(lhppDetail.body.lhpp.photos.length).toBe(20);
      expect(lhppDetail.body.lhpp.docCategories.length).toBe(4);

      const resubmit = await request(app)
        .post(`/api/v1/lhpp/${lhppId}/submit-finalization`)
        .set({ Authorization: `Bearer ${inspToken}` })
        .send();
      expect(resubmit.status).toBe(200);
      expect(resubmit.body.lhpp.status).toBe('MENUNGGU_REVIEW_ADMIN');
      expect(resubmit.body.lhpp.version).toBeGreaterThanOrEqual(2);
    } finally {
      await query('UPDATE users SET signature_file_id = $1 WHERE id = $2', [origSigFileId || null, inspector.id]);
      if (tempSigId) {
        await query('DELETE FROM file_attachments WHERE id = $1', [tempSigId]).catch(() => {});
      }
    }
  });
});
