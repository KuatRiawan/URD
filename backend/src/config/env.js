import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');

if (fs.existsSync(rootEnvPath)) {
  const lines = fs.readFileSync(rootEnvPath, 'utf8').split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);

function parseTrustProxy(raw, isProd) {
  if (raw === undefined || raw === null || raw === '') {
    return isProd ? 1 : false;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  const asNum = Number(normalized);
  if (Number.isInteger(asNum) && asNum >= 0) return asNum;
  return raw;
}

const isProd = process.env.NODE_ENV === 'production';

const localOpenWaKey = path.resolve(__dirname, '../../../.local/openwa/key');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  isTest,
  port: Number(process.env.PORT || 4000),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY, isProd),
  enableHsts: process.env.ENABLE_HSTS === 'true',
  allowInsecureOriginInProd: process.env.ALLOW_INSECURE_ORIGIN_IN_PROD === 'true',
  allowSimulationInProd: process.env.ALLOW_SIMULATION_IN_PROD === 'true',
  appBaseUrl: String(process.env.APP_BASE_URL || (isProd ? '' : 'http://localhost:5173'))
    .trim()
    .replace(/\/+$/, ''),
  corsOrigin: process.env.CORS_ORIGIN || (isProd ? '' : 'http://localhost:5173'),
  rawDatabaseUrl: process.env.DATABASE_URL || '',
  databaseUrl: isTest
    ? process.env.TEST_DATABASE_URL || 'postgres://urd:urd_local_dev_pw@localhost:5433/urd_test'
    : process.env.DATABASE_URL || 'postgres://urd:urd_local_dev_pw@localhost:5433/urd_dev',
  dbPoolMax: Math.min(100, Math.max(2, Number(process.env.DB_POOL_MAX || 20))),
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-only-jwt-secret-minimum-32-chars-long' : ''),
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshSessionDays: Number(process.env.REFRESH_SESSION_DAYS || 7),
  storageDir: path.resolve(
    __dirname,
    '../..',
    process.env.STORAGE_DIR || './storage/uploads'
  ),
  maxUploadBytes: Number(
    process.env.MAX_UPLOAD_BYTES ||
      (process.env.MAX_UPLOAD_SIZE_MB
        ? Number(process.env.MAX_UPLOAD_SIZE_MB) * 1024 * 1024
        : 25 * 1024 * 1024)
  ),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'PT Upaya Riksa Daya <urd@upayariksadaya.com>'
  },
  whatsapp: {
    openWaToken: process.env.WA_OPENWA_TOKEN ||
      (!isProd && !isTest && fs.existsSync(localOpenWaKey) ? fs.readFileSync(localOpenWaKey, 'utf8').trim() : ''),
    openWaBridge: isProd ? 'http://urd-openwa-bridge:8080' : 'http://127.0.0.1:18081',
    apiUrl: process.env.WA_API_URL || 'https://api.fonnte.com/send',
    token: process.env.WA_API_TOKEN || ''
  },
  sentryDsn: process.env.SENTRY_DSN || '',
  alertWebhookUrl: process.env.ALERT_WEBHOOK_URL || '',
  logLevel: process.env.LOG_LEVEL || (isTest ? 'error' : 'info'),
  clientRemindersEnabled: process.env.CLIENT_REMINDER_ENABLED !== 'false',
  seedDefaultPassword: process.env.SEED_DEFAULT_PASSWORD || null
};

if (!env.jwtSecret || env.jwtSecret.length < 24) {
  if (env.isTest) {
    env.jwtSecret = 'test-only-jwt-secret-minimum-32-chars-long';
  } else if (env.nodeEnv === 'development') {
    env.jwtSecret = crypto.randomBytes(32).toString('hex');
  } else {
    throw new Error('JWT_SECRET wajib disetel minimal 24 karakter pada environment non-development');
  }
}

const WEAK_PLACEHOLDERS = ['ganti-', 'change-me', 'replace_with', 'test-only', 'urd_local_dev'];

export function validateProductionEnv(cfg = env, { strict = false } = {}) {
  const errors = [];
  if (!cfg.isProd) {
    return { ok: true, errors };
  }

  const secret = String(cfg.jwtSecret || '');
  if (secret.length < 32) {
    errors.push('JWT_SECRET pada production wajib minimal 32 karakter.');
  }
  if (WEAK_PLACEHOLDERS.some((p) => secret.toLowerCase().includes(p))) {
    errors.push('JWT_SECRET masih menggunakan placeholder development/test.');
  }

  const dbUrl = String(cfg.rawDatabaseUrl || cfg.databaseUrl || '').trim();
  if (!cfg.rawDatabaseUrl) {
    errors.push('DATABASE_URL wajib disetel secara eksplisit pada production.');
  } else if (dbUrl.includes('urd_local_dev_pw') || dbUrl.includes('replace_with')) {
    errors.push('DATABASE_URL masih menggunakan kredensial placeholder development.');
  }

  const origins = String(cfg.corsOrigin || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!origins.length) {
    errors.push('CORS_ORIGIN wajib disetel pada production.');
  } else {
    if (origins.includes('*')) {
      errors.push('CORS_ORIGIN tidak boleh menggunakan wildcard (*) pada production.');
    }
    if (!cfg.allowInsecureOriginInProd && origins.some((o) => !o.startsWith('https://'))) {
      errors.push('Semua CORS_ORIGIN pada production wajib menggunakan HTTPS (kecuali ALLOW_INSECURE_ORIGIN_IN_PROD=true untuk staging internal).');
    }
  }

  if (cfg.seedDefaultPassword) {
    errors.push('SEED_DEFAULT_PASSWORD tidak boleh disetel pada production.');
  }

  const appBaseUrl = String(cfg.appBaseUrl || '').trim();
  let parsedAppBaseUrl;
  try {
    parsedAppBaseUrl = new URL(appBaseUrl);
  } catch {
    errors.push('APP_BASE_URL wajib berupa URL aplikasi yang valid pada production.');
  }
  if (parsedAppBaseUrl) {
    if (!['https:', 'http:'].includes(parsedAppBaseUrl.protocol) || parsedAppBaseUrl.username || parsedAppBaseUrl.password) {
      errors.push('APP_BASE_URL harus menggunakan URL HTTP(S) tanpa kredensial.');
    }
    if (!cfg.allowInsecureOriginInProd && parsedAppBaseUrl.protocol !== 'https:') {
      errors.push('APP_BASE_URL pada production wajib menggunakan HTTPS.');
    }
  }

  if (strict && errors.length > 0) {
    throw new Error(`Konfigurasi production tidak valid:\n- ${errors.join('\n- ')}`);
  }

  return { ok: errors.length === 0, errors };
}
