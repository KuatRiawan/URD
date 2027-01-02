import fs from 'node:fs';
import { detectSkpImageType, getLhppSkpAppendixPaths } from './lhpp-skp.js';
import {
  AlignmentType,
  BorderStyle,
  Footer,
  ImageRun,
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

export const F4_PAGE_PROPERTIES = {
  page: {
    size: {
      width: 12240, // 8.5 in (215.9 mm)
      height: 18720 // 13.0 in (330.2 mm) - Standar F4 / Folio Kemnaker RI
    },
    margin: {
      top: 1080,
      right: 1080,
      bottom: 1080,
      left: 1080
    }
  }
};

export const BORDER_BLACK_SOLID = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '000000'
};

export const TABLE_BORDERS_BLACK = {
  top: BORDER_BLACK_SOLID,
  bottom: BORDER_BLACK_SOLID,
  left: BORDER_BLACK_SOLID,
  right: BORDER_BLACK_SOLID,
  insideHorizontal: BORDER_BLACK_SOLID,
  insideVertical: BORDER_BLACK_SOLID
};

export const TABLE_BORDERS_NONE = {
  top: { style: BorderStyle.NONE },
  bottom: { style: BorderStyle.NONE },
  left: { style: BorderStyle.NONE },
  right: { style: BorderStyle.NONE },
  insideHorizontal: { style: BorderStyle.NONE },
  insideVertical: { style: BorderStyle.NONE }
};

/**
 * Membaca dimensi piksel asli dari header PNG, JPEG, atau WebP
 * agar gambar tidak pernah terdistorsi (stretched) saat disematkan ke Word.
 */
export function readImageDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height di offset 16..23
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP' &&
    buffer.length >= 30
  ) {
    const chunk = buffer.subarray(12, 16).toString('ascii');
    if (chunk === 'VP8X') {
      const w = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
      const h = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
      if (w > 0 && h > 0) return { width: w, height: h };
    } else if (chunk === 'VP8 ') {
      const w = buffer.readUInt16LE(26) & 0x3fff;
      const h = buffer.readUInt16LE(28) & 0x3fff;
      if (w > 0 && h > 0) return { width: w, height: h };
    } else if (chunk === 'VP8L') {
      const b = buffer.readUInt32LE(21);
      const w = (b & 0x3fff) + 1;
      const h = ((b >> 14) & 0x3fff) + 1;
      if (w > 0 && h > 0) return { width: w, height: h };
    }
  }

  // JPEG: FF D8 ... SOF0/SOF1/SOF2
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const segLen = buffer.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 8 < buffer.length) {
          const height = buffer.readUInt16BE(offset + 5);
          const width = buffer.readUInt16BE(offset + 7);
          if (width > 0 && height > 0) return { width, height };
        }
        break;
      }
      offset += 2 + segLen;
    }
  }

  return null;
}

export function fitImageDimensions(buffer, maxWidth, maxHeight) {
  const dims = readImageDimensions(buffer);
  if (!dims || !dims.width || !dims.height) {
    return { width: maxWidth, height: maxHeight };
  }
  const scale = Math.min(maxWidth / dims.width, maxHeight / dims.height);
  return {
    width: Math.max(12, Math.round(dims.width * scale)),
    height: Math.max(12, Math.round(dims.height * scale))
  };
}

/**
 * Memecah teks multibaris menjadi beberapa Paragraph eksplisit
 * karena Microsoft Word mengabaikan '\n' di dalam w:t.
 */
export function multilineParagraphs(text, runOptions = {}, paraOptions = {}) {
  const {
    bold = false,
    italics = false,
    size = 20,
    font = 'Times New Roman',
    color = '000000',
    underline = undefined
  } = runOptions;
  const {
    alignment = AlignmentType.LEFT,
    spacing = { before: 0, after: 0 },
    keepNext = false
  } = paraOptions;

  const lines = String(text ?? '').split(/\r?\n/);
  return lines.map(
    (line, idx) =>
      new Paragraph({
        alignment,
        keepNext: keepNext && idx === lines.length - 1 ? true : keepNext,
        spacing: idx === lines.length - 1 ? spacing : { before: 0, after: 20 },
        children: [
          new TextRun({
            text: line,
            bold,
            italics,
            size,
            font,
            color,
            ...(underline ? { underline } : {})
          })
        ]
      })
  );
}

export function createFixedCell(children, options = {}) {
  const {
    widthDxa = null,
    isHeader = false,
    shadingColor = null,
    bold = false,
    italics = false,
    align = AlignmentType.LEFT,
    size = 20,
    font = 'Times New Roman',
    color = '000000',
    columnSpan = 1,
    rowSpan = 1,
    borders = null,
    margins = { top: 70, bottom: 70, left: 110, right: 110 },
    verticalAlign = VerticalAlign.CENTER,
    underline = undefined
  } = options;

  let paras;
  if (Array.isArray(children)) {
    paras = [];
    for (const c of children) {
      if (c instanceof Paragraph) {
        paras.push(c);
      } else {
        paras.push(
          ...multilineParagraphs(
            c,
            { bold: bold || isHeader, italics, size, font, color, underline },
            { alignment: align }
          )
        );
      }
    }
  } else if (children instanceof Paragraph) {
    paras = [children];
  } else {
    paras = multilineParagraphs(
      children,
      { bold: bold || isHeader, italics, size, font, color, underline },
      { alignment: align }
    );
  }

  if (paras.length === 0) {
    paras = [new Paragraph({ text: '' })];
  }

  const cellCfg = {
    children: paras,
    columnSpan,
    rowSpan,
    margins,
    verticalAlign
  };
  if (widthDxa !== null && widthDxa !== undefined) {
    cellCfg.width = { size: widthDxa, type: WidthType.DXA };
  }
  if (shadingColor) {
    cellCfg.shading = { fill: shadingColor, type: ShadingType.CLEAR };
  }
  if (borders) {
    cellCfg.borders = borders;
  }
  return new TableCell(cellCfg);
}

export function createRunningFooter(companyProfile = null) {
  const companyName = companyProfile?.company_name || 'PT. UPAYA RIKSA DAYA';
  const address = companyProfile?.address || 'Jl. Pondasi No. 50B Kampung Ambon, Jakarta Timur. 13210';
  return new Footer({
    children: [
      new Paragraph({
        spacing: { before: 0, after: 10 },
        children: [
          new TextRun({
            text: companyName,
            bold: true,
            size: 18,
            color: 'CC0000',
            font: 'Arial'
          })
        ]
      }),
      new Paragraph({
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: address,
            bold: true,
            size: 16,
            color: '000000',
            font: 'Arial'
          })
        ]
      })
    ]
  });
}

export function createPhotoCell(imgBuf, caption, widthDxa = 5040) {
  const fit = fitImageDimensions(imgBuf, 225, 162);
  const captionText = String(caption ?? '').trim();
  return new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    borders: TABLE_BORDERS_BLACK,
    verticalAlign: VerticalAlign.TOP,
    margins: { top: 90, bottom: 90, left: 100, right: 100 },
    children: [
      ...multilineParagraphs(
        captionText || ' ',
        { bold: true, size: 20, font: 'Times New Roman' },
        { alignment: AlignmentType.CENTER, spacing: { after: 80 }, keepNext: true }
      ),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 20, after: 40 },
        children: [
          new ImageRun({
            data: imgBuf,
            transformation: fit
          })
        ]
      })
    ]
  });
}

export function createPhotoPlaceholderCell(caption = '', widthDxa = 5040) {
  const captionText = String(caption ?? '').trim();
  return new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    borders: TABLE_BORDERS_BLACK,
    shading: { fill: 'FFFFFF', type: ShadingType.CLEAR },
    verticalAlign: VerticalAlign.TOP,
    margins: { top: 90, bottom: 90, left: 100, right: 100 },
    children: [
      ...multilineParagraphs(
        captionText || ' ',
        { bold: true, size: 20, font: 'Times New Roman' },
        { alignment: AlignmentType.CENTER, spacing: { after: 80 } }
      ),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 400, after: 400 },
        children: [new TextRun({ text: ' ', size: 20, font: 'Times New Roman' })]
      })
    ]
  });
}

/**
 * Membangun BAB VIII. DOKUMENTASI secara dinamis dari koleksi foto milik Inspector
 * tanpa header/pengelompokan kategori di dalam dokumen.
 * Tata letak mengikuti referensi halaman 12–15:
 * - Satu tabel 2 kolom fixed-width kontinu (5040 + 5040 = 10080 DXA)
 * - Keterangan individual tepat di atas setiap foto (tanpa auto-caption & tanpa baris kategori)
 * - cantSplit pada setiap baris agar keterangan tidak terpisah dari fotonya antar halaman
 * - Dimensi foto proporsional tanpa stretching
 * - Penanganan jumlah foto ganjil secara bersih tanpa merusak tabel
 */
export function buildBab8DynamicDocumentation(data, { resolveAttachmentBuffer }) {
  const children = [
    new Paragraph({
      spacing: { before: 120, after: 160 },
      keepNext: true,
      children: [
        new TextRun({
          text: 'VIII.   DOKUMENTASI',
          bold: true,
          size: 24,
          font: 'Times New Roman'
        })
      ]
    })
  ];

  const rawPhotos = Array.isArray(data.photos) ? data.photos : [];
  const rawCategories = Array.isArray(data.docCategories) ? data.docCategories : [];

  // Deduplikasi berdasarkan id foto agar regenerasi LHPP tidak pernah menduplikasi foto
  const seenPhotoIds = new Set();
  const validPhotos = [];
  for (const p of rawPhotos) {
    if (p?.id) {
      if (seenPhotoIds.has(p.id)) continue;
      seenPhotoIds.add(p.id);
    }
    const buf = resolveAttachmentBuffer(p);
    if (buf) {
      validPhotos.push({
        ...p,
        buffer: buf,
        caption: p.caption !== null && p.caption !== undefined ? String(p.caption).trim() : '',
        docCategoryId: p.docCategoryId || p.doc_category_id || null,
        displayOrder: Number(p.displayOrder ?? p.display_order ?? 0)
      });
    }
  }

  const sortByOrder = (a, b) => a.displayOrder - b.displayOrder;

  // Pertahankan urutan foto secara konsisten (berdasarkan urutan kategori/foto di form),
  // lalu satukan menjadi satu daftar foto tanpa mencetak baris kategori pada BAB VIII.
  const orderedPhotos = [];
  const placedIndices = new Set();

  const sortedCategories = [...rawCategories].sort(
    (a, b) => Number(a.displayOrder ?? a.display_order ?? 0) - Number(b.displayOrder ?? b.display_order ?? 0)
  );

  for (const cat of sortedCategories) {
    const catIndices = [];
    validPhotos.forEach((p, idx) => {
      if (!placedIndices.has(idx) && p.docCategoryId === cat.id) {
        catIndices.push(idx);
      }
    });
    catIndices.sort((ia, ib) => sortByOrder(validPhotos[ia], validPhotos[ib]));
    for (const idx of catIndices) {
      placedIndices.add(idx);
      orderedPhotos.push(validPhotos[idx]);
    }
  }

  const remainingIndices = [];
  validPhotos.forEach((_, idx) => {
    if (!placedIndices.has(idx)) remainingIndices.push(idx);
  });
  remainingIndices.sort((ia, ib) => sortByOrder(validPhotos[ia], validPhotos[ib]));
  for (const idx of remainingIndices) {
    orderedPhotos.push(validPhotos[idx]);
  }

  const tableRows = [];
  if (orderedPhotos.length === 0) {
    tableRows.push(
      new TableRow({
        cantSplit: true,
        children: [
          createPhotoPlaceholderCell('', 5040),
          createPhotoPlaceholderCell('', 5040)
        ]
      })
    );
  } else {
    for (let i = 0; i < orderedPhotos.length; i += 2) {
      const leftP = orderedPhotos[i];
      const rightP = orderedPhotos[i + 1] || null;
      const leftCell = createPhotoCell(leftP.buffer, leftP.caption, 5040);
      const rightCell = rightP
        ? createPhotoCell(rightP.buffer, rightP.caption, 5040)
        : new TableCell({
            width: { size: 5040, type: WidthType.DXA },
            borders: TABLE_BORDERS_BLACK,
            margins: { top: 90, bottom: 90, left: 100, right: 100 },
            children: [new Paragraph({ text: '' })]
          });

      tableRows.push(
        new TableRow({
          cantSplit: true,
          children: [leftCell, rightCell]
        })
      );
    }
  }

  children.push(
    new Table({
      width: { size: 10080, type: WidthType.DXA },
      columnWidths: [5040, 5040],
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_BLACK,
      rows: tableRows
    })
  );

  return children;
}

export function buildSkpAppendix(category, options = {}) {
  return getLhppSkpAppendixPaths(category, options).map((file, index) => {
    const image = fs.readFileSync(file);
    const imgType = detectSkpImageType(file) || 'jpg';
    const name = 'SKP ' + category + ' ' + (index + 1);
    return new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      children: [new ImageRun({
        type: imgType, data: image, transformation: fitImageDimensions(image, 640, 980),
        altText: { name, title: name, description: name }
      })]
    });
  });
}
