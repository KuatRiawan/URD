import JSZip from 'jszip';
import { cleanFactualText, pickGeneralField, stripUnitOrderSuffix } from '../utils/factual-data.js';

/**
 * Katalog placeholder resmi untuk Template Word (.docx) kustom URD.
 * Digunakan oleh Super Admin (panduan + validasi saat upload) dan mesin pengisi DOCX.
 */
export const LHPP_TEMPLATE_PLACEHOLDERS = [
  // Cover & BAB I — Data Umum
  { key: 'pemilik', group: 'Data Umum (BAB I)', label: 'Nama Pemilik / Perusahaan Klien', example: 'PT Contoh Industri Nusantara' },
  { key: 'alamat_pemilik', group: 'Data Umum (BAB I)', label: 'Alamat Pemilik', example: 'Jl. Industri Raya Blok A1, Cikarang' },
  { key: 'pemakai', group: 'Data Umum (BAB I)', label: 'Nama Pemakai / Lokasi Pabrik', example: 'PT Contoh Industri Nusantara - Plant 2' },
  { key: 'alamat_pemakai', group: 'Data Umum (BAB I)', label: 'Alamat Pemakai', example: 'Kawasan Industri Jababeka, Bekasi' },
  { key: 'pengurus', group: 'Data Umum (BAB I)', label: 'Pengurus / Penanggung Jawab (PIC)', example: 'Bapak Hendra Wijaya' },
  { key: 'lokasi_unit', group: 'Data Umum (BAB I)', label: 'Lokasi Unit / Area Penempatan', example: 'Gudang Distribusi Bay B' },
  { key: 'jenis_pesawat', group: 'Data Umum (BAB I)', label: 'Jenis Pesawat / Nama Objek Uji', example: 'Overhead Travelling Crane 10 Ton' },
  { key: 'nomor_seri', group: 'Data Umum (BAB I)', label: 'Nomor Seri Unit', example: 'SN-OC-2026-001' },
  { key: 'merk_model', group: 'Data Umum (BAB I)', label: 'Merk / Model', example: 'Konecranes / CXT-404' },
  { key: 'merk', group: 'Data Umum (BAB I)', label: 'Merk Unit', example: 'Konecranes' },
  { key: 'model', group: 'Data Umum (BAB I)', label: 'Model / Tipe Unit', example: 'CXT-404' },
  { key: 'tahun_buat', group: 'Data Umum (BAB I)', label: 'Tahun Pembuatan', example: '2022' },
  { key: 'kapasitas', group: 'Data Umum (BAB I)', label: 'Kapasitas / Daya / Rating', example: '10 Ton' },
  { key: 'standar', group: 'Data Umum (BAB I)', label: 'Standar / Regulasi yang Dipakai', example: 'Permenaker No. 8 Tahun 2020' },
  { key: 'digunakan_untuk', group: 'Data Umum (BAB I)', label: 'Digunakan Untuk', example: 'Mengangkat & Memindahkan Material Produksi' },
  { key: 'tanggal_diperiksa', group: 'Data Umum (BAB I)', label: 'Tanggal Pemeriksaan', example: '9 Desember 2026' },
  { key: 'tanggal_berikutnya', group: 'Data Umum (BAB I)', label: 'Tanggal Pemeriksaan Berikutnya (+1 Thn)', example: '9 Desember 2027' },
  { key: 'jenis_pemeriksaan', group: 'Data Umum (BAB I)', label: 'Jenis Pemeriksaan', example: 'Pemeriksaan Berkala' },
  { key: 'nomor_ijin', group: 'Data Umum (BAB I)', label: 'Nomor Ijin / Suket Sebelumnya', example: 'SKP-566/2025/001' },
  { key: 'diperiksa_oleh', group: 'Data Umum (BAB I)', label: 'Diperiksa Oleh (PJK3)', example: 'PT UPAYA RIKSA DAYA' },
  // Identitas Dokumen & Inspector
  { key: 'tahun', group: 'Cover & Identitas', label: 'Tahun Pemeriksaan (Otomatis ikut tahun riksa)', example: '2026' },
  { key: 'nomor_po', group: 'Cover & Identitas', label: 'Nomor Purchase Order (PO)', example: 'PO-URD-2026-001' },
  { key: 'item_no', group: 'Cover & Identitas', label: 'Item No unit alat', example: 'TAG-UNIT-001' },
  { key: 'nomor_lhpp', group: 'Cover & Identitas', label: 'Nomor Dokumen LHPP', example: 'LHPP-URD/2026/XII/0001' },
  { key: 'nama_inspector', group: 'Cover & Identitas', label: 'Nama Ahli K3 / Inspector', example: 'Ir. Budi Santoso' },
  { key: 'jabatan_inspector', group: 'Cover & Identitas', label: 'Jabatan / Spesialisasi Ahli K3', example: 'Ahli K3 Spesialis' },
  { key: 'no_skp', group: 'Cover & Identitas', label: 'Nomor SKP Penunjukan Ahli K3', example: 'SKP-PAA-2026-001' },
  // Media, Tanda Tangan & BAB VIII
  { key: 'ttd_inspector', group: 'Tanda Tangan & Foto', label: 'Gambar Tanda Tangan Inspector Tersimpan', example: '[Gambar TTD Digital]', kind: 'image' },
  { key: 'foto_cover', group: 'Tanda Tangan & Foto', label: 'Foto Unit Halaman Cover (otomatis dari foto cover/pertama)', example: '[Gambar Cover Unit]', kind: 'image' },
  { key: 'foto_ndt_kanan', group: 'Tanda Tangan & Foto', label: 'Foto NDT Sisi Kanan (opsional)', example: '[Gambar NDT Kanan]', kind: 'image' },
  { key: 'foto_ndt_kiri', group: 'Tanda Tangan & Foto', label: 'Foto NDT Sisi Kiri (opsional)', example: '[Gambar NDT Kiri]', kind: 'image' },
  { key: 'dokumentasi_foto', group: 'Tanda Tangan & Foto', label: 'Tabel 2 Kolom Dokumentasi Foto Lapangan (BAB VIII)', example: '[Tabel Foto 2 Kolom Otomatis]', kind: 'table' }
];

const KNOWN_PLACEHOLDER_SET = new Set(LHPP_TEMPLATE_PLACEHOLDERS.map((p) => p.key));
const TECHNICAL_PREFIX = 'teknis_';
const isTechnicalPlaceholder = (key) => /^teknis_[a-z0-9_]+$/.test(key);

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpeg', contentType: 'image/jpeg' };
  }
  return null;
}

function readImageDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return { width: 400, height: 300 };
  // PNG: width @ 16..19, height @ 20..23
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }
  // JPEG: scan SOF0/SOF2 markers
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      const len = buf.readUInt16BE(offset + 2);
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
      }
      if (len < 2) break;
      offset += 2 + len;
    }
  }
  return { width: 400, height: 300 };
}

function fitToBox(origW, origH, maxW, maxH) {
  const w = origW > 0 ? origW : maxW;
  const h = origH > 0 ? origH : maxH;
  const scale = Math.min(maxW / w, maxH / h, 1);
  return {
    width: Math.max(20, Math.round(w * scale)),
    height: Math.max(20, Math.round(h * scale))
  };
}

/**
 * Menggabungkan token placeholder `{nama_field}` yang sering terpecah oleh Microsoft Word
 * di beberapa tag `<w:t>` dalam satu paragraf `<w:p>`, tanpa merusak gaya `<w:rPr>`.
 */
function normalizeSplitPlaceholdersInXml(xml) {
  return xml.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (paraXml) => {
    const tRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    const nodes = [];
    let match;
    let combined = '';
    while ((match = tRegex.exec(paraXml)) !== null) {
      nodes.push({
        fullStart: match.index,
        fullEnd: match.index + match[0].length,
        openTag: match[0].slice(0, match[0].indexOf('>') + 1),
        text: match[1],
        textStart: combined.length,
        textEnd: combined.length + match[1].length
      });
      combined += match[1];
    }

    if (!combined.includes('{') || !combined.includes('}') || nodes.length <= 1) {
      return paraXml;
    }

    const phRegex = /\{[a-zA-Z0-9_]+\}/g;
    const newTexts = nodes.map((n) => n.text);
    let touched = false;
    const matches = [...combined.matchAll(phRegex)].reverse();
    for (const pm of matches) {
      const pStart = pm.index;
      const pEnd = pm.index + pm[0].length;
      // Cari node mana saja yang bersinggungan dengan placeholder ini
      const overlapping = [];
      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].textEnd > pStart && nodes[i].textStart < pEnd) {
          overlapping.push(i);
        }
      }
      if (overlapping.length <= 1) continue;
      touched = true;
      const firstIdx = overlapping[0];
      const lastIdx = overlapping[overlapping.length - 1];
      const prefix = newTexts[firstIdx].slice(0, pStart - nodes[firstIdx].textStart);
      const suffix = newTexts[lastIdx].slice(pEnd - nodes[lastIdx].textStart);
      newTexts[firstIdx] = prefix + pm[0];
      for (let j = 1; j < overlapping.length - 1; j += 1) {
        newTexts[overlapping[j]] = '';
      }
      newTexts[lastIdx] = suffix;
    }

    if (!touched) return paraXml;

    // Bangun ulang paragraf dari belakang agar indeks tidak bergeser
    let rebuilt = paraXml;
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
      if (newTexts[i] === nodes[i].text) continue;
      const openTag = newTexts[i].startsWith(' ') || newTexts[i].endsWith(' ')
        ? '<w:t xml:space="preserve">'
        : nodes[i].openTag;
      rebuilt =
        rebuilt.slice(0, nodes[i].fullStart) +
        `${openTag}${newTexts[i]}</w:t>` +
        rebuilt.slice(nodes[i].fullEnd);
    }
    return rebuilt;
  });
}

/**
 * Memindai placeholder `{...}` yang ditemukan di seluruh file .docx (body, header, footer).
 */
export async function inspectDocxTemplatePlaceholders(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const xmlPaths = Object.keys(zip.files).filter(
    (p) => p === 'word/document.xml' || /^word\/(header|footer)\d+\.xml$/.test(p)
  );
  if (!xmlPaths.includes('word/document.xml')) {
    throw new Error('Berkas .docx tidak valid (word/document.xml tidak ditemukan).');
  }

  const found = new Set();
  for (const xmlPath of xmlPaths) {
    const raw = await zip.file(xmlPath).async('string');
    const normalized = normalizeSplitPlaceholdersInXml(raw);
    const plainMatches = normalized.match(/\{[a-zA-Z0-9_]+\}/g) || [];
    for (const token of plainMatches) {
      found.add(token.slice(1, -1).toLowerCase());
    }
  }

  const all = Array.from(found).sort();
  const recognized = all.filter((k) => KNOWN_PLACEHOLDER_SET.has(k) || isTechnicalPlaceholder(k));
  const unknown = all.filter((k) => !recognized.includes(k));
  return { all, recognized, unknown };
}

function buildInlineDrawingXml({ relId, docPrId, name, widthPx, heightPx }) {
  const cx = Math.round(widthPx * 9525);
  const cy = Math.round(heightPx * 9525);
  const safeName = escapeXml(name || `img_${docPrId}`);
  return (
    `<w:drawing>` +
      `<wp:inline distT="0" distB="0" distL="0" distR="0">` +
        `<wp:extent cx="${cx}" cy="${cy}"/>` +
        `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
        `<wp:docPr id="${docPrId}" name="${safeName}"/>` +
        `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
        `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
          `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
            `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
              `<pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${safeName}"/><pic:cNvPicPr/></pic:nvPicPr>` +
              `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
              `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
            `</pic:pic>` +
          `</a:graphicData>` +
        `</a:graphic>` +
      `</wp:inline>` +
    `</w:drawing>`
  );
}

function isEmptyWordTable(tableXml) {
  if (/<a:blip\b|<w:drawing\b|<v:imagedata\b/i.test(tableXml)) return false;
  const plainText = tableXml
    .replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .trim();
  return plainText.length === 0;
}

function isEmptyWordParagraph(paraXml) {
  if (/<a:blip\b|<w:drawing\b|<v:imagedata\b|<w:br\b[^>]*w:type="page"/i.test(paraXml)) return false;
  const plainText = paraXml
    .replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .trim();
  return plainText.length === 0;
}

/**
 * Menghapus tabel kosong yatim tepat setelah marker tabel BAB VIII yang telah diganti,
 * agar template Word lama tidak menyisakan halaman-halaman grid kosong.
 */
function stripTrailingEmptyTables(xml, startPos) {
  let cursor = startPos;
  while (cursor < xml.length) {
    // Lewati spasi / newline
    const wsMatch = xml.slice(cursor).match(/^\s+/);
    if (wsMatch) {
      cursor += wsMatch[0].length;
      continue;
    }
    // Lewati paragraf kosong di antara tabel
    if (xml.startsWith('<w:p', cursor) && (xml[cursor + 4] === '>' || xml[cursor + 4] === ' ')) {
      const pEnd = xml.indexOf('</w:p>', cursor);
      if (pEnd === -1) break;
      const paraXml = xml.slice(cursor, pEnd + 6);
      if (!isEmptyWordParagraph(paraXml)) break;
      cursor = pEnd + 6;
      continue;
    }
    // Deteksi tabel kosong yatim (mendukung kedalaman nested <w:tbl>)
    if (xml.startsWith('<w:tbl', cursor) && (xml[cursor + 6] === '>' || xml[cursor + 6] === ' ')) {
      let depth = 0;
      let scan = cursor;
      let tblEnd = -1;
      const tagRe = /<w:tbl(?:\s|>)|<\/w:tbl>/g;
      tagRe.lastIndex = cursor;
      let m;
      while ((m = tagRe.exec(xml)) !== null) {
        if (m[0].startsWith('</')) {
          depth -= 1;
          if (depth === 0) {
            tblEnd = m.index + m[0].length;
            break;
          }
        } else {
          depth += 1;
        }
        scan = tagRe.lastIndex;
      }
      if (tblEnd === -1 || tblEnd <= scan - 1) break;
      const tblXml = xml.slice(cursor, tblEnd);
      if (!isEmptyWordTable(tblXml)) break;
      xml = xml.slice(0, cursor) + xml.slice(tblEnd);
      continue;
    }
    break;
  }
  return xml;
}

function buildBab8TableXml(photoEntries, registerImage) {
  const colW = 4680; // 2 kolom seimbang (total 9360 dxa)
  const tblBorders =
    `<w:tblBorders>` +
      `<w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>` +
      `<w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/>` +
      `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>` +
      `<w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/>` +
      `<w:insideH w:val="single" w:sz="6" w:space="0" w:color="000000"/>` +
      `<w:insideV w:val="single" w:sz="6" w:space="0" w:color="000000"/>` +
    `</w:tblBorders>`;

  const cellMar =
    `<w:tblCellMar>` +
      `<w:top w:w="100" w:type="dxa"/><w:left w:w="120" w:type="dxa"/>` +
      `<w:bottom w:w="100" w:type="dxa"/><w:right w:w="120" w:type="dxa"/>` +
    `</w:tblCellMar>`;

  const tblPr =
    `<w:tblPr>` +
      `<w:tblW w:w="${colW * 2}" w:type="dxa"/>` +
      `<w:jc w:val="center"/>` +
      `<w:tblLayout w:type="fixed"/>` +
      tblBorders +
      cellMar +
    `</w:tblPr>` +
    `<w:tblGrid><w:gridCol w:w="${colW}"/><w:gridCol w:w="${colW}"/></w:tblGrid>`;

  if (!photoEntries.length) {
    const emptyRow =
      `<w:tr><w:trPr><w:cantSplit/></w:trPr>` +
        `<w:tc><w:tcPr><w:tcW w:w="${colW * 2}" w:type="dxa"/><w:gridSpan w:val="2"/></w:tcPr>` +
          `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="20"/></w:rPr>` +
            `<w:t>Belum ada dokumentasi foto lapangan yang diunggah.</w:t></w:r></w:p>` +
        `</w:tc></w:tr>`;
    return `<w:tbl>${tblPr}${emptyRow}</w:tbl>`;
  }

  const rowsXml = [];
  for (let i = 0; i < photoEntries.length; i += 2) {
    const left = photoEntries[i];
    const right = photoEntries[i + 1] || null;

    const makeCaptionCell = (item) => {
      const capText = item && item.caption ? escapeXml(item.caption) : '';
      return (
        `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/><w:vAlign w:val="center"/></w:tcPr>` +
          `<w:p><w:pPr><w:keepNext/><w:jc w:val="center"/><w:spacing w:before="40" w:after="40"/></w:pPr>` +
            (capText
              ? `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="19"/></w:rPr><w:t>${capText}</w:t></w:r>`
              : '') +
          `</w:p></w:tc>`
      );
    };

    const makePhotoCell = (item, slotIdx) => {
      if (!item || !item.buffer) {
        return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p/></w:tc>`;
      }
      const reg = registerImage(item.buffer, `bab8_${slotIdx}`);
      if (!reg) {
        return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p/></w:tc>`;
      }
      const dims = fitToBox(reg.width, reg.height, 270, 195);
      const drawingXml = buildInlineDrawingXml({
        relId: reg.relId,
        docPrId: reg.docPrId,
        name: `foto_${slotIdx}`,
        widthPx: dims.width,
        heightPx: dims.height
      });
      return (
        `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>` +
          `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="60" w:after="60"/></w:pPr><w:r>${drawingXml}</w:r></w:p>` +
        `</w:tc>`
      );
    };

    rowsXml.push(
      `<w:tr><w:trPr><w:cantSplit/></w:trPr>${makeCaptionCell(left)}${makeCaptionCell(right)}</w:tr>`
    );
    rowsXml.push(
      `<w:tr><w:trPr><w:cantSplit/></w:trPr>${makePhotoCell(left, i + 1)}${makePhotoCell(right, i + 2)}</w:tr>`
    );
  }

  return `<w:tbl>${tblPr}${rowsXml.join('')}</w:tbl>`;
}

/**
 * Mengisi file template Word (.docx) kustom milik URD dengan data aktual PO/unit,
 * tanda tangan Inspector, dan foto dokumentasi BAB VIII (2 kolom tanpa kategori).
 */
export async function fillDocxTemplateBuffer(
  templateBuffer,
  data,
  report,
  companyProfile,
  { formatDateIndo, addYear, resolveAttachmentBuffer }
) {
  const zip = await JSZip.loadAsync(templateBuffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Berkas template .docx tidak valid (word/document.xml tidak ditemukan).');
  }

  const gd = data.general_data && typeof data.general_data === 'object' ? data.general_data : {};
  const photos = Array.isArray(data.photos) ? data.photos : [];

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
  const inspDateObj = inspDateRaw ? new Date(inspDateRaw) : new Date();
  const coverYear = !Number.isNaN(inspDateObj.getTime()) ? String(inspDateObj.getFullYear()) : String(new Date().getFullYear());
  const inspTypeLabel = pickGeneralField(
    gd.inspection_type,
    data.inspection_type_override,
    data.inspection_type_name,
    data.inspection_type_code,
    data.inspection_type
  );
  const permitNo = pickGeneralField(gd.previous_permit_no, data.previous_permit_no);
  const inspectedBy = pickGeneralField(gd.inspected_by, data.inspected_by, companyProfile?.company_name, 'PT UPAYA RIKSA DAYA');

  const textMap = {
    pemilik: clientName,
    alamat_pemilik: clientAddress,
    pemakai: userName,
    alamat_pemakai: userAddress,
    pengurus: picName,
    lokasi_unit: location,
    jenis_pesawat: equipmentName,
    nomor_seri: serialNo,
    merk_model: brandModel,
    merk: brand,
    model,
    tahun_buat: yearStr,
    kapasitas: capacityStr,
    standar: standardUsed,
    digunakan_untuk: usagePurpose,
    tanggal_diperiksa: inspDateStr,
    tanggal_berikutnya: reInspDateStr,
    jenis_pemeriksaan: inspTypeLabel,
    nomor_ijin: permitNo,
    diperiksa_oleh: inspectedBy,
    tahun: coverYear,
    nomor_po: String(data.po_number || data.order_no || '').trim(),
    item_no: String(gd.item_no ?? data.item_no ?? '').trim(),
    nomor_lhpp: String(data.lhpp_no || 'DRAF LHPP').trim(),
    nama_inspector: String(data.inspector_signer_name || data.inspector_name || '').trim(),
    jabatan_inspector: String(data.inspector_signer_title || 'Ahli K3 Spesialis').trim(),
    no_skp: String(data.inspector_skp_no || '').trim()
  };
  const technicalValues = new Map(Object.entries(data.technical_data ?? {})
    .map(([key, value]) => [key.toLowerCase(), value]));

  // Siapkan manajemen relasi & media di word/_rels/document.xml.rels + [Content_Types].xml
  const relsPath = 'word/_rels/document.xml.rels';
  let relsXml = zip.file(relsPath)
    ? await zip.file(relsPath).async('string')
    : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';

  let maxRId = 100;
  for (const m of relsXml.matchAll(/Id="rId(\d+)"/g)) {
    const n = Number(m[1]);
    if (n > maxRId) maxRId = n;
  }
  let docPrCounter = 5000;
  const usedExtensions = new Set();

  const registerImage = (buf, tag) => {
    const detected = detectImageType(buf);
    if (!detected) return null;
    maxRId += 1;
    docPrCounter += 1;
    const relId = `rId${maxRId}`;
    const fileName = `urd_tpl_${tag}_${maxRId}.${detected.ext}`;
    zip.file(`word/media/${fileName}`, buf);
    usedExtensions.add(detected.ext);
    const relEntry = `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${fileName}"/>`;
    relsXml = relsXml.replace('</Relationships>', `${relEntry}</Relationships>`);
    const dims = readImageDimensions(buf);
    return { relId, docPrId: docPrCounter, width: dims.width, height: dims.height };
  };

  // Resolver foto lapangan (jangan tampilkan nama file mentah seperti IMG_*.jpg sebagai caption)
  const resolvedPhotos = photos
    .map((ph) => ({
      caption: String(ph.caption || '').trim(),
      buffer: resolveAttachmentBuffer(ph)
    }))
    .filter((p) => p.buffer);

  const coverPhoto =
    resolvedPhotos.find((p) => /cover|tampak depan|unit tampak depan/i.test(p.caption)) ||
    resolvedPhotos[0] ||
    null;
  const ndtKananPhoto = resolvedPhotos.find((p) => /ndt.*kanan|fork.*kanan|garpu.*kanan/i.test(p.caption)) || null;
  const ndtKiriPhoto = resolvedPhotos.find((p) => /ndt.*kiri|fork.*kiri|garpu.*kiri/i.test(p.caption)) || null;
  const sigBuf = resolveAttachmentBuffer(
    data.inspector_signature_path || data.inspector_signature_buffer || data.inspector_signature_file_id
  );

  const imagePlaceholders = {
    ttd_inspector: { buffer: sigBuf, maxW: 150, maxH: 70 },
    foto_cover: { buffer: coverPhoto?.buffer || null, maxW: 380, maxH: 260 },
    foto_ndt_kanan: { buffer: ndtKananPhoto?.buffer || null, maxW: 250, maxH: 185 },
    foto_ndt_kiri: { buffer: ndtKiriPhoto?.buffer || null, maxW: 250, maxH: 185 }
  };

  // Pastikan namespace wp / a / pic / r ada pada <w:document>
  let docXml = normalizeSplitPlaceholdersInXml(await docFile.async('string'));
  const ensureNs = (xml, prefix, uri) => {
    if (xml.includes(`xmlns:${prefix}=`)) return xml;
    return xml.replace('<w:document ', `<w:document xmlns:${prefix}="${uri}" `);
  };
  docXml = ensureNs(docXml, 'r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships');
  docXml = ensureNs(docXml, 'wp', 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing');

  // 1. Ganti placeholder `{dokumentasi_foto}` di level paragraf dengan tabel 2 kolom BAB VIII
  //    lalu bersihkan tabel kosong yatim tepat sesudahnya (jika ada di template Word lama).
  const bab8Marker = '<!--URD_BAB8_TABLE_END-->';
  docXml = docXml.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (paraXml) => {
    if (/\{dokumentasi_foto\}/i.test(paraXml)) {
      return `${buildBab8TableXml(resolvedPhotos, registerImage)}${bab8Marker}`;
    }
    return paraXml;
  });
  let markerIdx = docXml.indexOf(bab8Marker);
  while (markerIdx !== -1) {
    const before = docXml.slice(0, markerIdx);
    const after = stripTrailingEmptyTables(docXml.slice(markerIdx + bab8Marker.length), 0);
    docXml = before + after;
    markerIdx = docXml.indexOf(bab8Marker, markerIdx);
  }

  // 2. Ganti placeholder gambar (`{ttd_inspector}`, `{foto_cover}`, dll.)
  for (const [key, cfg] of Object.entries(imagePlaceholders)) {
    const tokenRe = new RegExp(`\\{${key}\\}`, 'gi');
    if (!tokenRe.test(docXml)) continue;
    docXml = docXml.replace(new RegExp(`<w:t(?:\\s[^>]*)?>([^<]*\\{${key}\\}[^<]*)<\\/w:t>`, 'gi'), (_m, inner) => {
      if (!cfg.buffer) {
        const cleaned = inner.replace(new RegExp(`\\{${key}\\}`, 'gi'), '');
        return cleaned ? `<w:t xml:space="preserve">${cleaned}</w:t>` : '';
      }
      const chunks = inner.split(new RegExp(`\\{${key}\\}`, 'gi'));
      return chunks
        .map((chunk, idx) => {
          const textXml = chunk ? `<w:t xml:space="preserve">${chunk}</w:t>` : '';
          if (idx === chunks.length - 1) return textXml;
          const reg = registerImage(cfg.buffer, `${key}_${idx}`);
          if (!reg) return textXml;
          const dims = fitToBox(reg.width, reg.height, cfg.maxW, cfg.maxH);
          const drawing = buildInlineDrawingXml({
            relId: reg.relId,
            docPrId: reg.docPrId,
            name: key,
            widthPx: dims.width,
            heightPx: dims.height
          });
          const needsBreakBeforeSig = key === 'ttd_inspector' && chunk.trim().length > 0;
          return `${textXml}${needsBreakBeforeSig ? '<w:br/>' : ''}${drawing}`;
        })
        .join('');
    });
  }

  // 3. Ganti seluruh placeholder teks pada document.xml, header*.xml, dan footer*.xml
  const replaceTextPlaceholders = (xml) => xml.replace(/(<w:t(?:\s[^>]*)?>)([\s\S]*?)(<\/w:t>)/g,
    (_node, open, text, close) => open + text.replace(/\{([a-z0-9_]+)\}/gi, (token, name) => {
      const key = name.toLowerCase();
      if (!Object.hasOwn(textMap, key) && !isTechnicalPlaceholder(key)) return token;
      const value = isTechnicalPlaceholder(key) ? technicalValues.get(key.slice(TECHNICAL_PREFIX.length)) : textMap[key];
      const scalar = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
      return escapeXml(scalar ? value : '').replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
    }) + close);

  docXml = replaceTextPlaceholders(docXml);
  zip.file('word/document.xml', docXml);
  zip.file(relsPath, relsXml);

  // Header & Footer
  const hfPaths = Object.keys(zip.files).filter((p) => /^word\/(header|footer)\d+\.xml$/.test(p));
  for (const hfPath of hfPaths) {
    const rawHf = await zip.file(hfPath).async('string');
    const normHf = normalizeSplitPlaceholdersInXml(rawHf);
    zip.file(hfPath, replaceTextPlaceholders(normHf));
  }

  // Pastikan [Content_Types].xml mendaftarkan ekstensi png / jpeg yang dipakai
  if (usedExtensions.size > 0 && zip.file('[Content_Types].xml')) {
    let ctXml = await zip.file('[Content_Types].xml').async('string');
    if (usedExtensions.has('png') && !/Extension="png"/i.test(ctXml)) {
      ctXml = ctXml.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
    }
    if (usedExtensions.has('jpeg') && !/Extension="jpeg"/i.test(ctXml)) {
      ctXml = ctXml.replace('</Types>', '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>');
    }
    zip.file('[Content_Types].xml', ctXml);
  }

  return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
