import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType
} from 'docx';
import { buildLhppReportContent, getOfficialLogoPath } from './pdf-generator.js';
import { getCompanyProfile } from './system-settings-service.js';
import { resolveAttachmentPath } from '../storage/file-storage.js';
import {
  F4_PAGE_PROPERTIES,
  TABLE_BORDERS_BLACK,
  TABLE_BORDERS_NONE,
  buildBab8DynamicDocumentation,
  createFixedCell,
  createRunningFooter,
  fitImageDimensions,
  multilineParagraphs
} from './docx-helpers.js';
import { buildEquipmentDocxDocument } from './lhpp-equipment-docx-builder.js';
import { fillDocxTemplateBuffer } from './docx-template-filler.js';

export function resolveAttachmentBuffer(attachment) {
  if (!attachment) return null;
  if (Buffer.isBuffer(attachment)) return attachment;
  if (typeof attachment === 'string') {
    if (attachment.startsWith('data:image/')) {
      const match = attachment.match(/^data:image\/[a-z]+;base64,(.+)$/);
      if (match) {
        try {
          return Buffer.from(match[1], 'base64');
        } catch { /* berkas tidak dapat dibaca, lanjutkan tanpa gambar */ }
      }
    }
    try {
      const p = resolveAttachmentPath(attachment);
      if (p && fs.existsSync(p)) return fs.readFileSync(p);
    } catch { /* berkas tidak dapat dibaca, lanjutkan tanpa gambar */ }
    if (fs.existsSync(attachment)) return fs.readFileSync(attachment);
  }
  if (typeof attachment === 'object') {
    if (attachment.buffer && Buffer.isBuffer(attachment.buffer)) return attachment.buffer;
    if (attachment.path && fs.existsSync(attachment.path)) return fs.readFileSync(attachment.path);
    const sk = attachment.storage_key || attachment.storageKey || attachment.file_id || attachment.fileId;
    if (sk) {
      try {
        const fp = resolveAttachmentPath(sk);
        if (fp && fs.existsSync(fp)) return fs.readFileSync(fp);
      } catch { /* berkas tidak dapat dibaca, lanjutkan tanpa gambar */ }
    }
    if (attachment.data_url || attachment.dataUrl) {
      const match = (attachment.data_url || attachment.dataUrl).match(/^data:image\/[a-z]+;base64,(.+)$/);
      if (match) {
        try {
          return Buffer.from(match[1], 'base64');
        } catch { /* berkas tidak dapat dibaca, lanjutkan tanpa gambar */ }
      }
    }
  }
  return null;
}

function formatDateIndo(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateSlash(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function addYear(dateStr, yearsToAdd = 1) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  d.setFullYear(d.getFullYear() + yearsToAdd);
  return formatDateIndo(d);
}

function getTemplateAsset(filename) {
  const candidates = [
    path.resolve(process.cwd(), 'src/assets/forklift-template', filename),
    path.resolve(process.cwd(), 'backend/src/assets/forklift-template', filename)
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function dashText(...values) {
  for (const value of values) {
    const text = value === null || value === undefined ? '' : String(value).trim();
    if (text) return text;
  }
  return '-';
}

// =============================================================================
// BUILDER FORKLIFT 8 BAB SESUAI REFERENSI Checklist unit forklift(2).pdf (HAL 1-15)
// =============================================================================
function buildForkliftDocxDocument(data, report, companyProfile) {
  const results = Array.isArray(data.results) ? data.results : [];
  const photos = Array.isArray(data.photos) ? data.photos : [];
  const hasResults = results.length > 0;
  const isBlank = !hasResults && !data.client_name;

  const td = data.technical_data && typeof data.technical_data === 'object' ? data.technical_data : {};
  const objAttrs = data.object_attributes && typeof data.object_attributes === 'object' ? data.object_attributes : {};
  const gd = data.general_data && typeof data.general_data === 'object' ? data.general_data : {};

  const findResult = (patterns) => {
    const list = Array.isArray(patterns) ? patterns : [patterns];
    return results.find((r) => {
      const lbl = String(r.label || '').trim().toLowerCase();
      return list.some((pat) => (typeof pat === 'string' ? lbl.includes(pat.toLowerCase()) : pat.test(lbl)));
    });
  };

  const getResultVal = (patterns, fallback = '') => {
    const match = findResult(patterns);
    if (match) {
      if (match.text_value !== undefined && match.text_value !== null && String(match.text_value).trim() !== '') {
        return String(match.text_value).trim();
      }
      if (match.number_value !== undefined && match.number_value !== null && String(match.number_value).trim() !== '') {
        return `${match.number_value} ${match.unit || ''}`.trim();
      }
      if (match.choice_value) return match.choice_value;
      if (match.date_value) return formatDateIndo(match.date_value);
    }
    const list = Array.isArray(patterns) ? patterns : [patterns];
    for (const src of [td, objAttrs]) {
      for (const [k, v] of Object.entries(src)) {
        if (
          v !== undefined &&
          v !== null &&
          String(v).trim() !== '' &&
          list.some((pat) => (typeof pat === 'string' ? k.toLowerCase().includes(pat.toLowerCase()) : pat.test(k)))
        ) {
          return String(v).trim();
        }
      }
    }
    return fallback;
  };

  const normalizeCondition = (raw) =>
    String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/[\s_-]+/g, ' ');

  const getConditionChoice = (patterns, forceBlank = false) => {
    if (isBlank || forceBlank) {
      return { ok: '☐', nok: '☐', ket: '' };
    }
    const match = findResult(patterns);
    if (!match || !match.choice_value) {
      return { ok: '☐', nok: '☐', ket: '' };
    }
    const val = normalizeCondition(match.choice_value);
    const ket = match.notes || match.note || match.keterangan || '';
    if (val === 'MEMENUHI' || val === 'SESUAI' || val === 'BAIK' || val === 'PASS' || val === 'OK') {
      return { ok: '√', nok: '-', ket };
    }
    if (
      val === 'TIDAK MEMENUHI' ||
      val === 'TIDAK SESUAI' ||
      val === 'TIDAK MEMENUHI SYARAT' ||
      val === 'BURUK' ||
      val === 'FAIL' ||
      val === 'NOK'
    ) {
      return { ok: '-', nok: '√', ket };
    }
    if (val === 'N/A' || val === 'NA' || val === 'TIDAK ADA') {
      return { ok: '-', nok: '-', ket: 'N/A' };
    }
    return { ok: '☐', nok: '☐', ket };
  };

  const findPhotoBuffer = (captionPatterns, indexFallback) => {
    const list = Array.isArray(captionPatterns) ? captionPatterns : [captionPatterns];
    const match = photos.find((p) => {
      const cap = String(p.caption || p.doc_category || p.category || p.originalName || '').toLowerCase();
      return list.some((pat) => (typeof pat === 'string' ? cap.includes(pat.toLowerCase()) : pat.test(cap)));
    });
    if (match) {
      const b = resolveAttachmentBuffer(match);
      if (b) return b;
    }
    if (indexFallback !== undefined && photos[indexFallback]) {
      return resolveAttachmentBuffer(photos[indexFallback]);
    }
    return null;
  };

  // Data Umum BAB I: overlay general_data dokumen di atas PO / master unit
  const clientName = String(gd.owner_name ?? data.client_name ?? data.customer_name ?? data.company_name ?? '').trim();
  const clientAddress = String(gd.owner_address ?? data.client_address ?? data.company_address ?? '').trim();
  const userName = String(gd.user_name ?? data.user_name ?? data.location_name ?? clientName ?? '').trim();
  const userAddress = String(gd.user_address ?? data.user_address ?? data.location_address ?? clientAddress ?? '').trim();
  const picName = String(gd.pic_name ?? data.pic_name ?? data.contact_name ?? '').trim();
  const location = String(gd.install_location ?? data.install_location ?? data.location ?? '').trim();
  const equipmentTitle = String(
    gd.equipment_type ?? data.equipment_type_override ?? data.equipment_subtype_name ?? data.equipment_type_name ?? data.object_name ?? 'Forklift'
  ).trim();
  const serialNo = String(gd.serial_number ?? data.serial_number ?? data.no_seri ?? '').trim();
  const brand = String(gd.brand ?? data.brand ?? '').trim();
  const model = String(gd.model ?? data.model ?? '').trim();
  const brandModel = String(
    gd.brand_model ?? data.brand_model ?? ([brand, model].filter(Boolean).join(' / ') || '')
  ).trim();
  const yearStr = String(gd.manufacture_year ?? data.manufacture_year ?? data.manufacturing_year ?? data.year ?? '').trim();
  const rawCapacity = String(gd.capacity ?? data.capacity ?? '').trim();
  const capUnit = String(gd.capacity_unit ?? data.capacity_unit ?? 'kg').trim();
  const capacityStr = rawCapacity
    ? /[a-zA-Z]/.test(rawCapacity)
      ? rawCapacity
      : `${rawCapacity} ${capUnit}`.trim()
    : '';
  const standardUsed = String(gd.standard_used ?? data.standard_used ?? 'Permenaker No. 8 Tahun 2020').trim();
  const usagePurpose = String(gd.usage_purpose ?? data.usage_purpose ?? '').trim();
  const inspDateRaw = gd.inspection_date ?? data.inspection_date ?? data.inspected_at ?? '';
  const inspDateStr = formatDateIndo(inspDateRaw) || '';
  const inspDateSlash = formatDateSlash(inspDateRaw) || '....................';
  const reInspDateStr = addYear(inspDateRaw, 1) || '';
  const inspTypeLabel = String(
    gd.inspection_type ?? data.inspection_type_override ?? data.inspection_type_name ?? data.inspection_type_code ?? data.inspection_type ?? data.service_type ?? ''
  ).trim();
  const permitNo = String(gd.previous_permit_no ?? data.previous_permit_no ?? data.permit_number ?? data.license_no ?? '').trim();
  const inspectedBy = String(gd.inspected_by ?? data.inspected_by ?? 'PT UPAYA RIKSA DAYA').trim();
  const poNoRef = String(data.po_number || '').trim();
  const rawLhppNo = String(report.lhppNo || data.lhpp_no || '').trim();
  const lhppNo = rawLhppNo ? (poNoRef ? `${rawLhppNo} (PO: ${poNoRef})` : rawLhppNo) : poNoRef;
  const inspectorName = String(data.inspector_signer_name || data.inspector_name || '').trim();
  const inspectorSkpNo = String(data.inspector_skp_no || data.skp_no || '').trim();
  const reportDateStr = formatDateIndo(data.report_date || data.submitted_at || inspDateRaw || new Date());
  const coverYear = String((inspDateRaw ? new Date(inspDateRaw).getFullYear() : null) || new Date().getFullYear());

  // ---------------------------------------------------------------------------
  // HALAMAN 1: COVER PAGE (Checklist unit forklift(2).pdf Hal 1)
  // ---------------------------------------------------------------------------
  const redBannerTop = new Table({
    width: { size: 10080, type: WidthType.DXA },
    columnWidths: [10080],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 10080, type: WidthType.DXA },
            shading: { fill: 'CC0000', type: ShadingType.CLEAR },
            margins: { top: 140, bottom: 140, left: 100, right: 100 },
            children: [new Paragraph({ text: '' })]
          })
        ]
      })
    ]
  });

  const yearParagraph = new Paragraph({
    spacing: { before: 280, after: 180 },
    children: [
      new TextRun({
        text: coverYear,
        bold: true,
        underline: {},
        size: 48,
        font: 'Times New Roman'
      })
    ]
  });

  const titleParagraph = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 120, after: 40 },
    children: [
      new TextRun({
        text: 'LAPORAN HASIL PEMERIKSAAN DAN PENGUJIAN',
        bold: true,
        size: 30,
        font: 'Times New Roman'
      })
    ]
  });
  const titleCertParagraph = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 40 },
    children: [
      new TextRun({
        text: 'SERTIFIKASI',
        bold: true,
        size: 28,
        font: 'Times New Roman'
      })
    ]
  });
  const titleDomainParagraph = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 280 },
    children: [
      new TextRun({
        text: 'PESAWAT ANGKAT DAN PESAWAT ANGKUT',
        bold: true,
        size: 30,
        font: 'Times New Roman'
      })
    ]
  });

  const coverInfoTable = new Table({
    width: { size: 10080, type: WidthType.DXA },
    columnWidths: [3200, 6880],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_NONE,
    rows: [
      ['Perusahaan', clientName || '............................................................'],
      ['Jenis', `PAA / ${equipmentTitle || 'Forklift'}`],
      ['SN', [serialNo, capacityStr, yearStr].filter(Boolean).join(' / ') || '............................................................'],
      ['Lokasi', location || '............................................................'],
      ['Inspected', inspDateStr || '............................................................'],
      ['Re – Inspection', reInspDateStr || '............................................................']
    ].map(
      ([lbl, val]) =>
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell(lbl, { widthDxa: 3200, bold: true, size: 24, margins: { top: 45, bottom: 45, left: 60, right: 60 } }),
            createFixedCell(`: ${val}`, { widthDxa: 6880, bold: true, size: 24, margins: { top: 45, bottom: 45, left: 60, right: 60 } })
          ]
        })
    )
  });

  const coverPhotoBuf = findPhotoBuffer(['cover', 'tampak depan', 'unit'], 0);
  const coverHeroElement = coverPhotoBuf
    ? new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 260, after: 220 },
        children: [
          new ImageRun({
            data: coverPhotoBuf,
            transformation: fitImageDimensions(coverPhotoBuf, 340, 240)
          })
        ]
      })
    : new Table({
        width: { size: 6400, type: WidthType.DXA },
        columnWidths: [6400],
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_BLACK,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: 6400, type: WidthType.DXA },
                shading: { fill: 'FAFAFA', type: ShadingType.CLEAR },
                margins: { top: 700, bottom: 700, left: 200, right: 200 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: '[ Foto Utama Unit Forklift ]',
                        size: 20,
                        italics: true,
                        font: 'Times New Roman',
                        color: '888888'
                      })
                    ]
                  })
                ]
              })
            ]
          })
        ]
      });

  const coverFooterLines = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 220, after: 20 },
      children: [new TextRun({ text: 'PT. UPAYA RIKSA DAYA', bold: true, size: 22, font: 'Times New Roman', color: 'CC0000' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [new TextRun({ text: companyProfile?.address || 'Jl. Pondasi No. 50B Kampung Ambon, Jakarta Timur. 13210', bold: true, size: 20, font: 'Times New Roman' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [new TextRun({ text: `Ph. ${companyProfile?.phone || '021 4891409, 021 4715699, 021 47861912'}`, bold: true, size: 20, font: 'Times New Roman' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 220 },
      children: [
        new TextRun({ text: `Email: ${companyProfile?.email || 'urd@upayariksadaya.com'}  Web. `, bold: true, size: 20, font: 'Times New Roman' }),
        new TextRun({ text: 'upayariksa.com', bold: true, size: 20, font: 'Times New Roman', color: '0000EE', underline: {} })
      ]
    })
  ];

  const redBannerBottom = new Table({
    width: { size: 10080, type: WidthType.DXA },
    columnWidths: [10080],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 10080, type: WidthType.DXA },
            shading: { fill: 'CC0000', type: ShadingType.CLEAR },
            margins: { top: 140, bottom: 140, left: 100, right: 100 },
            children: [new Paragraph({ text: '' })]
          })
        ]
      })
    ]
  });

  // ---------------------------------------------------------------------------
  // HALAMAN 2..18: CONTENT PAGES (BAB I s/d BAB VIII & LAMPIRAN)
  // ---------------------------------------------------------------------------
  const contentChildren = [];

  // ===========================================================================
  // HALAMAN 2: BAB I. DATA UMUM (17 Baris sesuai Referensi Hal 2)
  // ===========================================================================
  const bab1Rows = [
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell(
          [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 40, after: 20 },
              children: [new TextRun({ text: 'LAPORAN HASIL PEMERIKSAAN DAN PENGUJIAN', bold: true, size: 22, font: 'Times New Roman' })]
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 20 },
              children: [new TextRun({ text: 'PESAWAT ANGKAT DAN PESAWAT ANGKUT', bold: true, size: 22, font: 'Times New Roman' })]
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 40 },
              children: [new TextRun({ text: `NO. ${lhppNo || '........................................'}`, bold: true, size: 22, font: 'Times New Roman' })]
            })
          ],
          { widthDxa: 10080, columnSpan: 2 }
        )
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('I. DATA UMUM', { widthDxa: 10080, columnSpan: 2, bold: true, size: 22 })
      ]
    }),
    ...[
      ['Pemilik', clientName],
      ['Alamat', clientAddress],
      ['Pemakai', getResultVal([/pemakai/i], userName)],
      ['Alamat', getResultVal([/alamat.*pemakai/i], userAddress)],
      ['Pengurus / Penanggung jawab', picName || getResultVal([/pengurus|penanggung/i], '')],
      ['Lokasi Unit', location],
      ['Jenis Pesawat', equipmentTitle],
      ['Nomor Seri Unit', serialNo],
      ['Merk / Model', brandModel],
      ['Tahun', yearStr],
      ['Kapasitas Angkat', capacityStr],
      ['Standard yang dipakai', standardUsed],
      ['Digunakan untuk', getResultVal([/digunakan untuk/i], usagePurpose)],
      ['Tanggal diperiksa', inspDateStr],
      ['Jenis Pemeriksaan', inspTypeLabel],
      ['Nomor Ijin Pemakai', permitNo],
      ['Diperiksa Oleh', inspectedBy]
    ].map(
      ([lbl, val]) =>
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell(lbl, { widthDxa: 3600, size: 20, margins: { top: 80, bottom: 80, left: 120, right: 120 } }),
            createFixedCell(`: ${val || '............................................................'}`, {
              widthDxa: 6480,
              size: 20,
              margins: { top: 80, bottom: 80, left: 120, right: 120 }
            })
          ]
        })
    )
  ];

  contentChildren.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [3600, 6480],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: bab1Rows
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ===========================================================================
  // HALAMAN 3: BAB II. DATA TEKNIS (Single Master Table dengan Merged Cells)
  // Grid: [2200, 1800, 1800, 4280] = 10080 DXA
  // ===========================================================================
  const bab2Rows = [
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('II. DATA TEKNIS', { widthDxa: 10080, columnSpan: 4, bold: true, size: 22 })
      ]
    }),
    // 1. SPESIFIKASI PESAWAT (4 baris)
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('SPESIFIKASI\nPESAWAT', { widthDxa: 2200, rowSpan: 4, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Perlengkapan / Attachment', { widthDxa: 3600, columnSpan: 2 }),
        createFixedCell(getResultVal([/perlengkapan|attachment/i], ''), { widthDxa: 4280 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Kecepatan\n/Speed', { widthDxa: 1800, rowSpan: 3 }),
        createFixedCell('Lifting', { widthDxa: 1800 }),
        createFixedCell(getResultVal([/kecepatan angkat|lifting speed/i], ''), { widthDxa: 4280 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Lowering', { widthDxa: 1800 }),
        createFixedCell(getResultVal([/kecepatan turun|lowering speed/i], ''), { widthDxa: 4280 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Travelling', { widthDxa: 1800 }),
        createFixedCell(getResultVal([/kecepatan jalan|travelling speed/i], ''), { widthDxa: 4280 })
      ]
    }),

    // 2. PENGGERAK UTAMA (12 baris)
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('PENGGERAK\nUTAMA', { widthDxa: 2200, rowSpan: 12, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Jenis penggerak motor bakar', { widthDxa: 7880, columnSpan: 3, bold: true })
      ]
    }),
    ...[
      ['Putaran (rpm)', /putaran.*rpm|rpm/i],
      ['Merk / Tipe', /merk.*mesin|tipe.*mesin|penggerak utama/i],
      ['Nomor Seri', /nomor seri.*mesin/i],
      ['Tahun Pembuatan', /tahun.*mesin/i],
      ['Daya', /daya.*mesin|daya/i],
      ['Jumlah Silinder', /jumlah silinder/i]
    ].map(
      ([lbl, rx]) =>
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell(lbl, { widthDxa: 3600, columnSpan: 2 }),
            createFixedCell(getResultVal([rx], ''), { widthDxa: 4280 })
          ]
        })
    ),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Jenis penggerak DC Motor', { widthDxa: 7880, columnSpan: 3, bold: true })
      ]
    }),
    ...[
      ['Type', /type dc motor/i],
      ['Power of hydraulic motor', /power.*hydraulic/i],
      ['Power of drive motor', /power.*drive/i],
      ['Battery Capacity', /battery/i]
    ].map(
      ([lbl, rx]) =>
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell(lbl, { widthDxa: 3600, columnSpan: 2 }),
            createFixedCell(getResultVal([rx], ''), { widthDxa: 4280 })
          ]
        })
    ),

    // 3. DIMENSI (4 baris)
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('DIMENSI', { widthDxa: 2200, rowSpan: 4, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Panjang', { widthDxa: 3600, columnSpan: 2 }),
        createFixedCell(getResultVal([/dimensi panjang|panjang unit/i], ''), { widthDxa: 4280 })
      ]
    }),
    ...[
      ['Lebar', /dimensi lebar|lebar unit/i],
      ['Tinggi', /dimensi tinggi|tinggi unit/i],
      ['Tinggi angkat garpu / attachment', /tinggi angkat/i]
    ].map(
      ([lbl, rx]) =>
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell(lbl, { widthDxa: 3600, columnSpan: 2 }),
            createFixedCell(getResultVal([rx], ''), { widthDxa: 4280 })
          ]
        })
    ),

    // 4. TEKANAN RODA (2 baris)
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('TEKANAN RODA', { widthDxa: 2200, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Roda depan', { widthDxa: 3600, columnSpan: 2 }),
        createFixedCell(getResultVal([/tekanan roda depan/i], ''), { widthDxa: 4280 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Roda belakang', { widthDxa: 3600, columnSpan: 2 }),
        createFixedCell(getResultVal([/tekanan roda belakang/i], ''), { widthDxa: 4280 })
      ]
    }),

    // 5. RODA DEPAN (2 baris)
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('RODA DEPAN', { widthDxa: 2200, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Ukuran', { widthDxa: 3600, columnSpan: 2 }),
        createFixedCell(getResultVal([/ukuran roda depan/i], ''), { widthDxa: 4280 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Type', { widthDxa: 3600, columnSpan: 2, italics: true }),
        createFixedCell(getResultVal([/tipe roda depan/i], ''), { widthDxa: 4280 })
      ]
    }),

    // 6. RODA BELAKANG (2 baris)
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('RODA BELAKANG', { widthDxa: 2200, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Ukuran', { widthDxa: 3600, columnSpan: 2 }),
        createFixedCell(getResultVal([/ukuran roda belakang/i], ''), { widthDxa: 4280 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Type', { widthDxa: 3600, columnSpan: 2, italics: true }),
        createFixedCell(getResultVal([/tipe roda belakang/i], ''), { widthDxa: 4280 })
      ]
    })
  ];

  contentChildren.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [2200, 1800, 1800, 4280],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: bab2Rows
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ===========================================================================
  // HALAMAN 4-7: BAB III. PEMERIKSAAN VISUAL & FUNGSI (6 KOLOM LENGKAP)
  // Grid: [1680, 1850, 3250, 1050, 1150, 1100] = 10080 DXA
  // ===========================================================================
  const makeVisualRow = (col1, col2, col3, searchRegex, col3Italics = false) => {
    const cond = getConditionChoice([searchRegex, col3]);
    const cells = [];
    if (col1) cells.push(col1);
    if (col2) cells.push(col2);
    cells.push(
      createFixedCell(col3, { widthDxa: 3250, italics: col3Italics, margins: { top: 45, bottom: 45, left: 90, right: 90 } }),
      createFixedCell(cond.ok, { widthDxa: 1050, align: AlignmentType.CENTER, margins: { top: 45, bottom: 45, left: 50, right: 50 } }),
      createFixedCell(cond.nok, { widthDxa: 1150, align: AlignmentType.CENTER, margins: { top: 45, bottom: 45, left: 50, right: 50 } }),
      createFixedCell(cond.ket || (isBlank ? '' : '-'), { widthDxa: 1100, align: AlignmentType.CENTER, margins: { top: 45, bottom: 45, left: 60, right: 60 } })
    );
    return new TableRow({ cantSplit: true, children: cells });
  };

  const bab3HeaderRows = (includeChapterTitle = false) => [
    ...(includeChapterTitle
      ? [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              createFixedCell('III. PEMERIKSAAN VISUAL & FUNGSI', { widthDxa: 10080, columnSpan: 6, bold: true, size: 22 })
            ]
          })
        ]
      : []),
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('Lokasi', { widthDxa: 1680, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Komponen', { widthDxa: 1850, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Pemeriksaan\nKomponen', { widthDxa: 3250, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Kondisi', { widthDxa: 2200, columnSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Keterangan', { widthDxa: 1100, rowSpan: 2, bold: true, align: AlignmentType.CENTER })
      ]
    }),
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('Memenuhi', { widthDxa: 1050, bold: true, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Tidak\nMemenuhi', { widthDxa: 1150, bold: true, align: AlignmentType.CENTER, size: 18 })
      ]
    })
  ];

  const bab3Rows = [
    ...bab3HeaderRows(true),
    // HAL 4: Kerangka Utama / Chasis & Penggerak Utama
    makeVisualRow(createFixedCell('Kerangka\nUtama /\nChasis', { widthDxa: 1680, rowSpan: 9, bold: true, align: AlignmentType.CENTER }), createFixedCell('Rangka\nPenguat', { widthDxa: 1850, rowSpan: 3, align: AlignmentType.CENTER }), 'Korosi', /korosi.*rangka/i),
    makeVisualRow(null, null, 'Keretakan', /keretakan.*rangka/i),
    makeVisualRow(null, null, 'Perubahan Bentuk', /perubahan bentuk.*rangka/i),
    makeVisualRow(null, createFixedCell('Pemberat\n(C/W)', { widthDxa: 1850, rowSpan: 2, align: AlignmentType.CENTER }), 'Korosi', /korosi.*pemberat/i),
    makeVisualRow(null, null, 'Kondisi', /kondisi.*pemberat/i),
    makeVisualRow(null, createFixedCell('Perlengkapan\nLain', { widthDxa: 1850, rowSpan: 4, align: AlignmentType.CENTER }), 'Lantai/Dek', /lantai|dek/i),
    makeVisualRow(null, null, 'Tangga / pijakan', /tangga|pijakan/i),
    makeVisualRow(null, null, 'Baut-baut Pengikat', /baut pengikat/i),
    makeVisualRow(null, null, 'Dudukan Operator\n(Jok)', /jok|operator seat/i),

    makeVisualRow(createFixedCell('Penggerak\nUtama', { widthDxa: 1680, rowSpan: 17, bold: true, align: AlignmentType.CENTER }), createFixedCell('Sistem', { widthDxa: 1850, rowSpan: 7, align: AlignmentType.CENTER }), 'Pendinginan', /pendingin/i),
    makeVisualRow(null, null, 'Pelumas', /pelumas.*mesin/i),
    makeVisualRow(null, null, 'Bahan bakar', /bahan bakar/i),
    makeVisualRow(null, null, 'Pemasukan udara', /pemasukan udara|air intake/i),
    makeVisualRow(null, null, 'Gas buang', /gas buang|exhaust/i),
    makeVisualRow(null, null, 'Starter', /starter/i, true),
    makeVisualRow(null, null, 'Motor elektrik', /motor elektrik/i),
    makeVisualRow(null, createFixedCell('Kelistrikan', { widthDxa: 1850, rowSpan: 10, align: AlignmentType.CENTER }), 'Accu / Battery', /accu|battery/i, true),
    makeVisualRow(null, null, 'Dinamo starting', /dinamo start/i, true),
    makeVisualRow(null, null, 'Alternator', /alternator/i),
    makeVisualRow(null, null, 'Kabel Accu', /kabel accu/i, true),
    makeVisualRow(null, null, 'Kabel instalasi', /kabel instalasi/i),
    makeVisualRow(null, null, 'Lampu penerangan', /lampu penerangan/i),
    makeVisualRow(null, null, 'Lampu pengaman\n/Sign', /lampu sign|lampu pengaman/i),
    makeVisualRow(null, null, 'Klakson', /klakson/i),
    makeVisualRow(null, null, 'Penghapus kaca\n/Wiper', /wiper/i),
    makeVisualRow(null, null, 'Pengaman lebur /\nSekring', /sekring|fuse/i),

    // HAL 5: Dash Board & Komponen Bagian Bawah (Kemudi & Roda)
    makeVisualRow(createFixedCell('Penggerak\nUtama', { widthDxa: 1680, rowSpan: 9, bold: true, align: AlignmentType.CENTER }), createFixedCell('Dash Board', { widthDxa: 1850, rowSpan: 9, italics: true, align: AlignmentType.CENTER }), 'Indikator\ntemperature', /indikator temperature/i),
    makeVisualRow(null, null, 'Tekanan oli mesin', /tekanan oli/i),
    makeVisualRow(null, null, 'Tekanan hidrolik', /tekanan hidrolik/i),
    makeVisualRow(null, null, 'Hour Meter', /hour meter/i, true),
    makeVisualRow(null, null, 'Pemanas awal /\nGlow Plug', /glow plug|pemanas awal/i),
    makeVisualRow(null, null, 'Indikator bahan\nbakar', /indikator bahan bakar/i),
    makeVisualRow(null, null, 'Indikator beban', /indikator beban/i),
    makeVisualRow(null, null, 'Load\nChart/NamePlate', /load chart|nameplate/i, true),
    makeVisualRow(null, null, 'Pengisian accu /\nAmpere', /pengisian accu|ampere/i),

    makeVisualRow(createFixedCell('Komponen\nBagian\nBawah', { widthDxa: 1680, rowSpan: 13, bold: true, align: AlignmentType.CENTER }), createFixedCell('Sistem\nKemudi', { widthDxa: 1850, rowSpan: 7, align: AlignmentType.CENTER }), 'Kemudi roda', /kemudi roda/i),
    makeVisualRow(null, null, 'Batang kemudi', /batang kemudi/i),
    makeVisualRow(null, null, 'Kotak gigi / Gear\nBox', /gear box|kotak gigi/i),
    makeVisualRow(null, null, 'Pengubah gerak /\nPitman', /pitman/i),
    makeVisualRow(null, null, 'Batang tarik /Drag\nlink', /drag link/i),
    makeVisualRow(null, null, 'Tie rod', /tie rod/i, true),
    makeVisualRow(null, null, 'Pelumasan', /pelumasan kemudi/i),
    makeVisualRow(null, createFixedCell('Roda', { widthDxa: 1850, rowSpan: 6, align: AlignmentType.CENTER }), 'Front', /roda front|roda depan/i, true),
    makeVisualRow(null, null, 'Rear', /roda rear|roda belakang/i, true),
    makeVisualRow(null, null, 'Baut pengikat', /baut pengikat roda/i),
    makeVisualRow(null, null, 'Tromol / Hub', /tromol|hub/i),
    makeVisualRow(null, null, 'Pelumasan', /pelumasan roda/i),
    makeVisualRow(null, null, 'Perlengkapan\nmekanis', /perlengkapan mekanis roda/i),

    // HAL 6: Kopling, Gardan, Rem, Transmisi
    makeVisualRow(createFixedCell('Komponen\nBagian\nBawah', { widthDxa: 1680, rowSpan: 11, bold: true, align: AlignmentType.CENTER }), createFixedCell('Kopling', { widthDxa: 1850, rowSpan: 6, align: AlignmentType.CENTER }), 'Rumah kopling', /rumah kopling/i),
    makeVisualRow(null, null, 'Kondisi Kopling', /kondisi kopling/i),
    makeVisualRow(null, null, 'Pelumas/oli\ntransmisi', /oli transmisi/i),
    makeVisualRow(null, null, 'Kebocoran\ntransmisi', /kebocoran transmisi/i),
    makeVisualRow(null, null, 'Poros penghubung', /poros penghubung/i),
    makeVisualRow(null, null, 'Perlengkapan\nmekanis', /mekanis kopling/i),
    makeVisualRow(null, createFixedCell('Gardan\n(Differential)', { widthDxa: 1850, rowSpan: 5, align: AlignmentType.CENTER }), 'Rumah gardan', /rumah gardan/i),
    makeVisualRow(null, null, 'Kondisi gardan', /kondisi gardan/i),
    makeVisualRow(null, null, 'Pelumasan/oli\ngardan', /oli gardan/i),
    makeVisualRow(null, null, 'Kebocoran gardan', /kebocoran gardan/i),
    makeVisualRow(null, null, 'Poros penghubung', /poros gardan/i),

    makeVisualRow(createFixedCell('Komponen\nBagian\nBawah', { widthDxa: 1680, rowSpan: 9, bold: true, align: AlignmentType.CENTER }), createFixedCell('Rem (Brake)', { widthDxa: 1850, rowSpan: 5, align: AlignmentType.CENTER }), 'Kondisi rem utama', /rem utama/i),
    makeVisualRow(null, null, 'Kondisi rem tangan', /rem tangan|rem parkir/i),
    makeVisualRow(null, null, 'Kondisi rem darurat', /rem darurat/i),
    makeVisualRow(null, null, 'Kebocoran', /kebocoran rem/i),
    makeVisualRow(null, null, 'Komponen mekanis', /komponen mekanis rem/i),
    makeVisualRow(null, createFixedCell('Transmisi', { widthDxa: 1850, rowSpan: 4, align: AlignmentType.CENTER }), 'Rumah transmisi', /rumah transmisi/i),
    makeVisualRow(null, null, 'Pelumas/oli\ntransmisi', /oli transmisi/i),
    makeVisualRow(null, null, 'Kebocoran transmisi', /kebocoran transmisi/i),
    makeVisualRow(null, null, 'Perlengkapan\nmekanis', /mekanis transmisi/i),

    // HAL 7: Attachment, Hidrolik, Charging
    makeVisualRow(createFixedCell('Attachment /\nPerlengkapan', { widthDxa: 1680, rowSpan: 8, bold: true, italics: true, align: AlignmentType.CENTER }), createFixedCell('Tiang\nPenyangga\n(Mast)', { widthDxa: 1850, rowSpan: 5, align: AlignmentType.CENTER }), 'Keausan', /keausan mast/i),
    makeVisualRow(null, null, 'Keretakan', /keretakan mast/i),
    makeVisualRow(null, null, 'Perubahan bentuk', /perubahan bentuk mast/i),
    makeVisualRow(null, null, 'Pelumasan', /pelumasan mast/i),
    makeVisualRow(null, null, 'Poros dan bantalan', /poros.*bantalan/i),
    makeVisualRow(null, createFixedCell('Rantai\nPengangkat\n(Lift Chain)', { widthDxa: 1850, rowSpan: 3, align: AlignmentType.CENTER }), 'Kondisi rantai', /kondisi rantai/i),
    makeVisualRow(null, null, 'Perubahan bentuk', /perubahan bentuk rantai/i),
    makeVisualRow(null, null, 'Pelumasan rantai', /pelumasan rantai/i),

    makeVisualRow(createFixedCell('Komponen\nHidrolik', { widthDxa: 1680, rowSpan: 18, bold: true, align: AlignmentType.CENTER }), createFixedCell('Tangki', { widthDxa: 1850, rowSpan: 5, align: AlignmentType.CENTER }), 'Kebocoran', /kebocoran tangki hidrolik/i),
    makeVisualRow(null, null, 'Level oli hidrolik', /level oli hidrolik/i),
    makeVisualRow(null, null, 'Kondisi oli hidrolik', /kondisi oli hidrolik/i),
    makeVisualRow(null, null, 'Kondisi saluran isap', /saluran isap hidrolik/i),
    makeVisualRow(null, null, 'Kondisi saluran\nbalik', /saluran balik hidrolik/i),
    makeVisualRow(null, createFixedCell('Pompa', { widthDxa: 1850, rowSpan: 5, align: AlignmentType.CENTER }), 'Kebocoran', /kebocoran pompa/i),
    makeVisualRow(null, null, 'Kondisi saluran isap', /saluran isap pompa/i),
    makeVisualRow(null, null, 'Kondisi saluran\ntekan', /saluran tekan pompa/i),
    makeVisualRow(null, null, 'Fungsi', /fungsi pompa/i),
    makeVisualRow(null, null, 'Kelainan suara', /kelainan suara pompa/i),
    makeVisualRow(null, createFixedCell('Katup\nPengontrol /\nControl\nValve', { widthDxa: 1850, rowSpan: 6, align: AlignmentType.CENTER }), 'Kebocoran', /kebocoran valve/i),
    makeVisualRow(null, null, 'Kondisi saluran', /saluran valve/i),
    makeVisualRow(null, null, 'Fungsi relief valve', /relief valve/i),
    makeVisualRow(null, null, 'Fungsi Katup\nSilinder Angkat', /katup silinder angkat/i),
    makeVisualRow(null, null, 'Fungsi katup\nsilinder ungkit', /katup silinder ungkit/i),
    makeVisualRow(null, null, 'Fungsi katup\nsilinder kemudi', /katup silinder kemudi/i),
    makeVisualRow(null, createFixedCell('Aktuator', { widthDxa: 1850, rowSpan: 2, align: AlignmentType.CENTER }), 'Kebocoran', /kebocoran aktuator/i),
    makeVisualRow(null, null, 'Kondisi saluran', /saluran aktuator/i),

    makeVisualRow(createFixedCell('Charging', { widthDxa: 1680, rowSpan: 3, bold: true, align: AlignmentType.CENTER }), createFixedCell('Sistem\nPengisian\nBattery', { widthDxa: 1850, rowSpan: 3, align: AlignmentType.CENTER }), 'Socket / Fitting', /socket|fitting/i, true),
    makeVisualRow(null, null, 'Kabel', /kabel charging/i),
    makeVisualRow(null, null, 'Ruangan', /ruangan charging/i)
  ];

  contentChildren.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [1680, 1850, 3250, 1050, 1150, 1100],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: bab3Rows
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ===========================================================================
  // HALAMAN 8: BAB IV. PEMERIKSAAN DENGAN MESIN HIDUP (26 Baris Referensi Hal 8)
  // Grid: [5080, 1600, 1600, 1800] = 10080 DXA
  // ===========================================================================
  const makeEngineRow = (param, searchRegex, italics = false) => {
    const cond = getConditionChoice([searchRegex, param]);
    return new TableRow({
      cantSplit: true,
      children: [
        createFixedCell(param, { widthDxa: 5080, italics, margins: { top: 55, bottom: 55, left: 100, right: 100 } }),
        createFixedCell(cond.ok, { widthDxa: 1600, align: AlignmentType.CENTER, margins: { top: 55, bottom: 55, left: 60, right: 60 } }),
        createFixedCell(cond.nok, { widthDxa: 1600, align: AlignmentType.CENTER, margins: { top: 55, bottom: 55, left: 60, right: 60 } }),
        createFixedCell(cond.ket || (isBlank ? '' : '-'), { widthDxa: 1800, align: AlignmentType.CENTER, margins: { top: 55, bottom: 55, left: 60, right: 60 } })
      ]
    });
  };

  const bab4Rows = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('IV. PEMERIKSAAN DENGAN MESIN HIDUP', { widthDxa: 10080, columnSpan: 4, bold: true, size: 22 })
      ]
    }),
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('Pemeriksaan\nKomponen', { widthDxa: 5080, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Kondisi', { widthDxa: 3200, columnSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Keterangan', { widthDxa: 1800, rowSpan: 2, bold: true, align: AlignmentType.CENTER })
      ]
    }),
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('Memenuhi\nSyarat K3', { widthDxa: 1600, bold: true, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Tidak\nMemenuhi\nSyarat K3', { widthDxa: 1600, bold: true, align: AlignmentType.CENTER, size: 18 })
      ]
    }),
    makeEngineRow('Dinamo starter', /dinamo starter/i, true),
    makeEngineRow('Kerja instrument/ Indikator', /kerja instrument|indikator/i),
    makeEngineRow('Kerja perlengkapan listrik (busi, rotor, dll.\nPada bensin)', /perlengkapan listrik/i),
    makeEngineRow('Kebocoran-kebocoran :', /kebocoran/i),
    makeEngineRow('- oli engine', /kebocoran.*oli engine/i),
    makeEngineRow('- Bahan bakar', /kebocoran.*bahan bakar/i),
    makeEngineRow('- air pendingin', /kebocoran.*air pendingin/i),
    makeEngineRow('- oli hidrolik', /kebocoran.*oli hidrolik/i),
    makeEngineRow('- oli transmisi', /kebocoran.*oli transmisi/i),
    makeEngineRow('- oli final drive', /kebocoran.*oli final drive/i),
    makeEngineRow('- minyak rem', /kebocoran.*minyak rem|minyak rem/i),
    makeEngineRow('Kerja kopling', /kerja kopling/i),
    makeEngineRow('Kerja persnelling (maju mundur)', /persnelling/i),
    makeEngineRow('Kerja rem tangan dan kaki', /rem tangan dan kaki/i),
    makeEngineRow('Kerja klakson signal alarm', /klakson/i),
    makeEngineRow('Kerja lampu-lampu (rem, dim, sein, dll)', /lampu/i),
    makeEngineRow('Motor hidrolik / sistem hidrolik', /motor hidrolik/i),
    makeEngineRow('Kerja silinder stir/ power stering', /power stering|silinder stir/i),
    makeEngineRow('Kerja silinder pengangkat dan perlengkapan', /silinder pengangkat/i),
    makeEngineRow('Kerja silinder ungkit dan perlengkapan', /silinder ungkit/i),
    makeEngineRow('Kondisi gas buang', /gas buang/i),
    makeEngineRow('Kerja semua tuas-tuas kontrol', /tuas-tuas kontrol|tuas kendali/i),
    makeEngineRow('Suara berisik dari engine', /suara berisik.*engine/i),
    makeEngineRow('Suara berisik dari turbocharger', /turbocharger/i),
    makeEngineRow('Suara berisik dari transmisi', /suara berisik.*transmisi/i),
    makeEngineRow('Suara berisik dari pompa hidrolik', /suara berisik.*pompa hidrolik/i),
    makeEngineRow('Suara berisik pada tutup pelindung', /tutup pelindung/i)
  ];

  contentChildren.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [5080, 1600, 1600, 1800],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: bab4Rows
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ===========================================================================
  // HALAMAN 9: NDT MAGNETIC PARTICLE INSPECTION TEST REPORT (Referensi Hal 9)
  // Grid 6 kolom: [1800, 1300, 1200, 1800, 1300, 2680] = 10080 DXA
  // ===========================================================================
  const logoPath = getOfficialLogoPath();
  const logoBuf = logoPath && fs.existsSync(logoPath) ? fs.readFileSync(logoPath) : null;
  const ndtForkKananBuf = findPhotoBuffer(['ndt fork kanan', 'fork kanan', 'ndt kanan']);
  const ndtForkKiriBuf = findPhotoBuffer(['ndt fork kiri', 'fork kiri', 'ndt kiri']);

  const ndtHeaderLeftChildren = [
    ...(logoBuf
      ? [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 40 },
            children: [new ImageRun({ data: logoBuf, transformation: fitImageDimensions(logoBuf, 95, 55) })]
          })
        ]
      : []),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [new TextRun({ text: 'PT. UPAYA RIKSA DAYA', bold: true, size: 18, font: 'Times New Roman' })]
    })
  ];

  const ndtRows = [
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell(ndtHeaderLeftChildren, { widthDxa: 3100, columnSpan: 2, align: AlignmentType.CENTER }),
        createFixedCell('NDT\nMAGNETIC PARTICLE INSPECTION TEST REPORT', {
          widthDxa: 6980,
          columnSpan: 4,
          bold: true,
          size: 20,
          align: AlignmentType.CENTER
        })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Client', { widthDxa: 1800, size: 18 }),
        createFixedCell(`: ${clientName || '........................................'}`, { widthDxa: 4300, columnSpan: 3, size: 18 }),
        createFixedCell(`Date : ${inspDateSlash}`, { widthDxa: 3980, columnSpan: 2, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Location', { widthDxa: 1800, size: 18 }),
        createFixedCell(`: ${location || '........................................'}`, { widthDxa: 8280, columnSpan: 5, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Subject', { widthDxa: 1800, size: 18 }),
        createFixedCell(`: ${equipmentTitle || 'Forklift'}`, { widthDxa: 1300, size: 18 }),
        createFixedCell('Material', { widthDxa: 1200, size: 18 }),
        createFixedCell(': C/S', { widthDxa: 1800, size: 18 }),
        createFixedCell('Procedure', { widthDxa: 1300, size: 18 }),
        createFixedCell(': ASME BPVC.V\narticle 7', { widthDxa: 2680, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Serial No', { widthDxa: 1800, size: 18 }),
        createFixedCell(`: ${serialNo || '....................'}`, { widthDxa: 1300, size: 18 }),
        createFixedCell('Temp.', { widthDxa: 1200, size: 18 }),
        createFixedCell(': Ambient', { widthDxa: 1800, size: 18 }),
        createFixedCell('Acc. Criteria', { widthDxa: 1300, size: 18 }),
        createFixedCell(': ASME BPVC.VIII\nMandatory\nAppendix 6', { widthDxa: 2680, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Surface Preparation', { widthDxa: 1800, size: 18 }),
        createFixedCell(
          '☐ As-Welded     ☐ As-Rolled     ☐ As-Forged     ☐ Grinding\n☐ Machining     ☐ Blasting      ☐ Wire Brush',
          { widthDxa: 8280, columnSpan: 5, size: 18 }
        )
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Surface Preparation', { widthDxa: 1800, size: 18 }),
        createFixedCell(
          '☐ Before/After Pwht     ☐ Before/After Load Test\n☐ Other',
          { widthDxa: 8280, columnSpan: 5, size: 18 }
        )
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Magnetization Techniques', { widthDxa: 1800, size: 18 }),
        createFixedCell('☐ Prod          ☐ Yoke', { widthDxa: 8280, columnSpan: 5, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Magnetization Currents', { widthDxa: 1800, size: 18 }),
        createFixedCell('☐ AC          ☐ DC          ☐ Permanent', { widthDxa: 8280, columnSpan: 5, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Calibration Block', { widthDxa: 1800, size: 18 }),
        createFixedCell('Weight : 40 Lb', { widthDxa: 8280, columnSpan: 5, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Examination Medium', { widthDxa: 1800, size: 18 }),
        createFixedCell('☐ Dry Visible     ☐ Wet Visible     ☐ Wet Fluorescent', { widthDxa: 8280, columnSpan: 5, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Cleaner', { widthDxa: 1800, rowSpan: 2, size: 18 }),
        createFixedCell('Merk', { widthDxa: 1300, size: 18 }),
        createFixedCell(': Magnaflux SKC-S', { widthDxa: 6980, columnSpan: 4, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Application', { widthDxa: 1300, size: 18 }),
        createFixedCell(': Spraying', { widthDxa: 6980, columnSpan: 4, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Contrast', { widthDxa: 1800, rowSpan: 2, size: 18 }),
        createFixedCell('Merk', { widthDxa: 1300, size: 18 }),
        createFixedCell(': Magnaflux WCP-2', { widthDxa: 6980, columnSpan: 4, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Application', { widthDxa: 1300, size: 18 }),
        createFixedCell(': Spraying', { widthDxa: 6980, columnSpan: 4, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Magnetic Particle', { widthDxa: 1800, rowSpan: 2, size: 18 }),
        createFixedCell('Merk', { widthDxa: 1300, size: 18 }),
        createFixedCell(': Magnaflux 7HF', { widthDxa: 6980, columnSpan: 4, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('Application', { widthDxa: 1300, size: 18 }),
        createFixedCell(': Spraying', { widthDxa: 6980, columnSpan: 4, size: 18 })
      ]
    }),
    // Results Subheaders
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('No', { widthDxa: 1800, bold: true, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Description', { widthDxa: 2500, columnSpan: 2, bold: true, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Indication', { widthDxa: 1800, bold: true, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Result', { widthDxa: 1300, bold: true, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Remark', { widthDxa: 2680, bold: true, align: AlignmentType.CENTER, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('1', { widthDxa: 1800, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Fork kanan', { widthDxa: 2500, columnSpan: 2, size: 18 }),
        createFixedCell(getResultVal([/ndt.*kanan|indikasi.*kanan/i], '....................'), { widthDxa: 1800, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell(getResultVal([/hasil.*ndt.*kanan/i], '......'), { widthDxa: 1300, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell(getResultVal([/keterangan.*ndt.*kanan/i], ''), { widthDxa: 2680, align: AlignmentType.CENTER, size: 18 })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        createFixedCell('2', { widthDxa: 1800, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell('Fork kiri', { widthDxa: 2500, columnSpan: 2, size: 18 }),
        createFixedCell(getResultVal([/ndt.*kiri|indikasi.*kiri/i], '....................'), { widthDxa: 1800, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell(getResultVal([/hasil.*ndt.*kiri/i], '......'), { widthDxa: 1300, align: AlignmentType.CENTER, size: 18 }),
        createFixedCell(getResultVal([/keterangan.*ndt.*kiri/i], ''), { widthDxa: 2680, align: AlignmentType.CENTER, size: 18 })
      ]
    }),
    // Photo row: MUST span 3 + 3 = 6 columns!
    new TableRow({
      cantSplit: true,
      children: [
        new TableCell({
          width: { size: 4300, type: WidthType.DXA },
          columnSpan: 3,
          borders: TABLE_BORDERS_BLACK,
          margins: { top: 90, bottom: 90, left: 90, right: 90 },
          children: [
            ...(ndtForkKananBuf
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 60 },
                    children: [new ImageRun({ data: ndtForkKananBuf, transformation: fitImageDimensions(ndtForkKananBuf, 190, 150) })]
                  })
                ]
              : [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 400, after: 400 },
                    children: [new TextRun({ text: ' ', size: 18 })]
                  })
                ]),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: 'Fork kanan', bold: true, size: 18, font: 'Times New Roman' })]
            })
          ]
        }),
        new TableCell({
          width: { size: 5780, type: WidthType.DXA },
          columnSpan: 3,
          borders: TABLE_BORDERS_BLACK,
          margins: { top: 90, bottom: 90, left: 90, right: 90 },
          children: [
            ...(ndtForkKiriBuf
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 60 },
                    children: [new ImageRun({ data: ndtForkKiriBuf, transformation: fitImageDimensions(ndtForkKiriBuf, 190, 150) })]
                  })
                ]
              : [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 400, after: 400 },
                    children: [new TextRun({ text: ' ', size: 18 })]
                  })
                ]),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: 'Fork kiri', bold: true, size: 18, font: 'Times New Roman' })]
            })
          ]
        })
      ]
    })
  ];

  contentChildren.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [1800, 1300, 1200, 1800, 1300, 2680],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: ndtRows
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ===========================================================================
  // HALAMAN 10: BAB V. PENGUJIAN & DEFLEKSI GARPU (Referensi Hal 10)
  // ===========================================================================
  const diagramPath = getTemplateAsset('diagram_defleksi.png');
  const diagramBuf = diagramPath && fs.existsSync(diagramPath) ? fs.readFileSync(diagramPath) : null;

  const deflL = getResultVal([/panjang garpu|L garpu|fork_length/i], '');
  const deflH = getResultVal([/tinggi garpu|H garpu|fork_height/i], '');
  const deflX = getResultVal([/defleksi aktual|X aktual|actual_deflection/i], '');
  const parsedL = parseFloat(String(deflL || '').replace(/[^0-9.,]/g, '').replace(',', '.'));
  const parsedDefl = parseFloat(String(deflX || '').replace(/[^0-9.,]/g, '').replace(',', '.'));
  const maxPermittedDefl = !Number.isNaN(parsedL) && parsedL > 0 ? (parsedL / 33).toFixed(1) : null;
  const loadTestChoice = getResultVal([/uji beban|defleksi garpu/i], '');

  const noLoadText =
    getResultVal([/pengujian tanpa beban|uji tanpa beban/i], '') ||
    'Forklift dilakukan pengujian Tanpa Beban dengan menyalakan mesin, berbelok kanan dan kiri, mengangkat fork dengan ketinggian maksimal dengan keadaan ............................................................';
  const loadText =
    getResultVal([/pengujian dengan beban/i], '') ||
    `Forklift dilakukan pengujian dengan beban ${capacityStr || '....................'}, beban diangkat ±70 cm dari atas lantai dan tahan selama ±10 Menit posisi stabil, pengujian dengan beban hasil ............................`;

  contentChildren.push(
    new Paragraph({
      spacing: { before: 120, after: 180 },
      children: [new TextRun({ text: 'V.   PENGUJIAN', bold: true, size: 24, font: 'Times New Roman' })]
    }),
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [3200, 6880],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_NONE,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell('Pengujian Tanpa Beban', { widthDxa: 3200, bold: true, size: 22, verticalAlign: VerticalAlign.TOP }),
            createFixedCell(`: ${noLoadText}`, { widthDxa: 6880, size: 22, verticalAlign: VerticalAlign.TOP })
          ]
        }),
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell('Pengujian dengan Beban', { widthDxa: 3200, bold: true, size: 22, verticalAlign: VerticalAlign.TOP }),
            createFixedCell(`: ${loadText}`, { widthDxa: 6880, size: 22, verticalAlign: VerticalAlign.TOP })
          ]
        })
      ]
    }),
    new Paragraph({
      spacing: { before: 220, after: 40 },
      children: [new TextRun({ text: 'PENGUKURAN DEFLEKSI PADA FORK', size: 22, font: 'Times New Roman' })]
    }),
    new Paragraph({
      spacing: { before: 0, after: 140 },
      children: [new TextRun({ text: 'Mengingat          : Pasal 77 (1) b. Permenaker No. 08 Tahun 2020', size: 22, font: 'Times New Roman' })]
    })
  );

  if (diagramBuf) {
    contentChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new ImageRun({
            data: diagramBuf,
            transformation: fitImageDimensions(diagramBuf, 360, 150)
          })
        ]
      })
    );
  }

  const deflVerdictText =
    !Number.isNaN(parsedDefl) && maxPermittedDefl
      ? parsedDefl <= Number(maxPermittedDefl)
        ? `Jadi, defleksi ${parsedDefl} mm ≤ ${maxPermittedDefl} mm ( MEMENUHI )`
        : `Jadi, defleksi ${parsedDefl} mm > ${maxPermittedDefl} mm ( TIDAK MEMENUHI )`
      : loadTestChoice
      ? `Status Pengujian Beban & Defleksi Garpu: ${loadTestChoice}.`
      : 'Jadi, defleksi ............ mm < ............ mm ( ........................................ )';

  contentChildren.push(
    ...multilineParagraphs(
      `Diketahui\n` +
        `H          = ${deflH || '.................... mm'}\n` +
        `L          = ${deflL || '.................... mm'}\n` +
        `X Aktual   = ${deflX || '.................... mm'}\n` +
        `Defleksi Maksimal yang diperbolehkan = 1/33 L = ${maxPermittedDefl ? `${maxPermittedDefl} mm` : '.................... mm'}\n\n` +
        `•   X Perhitungan   = √(H² + L²) = .................... mm\n` +
        `•   Defleksi aktual = X Aktual - X Perhitungan = .................... mm\n\n` +
        deflVerdictText,
      { size: 21, font: 'Times New Roman' },
      { spacing: { after: 60 } }
    ),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ===========================================================================
  // HALAMAN 11: BAB VI. KESIMPULAN, BAB VII. SYARAT - SYARAT & TTD INSPECTOR
  // ===========================================================================
  const hasExplicitConclusion = Boolean(
    data.conclusion &&
      ['MEMENUHI_SYARAT', 'MEMENUHI_SYARAT_DENGAN_CATATAN', 'TIDAK_MEMENUHI_SYARAT'].includes(data.conclusion)
  );
  const verdictPhrase =
    data.conclusion === 'TIDAK_MEMENUHI_SYARAT'
      ? 'TIDAK MEMENUHI PERSYARATAN K3'
      : data.conclusion === 'MEMENUHI_SYARAT_DENGAN_CATATAN'
      ? 'MEMENUHI PERSYARATAN K3 DENGAN CATATAN'
      : data.conclusion === 'MEMENUHI_SYARAT'
      ? 'MEMENUHI PERSYARATAN K3'
      : '.........................................';

  const locationClause =
    location && clientName
      ? `. Unit berada pada lokasi ${location}, ${clientName}`
      : location
      ? `. Unit berada pada lokasi ${location}`
      : clientName
      ? `. Unit berada pada ${clientName}`
      : '';

  const recText =
    report.recommendations && report.recommendations !== '-' && report.recommendations !== 'Belum diisi.'
      ? report.recommendations
      : null;

  const inspectorSigBuf = resolveAttachmentBuffer(
    data.inspector_signature_path ||
      data.inspector_signature ||
      data.signature_data_url ||
      data.signature_file_id ||
      data.inspector_signature_file_id ||
      data.inspector_sig_file_id
  );

  const inspectorSigParagraphs = [
    ...multilineParagraphs(
      `Jakarta, ${reportDateStr}\nYang Memeriksa/ Menguji\nAhli K3 Pesawat Angkat dan Angkut`,
      { size: 22, font: 'Times New Roman', bold: true },
      { alignment: AlignmentType.CENTER, spacing: { after: 60 } }
    ),
    inspectorSigBuf
      ? new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 80 },
          children: [
            new ImageRun({
              data: inspectorSigBuf,
              transformation: fitImageDimensions(inspectorSigBuf, 140, 68)
            })
          ]
        })
      : new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 380, after: 380 },
          children: [new TextRun({ text: ' ', size: 22 })]
        }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [
        new TextRun({
          text: data.inspector_signer_name || inspectorName || '............................................................',
          bold: true,
          underline: {},
          size: 22,
          font: 'Times New Roman'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0 },
      children: [
        new TextRun({
          text: inspectorSkpNo ? `${inspectorSkpNo}` : 'No. Reg: ............................................................',
          bold: true,
          size: 22,
          font: 'Times New Roman'
        })
      ]
    })
  ];

  contentChildren.push(
    new Paragraph({
      spacing: { before: 140, after: 120 },
      children: [new TextRun({ text: 'VI.   KESIMPULAN', bold: true, size: 24, font: 'Times New Roman' })]
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: !hasExplicitConclusion
            ? `        Atas dasar hasil pemeriksaan dan pengujian tersebut di atas, maka dapat disimpulkan bahwa ${equipmentTitle}, dengan Nomor Seri : ${serialNo || '....................'}, Tahun : ${yearStr || '....................'}, Kapasitas : ${capacityStr || '....................'}, dinyatakan .........................................${locationClause} dengan mengikuti rekomendasi dan syarat-syarat keselamatan kerja yang berlaku.`
            : `        Atas dasar hasil pemeriksaan dan pengujian tersebut di atas, maka dapat disimpulkan bahwa ${equipmentTitle}, dengan Nomor Seri : ${serialNo || '-'}, Tahun : ${yearStr || '-'}, Kapasitas : ${capacityStr || '-'}, dinyatakan ${verdictPhrase}${locationClause} dengan wajib mengikuti rekomendasi dan syarat-syarat keselamatan kerja berikut:`,
          size: 22,
          font: 'Times New Roman'
        })
      ]
    }),
    new Paragraph({
      spacing: { before: 60, after: 120 },
      children: [new TextRun({ text: 'VII.   SYARAT - SYARAT', bold: true, size: 24, font: 'Times New Roman' })]
    }),
    ...[
      '1.   Operator yang mengoperasikan unit harus memiliki Lisensi Operator dari Kemnaker RI',
      '2.   Lakukan perawatan dan pembersihan rutin secara berkala pada unit.',
      `3.   Lakukan pemeriksaan dan pengujian berkala pada unit paling lambat tanggal ${reInspDateStr || '........................................'} sesuai dengan PER.08/MEN/2020 Tentang Keselamatan Dan Kesehatan Kerja Pesawat Angkat dan Pesawat Angkut`,
      ...(recText ? [`4.   ${recText}`] : [])
    ].map(
      (line) =>
        new Paragraph({
          spacing: { before: 0, after: 60 },
          indent: { left: 360, hanging: 360 },
          children: [new TextRun({ text: line, size: 22, font: 'Times New Roman' })]
        })
    ),
    new Paragraph({ spacing: { before: 240, after: 0 }, children: [new TextRun({ text: '', size: 12 })] }),
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [5040, 5040],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_NONE,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell('', { widthDxa: 5040 }),
            createFixedCell(inspectorSigParagraphs, { widthDxa: 5040 })
          ]
        })
      ]
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ===========================================================================
  // HALAMAN 12+: BAB VIII. DOKUMENTASI (Dinamis sesuai Tab Dokumentasi Inspector)
  // ===========================================================================
  const bab8Children = buildBab8DynamicDocumentation(data, { resolveAttachmentBuffer });
  contentChildren.push(...bab8Children);

  // ===========================================================================
  // LAMPIRAN SKP KEMNAKER RI
  // ===========================================================================
  const existingCertPaths = ['cert_skp_pjk3_1.jpg', 'cert_skp_pjk3_2.jpg']
    .map((cf) => getTemplateAsset(cf))
    .filter((cp) => cp && fs.existsSync(cp));

  if (existingCertPaths.length > 0) {
    contentChildren.push(new Paragraph({ children: [new PageBreak()] }));
    existingCertPaths.forEach((cp, idx) => {
      const certBuf = fs.readFileSync(cp);
      contentChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ImageRun({
              data: certBuf,
              transformation: fitImageDimensions(certBuf, 500, 740)
            })
          ]
        })
      );
      if (idx < existingCertPaths.length - 1) {
        contentChildren.push(new Paragraph({ children: [new PageBreak()] }));
      }
    });
  }

  return new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Times New Roman',
            size: 20,
            color: '000000'
          }
        }
      }
    },
    sections: [
      {
        properties: F4_PAGE_PROPERTIES,
        children: [
          redBannerTop,
          yearParagraph,
          titleParagraph,
          titleCertParagraph,
          titleDomainParagraph,
          coverInfoTable,
          coverHeroElement,
          ...coverFooterLines,
          redBannerBottom
        ]
      },
      {
        properties: F4_PAGE_PROPERTIES,
        footers: {
          default: createRunningFooter(companyProfile)
        },
        children: contentChildren
      }
    ]
  });
}

/**
 * Entrypoint: Generate Laporan Hasil Pemeriksaan dan Pengujian (LHPP) DOCX Buffer
 */
export async function generateLhppDocxBuffer(data) {
  const [report, companyProfile] = await Promise.all([
    Promise.resolve(buildLhppReportContent(data)),
    getCompanyProfile().catch(() => null)
  ]);

  // Prioritas 1: Jika jenis alat/bidang memiliki file template Word (.docx) kustom dari Super Admin
  let customTemplateBuf = Buffer.isBuffer(data.template_docx_buffer) ? data.template_docx_buffer : null;
  if (!customTemplateBuf && data.template_docx_storage_key) {
    try {
      const tplPath = resolveAttachmentPath(data.template_docx_storage_key);
      if (tplPath && fs.existsSync(tplPath)) {
        customTemplateBuf = fs.readFileSync(tplPath);
      }
    } catch {
      customTemplateBuf = null;
    }
  }
  if (customTemplateBuf) {
    return await fillDocxTemplateBuffer(customTemplateBuf, data, report, companyProfile, {
      formatDateIndo,
      addYear,
      resolveAttachmentBuffer
    });
  }

  const isForklift = /forklift/i.test(
    `${data.object_name || ''} ${data.equipment_type_name || ''} ${data.category_name || ''} ${report.categoryName || ''}`
  );

  const doc = isForklift
    ? buildForkliftDocxDocument(data, report, companyProfile)
    : buildEquipmentDocxDocument(data, report, companyProfile, {
        F4_PAGE_PROPERTIES,
        createRunningFooter: () => createRunningFooter(companyProfile),
        formatDateIndo,
        addYear,
        resolveAttachmentBuffer,
        getOfficialLogoPath
      });

  return await Packer.toBuffer(doc);
}

// =============================================================================
// BERITA ACARA PEMERIKSAAN (BAP) DOCX GENERATOR
// =============================================================================
export async function generateBapDocxBuffer(bap) {
  const companyProfile = await getCompanyProfile().catch(() => null);
  const companyName = companyProfile?.company_name || 'PT UPAYA RIKSA DAYA';
  const tagline = companyProfile?.tagline || 'JASA PEMERIKSAAN & PENGUJIAN KESELAMATAN DAN KESEHATAN KERJA (PJK3)';
  const equipmentTitle = String(
    bap.equipment_subtype_name ||
      bap.equipment_type_name ||
      bap.object_name ||
      bap.equipment_name ||
      bap.equipment_type ||
      bap.category_name ||
      'ALAT K3'
  )
    .trim()
    .toUpperCase();

  const logoPath = getOfficialLogoPath();
  const logoBuf = logoPath && fs.existsSync(logoPath) ? fs.readFileSync(logoPath) : null;
  const logoParagraph = logoBuf
    ? new Paragraph({
        children: [
          new ImageRun({
            data: logoBuf,
            transformation: fitImageDimensions(logoBuf, 92, 64)
          })
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 100 }
      })
    : null;

  const hasConclusion = Boolean(bap.conclusion);
  const isNotCompliant = bap.conclusion === 'TIDAK_MEMENUHI_SYARAT';
  const statusColor = !hasConclusion ? '334155' : isNotCompliant ? '991B1B' : '107038';
  const statusText = !hasConclusion
    ? 'MEMENUHI / TIDAK MEMENUHI *) (Kesimpulan teknis menunggu penyelesaian checklist & LHPP)'
    : isNotCompliant
    ? 'TIDAK MEMENUHI PERSYARATAN K3'
    : bap.conclusion === 'MEMENUHI_SYARAT_DENGAN_CATATAN'
    ? 'MEMENUHI PERSYARATAN K3 DENGAN CATATAN'
    : 'MEMENUHI PERSYARATAN KESELAMATAN DAN KESEHATAN KERJA';

  const companyHeader = new Paragraph({
    children: [new TextRun({ text: companyName, bold: true, size: 26, color: 'C81E1E' })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 40 }
  });

  const subHeader = new Paragraph({
    children: [new TextRun({ text: tagline, size: 16, color: '64748B' })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 160 }
  });

  const titleParagraph = new Paragraph({
    children: [new TextRun({ text: 'BERITA ACARA RIKSA UJI', bold: true, size: 28, color: '0F172A' })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 40 }
  });

  const equipmentTitleParagraph = new Paragraph({
    children: [new TextRun({ text: equipmentTitle, bold: true, size: 24, color: 'C81E1E' })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 60 }
  });

  const docNoParagraph = new Paragraph({
    children: [new TextRun({ text: `No: ${bap.bap_no || 'DRAF'}`, bold: true, size: 20 })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 200 }
  });

  const dateFormatted = formatDateIndo(bap.inspection_date) || bap.date_formatted || formatDateIndo(new Date());
  const openingVerb = hasConclusion
    ? 'telah dilaksanakan pekerjaan pemeriksaan dan pengujian (riksa uji)'
    : 'dilaksanakan pekerjaan / berita acara pemeriksaan dan pengujian (riksa uji)';

  const introParagraph = new Paragraph({
    children: [
      new TextRun({
        text: `Pada hari ini, tanggal ${dateFormatted}, ${openingVerb} Keselamatan dan Kesehatan Kerja (K3) oleh ${companyName} terhadap peralatan kerja dengan rincian sebagai berikut:`,
        size: 18
      })
    ],
    spacing: { after: 140 }
  });

  const capText = [bap.capacity || '-', bap.capacity_unit || ''].filter(Boolean).join(' ').trim();
  const identityRows = [
    ['Objek Periksa', `${bap.object_name || equipmentTitle} (${bap.category_code || '-'})`],
    ['Nama Perusahaan / Klien', bap.client_name || '-'],
    ['Alamat Perusahaan', bap.client_address || bap.location_address || '-'],
    ['Pabrik Pembuat / Tahun', `${bap.manufacturer || bap.brand || '-'} / ${bap.manufacture_year || '-'}`],
    ['Nomor Seri / Kapasitas', `${bap.serial_number || '-'} / ${capText}`],
    ['Lokasi Pemeriksaan', `${dashText(bap.install_location, bap.location_name)}${bap.po_number ? ` (PO: ${bap.po_number})` : ''}`],
    ['Jenis Riksa Uji', bap.inspection_type || bap.service_type || 'Berkala'],
    ['Ahli K3 / Inspector', bap.inspector_signer_name || bap.inspector_name || '-']
  ].map(
    ([label, val]) =>
      new TableRow({
        cantSplit: true,
        children: [
          createFixedCell(label, { widthDxa: 3830, bold: true, size: 17 }),
          createFixedCell(String(val || '-'), { widthDxa: 6250, size: 17 })
        ]
      })
  );

  const identityTable = new Table({
    width: { size: 10080, type: WidthType.DXA },
    columnWidths: [3830, 6250],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_BLACK,
    rows: identityRows
  });

  const scopeTitle = new Paragraph({
    children: [new TextRun({ text: 'RUANG LINGKUP RIKSA UJI YANG DILAKSANAKAN', bold: true, size: 20 })],
    spacing: { before: 200, after: 80 }
  });

  const rawScopes = Array.isArray(bap.scope_items) && bap.scope_items.length > 0
    ? bap.scope_items
    : ['Pemeriksaan Data & Gambar', 'Pemeriksaan Visual', 'Uji Fungsi'];

  const scopeParagraphs = rawScopes.map(
    (s, idx) =>
      new Paragraph({
        children: [new TextRun({ text: `${idx + 1}. [✓] ${s}`, size: 17 })],
        spacing: { after: 35 }
      })
  );

  const resultTitle = new Paragraph({
    children: [new TextRun({ text: 'HASIL RIKSA UJI', bold: true, size: 20 })],
    spacing: { before: 180, after: 80 }
  });

  const conclusionParagraph = new Paragraph({
    children: [
      new TextRun({ text: 'Berdasarkan hasil riksa uji, dapat disimpulkan unit tersebut dinyatakan: ', size: 18 }),
      new TextRun({ text: statusText, bold: true, size: 18, color: statusColor })
    ],
    spacing: { after: 100 }
  });

  const defaultHonestNote = hasConclusion
    ? 'Pemeriksaan dan pengujian telah dilaksanakan sesuai standar K3.'
    : 'Berita acara disiapkan/ditandatangani di lapangan. Rincian teknis dan kesimpulan definitif dituangkan pada dokumen LHPP setelah checklist selesai dievaluasi.';

  const notesParagraph = new Paragraph({
    children: [
      new TextRun({ text: 'Catatan: ', bold: true, size: 17 }),
      new TextRun({ text: bap.notes || bap.conclusion_notes || defaultHonestNote, size: 17 })
    ],
    spacing: { after: 220 }
  });

  const inspectorSigBuf = resolveAttachmentBuffer(
    bap.inspector_signature_path || bap.inspector_sig_storage_key || bap.inspector_signature || bap.inspector_signature_file_id || bap.inspector_sig_file_id
  );
  const clientSigBuf = resolveAttachmentBuffer(
    bap.client_signature_path || bap.client_sig_storage_key || bap.client_signature || bap.client_signature_file_id || bap.client_sig_file_id
  );

  const fmtSigTimestamp = (ts) => {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      return `Ditandatangani: ${d.toLocaleDateString('id-ID')} ${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      return '';
    }
  };
  const inspSignedTime = fmtSigTimestamp(bap.inspector_signed_at);
  const clientSignedTime = fmtSigTimestamp(bap.client_signed_at);

  const inspectorSigCellParas = [
    ...multilineParagraphs(
      'Inspector / Penguji\nPT UPAYA RIKSA DAYA',
      { bold: true, size: 17, font: 'Times New Roman' },
      { alignment: AlignmentType.CENTER, spacing: { after: 60 } }
    ),
    inspectorSigBuf
      ? new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 40 },
          children: [new ImageRun({ data: inspectorSigBuf, transformation: fitImageDimensions(inspectorSigBuf, 120, 60) })]
        })
      : new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 240, after: 240 },
          children: [new TextRun({ text: ' ', size: 16 })]
        }),
    ...multilineParagraphs(
      `( ${bap.inspector_signer_name || bap.inspector_name || 'Ahli K3 Spesialis'} )\n${bap.inspector_signer_title || 'Ahli K3 Pemeriksa'}${inspSignedTime ? `\n${inspSignedTime}` : ''}`,
      { size: 15, font: 'Times New Roman', color: '555555' },
      { alignment: AlignmentType.CENTER }
    )
  ];

  const clientSigCellParas = [
    ...multilineParagraphs(
      `Pemilik Alat / Unit\n${bap.client_name || 'Perusahaan Klien'}`,
      { bold: true, size: 17, font: 'Times New Roman' },
      { alignment: AlignmentType.CENTER, spacing: { after: 60 } }
    ),
    clientSigBuf
      ? new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 40 },
          children: [new ImageRun({ data: clientSigBuf, transformation: fitImageDimensions(clientSigBuf, 120, 60) })]
        })
      : new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 240, after: 240 },
          children: [new TextRun({ text: ' ', size: 16 })]
        }),
    ...multilineParagraphs(
      `( ${bap.client_signer_name || '........................................'} )\n${bap.client_signer_title || 'Pemilik Alat / Perwakilan Klien'}${clientSignedTime ? `\n${clientSignedTime}` : ''}`,
      { size: 15, font: 'Times New Roman', color: '555555' },
      { alignment: AlignmentType.CENTER }
    )
  ];

  const sigTable = new Table({
    width: { size: 10080, type: WidthType.DXA },
    columnWidths: [5040, 5040],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_BLACK,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 5040, type: WidthType.DXA },
            borders: TABLE_BORDERS_BLACK,
            margins: { top: 120, bottom: 120, left: 120, right: 120 },
            children: inspectorSigCellParas
          }),
          new TableCell({
            width: { size: 5040, type: WidthType.DXA },
            borders: TABLE_BORDERS_BLACK,
            margins: { top: 120, bottom: 120, left: 120, right: 120 },
            children: clientSigCellParas
          })
        ]
      })
    ]
  });

  const isBothSigned = Boolean(inspectorSigBuf && clientSigBuf);
  const signatureStatusParagraph = isBothSigned
    ? new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: '✓ DITANDATANGANI SECARA ELEKTRONIK OLEH KEDUA BELAH PIHAK',
            bold: true,
            size: 15,
            color: '107038',
            font: 'Times New Roman'
          })
        ],
        spacing: { before: 100, after: 80 }
      })
    : null;

  const closingText = new Paragraph({
    children: [
      new TextRun({
        text: 'Hasil pemeriksaan ini dilakukan sesuai dengan kenyataan yang ada pada saat pemeriksaan dan pengujian unit di lapangan tanpa ada pengaruh dari pihak manapun. Demikian berita acara pemeriksaan ini dibuat dan ditandatangani oleh kedua belah pihak untuk dipergunakan sebagaimana mestinya.',
        italics: true,
        size: 15,
        color: '64748B'
      })
    ],
    alignment: AlignmentType.CENTER,
    spacing: { before: 180, after: 80 }
  });

  const doc = new Document({
    sections: [
      {
        properties: F4_PAGE_PROPERTIES,
        children: [
          ...(logoParagraph ? [logoParagraph] : []),
          companyHeader,
          subHeader,
          titleParagraph,
          equipmentTitleParagraph,
          docNoParagraph,
          introParagraph,
          identityTable,
          scopeTitle,
          ...scopeParagraphs,
          resultTitle,
          conclusionParagraph,
          notesParagraph,
          sigTable,
          ...(signatureStatusParagraph ? [signatureStatusParagraph] : []),
          closingText
        ]
      }
    ]
  });

  return await Packer.toBuffer(doc);
}
