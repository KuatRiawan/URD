import fs from 'node:fs';
import path from 'node:path';
import { AlignmentType, Document, Footer, HeadingLevel, ImageRun, Packer, PageBreak, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from '../backend/node_modules/docx/dist/index.mjs';
import { EQUIPMENT_LHPP_TEMPLATES as layouts } from '../backend/src/services/lhpp-docx-templates.js';

const out = process.argv[2] || 'artifacts/lhpp-templates';
const ptpAttachments = process.argv[3];
const variants = [
  ['PAA-Gantry', 'PAA_CRANE', 'PAA', 'GANTRY CRANE MANUAL'],
  ['PUBT-Air-Pressure-Tank', 'PUBT', 'PUBT', 'BEJANA TEKAN (AIR PRESSURE TANK)'],
  ['PTP-Mesin-Produksi', 'PTP', 'PTP', 'MESIN DAN LINI PRODUKSI'],
  ['PTP-Motor-Diesel', 'PTP', 'PTP', 'MOTOR DIESEL'],
  ['IPP-Penyalur-Petir', 'IPP', 'IPP', 'INSTALASI PENYALUR PETIR'],
  ['LIS-Instalasi-Listrik', 'LIS', 'LIS', 'INSTALASI LISTRIK'],
  ['IPK-Fire-Alarm', 'IPK', 'IPK', 'INSTALASI FIRE ALARM'],
  ['LE-Elevator', 'LE', null, 'ELEVATOR']
];
const technical = {
  'PTP-Motor-Diesel': [['Model Mesin', 'model_mesin'], ['Daya Mesin', 'kapasitas_daya'], ['Putaran Nominal', 'putaran_nominal'], ['Sistem Pendinginan', 'sistem_pendinginan'], ['Bahan Bakar', 'bahan_bakar']],
  'LIS-Instalasi-Listrik': [['Sumber Tenaga Listrik', 'sumber_listrik'], ['Tahun Instalasi', 'tahun_instalasi'], ['Instalatir Pemasang', 'instalatir'], ['Tenaga Listrik dari PLN', 'daya_pln'], ['Jenis Arus / Tegangan Kerja', 'tegangan_sistem'], ['Jumlah Daya Tenaga', 'daya_tenaga'], ['Jumlah Daya Penerangan', 'daya_penerangan']]
};
const p = (text, options = {}) => new Paragraph({ text, ...options });
const center = (text) => p(text, { alignment: AlignmentType.CENTER });
const head = (text) => p(text, { heading: HeadingLevel.HEADING_1, keepNext: true });
const page = () => new Paragraph({ children: [new PageBreak()] });
function table(headers, rows, widths) {
  const makeRow = (values, header) => new TableRow({
    tableHeader: header, cantSplit: true,
    children: values.map((value, index) => new TableCell({
      width: { size: widths[index], type: WidthType.DXA },
      ...(header ? { shading: { fill: 'ECECEC' } } : {}),
      children: [new Paragraph({ children: [new TextRun({ text: String(value ?? ''), bold: header })] })]
    }))
  });
  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: widths, layout: 'fixed', margins: { left: 90, right: 90, top: 60, bottom: 60 },
    rows: [makeRow(headers, true), ...rows.map((r) => makeRow(r, false))]
  });
}
const identity = [
  ['Pemilik / Perusahaan', '{pemilik}'], ['Alamat', '{alamat_pemilik}'], ['Pemakai', '{pemakai}'],
  ['Lokasi Unit', '{lokasi_unit}'], ['Jenis Peralatan', '{jenis_pesawat}'], ['Item No', '{item_no}'],
  ['Nomor Seri', '{nomor_seri}'], ['Merk / Model', '{merk_model}'], ['Tahun Pembuatan', '{tahun_buat}'],
  ['Kapasitas', '{kapasitas}'], ['Jenis Pemeriksaan', '{jenis_pemeriksaan}'], ['Tanggal Pemeriksaan', '{tanggal_diperiksa}'],
  ['Izin / Suket Sebelumnya', '{nomor_ijin}'], ['Pemeriksa', '{nama_inspector}']
];
fs.mkdirSync(out, { recursive: true });
for (const [name, domain, skp, title] of variants) {
  const layout = layouts[domain];
  const techRows = technical[name]
    ? technical[name].map(([label, key]) => [label, '{teknis_' + key + '}'])
    : layout.bab2Groups.flatMap(group => group.rows.map(row => [row.label + (row.unit ? ' (' + row.unit + ')' : ''), '{teknis_' + row.key + '}']));
  const isAlarm = domain === 'IPK';
  const checklistRows = layout.bab3Sections
    .filter(section => !isAlarm || !/hydrant|sprinkler|pompa/i.test(section.komponen))
    .flatMap(section => section.items
      .filter(item => !isAlarm || !/hydrant|sprinkler|pompa/i.test(item))
      .map(item => [section.komponen.replaceAll('\n', ' '), item, '☐', '☐', '']));
  const testRows = layout.bab5Tests.flatMap(group => group.rows
    .filter(row => !isAlarm || !/hydrant|sprinkler|pompa/i.test(row[0]))
    .map(row => [row[0], '', '', '']));
  const special = {
    'PAA-Gantry': [head('Uji Beban'), table(['Beban Uji','Hoisting','Traversing','Travelling','Keterangan'], [['','','','','']], [1750,1750,1750,1750,2600])],
    'PUBT-Air-Pressure-Tank': [head('Pengukuran Ketebalan Dinding'), table(['Bagian','Titik Ukur','Ketebalan (mm)','Keterangan'],
      ['Shell / Badan','Head Samping Kiri','Head Samping Kanan'].flatMap(part => [1,2,3].map(point => [part,point,'',''])), [2600,1450,2400,3150])],
    'PTP-Mesin-Produksi': [head('Pengukuran Kebisingan dan Pencahayaan'), table(['Titik Ukur','Kebisingan (dBA)','Pencahayaan (lux)','Keterangan'], [['','','','']], [2900,1900,2050,2750])],
    'IPP-Penyalur-Petir': [head('Tahanan Pembumian'), table(['E – C','E – P','Tahanan (Ω)','Keterangan'], [['{teknis_jarak_ec}','{teknis_jarak_ep}','{teknis_grounding_petir}','{teknis_catatan_pembumian}']], [1900,1900,2300,3500])],
    'LIS-Instalasi-Listrik': [head('Pengukuran Thermal Panel'), table(['Nama Panel','Titik Ukur','Suhu (°C)','Keterangan'], [['','','','']], [2500,2500,1600,3000])],
    'IPK-Fire-Alarm': [head('Data Pemasangan dan Pengujian Alarm'), table(['Lantai / Lokasi','Zona','Detektor','Alarm','Status'], [['','','','','']], [2400,1150,2300,1850,1900])]
  }[name] || [];
  const children = [
    p('{tahun}', { heading: HeadingLevel.TITLE }),
    center('LAPORAN HASIL PEMERIKSAAN DAN PENGUJIAN'), center(title), center('{nomor_lhpp}'),
    p(''), table(['Identitas', 'Keterangan'], identity.filter(([label]) => ['Pemilik / Perusahaan','Lokasi Unit','Item No','Nomor Seri','Tanggal Pemeriksaan'].includes(label)), [3050,6550]),
    p('Nomor PO {nomor_po}'), p('{foto_cover}', { alignment: AlignmentType.CENTER }),
    page(), center(title), center('{nomor_lhpp}'),
    head('I. DATA UMUM'), table(['Uraian', 'Keterangan'], identity.map(([label, value], index) => [(index+1) + '. ' + label, value]), [3600,6000]),
    head('II. DATA TEKNIS'), table(['Spesifikasi', 'Nilai'], techRows, [4800,4800]),
    head('III. PEMERIKSAAN VISUAL'), table(['Komponen', 'Pemeriksaan', 'Memenuhi', 'Tidak Memenuhi', 'Keterangan'], checklistRows, [2000,3500,1000,1150,1950]),
    head('IV. UJI FUNGSI'), table(['Butir Pengujian', 'Hasil', 'Keterangan'], layout.bab4Items.filter(item => !isAlarm || !/hydrant|sprinkler|pump/i.test(item)).map(item => [item, '', '']), [5200,1800,2600]),
    head('V. HASIL PENGUKURAN DAN PENGUJIAN'), table(['Parameter / Titik Ukur', 'Hasil', 'Acuan', 'Keterangan'], testRows, [4000,1700,1700,2200]),
    ...special,
    head('VI. KESIMPULAN'), table(['Kesimpulan', 'Keterangan'], [['', '']], [4800,4800]),
    head('VII. SARAN DAN PENGESAHAN'), table(['Pemeriksa', 'Direview', 'Disetujui'], [['{ttd_inspector}', '', ''], ['{nama_inspector}', '', ''], ['{jabatan_inspector}', '', '']], [3200,3200,3200]),
    page(), head('VIII. DOKUMENTASI'), p('{dokumentasi_foto}')
  ];
  if (skp) {
    for (const [file, label] of [['company-appointment.jpg','SKP PJK3'],['expert-appointment.jpg','SKP Ahli K3']]) {
      if (skp === 'PTP' && !ptpAttachments) throw new Error('Pass a directory containing the SKP pages extracted from the two PTP reference PDFs.');
      const source = skp === 'PTP'
        ? path.join(ptpAttachments, name + '-' + file.replace('-appointment', ''))
        : path.join('backend/src/assets/lhpp/skp', skp, file);
      const image = fs.readFileSync(source);
      children.push(page(), head(label), p('Lampiran contoh bidang. Periksa kesesuaian dokumen dengan penugasan sebelum pengesahan.'),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type:'jpg', data:image, transformation:{ width:550,height:skp === 'IPK' ? 844 : 824 }, altText:{ title:label, description:'SKP contoh bidang ' + skp, name:file } })] }));
    }
  }
  const doc = new Document({
    styles: { default: { document: { run: {font:'Times New Roman',size:22}, paragraph: { spacing:{after:90,line:252} } },
      heading1: { run:{font:'Times New Roman',bold:true,size:25}, paragraph:{spacing:{before:210,after:110},keepNext:true} } } },
    sections: [{
      properties:{ page:{ size:{width:12305,height:18427}, margin:{top:890,right:1150,bottom:890,left:1150} } },
      footers:{ default:new Footer({ children:[p('PT UPAYA RIKSA DAYA')] }) }, children
    }]
  });
  const file = path.join(out, 'LHPP-' + name + '.docx');
  fs.writeFileSync(file, await Packer.toBuffer(doc));
  console.log(file, fs.statSync(file).size);
}
