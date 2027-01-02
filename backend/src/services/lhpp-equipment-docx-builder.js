import fs from 'node:fs';
import {
  AlignmentType,
  Document,
  ImageRun,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType
} from 'docx';
import {
  EQUIPMENT_LHPP_TEMPLATES,
  resolveEquipmentTemplateKey
} from './lhpp-docx-templates.js';
import { cleanFactualText, pickGeneralField, stripUnitOrderSuffix } from '../utils/factual-data.js';
import {
  TABLE_BORDERS_BLACK,
  TABLE_BORDERS_NONE,
  buildBab8DynamicDocumentation,
  buildSkpAppendix,
  createFixedCell,
  fitImageDimensions,
  multilineParagraphs
} from './docx-helpers.js';

/**
 * Membangun dokumen LHPP 8 Bab lengkap (I s/d VIII) untuk seluruh jenis peralatan
 * non-forklift berdasarkan struktur resmi template URD per bidang K3.
 */
export function buildEquipmentDocxDocument(
  data,
  report,
  companyProfile,
  {
    F4_PAGE_PROPERTIES,
    createRunningFooter,
    formatDateIndo,
    addYear,
    resolveAttachmentBuffer,
    getOfficialLogoPath
  }
) {
  const tplKey = resolveEquipmentTemplateKey(data, report);
  const tpl = EQUIPMENT_LHPP_TEMPLATES[tplKey] || EQUIPMENT_LHPP_TEMPLATES.PAA_CRANE;

  const td = data.technical_data && typeof data.technical_data === 'object' ? data.technical_data : {};
  const objAttrs = data.object_attributes && typeof data.object_attributes === 'object' ? data.object_attributes : {};
  const gd = data.general_data && typeof data.general_data === 'object' ? data.general_data : {};
  const photos = Array.isArray(data.photos) ? data.photos : [];

  const companyName = companyProfile?.company_name || 'PT. UPAYA RIKSA DAYA';
  const address = companyProfile?.address || 'Jl. Pondasi No. 50B Kampung Ambon, Jakarta Timur. 13210';
  const phone = companyProfile?.phone || '021 4891409, 021 4715699, 021 47861912';
  const email = companyProfile?.email || 'urd@upayariksadaya.com';

  const clientName = pickGeneralField(gd.owner_name, data.client_name, data.customer_name, data.company_name);
  const clientAddress = pickGeneralField(gd.owner_address, data.client_address, data.company_address);
  const userName = pickGeneralField(gd.user_name, data.user_name);
  const userAddress = pickGeneralField(gd.user_address, data.user_address, data.location_address);
  const picName = pickGeneralField(gd.pic_name, data.pic_name, data.contact_name);
  const location = pickGeneralField(gd.install_location, data.install_location, data.location);
  const equipmentName =
    cleanFactualText(gd.equipment_type) ||
    cleanFactualText(data.equipment_type_override) ||
    stripUnitOrderSuffix(data.equipment_subtype_name || data.equipment_type_name || data.object_name) ||
    '-';
  const serialNo = pickGeneralField(gd.serial_number, data.serial_number, data.no_seri);
  const brand = cleanFactualText(gd.brand ?? data.brand);
  const model = cleanFactualText(gd.model ?? data.model);
  const brandModel =
    cleanFactualText(gd.brand_model ?? data.brand_model) ||
    [brand, model].filter(Boolean).join(' / ') ||
    '-';
  const yearStr = pickGeneralField(gd.manufacture_year, data.manufacture_year, data.year);
  const rawCapacity = cleanFactualText(gd.capacity ?? data.capacity);
  const capacityUnit = cleanFactualText(gd.capacity_unit ?? data.capacity_unit);
  const capacityStr = rawCapacity
    ? /[a-zA-Z]/.test(rawCapacity)
      ? rawCapacity
      : [rawCapacity, capacityUnit].filter(Boolean).join(' ')
    : '-';
  const standardUsed = pickGeneralField(gd.standard_used, data.standard_used, data.template_regulation_reference);
  const usagePurpose = pickGeneralField(gd.usage_purpose, data.usage_purpose);
  const inspDateRaw = cleanFactualText(gd.inspection_date ?? data.inspection_date ?? data.inspected_at);
  const inspDateStr = inspDateRaw ? formatDateIndo(inspDateRaw) || '-' : '-';
  const reInspDateStr = inspDateRaw ? addYear(inspDateRaw, 1) || '-' : '-';
  const inspTypeLabel = pickGeneralField(
    gd.inspection_type,
    data.inspection_type_override,
    data.inspection_type_name,
    data.inspection_type_code,
    data.inspection_type,
    data.service_type
  );
  const permitNo = pickGeneralField(gd.previous_permit_no, data.previous_permit_no);
  const inspectedBy = pickGeneralField(gd.inspected_by, data.inspected_by, 'PT UPAYA RIKSA DAYA');
  const poNoRef = String(data.po_number || '').trim();
  const rawLhppNo = String(report.lhppNo || data.lhpp_no || '').trim();
  const lhppNo = rawLhppNo || 'DRAF';
  const itemNo = String(gd.item_no ?? data.technical_data?.item_no ?? data.item_no ?? '').trim();
  const inspectorName = String(data.inspector_signer_name || data.inspector_name || '').trim();
  const inspectorSkpNo = String(data.inspector_skp_no || data.skp_no || '').trim();
  const reportDateStr = formatDateIndo(data.report_date || inspDateRaw || new Date()) || '....................';
  const coverYear = String((inspDateRaw ? new Date(inspDateRaw).getFullYear() : null) || new Date().getFullYear());

  // ===========================================================================
  // COVER PAGE (F4)
  // ===========================================================================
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

  const logoPath = getOfficialLogoPath ? getOfficialLogoPath() : null;
  const logoBuf = logoPath && fs.existsSync(logoPath) ? fs.readFileSync(logoPath) : null;
  const coverLogoPara = logoBuf
    ? new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 80 },
        children: [new ImageRun({ data: logoBuf, transformation: fitImageDimensions(logoBuf, 95, 68) })]
      })
    : null;

  const yearParagraph = new Paragraph({
    spacing: { before: 160, after: 120 },
    children: [
      new TextRun({
        text: coverYear,
        bold: true,
        underline: {},
        size: 44,
        font: 'Times New Roman'
      })
    ]
  });

  const titleParagraphs = multilineParagraphs(
    `LAPORAN HASIL PEMERIKSAAN DAN PENGUJIAN\nSERTIFIKASI\n${tpl.domainTitle}`,
    { bold: true, size: 28, font: 'Times New Roman' },
    { alignment: AlignmentType.CENTER, spacing: { after: 220 } }
  );

  const coverInfoTable = new Table({
    width: { size: 10080, type: WidthType.DXA },
    columnWidths: [3400, 6680],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_NONE,
    rows: [
      ['Perusahaan', cleanFactualText(clientName) || '............................................................'],
      ...(itemNo ? [['Item No', itemNo]] : []),
      ...(poNoRef ? [['Nomor Booking', poNoRef]] : []),
      ['Jenis', cleanFactualText(equipmentName) || '............................................................'],
      ['SN', [cleanFactualText(serialNo), cleanFactualText(capacityStr)].filter(Boolean).join(' / ') || '............................................................'],
      ['Lokasi', cleanFactualText(location) || '............................................................'],
      ['Inspected', cleanFactualText(inspDateStr) || '............................................................'],
      ['Re – Inspection', cleanFactualText(reInspDateStr) || '............................................................']
    ].map(
      ([lbl, val]) =>
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell(lbl, { widthDxa: 3400, bold: true, size: 22, margins: { top: 45, bottom: 45, left: 60, right: 60 } }),
            createFixedCell(`: ${val}`, { widthDxa: 6680, bold: true, size: 22, margins: { top: 45, bottom: 45, left: 60, right: 60 } })
          ]
        })
    )
  });

  const firstPhoto = photos[0] || null;
  const heroBuf = firstPhoto ? resolveAttachmentBuffer(firstPhoto) : null;
  const coverHeroElement = heroBuf
    ? new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 240, after: 200 },
        children: [new ImageRun({ data: heroBuf, transformation: fitImageDimensions(heroBuf, 320, 220) })]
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
                margins: { top: 650, bottom: 650, left: 200, right: 200 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: '[ Foto Utama Unit Peralatan ]', italics: true, size: 20, color: '888888', font: 'Times New Roman' })]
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
      children: [new TextRun({ text: companyName, bold: true, size: 22, font: 'Times New Roman', color: 'CC0000' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [new TextRun({ text: address, bold: true, size: 20, font: 'Times New Roman' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [new TextRun({ text: `Ph. ${phone}`, bold: true, size: 20, font: 'Times New Roman' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 200 },
      children: [new TextRun({ text: `Email: ${email}`, bold: true, size: 20, font: 'Times New Roman', color: '0000EE', underline: {} })]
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

  // ===========================================================================
  // CONTENT SECTION — 8 BAB RESMI
  // ===========================================================================
  const contentChildren = [];

  // BAB I. DATA UMUM (17 Baris sesuai Referensi Hal 2)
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
              children: [new TextRun({ text: tpl.domainTitle, bold: true, size: 22, font: 'Times New Roman' })]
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
      ['Pemakai', userName],
      ['Alamat', userAddress],
      ['Pengurus / Penanggung jawab', picName],
      ['Lokasi Unit', location],
      ['Jenis Pesawat', equipmentName],
      ['Nomor Seri Unit', serialNo],
      ['Merk / Model', brandModel],
      ['Tahun', yearStr],
      [tplKey === 'PAA_CRANE' ? 'Kapasitas Angkat' : 'Kapasitas', capacityStr],
      ['Standard yang dipakai', standardUsed],
      ['Digunakan untuk', usagePurpose],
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

  // BAB II. DATA TEKNIS
  const bab2Rows = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [createFixedCell('II. DATA TEKNIS', { widthDxa: 10080, columnSpan: 4, bold: true, size: 22 })]
    }),
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('Kelompok', { widthDxa: 2400, bold: true, align: AlignmentType.CENTER, size: 19 }),
        createFixedCell('Parameter Teknis', { widthDxa: 3600, bold: true, align: AlignmentType.CENTER, size: 19 }),
        createFixedCell('Satuan', { widthDxa: 1200, bold: true, align: AlignmentType.CENTER, size: 19 }),
        createFixedCell('Nilai / Spesifikasi', { widthDxa: 2880, bold: true, align: AlignmentType.CENTER, size: 19 })
      ]
    })
  ];

  for (const grp of tpl.bab2Groups) {
    grp.rows.forEach((rowDef, idx) => {
      const recordedVal = td[rowDef.key] || objAttrs[rowDef.key] || '';
      const cells = [];
      if (idx === 0) {
        cells.push(
          createFixedCell(grp.group, {
            widthDxa: 2400,
            rowSpan: grp.rows.length,
            bold: true,
            align: AlignmentType.CENTER,
            size: 19
          })
        );
      }
      cells.push(
        createFixedCell(rowDef.label, { widthDxa: 3600, size: 19 }),
        createFixedCell(rowDef.unit || '-', { widthDxa: 1200, align: AlignmentType.CENTER, size: 19 }),
        createFixedCell(recordedVal ? `: ${recordedVal}` : ': ....................', { widthDxa: 2880, size: 19 })
      );
      bab2Rows.push(new TableRow({ cantSplit: true, children: cells }));
    });
  }

  contentChildren.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [2400, 3600, 1200, 2880],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: bab2Rows
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // BAB III. PEMERIKSAAN VISUAL & FUNGSI
  const bab3Rows = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [createFixedCell('III. PEMERIKSAAN VISUAL & FUNGSI', { widthDxa: 10080, columnSpan: 6, bold: true, size: 22 })]
    }),
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('Lokasi', { widthDxa: 1600, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Komponen', { widthDxa: 1750, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Pemeriksaan\nKomponen', { widthDxa: 3080, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Kondisi', { widthDxa: 2200, columnSpan: 2, bold: true, align: AlignmentType.CENTER }),
        createFixedCell('Keterangan', { widthDxa: 1450, rowSpan: 2, bold: true, align: AlignmentType.CENTER })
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

  for (const sec of tpl.bab3Sections) {
    sec.items.forEach((itemLabel, idx) => {
      const cells = [];
      if (idx === 0) {
        cells.push(
          createFixedCell(sec.lokasi, { widthDxa: 1600, rowSpan: sec.items.length, bold: true, align: AlignmentType.CENTER }),
          createFixedCell(sec.komponen, { widthDxa: 1750, rowSpan: sec.items.length, align: AlignmentType.CENTER })
        );
      }
      cells.push(
        createFixedCell(itemLabel, { widthDxa: 3080 }),
        createFixedCell('☐', { widthDxa: 1050, align: AlignmentType.CENTER }),
        createFixedCell('☐', { widthDxa: 1150, align: AlignmentType.CENTER }),
        createFixedCell('', { widthDxa: 1450, align: AlignmentType.CENTER })
      );
      bab3Rows.push(new TableRow({ cantSplit: true, children: cells }));
    });
  }

  contentChildren.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [1600, 1750, 3080, 1050, 1150, 1450],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: bab3Rows
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // BAB IV. PEMERIKSAAN DENGAN MESIN HIDUP
  const bab4Rows = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [createFixedCell('IV. PEMERIKSAAN DENGAN MESIN HIDUP', { widthDxa: 10080, columnSpan: 4, bold: true, size: 22 })]
    }),
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createFixedCell('Pemeriksaan\nKomponen / Operasional', { widthDxa: 5080, rowSpan: 2, bold: true, align: AlignmentType.CENTER }),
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
    ...tpl.bab4Items.map(
      (itemLabel) =>
        new TableRow({
          cantSplit: true,
          children: [
            createFixedCell(itemLabel, { widthDxa: 5080 }),
            createFixedCell('☐', { widthDxa: 1600, align: AlignmentType.CENTER }),
            createFixedCell('☐', { widthDxa: 1600, align: AlignmentType.CENTER }),
            createFixedCell('', { widthDxa: 1800, align: AlignmentType.CENTER })
          ]
        })
    )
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

  // BAB V. PENGUJIAN
  contentChildren.push(
    new Paragraph({
      spacing: { before: 120, after: 140 },
      children: [new TextRun({ text: 'V.   PENGUJIAN', bold: true, size: 24, font: 'Times New Roman' })]
    })
  );

  for (const testSpec of tpl.bab5Tests) {
    const colCount = testSpec.headers.length;
    const baseColW = Math.floor(10080 / colCount);
    const colWidths = testSpec.headers.map((_, idx) =>
      idx === colCount - 1 ? 10080 - baseColW * (colCount - 1) : baseColW
    );

    contentChildren.push(
      new Paragraph({
        spacing: { before: 120, after: 80 },
        keepNext: true,
        children: [new TextRun({ text: testSpec.title, bold: true, size: 20, font: 'Times New Roman' })]
      }),
      new Table({
        width: { size: 10080, type: WidthType.DXA },
        columnWidths: colWidths,
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_BLACK,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: testSpec.headers.map((h, idx) =>
              createFixedCell(h, { widthDxa: colWidths[idx], bold: true, align: AlignmentType.CENTER, size: 18 })
            )
          }),
          ...testSpec.rows.map(
            (r) =>
              new TableRow({
                cantSplit: true,
                children: r.map((cellVal, idx) =>
                  createFixedCell(cellVal, {
                    widthDxa: colWidths[idx],
                    align: idx === 0 ? AlignmentType.LEFT : AlignmentType.CENTER,
                    size: 18
                  })
                )
              })
          )
        ]
      })
    );
  }

  contentChildren.push(new Paragraph({ children: [new PageBreak()] }));

  // BAB VI. KESIMPULAN & BAB VII. SYARAT - SYARAT & TANDA TANGAN INSPECTOR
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
      : '........................................................................';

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
      `Jakarta, ${reportDateStr}\nYang Memeriksa / Menguji\n${tpl.specialistTitle}`,
      { size: 22, font: 'Times New Roman', bold: true },
      { alignment: AlignmentType.CENTER, spacing: { after: 60 } }
    ),
    inspectorSigBuf
      ? new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 80 },
          children: [new ImageRun({ data: inspectorSigBuf, transformation: fitImageDimensions(inspectorSigBuf, 140, 68) })]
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
          text: inspectorName || '............................................................',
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
          text: inspectorSkpNo || 'No. Reg: ............................................................',
          bold: true,
          size: 22,
          font: 'Times New Roman'
        })
      ]
    })
  ];

  contentChildren.push(
    new Paragraph({
      spacing: { before: 120, after: 120 },
      children: [new TextRun({ text: 'VI.   KESIMPULAN', bold: true, size: 24, font: 'Times New Roman' })]
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: !hasExplicitConclusion
            ? `        Atas dasar hasil pemeriksaan dan pengujian tersebut di atas, maka dapat disimpulkan bahwa ${equipmentName}, dengan Nomor Seri : ${serialNo || '....................'}, Tahun : ${yearStr || '....................'}, Kapasitas : ${capacityStr || '....................'}, dinyatakan .........................................${locationClause} dengan mengikuti rekomendasi dan syarat-syarat keselamatan kerja yang berlaku.`
            : `        Atas dasar hasil pemeriksaan dan pengujian tersebut di atas, maka dapat disimpulkan bahwa ${equipmentName}, dengan Nomor Seri : ${serialNo || '-'}, Tahun : ${yearStr || '-'}, Kapasitas : ${capacityStr || '-'}, dinyatakan ${verdictPhrase}${locationClause} dengan wajib mengikuti rekomendasi dan syarat-syarat keselamatan kerja berikut:`,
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
      '1.   Operator / teknisi yang mengoperasikan unit harus memiliki lisensi / kompetensi K3 sesuai peraturan perundangan.',
      '2.   Lakukan perawatan dan pemeriksaan rutin secara berkala pada unit sesuai standar pabrikan.',
      `3.   Lakukan pemeriksaan dan pengujian berkala pada unit paling lambat tanggal ${reInspDateStr || '........................................'} sesuai ${(standardUsed && standardUsed !== '-' ? standardUsed : tpl.regulationRef)}.`,
      `4.   ${recText}`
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

  // BAB VIII. DOKUMENTASI (Dinamis sesuai Tab Dokumentasi Inspector)
  const bab8Children = buildBab8DynamicDocumentation(data, { resolveAttachmentBuffer });
  contentChildren.push(...bab8Children, ...buildSkpAppendix(report.categoryCode, { expertSkpImagePath: data.expert_skp_file_path }));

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
          ...(coverLogoPara ? [coverLogoPara] : []),
          yearParagraph,
          ...titleParagraphs,
          coverInfoTable,
          new Paragraph({ spacing: { before: 120, after: 120 }, children: [new TextRun({ text: '', size: 10 })] }),
          coverHeroElement,
          ...coverFooterLines,
          redBannerBottom
        ]
      },
      {
        properties: F4_PAGE_PROPERTIES,
        footers: {
          default: createRunningFooter()
        },
        children: contentChildren
      }
    ]
  });
}
