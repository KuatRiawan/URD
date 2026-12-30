import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { query } from '../database/pool.js';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { validateProductionEnv } from '../config/env.js';
import { startReminderJob } from '../jobs/reminder-scheduler.js';
import { clearAlertCooldowns, redactSensitive } from '../services/logger.js';
import {
  clearNotificationDedupeCache,
  sendEmail,
  sendWhatsApp,
  verifyWebhookSignature
} from '../services/notifier.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

describe('Production Hardening Controls', () => {
  beforeEach(() => {
    clearNotificationDedupeCache();
    clearAlertCooldowns();
  });

  it('validateProductionEnv menolak konfigurasi production yang lemah atau tidak lengkap', () => {
    const res = validateProductionEnv({
      isProd: true,
      jwtSecret: 'test-only-short',
      rawDatabaseUrl: '',
      databaseUrl: 'postgres://urd:urd_local_dev_pw@localhost:5433/urd_dev',
      corsOrigin: 'http://app.example.com,*',
      appBaseUrl: 'http://app.example.com',
      allowInsecureOriginInProd: false,
      seedDefaultPassword: 'SecretDevPassword'
    });

    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(5);
    expect(res.errors.join(' ')).toContain('JWT_SECRET');
    expect(res.errors.join(' ')).toContain('DATABASE_URL');
    expect(res.errors.join(' ')).toContain('wildcard');
    expect(res.errors.join(' ')).toContain('HTTPS');
    expect(res.errors.join(' ')).toContain('SEED_DEFAULT_PASSWORD');
    expect(res.errors.join(' ')).toContain('APP_BASE_URL');

    expect(() =>
      validateProductionEnv(
        {
          isProd: true,
          jwtSecret: 'super_strong_random_production_secret_over_32_chars_long_123',
          rawDatabaseUrl: 'postgres://urd:prod_secret@db.internal:5432/urd_prod',
          corsOrigin: 'https://app.upayariksadaya.id',
          appBaseUrl: 'https://app.upayariksadaya.id',
          allowInsecureOriginInProd: false,
          seedDefaultPassword: null
        },
        { strict: true }
      )
    ).not.toThrow();
  });

  it('menolak APP_BASE_URL HTTP publik pada production dan menerima HTTP untuk staging internal', () => {
    const base = {
      isProd: true,
      jwtSecret: 'super_strong_random_production_secret_over_32_chars_long_123',
      rawDatabaseUrl: 'postgres://urd:prod_secret@db.internal:5432/urd_prod',
      corsOrigin: 'https://app.upayariksadaya.id',
      appBaseUrl: 'http://app.upayariksadaya.id',
      allowInsecureOriginInProd: false,
      seedDefaultPassword: null
    };

    expect(validateProductionEnv(base).errors.join(' ')).toContain('APP_BASE_URL');
    expect(validateProductionEnv({ ...base, allowInsecureOriginInProd: true }).errors).toHaveLength(0);
  });

  it('redactSensitive menyembunyikan secret, token, password, dan URL kredensial DB', () => {
    const clean = redactSensitive({
      password: 'plain-password',
      apiToken: 'tok-abc',
      signatureDataUrl: 'data:image/png;base64,AAA',
      note: 'Authorization Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig on postgres://user:topsecret@host:5432/db'
    });

    expect(clean.password).toBe('[REDACTED]');
    expect(clean.apiToken).toBe('[REDACTED]');
    expect(clean.signatureDataUrl).toBe('[REDACTED]');
    expect(clean.note).not.toContain('eyJhbGci');
    expect(clean.note).not.toContain('topsecret');
    expect(clean.note).toContain('Bearer [REDACTED]');
    expect(clean.note).toContain('postgres://[REDACTED]@');
  });

  it('notifier memblokir mode SIMULASI secara diam-diam di production dan mendukung retry + idempotency', async () => {
    await expect(
      sendEmail(
        { to: 'pic@klien.co.id', subject: 'Tes', text: 'Isi' },
        { isProd: true, allowSimulationInProd: false, smtpConfig: { host: '', user: '', pass: '' } }
      )
    ).rejects.toThrow(/simulasi dinonaktifkan di production/i);

    await expect(
      sendWhatsApp(
        { to: '628123456789', message: 'Tes' },
        { isProd: true, allowSimulationInProd: false, waConfig: { apiUrl: 'https://api.fonnte.com/send', token: '' } }
      )
    ).rejects.toThrow(/simulasi dinonaktifkan di production/i);

    const sendMailMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('ETIMEDOUT'))
      .mockResolvedValueOnce({ messageId: 'ok-1' });

    const first = await sendEmail(
      { to: 'pic@klien.co.id', subject: 'Jadwal', text: 'Detail', idempotencyKey: 'unit-retry-1' },
      {
        smtpConfig: { host: 'smtp.example.com', port: 587, secure: false, user: 'u', pass: 'p', from: 'urd@example.com' },
        transport: { sendMail: sendMailMock },
        maxRetries: 2,
        baseDelayMs: 0
      }
    );
    expect(first).toEqual({ sent: true, mode: 'TERKIRIM' });
    expect(sendMailMock).toHaveBeenCalledTimes(2);

    const second = await sendEmail(
      { to: 'pic@klien.co.id', subject: 'Jadwal', text: 'Detail', idempotencyKey: 'unit-retry-1' },
      {
        smtpConfig: { host: 'smtp.example.com', port: 587, secure: false, user: 'u', pass: 'p', from: 'urd@example.com' },
        transport: { sendMail: sendMailMock },
        maxRetries: 2,
        baseDelayMs: 0
      }
    );
    expect(second).toEqual({ sent: true, deduplicated: true, mode: 'TERKIRIM' });
    expect(sendMailMock).toHaveBeenCalledTimes(2);

    const waFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: true })
    });
    const waRes = await sendWhatsApp(
      { to: '628123456789', message: 'Halo', idempotencyKey: 'wa-retry-1' },
      {
        waConfig: { apiUrl: 'https://wa.example.com/send', token: 'secret-token' },
        fetchImpl: waFetch,
        maxRetries: 1,
        baseDelayMs: 0
      }
    );
    await expect(sendWhatsApp({to:'080000000000', message:'Simulasi'}, {
      waConfig:{apiUrl:'https://example.invalid',token:'test'},
      fetchImpl: async () => ({ok:true,status:200,json:async () => ({})}), maxRetries:0
    })).rejects.toThrow(/Gateway WhatsApp/);
    expect(waRes).toEqual({ sent: true, mode: 'TERKIRIM' });
  });

  it('verifyWebhookSignature memvalidasi HMAC SHA-256 dengan aman', () => {
    const payload = '{"ok":true}';
    const secret = 'my-secret';
    const validSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    expect(verifyWebhookSignature({ payload, signature: validSig, secret })).toBe(true);
    expect(verifyWebhookSignature({ payload, signature: `sha256=${validSig}`, secret })).toBe(true);
    expect(verifyWebhookSignature({ payload, signature: 'bad', secret })).toBe(false);
    expect(verifyWebhookSignature({ payload, signature: '', secret })).toBe(false);
  });

  it('node-cron v4 reminder scheduler start & stop berjalan tanpa error', () => {
    const task = startReminderJob();
    expect(typeof task?.stop).toBe('function');
    task.stop();
  });

  it('endpoint /health, /ready, dan proteksi RBAC /metrics berfungsi dengan benar', async ({ onTestFinished }) => {
    const password = crypto.randomBytes(20).toString('hex');
    const hash = await bcrypt.hash(password, 4);
    const login = async (role) => {
      const email = `metrics-${crypto.randomUUID()}@example.test`;
      const { rows: [user] } = await query(
        'INSERT INTO users (email, full_name, role, password_hash) VALUES ($1,$2,$3,$4) RETURNING id',
        [email, 'Metrics QA', role, hash]
      );
      onTestFinished(async () => {
        // Preserve append-only login history and its user reference.
        await query('UPDATE users SET is_active=false, archived_at=now() WHERE id=$1', [user.id]);
        await query('UPDATE refresh_sessions SET revoked_at=now() WHERE user_id=$1', [user.id]);
      });
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email, password });
      expect(res.status).toBe(200);
      return res.body.accessToken;
    };

    const marketingToken = await login('MARKETING');
    const adminSistemToken = await login('ADMIN_SISTEM');

    const healthRes = await request(app).get('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.headers['x-request-id']).toBeTruthy();

    const readyRes = await request(app).get('/api/v1/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe('ready');
    expect(readyRes.body.checks.database.status).toBe('ok');
    expect(readyRes.body.checks.storage.status).toBe('ok');

    const metricsAnon = await request(app).get('/api/v1/metrics');
    expect(metricsAnon.status).toBe(401);

    const metricsMarketing = await request(app)
      .get('/api/v1/metrics')
      .set('Authorization', `Bearer ${marketingToken}`);
    expect(metricsMarketing.status).toBe(403);

    const metricsAdmin = await request(app)
      .get('/api/v1/metrics')
      .set('Authorization', `Bearer ${adminSistemToken}`);
    expect(metricsAdmin.status).toBe(200);
    expect(metricsAdmin.body).toHaveProperty('http.total');
    expect(metricsAdmin.body).toHaveProperty('databasePool.max');
    expect(metricsAdmin.body).toHaveProperty('memoryMb.rss');
    expect(JSON.stringify(metricsAdmin.body)).not.toContain('jwtSecret');
  });

  it('deploy/Dockerfile.backend menyalin migrations dan tidak mereferensikan folder templates yang tidak ada', () => {
    const dockerfile = fs.readFileSync(path.join(repoRoot, 'deploy/Dockerfile.backend'), 'utf8');
    expect(dockerfile).toContain('COPY backend/migrations ./migrations');
    expect(dockerfile).not.toContain('COPY backend/templates');
  });

  it('migrate.js memblokir opsi --reset (DROP SCHEMA CASCADE) pada NODE_ENV=production', () => {
    const migratePath = new URL('../database/migrate.js', import.meta.url).href;
    const res = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', `import { runMigrations } from '${migratePath}'; await runMigrations({ reset: true });`],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'production',
          VITEST: '',
          JWT_SECRET: crypto.randomBytes(32).toString('hex')
        }
      }
    );
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('DILARANG pada environment production');
  });
});
