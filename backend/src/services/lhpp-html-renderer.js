import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import puppeteer from 'puppeteer-core';
import { getCompanyProfile } from './system-settings-service.js';
import { resolveAttachmentPath } from '../storage/file-storage.js';
import { buildLhppReportContent, getLhppSkpAppendixPaths, getOfficialLogoPath } from './pdf-generator.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatIndoDate(dateLike) {
  if (!dateLike) return '-';
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return String(dateLike);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function addOneYear(dateLike) {
  if (!dateLike) return '-';
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return '-';
  d.setFullYear(d.getFullYear() + 1);
  return formatIndoDate(d);
}

function toDataUri(filePathOrDataUrl) {
  if (!filePathOrDataUrl) return null;
  if (typeof filePathOrDataUrl === 'string' && filePathOrDataUrl.startsWith('data:image/')) {
    return filePathOrDataUrl;
  }
  try {
    let resolved = null;
    if (typeof filePathOrDataUrl === 'string') {
      if (fs.existsSync(filePathOrDataUrl)) {
        resolved = filePathOrDataUrl;
      } else {
        resolved = resolveAttachmentPath(filePathOrDataUrl);
      }
    } else if (typeof filePathOrDataUrl === 'object') {
      if (filePathOrDataUrl.dataUrl || filePathOrDataUrl.data_url) {
        return filePathOrDataUrl.dataUrl || filePathOrDataUrl.data_url;
      }
      if (filePathOrDataUrl.path && fs.existsSync(filePathOrDataUrl.path)) {
        resolved = filePathOrDataUrl.path;
      } else {
        const key =
          filePathOrDataUrl.storage_key ||
          filePathOrDataUrl.storageKey ||
          filePathOrDataUrl.file_id ||
          filePathOrDataUrl.fileId;
        if (key) resolved = resolveAttachmentPath(key);
      }
    }
    if (!resolved || !fs.existsSync(resolved)) return null;
    const ext = path.extname(resolved).toLowerCase().replace('.', '') || 'png';
    const mime = ext === 'jpg' ? 'jpeg' : ext;
    const base64 = fs.readFileSync(resolved).toString('base64');
    return `data:image/${mime};base64,${base64}`;
  } catch {
    return null;
  }
}

function findResultValue(results, technicalData, regex, fallback = '-') {
  if (Array.isArray(results)) {
    const match = results.find((r) => regex.test(String(r.label || '')));
    if (match) {
      if (match.text_value !== undefined && match.text_value !== null && String(match.text_value).trim() !== '') {
        return String(match.text_value).trim();
      }
      if (match.number_value !== undefined && match.number_value !== null && String(match.number_value).trim() !== '') {
        return `${match.number_value}${match.unit ? ` ${match.unit}` : ''}`.trim();
      }
      if (match.choice_value !== undefined && match.choice_value !== null && String(match.choice_value).trim() !== '') {
        return String(match.choice_value).trim();
      }
      if (match.date_value) {
        return formatIndoDate(match.date_value);
      }
    }
  }
  if (technicalData && typeof technicalData === 'object') {
    for (const [k, val] of Object.entries(technicalData)) {
      if (regex.test(k) && val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
  }
  return fallback ?? '-';
}

function classifyChoice(choiceValue) {
  const norm = String(choiceValue || '').trim().toUpperCase();
  if (!norm) return { ok: false, bad: false, na: false };
  if (['N/A', 'N_A', 'NA', 'TIDAK_ADA', 'TIDAK_BERLAKU', '-'].includes(norm)) return { ok: false, bad: false, na: true };
  if (['TIDAK_BAIK', 'TIDAK_SESUAI', 'TIDAK_MEMENUHI', 'RUSAK', 'BURUK', 'GAGAL', 'NO', 'TIDAK'].includes(norm)) {
    return { ok: false, bad: true, na: false };
  }
  return { ok: true, bad: false, na: false };
}

function renderConditionCells(row) {
  if (row.inputType && row.inputType !== 'CHOICE' && row.inputType !== 'CONFORMITY') {
    const val = row.value && row.value !== '-' ? row.value : '-';
    return `<td class="center">-</td><td class="center">-</td><td>${escapeHtml(row.note && row.note !== '-' ? `${val} (${row.note})` : val)}</td>`;
  }
  const { ok, bad, na } = classifyChoice(row.choice || row.value);
  const noteText = na && (!row.note || row.note === '-') ? 'N/A' : row.note && row.note !== '-' ? row.note : '';
  return `<td class="center">${ok ? '&radic;' : '-'}</td><td class="center">${bad ? '&radic;' : '-'}</td><td>${escapeHtml(noteText)}</td>`;
}

function renderDataTeknis(data, report) {
  const results = Array.isArray(data.results) ? data.results : [];
  const techItems = results.filter(
    (r) => /data teknis/i.test(String(r.section || '')) && String(r.input_type || '').toUpperCase() !== 'PHOTO'
  );

  if (techItems.length > 0) {
    const groups = [];
    const byGroup = new Map();
    for (const item of techItems) {
      const parts = String(item.section || 'Data Teknis').split(' - ').map((s) => s.trim());
      const groupName = (parts.length >= 2 ? parts.slice(1).join(' - ') : 'SPESIFIKASI TEKNIS').toUpperCase();
      if (!byGroup.has(groupName)) {
        const list = [];
        byGroup.set(groupName, list);
        groups.push([groupName, list]);
      }
      let val = '-';
      if (item.text_value !== undefined && item.text_value !== null && String(item.text_value).trim() !== '') {
        val = String(item.text_value).trim();
      } else if (item.number_value !== undefined && item.number_value !== null && String(item.number_value).trim() !== '') {
        val = `${item.number_value}${item.unit ? ` ${item.unit}` : ''}`.trim();
      } else if (item.choice_value !== undefined && item.choice_value !== null && String(item.choice_value).trim() !== '') {
        val = String(item.choice_value).trim();
      } else if (item.date_value) {
        val = formatIndoDate(item.date_value);
      }
      byGroup.get(groupName).push([item.label, val]);
    }

    const rowsHtml = groups
      .map(([groupName, rows]) =>
        rows
          .map(
            ([label, val], idx) => `
          <tr>
            ${idx === 0 ? `<td class="group-col" rowspan="${rows.length}">${escapeHtml(groupName)}</td>` : ''}
            <td>${escapeHtml(label)}</td>
            <td>${escapeHtml(val)}</td>
          </tr>`
          )
          .join('')
      )
      .join('');

    return `
    <table class="grid-table">
      <thead>
        <tr>
          <th colspan="3" class="section-banner">II. DATA TEKNIS</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>`;
  }

  const rows = report.technicalRows.length
    ? report.technicalRows
    : [{ label: 'Data Teknis', value: 'Belum ada data teknis tercatat' }];
  return `
  <table class="grid-table">
    <thead>
      <tr>
        <th colspan="2" class="section-banner">II. DATA TEKNIS</th>
      </tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (r) => `
        <tr>
          <td style="width:42%;font-weight:600;">${escapeHtml(r.label)}</td>
          <td>${escapeHtml(r.value)}</td>
        </tr>`
        )
        .join('')}
    </tbody>
  </table>`;
}

function renderVisualSection(checklistRows) {
  const visualRows = checklistRows.filter(
    (r) =>
      !/data umum|data teknis|mesin hidup|pengujian|ndt|dokumentasi|temuan|finding/i.test(r.section || '') &&
      r.inputType !== 'PHOTO'
  );
  if (!visualRows.length) return '';

  const rowsHtml = visualRows
    .map((r) => {
      const parts = String(r.section || 'Pemeriksaan Visual').split(' - ').map((s) => s.trim());
      const cleaned = parts[0].replace(/^\d+\.\s*/, '');
      const lokasi = parts.length >= 3 ? parts[1] : cleaned;
      const komponen = parts.length >= 3 ? parts.slice(2).join(' - ') : parts[1] || 'Umum';
      return `
      <tr>
        <td class="bold">${escapeHtml(lokasi)}</td>
        <td>${escapeHtml(komponen)}</td>
        <td>${escapeHtml(r.label)}</td>
        ${renderConditionCells(r)}
      </tr>`;
    })
    .join('');

  return `
  <div class="page-break"></div>
  <table class="grid-table">
    <thead>
      <tr>
        <th colspan="6" class="section-banner">III. PEMERIKSAAN VISUAL &amp; FUNGSI</th>
      </tr>
      <tr>
        <th rowspan="2" style="width:15%">Lokasi</th>
        <th rowspan="2" style="width:16%">Komponen</th>
        <th rowspan="2" style="width:31%">Pemeriksaan Komponen</th>
        <th colspan="2" style="width:18%">Kondisi</th>
        <th rowspan="2" style="width:20%">Keterangan</th>
      </tr>
      <tr>
        <th style="width:9%">Memenuhi</th>
        <th style="width:9%">Tidak Memenuhi</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>`;
}

function renderRunningEngineSection(checklistRows) {
  const engineRows = checklistRows.filter((r) => /mesin hidup/i.test(r.section || '') && r.inputType !== 'PHOTO');
  if (!engineRows.length) return '';

  return `
  <div class="page-break"></div>
  <table class="grid-table">
    <thead>
      <tr>
        <th colspan="4" class="section-banner">IV. PEMERIKSAAN DENGAN MESIN HIDUP</th>
      </tr>
      <tr>
        <th rowspan="2" style="width:46%">Pemeriksaan Komponen</th>
        <th colspan="2" style="width:24%">Kondisi</th>
        <th rowspan="2" style="width:30%">Keterangan</th>
      </tr>
      <tr>
        <th style="width:12%">Memenuhi Syarat K3</th>
        <th style="width:12%">Tidak Memenuhi Syarat K3</th>
      </tr>
    </thead>
    <tbody>
      ${engineRows
        .map(
          (r) => `
        <tr>
          <td>${escapeHtml(r.label)}</td>
          ${renderConditionCells(r)}
        </tr>`
        )
        .join('')}
    </tbody>
  </table>`;
}

function renderOptionCheckboxes(item, defaultOptions = []) {
  const rawOpts = Array.isArray(item?.options) && item.options.length > 0 ? item.options : defaultOptions;
  let selected = [];
  const rawVal = String(item?.text_value || item?.choice_value || '').trim();
  if (rawVal.startsWith('[')) {
    try {
      const arr = JSON.parse(rawVal);
      if (Array.isArray(arr)) selected = arr.map((v) => String(v).trim().toLowerCase());
    } catch { /* ignore */ }
  } else if (rawVal) {
    selected = rawVal.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
  }
  return rawOpts
    .map((opt) => {
      const label = opt && typeof opt === 'object' ? opt.label || opt.value : String(opt || '');
      const isChecked = selected.includes(label.trim().toLowerCase());
      return `<span style="display:inline-block;margin-right:10px;">${isChecked ? '&#9746;' : '&#9744;'} ${escapeHtml(label)}</span>`;
    })
    .join('');
}

function renderNdtMpiSection(data, logoUri, photos) {
  const results = Array.isArray(data.results) ? data.results : [];
  const ndtItems = results.filter((r) => /ndt|mpi/i.test(`${r.section || ''} ${r.label || ''}`));
  const mpiPhotos = photos.filter((p) => /ndt|mpi/i.test(String(p.caption || '')));
  if (ndtItems.length === 0 && mpiPhotos.length === 0) return '';

  const selectItems = ndtItems.filter((r) => ['MULTI_SELECT', 'SINGLE_SELECT'].includes(String(r.input_type || '').toUpperCase()));
  const checkRows = ndtItems.filter((r) => ['CHOICE', 'CONFORMITY'].includes(String(r.input_type || '').toUpperCase()));

  const resultRowsHtml =
    checkRows.length > 0
      ? checkRows
          .map((r, idx) => {
            const st = String(r.choice_value || '').toUpperCase();
            const isFail = ['TIDAK_BAIK', 'TIDAK_SESUAI', 'TIDAK_MEMENUHI', 'REJ'].includes(st);
            return `
            <tr>
              <td class="center">${idx + 1}</td>
              <td>${escapeHtml(r.label)}</td>
              <td>${escapeHtml(r.note || 'No Indication')}</td>
              <td class="center">${isFail ? 'REJ' : 'ACC'}</td>
              <td>-</td>
            </tr>`;
          })
          .join('')
      : `<tr><td class="center">1</td><td>Fork kanan</td><td>No Indication</td><td class="center">ACC</td><td>-</td></tr>
         <tr><td class="center">2</td><td>Fork kiri</td><td>No Indication</td><td class="center">ACC</td><td>-</td></tr>`;

  const customSelectRowsHtml = selectItems
    .map(
      (it) => `
      <tr>
        <td class="bold">${escapeHtml(it.label)}</td>
        <td colspan="4">${renderOptionCheckboxes(it)}</td>
      </tr>`
    )
    .join('');

  return `
  <div class="page-break"></div>
  <table class="grid-table">
    <tbody>
      <tr>
        <td style="width:28%;text-align:center;padding:8px;">
          ${logoUri ? `<img src="${logoUri}" style="max-height:52px;max-width:140px;" />` : '<strong>PT. UPAYA RIKSA DAYA</strong>'}
          <div style="font-size:9pt;font-weight:700;margin-top:4px;">PT. UPAYA RIKSA DAYA</div>
        </td>
        <td colspan="4" style="text-align:center;font-weight:700;font-size:11pt;">
          NDT<br/>MAGNETIC PARTICLE INSPECTION TEST REPORT
        </td>
      </tr>
      <tr>
        <td class="bold">Client</td>
        <td colspan="2">: ${escapeHtml(data.client_name || '-')}</td>
        <td class="bold">Date</td>
        <td>: ${escapeHtml(formatIndoDate(data.inspected_at || data.published_at))}</td>
      </tr>
      <tr>
        <td class="bold">Location</td>
        <td colspan="4">: ${escapeHtml(data.install_location || '-')}</td>
      </tr>
      <tr>
        <td class="bold">Subject</td>
        <td>: ${escapeHtml(data.object_name || 'Forklift')}</td>
        <td>Material : C/S</td>
        <td class="bold">Procedure</td>
        <td>: ASME BPVC.V article 7</td>
      </tr>
      <tr>
        <td class="bold">Serial No</td>
        <td>: ${escapeHtml(data.serial_number || '-')}</td>
        <td>Temp. : Ambient</td>
        <td class="bold">Acc. Criteria</td>
        <td>: ASME BPVC.VIII Mandatory Appendix 6</td>
      </tr>
      ${
        customSelectRowsHtml ||
        `<tr>
          <td class="bold">Magnetization</td>
          <td colspan="2">&#9746; Yoke &nbsp;&nbsp; &#9744; Prod</td>
          <td class="bold">Examination Medium</td>
          <td>&#9746; Wet Visible &nbsp; &#9744; Dry Visible</td>
        </tr>`
      }
    </tbody>
  </table>
  <table class="grid-table" style="margin-top:-1px;">
    <thead>
      <tr>
        <th style="width:8%">No</th>
        <th style="width:32%">Description</th>
        <th style="width:24%">Indication</th>
        <th style="width:14%">Result</th>
        <th style="width:22%">Remark</th>
      </tr>
    </thead>
    <tbody>
      ${resultRowsHtml}
      ${
        mpiPhotos.length
          ? `<tr>
              <td colspan="5" style="padding:10px;">
                <div class="ndt-photo-grid">
                  ${mpiPhotos
                    .slice(0, 2)
                    .map(
                      (p) => `
                    <div class="ndt-photo-box">
                      <img src="${escapeHtml(p.uri)}" />
                      <div class="center bold" style="margin-top:4px;">${escapeHtml(p.caption || 'NDT MPI')}</div>
                    </div>`
                    )
                    .join('')}
                </div>
              </td>
            </tr>`
          : ''
      }
    </tbody>
  </table>`;
}

function renderTestingAndDeflectionSection(data, report) {
  const results = Array.isArray(data.results) ? data.results : [];
  const td = report.technicalData || {};
  const v = (rx, fb = '-') => findResultValue(results, td, rx, fb);

  const noLoadText = v(/pengujian tanpa beban|tanpa beban/i, 'Normal dan Baik');
  const loadTestItem = results.find((r) => /uji beban|defleksi garpu|load test/i.test(String(r.label || '')));
  const loadNote = loadTestItem?.note || 'Pengujian dengan beban hasil baik';

  const L = parseFloat(String(v(/panjang garpu|fork_length/i, '')).replace(/[^0-9.,]/g, '').replace(',', '.'));
  const H = parseFloat(String(v(/tinggi garpu|fork_height/i, '')).replace(/[^0-9.,]/g, '').replace(',', '.'));
  const xActual = parseFloat(String(v(/x aktual|diagonal/i, '')).replace(/[^0-9.,]/g, '').replace(',', '.'));
  const deflInput = parseFloat(String(v(/defleksi aktual/i, '')).replace(/[^0-9.,]/g, '').replace(',', '.'));

  const tolMax = !Number.isNaN(L) && L > 0 ? (L / 33).toFixed(1) : null;
  const xTeori = !Number.isNaN(L) && !Number.isNaN(H) ? Math.round(Math.sqrt(H * H + L * L)) : null;
  const deflActual = !Number.isNaN(deflInput)
    ? deflInput
    : xTeori !== null && !Number.isNaN(xActual)
      ? Math.round((xActual - xTeori) * 10) / 10
      : null;

  const isPass = deflActual !== null && tolMax !== null ? deflActual <= Number(tolMax) : true;

  return `
  <div class="page-break"></div>
  <h2 class="section-heading">V. PENGUJIAN</h2>
  <table class="clean-kv">
    <tr>
      <td class="kv-label">Pengujian Tanpa Beban</td>
      <td>: ${escapeHtml(noLoadText)}</td>
    </tr>
    <tr>
      <td class="kv-label">Pengujian dengan Beban</td>
      <td>: Beban ${escapeHtml(data.capacity ? `${data.capacity} ${data.capacity_unit || 'kg'}` : '-')} — ${escapeHtml(loadNote)}</td>
    </tr>
  </table>

  <div style="margin-top:14px;">
    <div class="bold">PENGUKURAN DEFLEKSI PADA FORK</div>
    <div style="margin-bottom:10px;">Mengingat : Pasal 77 (1) b. Permenaker No. 08 Tahun 2020</div>
    <svg width="310" height="125" viewBox="0 0 310 125" xmlns="http://www.w3.org/2000/svg" style="display:block;margin:8px 0 12px 16px;">
      <rect x="40" y="12" width="12" height="82" fill="#111" />
      <polygon points="40,84 265,94 40,94" fill="#111" />
      <line x1="25" y1="12" x2="25" y2="94" stroke="#b91c1c" stroke-width="1.6" />
      <line x1="20" y1="12" x2="30" y2="12" stroke="#b91c1c" stroke-width="1.6" />
      <line x1="20" y1="94" x2="30" y2="94" stroke="#b91c1c" stroke-width="1.6" />
      <text x="6" y="57" font-size="14" font-weight="bold" fill="#111">H</text>
      <line x1="52" y1="12" x2="265" y2="94" stroke="#b91c1c" stroke-width="1.6" />
      <text x="160" y="46" font-size="14" font-weight="bold" fill="#111">X</text>
      <text x="145" y="116" font-size="14" font-weight="bold" fill="#111">L</text>
    </svg>
    <div style="line-height:1.6;">
      <div>Diketahui:</div>
      <div>H = ${!Number.isNaN(H) ? `${H} mm` : '-'}</div>
      <div>L = ${!Number.isNaN(L) ? `${L} mm` : '-'}</div>
      <div>X Aktual = ${!Number.isNaN(xActual) ? `${xActual} mm` : '-'}</div>
      <div style="margin-top:6px;">Defleksi Maksimal yang diperbolehkan = 1/33 L = <strong>${tolMax ? `${tolMax} mm` : '-'}</strong></div>
      <ul style="margin:6px 0 6px 22px;">
        <li>X Perhitungan = &radic;(H&sup2; + L&sup2;) = <strong>${xTeori !== null ? `${xTeori} mm` : '-'}</strong></li>
        <li>Defleksi aktual = X Aktual &minus; X Perhitungan = <strong>${deflActual !== null ? `${deflActual} mm` : '-'}</strong></li>
      </ul>
      ${
        deflActual !== null && tolMax !== null
          ? `<div class="bold" style="margin-top:6px;">Jadi, defleksi ${deflActual} mm ${isPass ? '&lt;' : '&gt;'} ${tolMax} mm ( ${isPass ? 'MEMENUHI' : 'TIDAK MEMENUHI'} )</div>`
          : ''
      }
    </div>
  </div>`;
}

export async function renderLhppHtml(data = {}) {
  const report = buildLhppReportContent(data);
  const companyProfile = await getCompanyProfile().catch(() => null);
  const companyName = companyProfile?.company_name || 'PT. UPAYA RIKSA DAYA';
  const companyAddress =
    companyProfile?.address || 'Jl. Pondasi No. 50B Kampung Ambon, Jakarta Timur. 13210';
  const companyPhone = companyProfile?.phone || '021 4891409, 021 4715699, 021 47861912';
  const companyEmail = companyProfile?.email || 'urd@upayariksadaya.com';
  const companyWebsite = companyProfile?.website || 'upayariksa.com';

  const logoUri = toDataUri(getOfficialLogoPath());
  const qrText = data.verification_code
    ? `https://upayariksadaya.com/verifikasi/${data.verification_code}`
    : `PT UPAYA RIKSA DAYA | LHPP: ${data.lhpp_no || 'DRAF'}`;
  const qrDataUrl = await QRCode.toDataURL(qrText, { width: 110, margin: 1 });

  const resolvedPhotos = (report.photos || [])
    .map((p) => ({ ...p, uri: toDataUri(p) }))
    .filter((p) => Boolean(p.uri));
  const coverPhotoUri = resolvedPhotos[0]?.uri || null;

  const isForklift = /forklift/i.test(
    `${data.object_name || ''} ${report.categoryName || ''} ${data.equipment_type_name || ''}`
  );
  const inspDate = data.inspected_at || data.published_at || Date.now();
  const coverYear = String(new Date(inspDate).getFullYear() || new Date().getFullYear());
  const capText = data.capacity ? `${data.capacity} ${data.capacity_unit || 'kg'}` : '-';

  const skpPagesHtml = getLhppSkpAppendixPaths(report.categoryCode)
    .map((p) => toDataUri(p))
    .filter(Boolean)
    .map(
      (uri) => `
      <div class="page-break"></div>
      <div class="skp-fullpage">
        <img src="${uri}" />
      </div>`
    )
    .join('');

  const syarats = [
    'Operator yang mengoperasikan unit harus memiliki Lisensi Operator dari Kemnaker RI.',
    'Lakukan perawatan dan pembersihan rutin secara berkala pada unit.',
    `Lakukan pemeriksaan dan pengujian berkala pada unit paling lambat tanggal ${addOneYear(inspDate)} sesuai peraturan K3 yang berlaku.`
  ];

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <style>
    @page {
      size: 615.24pt 921.36pt;
      margin: 18mm 16mm 20mm 16mm;
    }
    @page :first {
      margin: 0;
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Georgia, serif;
      font-size: 10.5pt;
      color: #111;
      margin: 0;
      padding: 0;
    }
    .page-break { page-break-before: always; break-before: page; }
    .bold { font-weight: 700; }
    .center { text-align: center; }

    /* Cover Page */
    .cover-page {
      position: relative;
      width: 615.24pt;
      height: 921.36pt;
      border-left: 14px solid #808080;
      border-right: 14px solid #808080;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 0;
      background: #fff;
    }
    .cover-bar {
      height: 22px;
      background: #e60000;
      width: 100%;
    }
    .cover-body {
      padding: 24px 44px;
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .cover-year {
      font-size: 22pt;
      font-weight: 700;
      text-decoration: underline;
    }
    .cover-title {
      text-align: center;
      font-size: 14.5pt;
      font-weight: 700;
      line-height: 1.4;
      margin: 22px 0;
    }
    .cover-meta {
      width: 86%;
      margin: 0 auto;
      font-family: Arial, sans-serif;
      font-size: 10.5pt;
      border-collapse: collapse;
    }
    .cover-meta td {
      padding: 3px 4px;
      vertical-align: top;
    }
    .cover-meta td.k { width: 145px; font-weight: 700; }
    .cover-photo-box {
      text-align: center;
      margin: 18px auto;
      min-height: 200px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .cover-photo-box img {
      max-width: 340px;
      max-height: 230px;
      border: 1px solid #d1d5db;
      object-fit: contain;
    }
    .cover-footer {
      text-align: center;
      font-size: 10pt;
      line-height: 1.45;
      margin-bottom: 10px;
    }
    .cover-footer .co { color: #d00000; font-weight: 700; }

    /* Tables & Sections */
    .title-box {
      border: 1px solid #000;
      text-align: center;
      padding: 8px 10px;
      font-weight: 700;
      font-size: 11.5pt;
      line-height: 1.4;
    }
    .section-heading {
      font-size: 12pt;
      font-weight: 700;
      margin: 10px 0 8px 0;
    }
    .grid-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5pt;
    }
    .grid-table th, .grid-table td {
      border: 1px solid #000;
      padding: 4px 6px;
      vertical-align: middle;
    }
    .grid-table th {
      background: #f8fafc;
      font-weight: 700;
      text-align: center;
    }
    .grid-table th.section-banner {
      text-align: left;
      font-size: 11pt;
      background: #fff;
      padding: 5px 8px;
    }
    .group-col {
      width: 24%;
      text-align: center;
      font-weight: 700;
    }
    .clean-kv {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5pt;
    }
    .clean-kv td { padding: 4px 2px; vertical-align: top; }
    .clean-kv td.kv-label { width: 195px; font-weight: 700; }

    .ndt-photo-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    .ndt-photo-box img {
      width: 100%;
      max-height: 180px;
      object-fit: contain;
      border: 1px solid #ccc;
    }

    .photo-grid {
      width: 100%;
      border-collapse: collapse;
    }
    .photo-grid td {
      width: 50%;
      border: 1px solid #000;
      padding: 8px;
      text-align: center;
      vertical-align: top;
    }
    .photo-grid img {
      width: 100%;
      max-height: 195px;
      object-fit: contain;
      margin-top: 6px;
    }

    .signature-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 34px;
    }
    .skp-fullpage {
      text-align: center;
    }
    .skp-fullpage img {
      max-width: 100%;
      max-height: 255mm;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <!-- PAGE 1: COVER -->
  <div class="cover-page">
    <div class="cover-bar"></div>
    <div class="cover-body">
      <div>
        <div class="cover-year">${escapeHtml(coverYear)}</div>
        <div class="cover-title">
          LAPORAN HASIL PEMERIKSAAN DAN PENGUJIAN<br/>
          SERTIFIKASI<br/>
          ${escapeHtml(String(report.categoryName || 'PESAWAT ANGKAT DAN PESAWAT ANGKUT').toUpperCase())}
        </div>
        <table class="cover-meta">
          <tr><td class="k">Perusahaan</td><td>: ${escapeHtml(data.client_name || '-')}</td></tr>
          <tr><td class="k">Jenis</td><td>: ${escapeHtml(`${report.categoryCode || 'PAA'} / ${data.object_name || '-'}`)}</td></tr>
          <tr><td class="k">SN</td><td>: ${escapeHtml(`${data.serial_number || '-'} / ${capText}`)}</td></tr>
          <tr><td class="k">Lokasi</td><td>: ${escapeHtml(data.install_location || '-')}</td></tr>
          <tr><td class="k">Inspected</td><td>: ${escapeHtml(formatIndoDate(inspDate))}</td></tr>
          <tr><td class="k">Re &ndash; Inspection</td><td>: ${escapeHtml(addOneYear(inspDate))}</td></tr>
        </table>
      </div>

      <div class="cover-photo-box">
        ${
          coverPhotoUri
            ? `<img src="${escapeHtml(coverPhotoUri)}" alt="Foto Unit" />`
            : '<div style="color:#6b7280;font-style:italic;">Foto Unit Utama Belum Diunggah</div>'
        }
      </div>

      <div class="cover-footer">
        <div class="co">${escapeHtml(companyName)}</div>
        <div>${escapeHtml(companyAddress)}</div>
        <div>Ph. ${escapeHtml(companyPhone)}</div>
        <div>Email: ${escapeHtml(companyEmail)} &nbsp; Web. ${escapeHtml(companyWebsite)}</div>
      </div>
    </div>
    <div class="cover-bar"></div>
  </div>

  <!-- PAGE 2: I. DATA UMUM -->
  <div class="page-break"></div>
  <div class="title-box">
    LAPORAN HASIL PEMERIKSAAN DAN PENGUJIAN<br/>
    ${escapeHtml(String(report.categoryName || 'PESAWAT ANGKAT DAN PESAWAT ANGKUT').toUpperCase())}<br/>
    NO. ${escapeHtml(data.lhpp_no || data.po_number || 'DRAF')}
  </div>
  <table class="grid-table" style="margin-top:-1px;">
    <thead>
      <tr>
        <th colspan="2" class="section-banner">I. DATA UMUM</th>
      </tr>
    </thead>
    <tbody>
      ${report.identityRows
        .map(
          ([k, val]) => `
        <tr>
          <td style="width:36%;font-weight:600;">${escapeHtml(k)}</td>
          <td>: ${escapeHtml(val)}</td>
        </tr>`
        )
        .join('')}
    </tbody>
  </table>

  <!-- PAGE 3: II. DATA TEKNIS -->
  <div class="page-break"></div>
  ${renderDataTeknis(data, report)}

  <!-- PAGES 4+: III. PEMERIKSAAN VISUAL & FUNGSI -->
  ${renderVisualSection(report.checklistRows)}

  <!-- IV. PEMERIKSAAN DENGAN MESIN HIDUP -->
  ${renderRunningEngineSection(report.checklistRows)}

  <!-- NDT MPI REPORT (IF PRESENT) -->
  ${renderNdtMpiSection(data, logoUri, resolvedPhotos)}

  <!-- V. PENGUJIAN & DEFLEKSI -->
  ${isForklift ? renderTestingAndDeflectionSection(data, report) : ''}

  <!-- VI. KESIMPULAN & VII. SYARAT-SYARAT -->
  <div class="page-break"></div>
  <h2 class="section-heading">VI. KESIMPULAN</h2>
  <p style="line-height:1.65;text-align:justify;">
    Atas dasar hasil pemeriksaan dan pengujian tersebut di atas, maka dapat disimpulkan bahwa
    <strong>${escapeHtml(data.object_name || 'Unit')}</strong> dengan Nomor Seri:
    <strong>${escapeHtml(data.serial_number || '-')}</strong>, Kapasitas: <strong>${escapeHtml(capText)}</strong>,
    dinyatakan <strong>${escapeHtml(report.conclusion)}</strong>.
    ${data.conclusion_notes ? escapeHtml(data.conclusion_notes) : ''}
  </p>

  <h2 class="section-heading" style="margin-top:18px;">VII. SYARAT - SYARAT</h2>
  <ol style="line-height:1.65;padding-left:20px;">
    ${syarats.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
    ${data.recommendations ? `<li>${escapeHtml(data.recommendations)}</li>` : ''}
  </ol>

  <div class="signature-row">
    <div>
      <img src="${qrDataUrl}" style="width:78px;height:78px;border:1px solid #e5e7eb;" />
      <div style="font-size:8pt;color:#4b5563;">Verifikasi: ${escapeHtml(data.verification_code || '-')}</div>
    </div>
    <div class="center" style="min-width:230px;">
      <div>Jakarta, ${escapeHtml(formatIndoDate(data.published_at || data.inspected_at || Date.now()))}</div>
      <div>Yang Memeriksa / Menguji</div>
      <div class="bold">Ahli K3 ${escapeHtml(report.categoryCode || 'PAA')}</div>
      <div style="height:56px;"></div>
      <div class="bold" style="text-decoration:underline;">${escapeHtml(data.inspector_name || 'Ahli K3 URD')}</div>
      <div style="font-size:9pt;">${escapeHtml(data.inspector_skp_no || '')}</div>
    </div>
  </div>

  <!-- VIII. DOKUMENTASI -->
  <div class="page-break"></div>
  <h2 class="section-heading">VIII. DOKUMENTASI</h2>
  ${
    resolvedPhotos.length
      ? `<table class="photo-grid">
          <tbody>
            ${Array.from({ length: Math.ceil(resolvedPhotos.length / 2) })
              .map((_, rowIdx) => {
                const left = resolvedPhotos[rowIdx * 2];
                const right = resolvedPhotos[rowIdx * 2 + 1];
                return `
                <tr>
                  <td>
                    <div class="bold">${escapeHtml(left.caption || `Foto ${rowIdx * 2 + 1}`)}</div>
                    <img src="${escapeHtml(left.uri)}" />
                  </td>
                  <td>
                    ${
                      right
                        ? `<div class="bold">${escapeHtml(right.caption || `Foto ${rowIdx * 2 + 2}`)}</div>
                           <img src="${escapeHtml(right.uri)}" />`
                        : ''
                    }
                  </td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>`
      : '<p style="font-style:italic;color:#6b7280;">Belum ada foto dokumentasi terunggah.</p>'
  }

  <!-- LAMPIRAN SKP -->
  ${skpPagesHtml}
</body>
</html>`;
}

export function findBrowserExecutable() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);

  return candidates.find((p) => fs.existsSync(p)) || null;
}

export async function generateLhppPdfFromHtml(data = {}) {
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw new Error('NO_HEADLESS_BROWSER_FOUND');
  }

  const companyProfile = await getCompanyProfile().catch(() => null);
  const companyName = companyProfile?.company_name || 'PT. UPAYA RIKSA DAYA';
  const companyAddress =
    companyProfile?.address || 'Jl. Pondasi No. 50B Kampung Ambon, Jakarta Timur. 13210';

  const html = await renderLhppHtml(data);
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    const pdfUint8 = await page.pdf({
      width: '615.24pt',
      height: '921.36pt',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: `
        <div style="width:100%;font-family:'Times New Roman',serif;font-size:8.5pt;padding:0 16mm;display:flex;justify-content:space-between;align-items:flex-end;">
          <div>
            <div style="color:#d00000;font-weight:700;">${escapeHtml(companyName)}</div>
            <div style="color:#111;">${escapeHtml(companyAddress)}</div>
          </div>
          <div style="color:#4b5563;">Halaman <span class="pageNumber"></span> dari <span class="totalPages"></span></div>
        </div>`
    });
    return Buffer.from(pdfUint8);
  } finally {
    await browser.close();
  }
}
