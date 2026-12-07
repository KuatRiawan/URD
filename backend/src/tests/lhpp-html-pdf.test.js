import { describe, expect, it } from 'vitest';
import { renderLhppHtml } from '../services/lhpp-html-renderer.js';
import { generateLhppPdfBuffer } from '../services/pdf-generator.js';
import { generateLhppDocxBuffer } from '../services/docx-generator.js';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const forkliftReportData = {
  category_code: 'PAA',
  category_name: 'Pesawat Angkat dan Pesawat Angkut',
  object_name: 'Forklift',
  equipment_type_name: 'Forklift',
  client_name: 'PT Prosweal Indomax',
  client_address: 'Jl. PLN Palasari, Desa Sundawenang, Kec. Parungkuda, Kab. Sukabumi, Jawa Barat',
  contact_name: 'Bapak Agus',
  install_location: 'Area Gedung OT',
  serial_number: '2B830551',
  brand: 'TCM',
  model: 'FG30C3',
  capacity: '3000',
  capacity_unit: 'kg',
  inspected_at: '2026-10-19',
  published_at: '2026-10-22T00:00:00.000Z',
  inspection_type_code: 'Berkala',
  previous_permit_no: '16783/TK.04.03.01/PK-WIL.I.BGR',
  inspector_name: 'Heru Dwi Cahyono',
  inspector_skp_no: '5/0030260526/AS.01.04/V/2026',
  lhpp_no: '3395/INSP-PAA/PJK3-URD/X/2026',
  po_number: 'PO-2026-001',
  verification_code: 'URD-FORK-3395',
  conclusion: 'MEMENUHI_SYARAT',
  results: [
    { section: '1. Data Umum', label: 'Pemilik', input_type: 'TEXT', text_value: 'PT PROSWEAL INDOMAX' },
    { section: '1. Data Umum', label: 'Standar Yang Dipakai', input_type: 'TEXT', text_value: 'Permenaker No. 8 Tahun 2020' },
    { section: '1. Data Umum', label: 'Digunakan Untuk', input_type: 'TEXT', text_value: 'Mengangkat dan Memindahkan Material' },
    { section: '2. Data Teknis', label: 'Perlengkapan / Attachment', input_type: 'TEXT', text_value: 'Reguler fork' },
    { section: '2. Data Teknis', label: 'Kecepatan Angkat (Lifting Speed)', input_type: 'NUMBER', number_value: 0.49, unit: 'm/s' },
    { section: '2. Data Teknis', label: 'Kecepatan Turun (Lowering Speed)', input_type: 'NUMBER', number_value: 0.49, unit: 'm/s' },
    { section: '2. Data Teknis', label: 'Kecepatan Jalan (Travelling Speed)', input_type: 'NUMBER', number_value: 19.5, unit: 'km/h' },
    { section: '2. Data Teknis - Penggerak Utama', label: 'Jenis Penggerak Utama', input_type: 'TEXT', text_value: 'Motor Bakar' },
    { section: '2. Data Teknis - Penggerak Utama', label: 'Merk / Tipe Mesin Penggerak', input_type: 'TEXT', text_value: 'Nissan / K21' },
    { section: '2. Data Teknis - Penggerak DC Motor', label: 'Jenis penggerak DC Motor — Type', input_type: 'TEXT', text_value: '-' },
    { section: '2. Data Teknis', label: 'Daya Mesin', input_type: 'NUMBER', number_value: 34.6, unit: 'kW' },
    { section: '2. Data Teknis', label: 'Putaran Mesin (Rpm)', input_type: 'NUMBER', number_value: 2250, unit: 'rpm' },
    { section: '2. Data Teknis', label: 'Jumlah Silinder', input_type: 'NUMBER', number_value: 4, unit: 'silinder' },
    { section: '2. Data Teknis', label: 'Dimensi Panjang Unit', input_type: 'NUMBER', number_value: 3775, unit: 'mm' },
    { section: '2. Data Teknis', label: 'Dimensi Lebar Unit', input_type: 'NUMBER', number_value: 1225, unit: 'mm' },
    { section: '2. Data Teknis', label: 'Dimensi Tinggi Unit', input_type: 'NUMBER', number_value: 2090, unit: 'mm' },
    { section: '2. Data Teknis', label: 'Tinggi Angkat Garpu Maksimal', input_type: 'NUMBER', number_value: 3000, unit: 'mm' },
    { section: '2. Data Teknis', label: 'Panjang Garpu (L)', input_type: 'NUMBER', number_value: 1070, unit: 'mm' },
    { section: '2. Data Teknis', label: 'Tekanan Roda Depan', input_type: 'NUMBER', number_value: 700, unit: 'kPa' },
    { section: '2. Data Teknis', label: 'Tekanan Roda Belakang', input_type: 'NUMBER', number_value: 700, unit: 'kPa' },
    { section: '2. Data Teknis', label: 'Ukuran & Tipe Roda Depan', input_type: 'TEXT', text_value: '7.00-12-12PR / Pneumatic' },
    { section: '2. Data Teknis', label: 'Ukuran & Tipe Roda Belakang', input_type: 'TEXT', text_value: '6.00-9-10PR / Pneumatic' },
    { section: '3. Pemeriksaan Visual & Fungsi - Kerangka & Chasis', label: 'Rangka Penguat (Korosi, Keretakan, Perubahan Bentuk)', input_type: 'CHOICE', choice_value: 'BAIK' },
    { section: '3. Pemeriksaan Visual & Fungsi - Kelistrikan', label: 'Lampu Penerangan, Lampu Pengaman/Sign, Klakson & Wiper', input_type: 'CHOICE', choice_value: 'N_A', note: 'Wiper N/A' },
    { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Dinamo Starter, Kerja Instrumen/Indikator & Perlengkapan Listrik', input_type: 'CHOICE', choice_value: 'BAIK' },
    { section: '5. Pengujian & NDT', label: 'NDT Magnetic Particle Inspection (MPI) — Fork Kanan & Fork Kiri', input_type: 'CHOICE', choice_value: 'BAIK', note: 'No Indication (ACC)' },
    { section: '5. Pengujian & NDT', label: 'Pengujian Tanpa Beban (Nyalakan Mesin, Belok Kanan/Kiri, Angkat Maksimal)', input_type: 'CHOICE', choice_value: 'BAIK', note: 'Normal dan Baik' },
    { section: '5. Pengujian & NDT', label: 'Uji Beban & Defleksi Garpu (Permenaker 08/2020)', input_type: 'CHOICE', choice_value: 'BAIK', note: '3000 kg diangkat 70 cm tahan 10 menit stabil' },
    { section: '5. Pengujian & NDT', label: 'Tinggi Garpu (H)', input_type: 'NUMBER', number_value: 495, unit: 'mm' },
    { section: '5. Pengujian & NDT', label: 'X Aktual (Diagonal Garpu)', input_type: 'NUMBER', number_value: 1180, unit: 'mm' },
    { section: '5. Pengujian & NDT', label: 'Defleksi Aktual', input_type: 'NUMBER', number_value: 2, unit: 'mm' }
  ],
  photos: [
    { caption: '3.1 Tampak depan', dataUrl: TINY_PNG_DATA_URL },
    { caption: '3.2 Nameplate', dataUrl: TINY_PNG_DATA_URL }
  ]
};

describe('LHPP HTML/CSS Template & Synchronized PDF/DOCX Output', () => {
  it('renders 1:1 structured HTML containing all Forklift sections, SVG fork diagram, and inspector photos', async () => {
    const html = await renderLhppHtml(forkliftReportData);

    expect(html).toContain('LAPORAN HASIL PEMERIKSAAN DAN PENGUJIAN');
    expect(html).toContain('PT Prosweal Indomax');
    expect(html).toContain('I. DATA UMUM');
    expect(html).toContain('II. DATA TEKNIS');
    expect(html).toContain('PENGGERAK UTAMA');
    expect(html).toContain('DC Motor');
    expect(html).toContain('III. PEMERIKSAAN VISUAL &amp; FUNGSI');
    expect(html).toContain('IV. PEMERIKSAAN DENGAN MESIN HIDUP');
    expect(html).toContain('NDT');
    expect(html).toContain('V. PENGUJIAN');
    expect(html).toContain('<svg');
    expect(html).toContain('1179');
    expect(html).toContain('VI. KESIMPULAN');
    expect(html).toContain('VII. SYARAT - SYARAT');
    expect(html).toContain('VIII. DOKUMENTASI');
    expect(html).toContain('data:image/png;base64,');
  });

  it('generates a valid PDF buffer via Puppeteer HTML-to-PDF and synchronized DOCX buffer from the same report data', async () => {
    const [pdfBuffer, docxBuffer] = await Promise.all([
      generateLhppPdfBuffer(forkliftReportData),
      generateLhppDocxBuffer(forkliftReportData)
    ]);

    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBuffer.length).toBeGreaterThan(20000);

    expect(Buffer.isBuffer(docxBuffer)).toBe(true);
    expect(docxBuffer.subarray(0, 2).toString('utf8')).toBe('PK');
    expect(docxBuffer.length).toBeGreaterThan(10000);
  }, 30000);

  it('renders custom Super Admin checklist items dynamically in both HTML/PDF and DOCX without static fabrication', async () => {
    const customData = {
      ...forkliftReportData,
      results: [
        { section: '1. Data Umum', label: 'Pemilik', input_type: 'TEXT', text_value: 'PT Dinamis' },
        { section: '2. Data Teknis - Hidrolik', label: 'Tekanan Oli Transmisi (Custom)', input_type: 'NUMBER', number_value: 185, unit: 'bar' },
        { section: '3. Visual & Fungsi - Safety Device - Sensor', label: 'Sensor Anti-Tabrak (Custom Super Admin)', input_type: 'CHOICE', choice_value: 'BAIK', note: 'Berfungsi normal' },
        { section: '4. Pemeriksaan Dengan Mesin Hidup', label: 'Uji Alarm Mundur (Custom)', input_type: 'CHOICE', choice_value: 'TIDAK_BAIK', note: 'Suara pelan' }
      ]
    };

    const [html, docxBuffer] = await Promise.all([
      renderLhppHtml(customData),
      generateLhppDocxBuffer(customData)
    ]);

    expect(html).toContain('Tekanan Oli Transmisi (Custom)');
    expect(html).toContain('185 bar');
    expect(html).toContain('Sensor Anti-Tabrak (Custom Super Admin)');
    expect(html).toContain('Uji Alarm Mundur (Custom)');
    expect(html).not.toContain('Glow Plug');

    const zlib = await import('node:zlib');
    let eocd = -1;
    for (let i = docxBuffer.length - 22; i >= 0; i -= 1) {
      if (docxBuffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    const count = docxBuffer.readUInt16LE(eocd + 10);
    let ptr = docxBuffer.readUInt32LE(eocd + 16);
    let docXml = '';
    for (let i = 0; i < count; i += 1) {
      const method = docxBuffer.readUInt16LE(ptr + 10);
      const compSize = docxBuffer.readUInt32LE(ptr + 20);
      const nameLen = docxBuffer.readUInt16LE(ptr + 28);
      const extraLen = docxBuffer.readUInt16LE(ptr + 30);
      const commentLen = docxBuffer.readUInt16LE(ptr + 32);
      const localOff = docxBuffer.readUInt32LE(ptr + 42);
      const name = docxBuffer.toString('utf8', ptr + 46, ptr + 46 + nameLen);
      if (name === 'word/document.xml') {
        const lNameLen = docxBuffer.readUInt16LE(localOff + 26);
        const lExtraLen = docxBuffer.readUInt16LE(localOff + 28);
        const start = localOff + 30 + lNameLen + lExtraLen;
        const raw = docxBuffer.subarray(start, start + compSize);
        docXml = method === 0 ? raw.toString('utf8') : zlib.inflateRawSync(raw).toString('utf8');
        break;
      }
      ptr += 46 + nameLen + extraLen + commentLen;
    }
    expect(docXml).toContain('Sensor Anti-Tabrak (Custom Super Admin)');
    expect(docXml).toContain('Uji Alarm Mundur (Custom)');
  });
});
