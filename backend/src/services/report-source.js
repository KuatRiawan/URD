import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolveAttachmentPath } from '../storage/file-storage.js';
import { AppError } from '../utils/http.js';

export async function readReportSource(report, key) {
  const bytes = await readFile(resolveAttachmentPath(key));
  if (report.ak3_approved_at && report.document_hash &&
      crypto.createHash('sha256').update(bytes).digest('hex') !== report.document_hash) {
    throw new AppError(409, 'LHPP_HASH_MISMATCH', 'Berkas berbeda dari dokumen yang disahkan. Hubungi Admin Sistem.');
  }
  return bytes;
}
