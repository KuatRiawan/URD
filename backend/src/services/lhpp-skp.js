import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Lampiran diambil dari halaman SKP pada contoh LHPP tiap bidang.
// Ganti atau tambah file di folder bidang ini saat tersedia dokumen terbaru.
const LHPP_SKP_APPENDIX_FILES = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../assets/lhpp/skp/manifest.json'), 'utf8')
);

export function detectSkpImageType(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, header, 0, 8, 0);
    if (bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return 'jpg';
    }
    if (
      bytesRead >= 4 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47
    ) {
      return 'png';
    }
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // abaikan
      }
    }
  }
}

export function isSupportedSkpImageFile(filePath) {
  return detectSkpImageType(filePath) !== null;
}

export function getLhppSkpAppendixPaths(categoryCode, { expertSkpImagePath = null } = {}) {
  const manifestFiles = LHPP_SKP_APPENDIX_FILES[categoryCode] || [];
  const hasCustomExpert = isSupportedSkpImageFile(expertSkpImagePath);

  const resolved = [];
  let replacedExpert = false;

  for (const fileName of manifestFiles) {
    if (hasCustomExpert && /^expert-appointment\./i.test(fileName)) {
      resolved.push(expertSkpImagePath);
      replacedExpert = true;
      continue;
    }
    const fullPath = path.resolve(__dirname, '../assets/lhpp/skp', categoryCode, fileName);
    if (fs.existsSync(fullPath)) {
      resolved.push(fullPath);
    }
  }

  if (hasCustomExpert && !replacedExpert) {
    resolved.push(expertSkpImagePath);
  }

  return resolved;
}
