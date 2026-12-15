import { env } from '../config/env.js';
import { logger, sendOperationalAlert } from '../services/logger.js';

export function errorHandler(err, req, res, _next) {
  const requestId = req?.requestId || null;
  const databaseErrorStatus = {
    '22P02': 400,
    '23505': 409,
    '23503': 400
  };
  const status = err?.status || databaseErrorStatus[err?.code] || 500;

  if (status >= 500) {
    logger.error('http.unhandled_error', {
      requestId,
      method: req?.method,
      path: req?.originalUrl || req?.url,
      status,
      code: err?.code || 'INTERNAL_ERROR',
      error: err
    });
    if (!env.isTest) {
      void sendOperationalAlert({
        severity: 'HIGH',
        key: `http_500:${req?.path || 'unknown'}`,
        title: 'Kesalahan Internal API URD (HTTP 5xx)',
        requestId,
        details: {
          method: req?.method,
          path: req?.originalUrl || req?.url,
          code: err?.code || 'INTERNAL_ERROR'
        }
      });
    }
  }

  if (err?.code === '22P02') {
    return res.status(400).json({
      error: {
        code: 'INVALID_ID',
        message: 'Format parameter ID tidak valid.',
        ...(requestId ? { requestId } : {})
      }
    });
  }

  if (err?.code === '23505') {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RECORD',
        message: 'Data dengan nilai unik yang sama sudah terdaftar.',
        ...(requestId ? { requestId } : {})
      }
    });
  }

  if (err?.code === '23503') {
    return res.status(400).json({
      error: {
        code: 'REFERENCE_ERROR',
        message: 'Referensi data terkait tidak ditemukan atau masih digunakan.',
        ...(requestId ? { requestId } : {})
      }
    });
  }

  if (err?.name === 'MulterError') {
    const maxMb = Math.max(1, Math.round(env.maxUploadBytes / (1024 * 1024)));
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message:
          err.code === 'LIMIT_FILE_SIZE'
            ? `Ukuran berkas melebihi batas maksimum (${maxMb} MB).`
            : 'Berkas yang diunggah tidak sesuai ketentuan.',
        ...(requestId ? { requestId } : {})
      }
    });
  }

  const code = err?.code || 'INTERNAL_ERROR';
  const message =
    status >= 500
      ? 'Terjadi kesalahan pada server. Silakan coba kembali.'
      : err?.message || 'Permintaan tidak dapat diproses.';

  const payload = { error: { code, message, ...(requestId ? { requestId } : {}) } };
  if (err?.details && status < 500) payload.error.details = err.details;

  return res.status(status).json(payload);
}
