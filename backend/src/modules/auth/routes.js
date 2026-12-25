import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import Joi from 'joi';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import { imageUploadMiddleware, saveDataUrlPng, saveUploadedFile } from '../../storage/file-storage.js';
import { AppError } from '../../utils/http.js';

const router = Router();

const STRONG_PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/;
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,60}$/;

const loginSchema = Joi.object({
  username: Joi.string().trim().min(2).max(160),
  email: Joi.string().trim().min(2).max(160),
  password: Joi.string().min(6).max(128).required().messages({
    'any.required': 'Kata sandi wajib diisi.'
  })
})
  .or('username', 'email')
  .messages({
    'object.missing': 'Username wajib diisi.'
  });

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email
    },
    env.jwtSecret,
    { expiresIn: env.jwtAccessTtl }
  );
}

function setAuthCookies(res, accessToken, refreshToken) {
  const common = {
    httpOnly: true,
    secure: env.isProd && !env.allowInsecureOriginInProd,
    sameSite: 'lax',
    path: '/'
  };
  res.cookie('urd_access', accessToken, {
    ...common,
    maxAge: 15 * 60 * 1000
  });
  res.cookie('urd_refresh', refreshToken, {
    ...common,
    maxAge: env.refreshSessionDays * 24 * 60 * 60 * 1000
  });
}

function clearAuthCookies(res) {
  res.clearCookie('urd_access', { path: '/' });
  res.clearCookie('urd_refresh', { path: '/' });
}

router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const identifier = String(req.body.username || req.body.email || '').trim();
    const { password } = req.body;
    const { rows } = await query(
      `SELECT id, email, username, employee_id, full_name, role, phone, password_hash, is_active,
              avatar_url, signature_url, signer_title
       FROM users
       WHERE archived_at IS NULL AND (lower(username) = lower($1) OR lower(email::text) = lower($1))
       LIMIT 1`,
      [identifier]
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Username atau kata sandi tidak sesuai.');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Username atau kata sandi tidak sesuai.');
    }

    const rawRefresh = crypto.randomBytes(40).toString('hex');
    const tokenHash = hashToken(rawRefresh);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + env.refreshSessionDays * 86400 * 1000);

    await withTransaction(async (client) => {
      await client.query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
      await client.query(
        `INSERT INTO refresh_sessions (user_id, family_id, token_hash, expires_at, user_agent, ip)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [user.id, familyId, tokenHash, expiresAt, req.headers['user-agent'] || null, req.ip]
      );
      await recordAudit(
        {
          userId: user.id,
          action: 'AUTH_LOGIN',
          entity: 'users',
          entityId: user.id,
          summary: { email: user.email, role: user.role },
          ip: req.ip
        },
        client
      );
    });

    const accessToken = signAccessToken(user);
    setAuthCookies(res, accessToken, rawRefresh);

    return res.json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        employeeId: user.employee_id || null,
        fullName: user.full_name,
        role: user.role,
        phone: user.phone,
        avatarUrl: user.avatar_url,
        signatureUrl: user.signature_url,
        signerTitle: user.signer_title
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.urd_refresh || req.body?.refreshToken;
    if (!rawRefresh) {
      throw new AppError(401, 'NO_REFRESH_TOKEN', 'Sesi tidak ditemukan. Silakan masuk kembali.');
    }
    const tokenHash = hashToken(rawRefresh);
    const rotated = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT rs.*, u.email, u.username, u.employee_id, u.full_name, u.role, u.phone, u.is_active, u.archived_at,
                u.avatar_url, u.signature_url, u.signer_title
         FROM refresh_sessions rs
         JOIN users u ON u.id = rs.user_id
         WHERE rs.token_hash = $1
         FOR UPDATE OF rs`,
        [tokenHash]
      );
      const session = rows[0];
      if (!session) {
        return { error: new AppError(401, 'INVALID_REFRESH_TOKEN', 'Sesi tidak valid.') };
      }

      if (session.revoked_at) {
        await client.query(
          'UPDATE refresh_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
          [session.family_id]
        );
        return {
          error: new AppError(401, 'SESSION_REUSED', 'Sesi telah berakhir. Silakan masuk kembali.')
        };
      }

      if (new Date(session.expires_at) <= new Date() || !session.is_active || session.archived_at) {
        return {
          error: new AppError(401, 'SESSION_EXPIRED', 'Sesi telah berakhir. Silakan masuk kembali.')
        };
      }

      const nextRawRefresh = crypto.randomBytes(40).toString('hex');
      const nextHash = hashToken(nextRawRefresh);
      const expiresAt = new Date(Date.now() + env.refreshSessionDays * 86400 * 1000);
      const { rows: inserted } = await client.query(
        `INSERT INTO refresh_sessions (user_id, family_id, token_hash, expires_at, user_agent, ip)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          session.user_id,
          session.family_id,
          nextHash,
          expiresAt,
          req.headers['user-agent'] || null,
          req.ip
        ]
      );
      await client.query(
        'UPDATE refresh_sessions SET revoked_at = now(), replaced_by = $1 WHERE id = $2 AND revoked_at IS NULL',
        [inserted[0].id, session.id]
      );

      return {
        user: {
          id: session.user_id,
          email: session.email,
          username: session.username,
          employee_id: session.employee_id,
          full_name: session.full_name,
          role: session.role,
          phone: session.phone,
          avatar_url: session.avatar_url,
          signature_url: session.signature_url,
          signer_title: session.signer_title
        },
        nextRawRefresh
      };
    });

    if (rotated.error) {
      clearAuthCookies(res);
      throw rotated.error;
    }

    const { user, nextRawRefresh } = rotated;
    const accessToken = signAccessToken(user);
    setAuthCookies(res, accessToken, nextRawRefresh);

    return res.json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        employeeId: user.employee_id || null,
        fullName: user.full_name,
        role: user.role,
        phone: user.phone,
        avatarUrl: user.avatar_url,
        signatureUrl: user.signature_url,
        signerTitle: user.signer_title
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.urd_refresh || req.body?.refreshToken;
    if (rawRefresh) {
      const tokenHash = hashToken(rawRefresh);
      await query(
        'UPDATE refresh_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
        [tokenHash]
      );
    }
    clearAuthCookies(res);
    return res.json({ message: 'Sesi berhasil diakhiri.' });
  } catch (err) {
    return next(err);
  }
});

const updateProfileSchema = Joi.object({
  fullName: Joi.string().min(2).max(120).required().messages({
    'string.min': 'Nama lengkap minimal 2 karakter.',
    'string.max': 'Nama lengkap maksimal 120 karakter.',
    'any.required': 'Nama lengkap wajib diisi.'
  }),
  username: Joi.string().trim().pattern(USERNAME_REGEX).optional().messages({
    'string.pattern.base': 'Username 3–60 karakter (huruf, angka, titik, garis bawah, atau tanda hubung).'
  }),
  email: Joi.string().trim().email().optional().messages({
    'string.email': 'Format alamat email tidak valid.'
  }),
  phone: Joi.string().allow('', null),
  avatarUrl: Joi.string()
    .max(2000000)
    .allow('', null)
    .custom((value, helpers) => {
      if (!value) return value;
      const v = String(value).trim();
      const isInternalFile = /^\/api\/v1\/dashboard\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
      const isSafeDataImg = /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(v);
      if (!isInternalFile && !isSafeDataImg) {
        return helpers.error('avatar.invalid');
      }
      return v;
    })
    .messages({
      'avatar.invalid': 'URL foto profil harus berupa file internal sistem atau gambar PNG/JPEG/WEBP.'
    }),
  signerTitle: Joi.string().max(160).allow('', null).optional()
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    'any.required': 'Kata sandi saat ini wajib diisi.'
  }),
  newPassword: Joi.string().pattern(STRONG_PASSWORD_REGEX).required().messages({
    'string.pattern.base': 'Kata sandi baru minimal 8 karakter dan wajib mengandung kombinasi huruf, angka, dan simbol.',
    'any.required': 'Kata sandi baru wajib diisi.'
  })
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, email, username, employee_id AS "employeeId", full_name AS "fullName", role, phone, is_active AS "isActive",
              avatar_url AS "avatarUrl", signature_url AS "signatureUrl", signer_title AS "signerTitle",
              last_login_at AS "lastLoginAt", created_at AS "createdAt"
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    const user = rows[0];
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');
    }

    let inspectorData = null;
    if (['AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER'].includes(user.role)) {
      const inspRes = await query(
        `SELECT COALESCE(i.employee_no, u2.employee_id) AS "employeeNo", i.notes,
                coalesce(
                  json_agg(
                    json_build_object(
                      'id', ic.id,
                      'categoryId', ic.category_id,
                      'categoryCode', oc.code,
                      'categoryName', oc.name,
                      'certificateNo', ic.certificate_no,
                      'scope', ic.scope,
                      'isActive', ic.is_active,
                      'validFrom', ic.valid_from,
                      'validUntil', ic.valid_until,
                      'isValid', (ic.is_active = true AND ic.valid_until >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date AND (ic.valid_from IS NULL OR ic.valid_from <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date)),
                      'skpFileId', ic.skp_file_id,
                      'skpFileName', sf.original_name,
                      'licenseFileId', ic.license_file_id,
                      'licenseFileName', lf.original_name
                    ) ORDER BY ic.valid_until DESC
                  ) FILTER (WHERE ic.id IS NOT NULL), '[]'
                ) AS competencies
         FROM users u2
         LEFT JOIN inspectors i ON i.user_id = u2.id
         LEFT JOIN inspector_competencies ic ON ic.inspector_id = u2.id
         LEFT JOIN object_categories oc ON oc.id = ic.category_id
         LEFT JOIN file_attachments sf ON sf.id = ic.skp_file_id
         LEFT JOIN file_attachments lf ON lf.id = ic.license_file_id
         WHERE u2.id = $1
         GROUP BY u2.id, u2.employee_id, i.employee_no, i.notes`,
        [req.user.id]
      );
      if (inspRes.rows.length) {
        inspectorData = inspRes.rows[0];
      }
    }

    return res.json({
      user: {
        ...user,
        inspector: inspectorData
      }
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/profile', authenticate, validate(updateProfileSchema), async (req, res, next) => {
  try {
    const { fullName, username, email, phone, avatarUrl, signerTitle } = req.body;
    const cleanUsername = username !== undefined ? username.trim().toLowerCase() : null;
    const cleanEmail = email !== undefined ? email.trim().toLowerCase() : null;

    if (cleanUsername) {
      const { rows: dupU } = await query(
        'SELECT id FROM users WHERE lower(username) = lower($1) AND id <> $2 LIMIT 1',
        [cleanUsername, req.user.id]
      );
      if (dupU.length) {
        throw new AppError(409, 'USERNAME_TAKEN', 'Username tersebut sudah digunakan akun lain.');
      }
    }
    if (cleanEmail) {
      const { rows: dupE } = await query(
        'SELECT id FROM users WHERE lower(email::text) = lower($1) AND id <> $2 LIMIT 1',
        [cleanEmail, req.user.id]
      );
      if (dupE.length) {
        throw new AppError(409, 'EMAIL_TAKEN', 'Alamat email tersebut sudah digunakan akun lain.');
      }
    }

    const { rows } = await query(
      `UPDATE users
       SET full_name = $1,
           username = COALESCE($2, username),
           email = COALESCE($3, email),
           phone = $4,
           avatar_url = CASE WHEN $5::text IS NOT NULL THEN $5::text ELSE avatar_url END,
           signer_title = CASE WHEN $6::text IS NOT NULL THEN $6::text ELSE signer_title END,
           updated_at = now()
       WHERE id = $7
       RETURNING id, email, username, employee_id AS "employeeId", full_name AS "fullName", role, phone, is_active AS "isActive",
                 avatar_url AS "avatarUrl", signature_url AS "signatureUrl", signer_title AS "signerTitle"`,
      [
        fullName.trim(),
        cleanUsername,
        cleanEmail,
        phone ? phone.trim() : null,
        avatarUrl !== undefined ? avatarUrl : null,
        signerTitle !== undefined ? (signerTitle ? signerTitle.trim() : '') : null,
        req.user.id
      ]
    );

    await recordAudit({
      userId: req.user.id,
      action: 'USER_UPDATE_PROFILE',
      entity: 'users',
      entityId: req.user.id,
      summary: {
        fullName: fullName.trim(),
        username: rows[0]?.username,
        email: rows[0]?.email,
        phone: phone || null,
        hasAvatar: Boolean(rows[0]?.avatarUrl),
        signerTitle
      },
      ip: req.ip
    });

    return res.json({
      message: 'Profil pengguna berhasil diperbarui.',
      user: rows[0]
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/avatar', authenticate, imageUploadMiddleware.single('avatar'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'NO_FILE', 'Berkas foto profil wajib diunggah.');
    }
    const attachment = await saveUploadedFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      ownerType: 'USER_AVATAR',
      ownerId: req.user.id,
      uploadedBy: req.user.id
    });
    const avatarUrl = `/api/v1/dashboard/files/${attachment.id}`;
    const { rows } = await query(
      `UPDATE users SET avatar_url = $1, updated_at = now() WHERE id = $2
       RETURNING id, email, full_name AS "fullName", role, phone, is_active AS "isActive", avatar_url AS "avatarUrl"`,
      [avatarUrl, req.user.id]
    );
    await recordAudit({
      userId: req.user.id,
      action: 'USER_UPDATE_AVATAR',
      entity: 'users',
      entityId: req.user.id,
      summary: { fileId: attachment.id },
      ip: req.ip
    });
    return res.json({
      message: 'Foto profil berhasil diperbarui.',
      user: rows[0],
      avatarUrl
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/signature', authenticate, async (req, res, next) => {
  const isMultipart = req.is('multipart/form-data');
  if (isMultipart) {
    return imageUploadMiddleware.single('signature')(req, res, async (err) => {
      if (err) return next(err);
      try {
        if (!req.file) {
          throw new AppError(400, 'NO_FILE', 'Berkas gambar tanda tangan wajib diunggah.');
        }
        const attachment = await saveUploadedFile({
          buffer: req.file.buffer,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          ownerType: 'USER_SIGNATURE',
          ownerId: req.user.id,
          uploadedBy: req.user.id
        });
        const signatureUrl = `/api/v1/dashboard/files/${attachment.id}`;
        const signerTitle = req.body?.signerTitle ? String(req.body.signerTitle).trim() : null;
        const { rows } = await query(
          `UPDATE users
           SET signature_url = $1,
               signature_file_id = $2,
               signer_title = CASE WHEN $3::text IS NOT NULL THEN $3::text ELSE signer_title END,
               updated_at = now()
           WHERE id = $4
           RETURNING id, email, full_name AS "fullName", role, phone, is_active AS "isActive",
                     avatar_url AS "avatarUrl", signature_url AS "signatureUrl", signer_title AS "signerTitle"`,
          [signatureUrl, attachment.id, signerTitle, req.user.id]
        );
        await recordAudit({
          userId: req.user.id,
          action: 'USER_UPDATE_SIGNATURE',
          entity: 'users',
          entityId: req.user.id,
          summary: { fileId: attachment.id, signerTitle },
          ip: req.ip
        });
        return res.json({
          message: 'Tanda tangan digital tersimpan berhasil diperbarui.',
          user: rows[0],
          signatureUrl
        });
      } catch (uploadErr) {
        return next(uploadErr);
      }
    });
  }

  try {
    const { dataUrl, signerTitle } = req.body || {};
    if (!dataUrl) {
      throw new AppError(400, 'DATA_URL_REQUIRED', 'Data gambar tanda tangan (Base64) wajib disertakan.');
    }
    const attachment = await saveDataUrlPng({
      dataUrl,
      ownerType: 'USER_SIGNATURE',
      ownerId: req.user.id,
      originalName: `ttd-${req.user.id}.png`,
      uploadedBy: req.user.id
    });
    const signatureUrl = `/api/v1/dashboard/files/${attachment.id}`;
    const cleanTitle = signerTitle ? String(signerTitle).trim() : null;
    const { rows } = await query(
      `UPDATE users
       SET signature_url = $1,
           signature_file_id = $2,
           signer_title = CASE WHEN $3::text IS NOT NULL THEN $3::text ELSE signer_title END,
           updated_at = now()
       WHERE id = $4
       RETURNING id, email, full_name AS "fullName", role, phone, is_active AS "isActive",
                 avatar_url AS "avatarUrl", signature_url AS "signatureUrl", signer_title AS "signerTitle"`,
      [signatureUrl, attachment.id, cleanTitle, req.user.id]
    );
    await recordAudit({
      userId: req.user.id,
      action: 'USER_UPDATE_SIGNATURE',
      entity: 'users',
      entityId: req.user.id,
      summary: { fileId: attachment.id, signerTitle: cleanTitle },
      ip: req.ip
    });
    return res.json({
      message: 'Tanda tangan digital tersimpan berhasil diperbarui.',
      user: rows[0],
      signatureUrl
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/signature', authenticate, async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE users
       SET signature_url = NULL,
           signature_file_id = NULL,
           updated_at = now()
       WHERE id = $1
       RETURNING id, email, full_name AS "fullName", role, phone, is_active AS "isActive",
                 avatar_url AS "avatarUrl", signature_url AS "signatureUrl", signer_title AS "signerTitle"`,
      [req.user.id]
    );
    await recordAudit({
      userId: req.user.id,
      action: 'USER_DELETE_SIGNATURE',
      entity: 'users',
      entityId: req.user.id,
      summary: { message: 'Tanda tangan digital dihapus oleh pengguna' },
      ip: req.ip
    });
    return res.json({
      message: 'Tanda tangan digital tersimpan berhasil dihapus.',
      user: rows[0]
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/password', authenticate, validate(changePasswordSchema), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const { rows } = await query('SELECT id, password_hash FROM users WHERE id = $1', [req.user.id]);
    const user = rows[0];
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');
    }

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Kata sandi saat ini tidak sesuai.');
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await withTransaction(async (client) => {
      await client.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [newHash, req.user.id]);
      await client.query(
        'UPDATE refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [req.user.id]
      );
      await recordAudit(
        {
          userId: req.user.id,
          action: 'USER_CHANGE_PASSWORD',
          entity: 'users',
          entityId: req.user.id,
          summary: { message: 'Kata sandi akun diubah oleh pengguna dan seluruh sesi lama dicabut' },
          ip: req.ip
        },
        client
      );
    });

    return res.json({
      message: 'Kata sandi berhasil diperbarui.'
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
