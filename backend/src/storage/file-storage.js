import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { query } from '../database/pool.js';
import { AppError } from '../utils/http.js';

fs.mkdirSync(env.storageDir, { recursive: true });

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword'
]);

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/msword': '.doc'
};

export function validateFileMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'Berkas kosong tidak dapat disimpan.');
  }
  const hasPrefix = (bytes) =>
    buffer.length >= bytes.length && bytes.every((b, idx) => buffer[idx] === b);

  let valid;
  switch (mimeType) {
    case 'image/jpeg':
      valid = hasPrefix([0xff, 0xd8, 0xff]);
      break;
    case 'image/png':
      valid = hasPrefix([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case 'image/webp':
      valid =
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP';
      break;
    case 'application/pdf':
      valid = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
      break;
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      valid = hasPrefix([0x50, 0x4b]);
      break;
    case 'application/msword':
      valid = hasPrefix([0xd0, 0xcf, 0x11, 0xe0]);
      break;
    default:
      valid = false;
  }

  if (!valid) {
    throw new AppError(
      400,
      'INVALID_FILE_CONTENT',
      'Isi berkas tidak sesuai dengan format file yang diizinkan.'
    );
  }
}

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadBytes },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(
        new AppError(
          400,
          'INVALID_FILE_TYPE',
          'Format berkas harus berupa JPG, PNG, WEBP, PDF, atau DOCX.'
        )
      );
    }
    return cb(null, true);
  }
});

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const IMAGE_MIME_TYPES = ALLOWED_IMAGE_MIMES;

export const imageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadBytes },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(
        new AppError(
          400,
          'INVALID_IMAGE_TYPE',
          'Format gambar harus berupa JPG, PNG, atau WEBP.'
        )
      );
    }
    return cb(null, true);
  }
});

export async function saveUploadedFile(
  {
    buffer,
    originalName,
    mimeType,
    ownerType,
    ownerId,
    caption = null,
    uploadedBy,
    docCategory = null,
    docCategoryId = null,
    orderId = null,
    objectId = null,
    activityId = null,
    displayOrder = 0,
    clientUploadId = null
  },
  dbClient = null
) {
  if (!ALLOWED_MIMES.has(mimeType)) {
    throw new AppError(400, 'INVALID_FILE_TYPE', 'Tipe berkas tidak didukung.');
  }
  validateFileMagicBytes(buffer, mimeType);
  const ext = EXT_BY_MIME[mimeType] || '.bin';
  const storageKey = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(env.storageDir, storageKey);
  fs.writeFileSync(fullPath, buffer);

  const runner = dbClient || { query };
  const safeName = path.basename(originalName || `berkas${ext}`).slice(0, 180);
  const { rows } = await runner.query(
    `INSERT INTO file_attachments
       (owner_type, owner_id, original_name, mime_type, size_bytes, storage_key, caption, uploaded_by,
        doc_category, doc_category_id, order_id, object_id, activity_id, display_order, client_upload_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING id, owner_type, owner_id, original_name AS "originalName", mime_type AS "mimeType",
               size_bytes AS "sizeBytes", caption, doc_category AS "docCategory",
               doc_category_id AS "docCategoryId", order_id AS "orderId", object_id AS "objectId",
               activity_id AS "activityId", display_order AS "displayOrder", created_at AS "createdAt"`,
    [
      ownerType,
      ownerId,
      safeName,
      mimeType,
      buffer.length,
      storageKey,
      caption,
      uploadedBy,
      docCategory,
      docCategoryId,
      orderId,
      objectId,
      activityId,
      Number(displayOrder) || 0,
      clientUploadId
    ]
  );
  return rows[0];
}

export async function saveDataUrlPng(
  { dataUrl, ownerType, ownerId, originalName = 'tanda-tangan.png', uploadedBy },
  dbClient = null
) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl || '');
  if (!match) {
    throw new AppError(400, 'INVALID_SIGNATURE_IMAGE', 'Format gambar tanda tangan tidak valid.');
  }
  const mimeType = `image/${match[1]}`;
  const buffer = Buffer.from(match[2], 'base64');
  return saveUploadedFile(
    { buffer, originalName, mimeType, ownerType, ownerId, uploadedBy },
    dbClient
  );
}

export function resolveAttachmentPath(storageKey) {
  const cleanKey = path.basename(storageKey);
  return path.join(env.storageDir, cleanKey);
}

