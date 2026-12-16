import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Lampiran diambil dari halaman SKP pada contoh LHPP tiap bidang.
// Ganti atau tambah file di folder bidang ini saat tersedia dokumen terbaru.
const LHPP_SKP_APPENDIX_FILES = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../assets/lhpp/skp/manifest.json'), 'utf8')
);

export function getLhppSkpAppendixPaths(categoryCode) {
  return (LHPP_SKP_APPENDIX_FILES[categoryCode] || []).map((fileName) =>
    path.resolve(__dirname, '../assets/lhpp/skp', categoryCode, fileName)
  ).filter((filePath) => fs.existsSync(filePath));
}
