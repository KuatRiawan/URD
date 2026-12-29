import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../app.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { generateAssignmentLetterPdfBuffer } from '../services/pdf-generator.js';

function countPdfPages(pdfBuffer) {
  const str = pdfBuffer.toString('latin1');
  const matches = str.match(/\/Type\s*\/Page\b(?!s)/g) || [];
  return matches.length;
}

describe('Surat Tugas PDF Generator & Endpoint', () => {
  it('generates structured corporate single-page PDF and supports legacy inspector_name fallback', async () => {
    const buf = await generateAssignmentLetterPdfBuffer({
      order_no: 'ORD/202612/0042',
      po_number: 'PO-KLIEN-2026-042',
      assignment_letter_no: 'ST-URD/2026/XII/0042',
      service_type: 'PEMERIKSAAN_BERKALA',
      client_name: 'PT Logistik Industri Jaya',
      location_name: 'Plant Karawang Barat',
      location_address: 'Kawasan Industri KIIC Lot 14B, Karawang',
      contact_name: 'Bapak Hendra',
      contact_position: 'HSE Supervisor',
      contact_phone: '081234567890',
      start_at: '2026-12-10T01:00:00.000Z',
      end_at: '2026-12-10T09:00:00.000Z',
      inspector_name: 'Ir. Budi Santoso',
      inspector_nip: 'SKP.560/PAA/2025',
      objects: [
        {
          category_code: 'PAA',
          name: 'Forklift Counterbalance 3 Ton',
          equipment_subtype_name: 'Forklift Diesel',
          brand: 'Toyota',
          model: '8FD30',
          serial_number: 'FL-8899-2024',
          capacity: '3000',
          capacity_unit: 'kg',
          manufacture_year: 2024,
          install_location: 'Gudang Utama',
          inspection_type_name: 'Pemeriksaan Berkala'
        }
      ]
    });

    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(buf.length).toBeGreaterThan(3000);
    expect(countPdfPages(buf)).toBe(1);
  });

  it('paginates cleanly across multiple pages when order contains 18 equipment units', async () => {
    const manyObjects = Array.from({ length: 18 }, (_, idx) => ({
      category_code: idx % 2 === 0 ? 'PAA' : 'PTP',
      name: `Unit Peralatan Uji Ke-${idx + 1}`,
      equipment_subtype_name: 'Mesin Angkat & Penggerak Industri',
      brand: 'Komatsu',
      model: `KD-${idx + 10}`,
      serial_number: `SN-2026-${String(idx + 1).padStart(4, '0')}`,
      capacity: '5000',
      capacity_unit: 'kg',
      manufacture_year: 2022,
      install_location: `Area Produksi Line ${idx + 1}`,
      inspection_type_name: 'Pemeriksaan & Pengujian Berkala'
    }));

    const buf = await generateAssignmentLetterPdfBuffer({
      order_no: 'ORD/202612/0099',
      po_number: 'PO-MULTI-18UNIT',
      assignment_letter_no: 'ST-URD/2026/XII/0099',
      service_type: 'PEMERIKSAAN_PERTAMA',
      client_name: 'PT Manufaktur Nusantara Tbk',
      location_name: 'Pabrik Bekasi 2',
      location_address: 'Jl. Jababeka IX Blok Q1, Cikarang',
      contact_name: 'Ibu Sari',
      contact_phone: '081199887766',
      start_at: '2026-12-12T01:00:00.000Z',
      end_at: '2026-12-12T09:00:00.000Z',
      assignments: [
        {
          full_name: 'Ir. Budi Santoso',
          email: 'budi@upayariksadaya.com',
          phone: '081200001111',
          skp_no: 'SKP.123/PAA/2025',
          status: 'DITERIMA',
          competencies: [{ category_code: 'PAA', certificate_no: 'SKP.123/PAA/2025' }]
        },
        {
          full_name: 'Rizky Pratama, S.T.',
          email: 'rizky@upayariksadaya.com',
          phone: '081200002222',
          skp_no: 'SKP.456/PTP/2025',
          status: 'MENUNGGU',
          competencies: [{ category_code: 'PTP', certificate_no: 'SKP.456/PTP/2025' }]
        }
      ],
      objects: manyObjects
    });

    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPdfPages(buf)).toBeGreaterThanOrEqual(2);
  });

  it('groups identical units by Qty onto a single compact page when order has 35 repeated units', async () => {
    const repeatedObjects = [
      ...Array.from({ length: 25 }, (_, idx) => ({
        category_code: 'PAA',
        name: `Forklift 3 Ton (Unit #${idx + 1})`,
        brand: 'Toyota',
        model: '8FD30',
        serial_number: '-',
        capacity: '3 Ton',
        install_location: 'Gudang Utama'
      })),
      ...Array.from({ length: 10 }, (_, idx) => ({
        category_code: 'PTP',
        name: `Genset 500 kVA (Unit #${idx + 1})`,
        brand: 'Perkins',
        model: '2506A',
        serial_number: '-',
        capacity: '500 kVA',
        install_location: 'Power House'
      }))
    ];

    const buf = await generateAssignmentLetterPdfBuffer({
      order_no: 'ORD/202612/0105',
      po_number: 'PO-QTY-GROUP-35',
      assignment_letter_no: 'ST-URD/2026/XII/0105',
      service_type: 'PEMERIKSAAN_BERKALA',
      client_name: 'PT Uji Ringkas Qty',
      location_name: 'Pabrik Karawang',
      location_address: 'KIIC Lot A1',
      contact_name: 'Bapak Budi',
      start_at: '2026-12-20T01:00:00.000Z',
      end_at: '2026-12-21T09:00:00.000Z',
      assignments: [{ full_name: 'Ir. Budi Santoso', position: 'INSPECTOR', phone: '081200001111' }],
      objects: repeatedObjects
    });

    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPdfPages(buf)).toBe(1);
  });

  it('serves assignment-letter.pdf to unit-level activity inspector and denies unassigned inspector with 403', async () => {
    const pickUser = async (roleCode) => {
      const { rows } = await query(
        `SELECT id, full_name, role AS role_code
         FROM users
         WHERE role = $1 AND is_active = true LIMIT 1`,
        [roleCode]
      );
      return rows[0];
    };

    const { rows: catRows } = await query("SELECT id FROM object_categories WHERE code = 'PAA' LIMIT 1");
    const categoryId = catRows[0].id;
    const { rows: compInspectors } = await query(
      `SELECT u.id, u.full_name, u.role AS role_code
       FROM users u
       JOIN inspector_competencies ic ON ic.inspector_id = u.id
       WHERE u.role IN ('AHLI_K3', 'INSPECTOR') AND u.is_active = true
         AND ic.category_id = $1 AND ic.valid_until >= '2027-12-01'
       LIMIT 1`,
      [categoryId]
    );
    const assignedInspector = compInspectors[0] || (await pickUser('INSPECTOR'));
    const { rows: otherRows } = await query(
      `SELECT id, full_name, role AS role_code FROM users
       WHERE role IN ('AHLI_K3', 'INSPECTOR') AND is_active = true AND id <> $1 LIMIT 1`,
      [assignedInspector.id]
    );
    const otherInspector = otherRows[0];
    const adminKantor = await pickUser('ADMIN_KANTOR');
    const marketing = await pickUser('MARKETING');
    const pimpinan = await pickUser('PIMPINAN');

    const sign = (u, role) =>
      jwt.sign({ sub: u.id, role, fullName: u.full_name, tokenVersion: 1 }, env.jwtSecret, { expiresIn: '1h' });

    const mktToken = sign(marketing, 'MARKETING');
    const pimpToken = sign(pimpinan, 'PIMPINAN');
    const adminToken = sign(adminKantor, 'ADMIN_KANTOR');
    const assignedToken = sign(assignedInspector, assignedInspector.role_code);
    const otherToken = otherInspector ? sign(otherInspector, otherInspector.role_code) : null;

    const suffix = Date.now();
    const clientRes = await request(app)
      .post('/api/v1/clients')
      .set({ Authorization: `Bearer ${mktToken}` })
      .send({ name: `PT Uji Surat Tugas ${suffix}`, address: 'Jl. Gatot Subroto Kav. 10, Jakarta' });
    expect(clientRes.status).toBe(201);

    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set({ Authorization: `Bearer ${mktToken}` })
      .send({
        bookingDocumentType: 'PO_SP',
        inspectionTypeCode: 'BERKALA',
        clientId: clientRes.body.client.id,
        poNumber: `PO-ST-${suffix}`,
        poDate: '2026-12-01',
        validFrom: '2026-12-01',
        validUntil: '2027-11-30',
        serviceType: 'PEMERIKSAAN_BERKALA',
        source: 'DOKUMEN_PO',
        units: [
          {
            categoryId,
            name: 'Forklift Counterbalance 3 Ton',
            brand: 'Toyota',
            model: '8FD30',
            serialNumber: `SN-ST-${suffix}`,
            manufactureYear: 2023,
            capacity: '3000',
            capacityUnit: 'kg',
            installLocation: 'Area Receiving'
          }
        ]
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;

    const orderDetail = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set({ Authorization: `Bearer ${mktToken}` });
    const objectId = orderDetail.body.objects[0].id;

    const dayOffset = (Math.floor(Date.now() / 1000) % 240) + 15;
    const actRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities`)
      .set({ Authorization: `Bearer ${mktToken}` })
      .send({
        objectId,
        inspectionTypeCode: 'BERKALA',
        plannedStartAt: new Date(Date.UTC(2026, 11, 1 + dayOffset, 8, 0, 0)).toISOString(),
        plannedEndAt: new Date(Date.UTC(2026, 11, 1 + dayOffset, 17, 0, 0)).toISOString()
      });
    expect(actRes.status).toBe(201);
    const activityId = actRes.body.activity.id;

    // Jalur persetujuan jadwal sudah dihapus — jadwal langsung aktif tanpa persetujuan
    const approveRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${activityId}/approval`)
      .set({ Authorization: `Bearer ${pimpToken}` })
      .send({ decision: 'DISETUJUI' });
    expect(approveRes.status).toBe(404);

    const assignRes = await request(app)
      .post(`/api/v1/orders/${orderId}/activities/${activityId}/assign`)
      .set({ Authorization: `Bearer ${mktToken}` })
      .send({ inspectorId: assignedInspector.id });
    expect(assignRes.status).toBe(200);

    // Assigned activity inspector & Admin Kantor can fetch PDF
    const inspPdf = await request(app)
      .get(`/api/v1/orders/${orderId}/assignment-letter.pdf`)
      .set({ Authorization: `Bearer ${assignedToken}` });
    expect(inspPdf.status).toBe(200);
    expect(inspPdf.headers['content-type']).toContain('application/pdf');

    const adminPdf = await request(app)
      .get(`/api/v1/orders/${orderId}/assignment-letter.pdf`)
      .set({ Authorization: `Bearer ${adminToken}` });
    expect(adminPdf.status).toBe(200);
    expect(adminPdf.headers['content-type']).toContain('application/pdf');

    // Unassigned inspector is rejected with 403
    if (otherToken) {
      const deniedPdf = await request(app)
        .get(`/api/v1/orders/${orderId}/assignment-letter.pdf`)
        .set({ Authorization: `Bearer ${otherToken}` });
      expect(deniedPdf.status).toBe(403);
    }
  });
});
