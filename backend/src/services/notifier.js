import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger, maskEmail, maskPhone, sendOperationalAlert } from './logger.js';
import { recordNotificationMetric } from './metrics.js';
import { getSmtpConfig, getWhatsAppConfig, resolveWhatsAppProvider } from './system-settings-service.js';
import { assertSafeExternalUrl, assertSafeSmtpHost } from '../utils/network-safety.js';

let cachedTransporterKey = null;
let cachedTransporter = null;

const DEDUPE_TTL_MS = 10 * 60 * 1000;
const DEDUPE_MAX_ENTRIES = 2000;
const notificationDedupe = new Map();

export function clearNotificationDedupeCache() {
  notificationDedupe.clear();
}

function getDedupeHit(key) {
  if (!key) return null;
  const entry = notificationDedupe.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > DEDUPE_TTL_MS) {
    notificationDedupe.delete(key);
    return null;
  }
  return entry;
}

function setDedupeHit(key, mode) {
  if (!key) return;
  if (notificationDedupe.size >= DEDUPE_MAX_ENTRIES) {
    const oldest = notificationDedupe.keys().next().value;
    if (oldest) notificationDedupe.delete(oldest);
  }
  notificationDedupe.set(key, { at: Date.now(), mode });
}

function smtpConfigHash(conf) {
  return crypto
    .createHash('sha256')
    .update(`${conf.host}|${conf.port}|${Boolean(conf.secure)}|${conf.user}|${conf.pass}`)
    .digest('hex');
}

function getOrCreateTransporter(conf, transportFactory = nodemailer.createTransport) {
  const hash = smtpConfigHash(conf);
  if (cachedTransporter && cachedTransporterKey === hash) {
    return cachedTransporter;
  }
  cachedTransporter = transportFactory({
    host: conf.host,
    port: Number(conf.port || 587),
    secure: Boolean(conf.secure),
    auth: { user: conf.user, pass: conf.pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000
  });
  cachedTransporterKey = hash;
  return cachedTransporter;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err) {
  if (!err) return false;
  if (err.retryable === false) return false;
  if (err.status && err.status >= 400 && err.status < 500 && err.status !== 429) return false;
  return true;
}

async function withRetry(fn, { maxRetries = 2, baseDelayMs = 250 } = {}) {
  let attempt = 0;
  let lastErr;
  while (attempt <= maxRetries) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (attempt >= maxRetries || !isRetryableError(err)) {
        throw err;
      }
      const delay = baseDelayMs * Math.pow(3, attempt);
      if (delay > 0) await sleep(delay);
      attempt += 1;
    }
  }
  throw lastErr;
}

export function isEmailConfigured(smtpConfig = null, { allowInTest = false } = {}) {
  const conf = smtpConfig || env.smtp;
  return Boolean(conf.host && conf.user && conf.pass) && (allowInTest || !env.isTest);
}

export function isWhatsAppConfigured(waConfig = null, { allowInTest = false } = {}) {
  const conf = waConfig || env.whatsapp;
  return Boolean(conf.token || conf.apiKey) && (allowInTest || !env.isTest);
}

export async function channelStatus() {
  const [smtp, rawWa] = await Promise.all([getSmtpConfig(), getWhatsAppConfig()]);
  let resolvedWa = rawWa;
  try {
    resolvedWa = resolveWhatsAppProvider(rawWa);
  } catch {
    // Gunakan konfigurasi mentah bila parameter provider belum lengkap
  }
  const fallbackLabel = env.isProd && !env.allowSimulationInProd ? 'TIDAK_TERKONFIGURASI' : 'SIMULASI';
  return {
    enabled: env.clientRemindersEnabled,
    email: isEmailConfigured(smtp) ? 'AKTIF' : fallbackLabel,
    whatsapp: isWhatsAppConfigured(resolvedWa) ? 'AKTIF' : fallbackLabel
  };
}

// Nomor Indonesia: 08xx menjadi 628xx, hanya digit.
export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
}

export function verifyWebhookSignature({ payload, signature, secret }) {
  if (!secret || !signature) return false;
  const rawBody = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(String(signature).replace(/^sha256=/i, '').trim(), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

// Mengembalikan { sent: true, mode: 'TERKIRIM' | 'SIMULASI', deduplicated?: boolean }.
// Melempar error bila pengiriman gagal atau konfigurasi produksi tidak tersedia.
export async function sendEmail({ to, subject, text, idempotencyKey }, options = {}) {
  const dedupeHit = getDedupeHit(idempotencyKey ? `EMAIL:${idempotencyKey}` : null);
  if (dedupeHit) {
    recordNotificationMetric('EMAIL', 'Deduplicated');
    return { sent: true, deduplicated: true, mode: dedupeHit.mode };
  }

  const dynamicSmtp = options.smtpConfig || (await getSmtpConfig().catch(() => env.smtp));
  const isProdMode = options.isProd ?? env.isProd;
  const allowSim = options.allowSimulationInProd ?? env.allowSimulationInProd;

  if (!isEmailConfigured(dynamicSmtp, { allowInTest: Boolean(options.smtpConfig) })) {
    if (isProdMode && !allowSim) {
      recordNotificationMetric('EMAIL', 'Failed');
      logger.error('notification.email_unconfigured_prod', { recipient: maskEmail(to) });
      void sendOperationalAlert({
        severity: 'HIGH',
        key: 'notification:smtp_unconfigured',
        title: 'SMTP gateway belum terkonfigurasi pada environment production'
      });
      throw new Error('Konfigurasi gateway SMTP produksi belum tersedia (simulasi dinonaktifkan di production).');
    }
    recordNotificationMetric('EMAIL', 'Simulated');
    logger.info('notification.email_simulated', { recipient: maskEmail(to) });
    setDedupeHit(idempotencyKey ? `EMAIL:${idempotencyKey}` : null, 'SIMULASI');
    return { sent: true, mode: 'SIMULASI' };
  }

  const transport = options.transport || getOrCreateTransporter(dynamicSmtp);
  try {
    await withRetry(
      () => transport.sendMail({ from: dynamicSmtp.from, to, subject, text }),
      { maxRetries: options.maxRetries ?? 2, baseDelayMs: options.baseDelayMs ?? 250 }
    );
    recordNotificationMetric('EMAIL', 'Sent');
    logger.info('notification.email_sent', { recipient: maskEmail(to), host: dynamicSmtp.host });
    setDedupeHit(idempotencyKey ? `EMAIL:${idempotencyKey}` : null, 'TERKIRIM');
    return { sent: true, mode: 'TERKIRIM' };
  } catch (err) {
    recordNotificationMetric('EMAIL', 'Failed');
    logger.error('notification.email_failed', {
      recipient: maskEmail(to),
      host: dynamicSmtp.host,
      error: err?.message
    });
    void sendOperationalAlert({
      severity: 'MEDIUM',
      key: 'notification:smtp_delivery_failed',
      title: 'Pengiriman email notifikasi URD gagal setelah retry',
      details: { host: dynamicSmtp.host, error: err?.message }
    });
    throw err;
  }
}

export async function sendWhatsApp({ to, message, idempotencyKey }, options = {}) {
  const dedupeHit = getDedupeHit(idempotencyKey ? `WA:${idempotencyKey}` : null);
  if (dedupeHit) {
    recordNotificationMetric('WA', 'Deduplicated');
    return { sent: true, deduplicated: true, mode: dedupeHit.mode };
  }

  const dynamicWa = resolveWhatsAppProvider(options.waConfig || (await getWhatsAppConfig().catch(() => env.whatsapp)));
  const isProdMode = options.isProd ?? env.isProd;
  const allowSim = options.allowSimulationInProd ?? env.allowSimulationInProd;

  if (!isWhatsAppConfigured(dynamicWa, { allowInTest: Boolean(options.waConfig) })) {
    if (isProdMode && !allowSim) {
      recordNotificationMetric('WA', 'Failed');
      logger.error('notification.wa_unconfigured_prod', { recipient: maskPhone(to) });
      void sendOperationalAlert({
        severity: 'HIGH',
        key: 'notification:wa_unconfigured',
        title: 'WhatsApp gateway belum terkonfigurasi pada environment production'
      });
      throw new Error('Konfigurasi gateway WhatsApp produksi belum tersedia (simulasi dinonaktifkan di production).');
    }
    recordNotificationMetric('WA', 'Simulated');
    logger.info('notification.wa_simulated', { recipient: maskPhone(to) });
    setDedupeHit(idempotencyKey ? `WA:${idempotencyKey}` : null, 'SIMULASI');
    return { sent: true, mode: 'SIMULASI' };
  }

  const fetchImpl = options.fetchImpl || fetch;
  const waba = dynamicWa.provider === 'WABA';

  try {
    await withRetry(
      async () => {
        const res = await postWhatsApp(dynamicWa, to, message, { fetchImpl, timeout: options.timeoutMs });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || (waba ? !payload?.messages?.[0]?.id : payload?.status !== true)) {
          const err = new Error(payload?.reason || payload?.detail || `Gateway WhatsApp menolak permintaan (${res.status})`);
          err.status = res.status;
          err.retryable = res.status >= 500 || res.status === 429;
          throw err;
        }
        return payload;
      },
      { maxRetries: ['OPENWA', 'WABA'].includes(dynamicWa.provider) ? 0 : options.maxRetries ?? 2, baseDelayMs: options.baseDelayMs ?? 250 }
    );
    recordNotificationMetric('WA', 'Sent');
    logger.info('notification.wa_sent', { recipient: maskPhone(to) });
    setDedupeHit(idempotencyKey ? `WA:${idempotencyKey}` : null, 'TERKIRIM');
    return { sent: true, mode: 'TERKIRIM' };
  } catch (err) {
    recordNotificationMetric('WA', 'Failed');
    logger.error('notification.wa_failed', {
      recipient: maskPhone(to),
      error: err?.message
    });
    void sendOperationalAlert({
      severity: 'MEDIUM',
      key: 'notification:wa_delivery_failed',
      title: 'Pengiriman WhatsApp notifikasi URD gagal setelah retry',
      details: { error: err?.message }
    });
    throw err;
  }
}

const MASKED_SECRET = '••••••••';

export function isMaskedSecret(val) {
  return !val || val === MASKED_SECRET || /^•+$/.test(String(val).trim());
}

export async function testSmtpConnection(customConfig = null, recipient = null) {
  const stored = await getSmtpConfig();
  const conf = {
    host: customConfig?.host ?? stored.host,
    port: Number(customConfig?.port || stored.port || 587),
    secure: customConfig?.secure !== undefined ? Boolean(customConfig.secure) : Boolean(stored.secure),
    user: customConfig?.user ?? stored.user,
    pass: !isMaskedSecret(customConfig?.pass) ? customConfig.pass : stored.pass,
    from: customConfig?.from ?? stored.from
  };

  if (recipient && !conf.from) {
    throw new Error('Isi nama dan alamat email pengirim sebelum mengirim email uji.');
  }

  if (!conf.host || !conf.user) {
    throw new Error('Konfigurasi SMTP belum lengkap: Host dan Username autentikasi wajib diisi.');
  }
  assertSafeSmtpHost(conf.host);
  if (isMaskedSecret(conf.pass)) {
    throw new Error('Password / App Password SMTP belum dikonfigurasi. Silakan isi password SMTP terlebih dahulu sebelum menguji koneksi.');
  }

  if (env.isTest) {
    return {
      success: true,
      mode: 'TEST_ENV',
      message: `Konfigurasi SMTP ${conf.host}:${conf.port} tervalidasi (mode pengujian).`
    };
  }

  const testTransporter = nodemailer.createTransport({
    host: conf.host,
    port: conf.port,
    secure: conf.secure,
    auth: { user: conf.user, pass: conf.pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000
  });

  if (recipient) {
    const result = await testTransporter.sendMail({
      from: conf.from,
      to: recipient,
      subject: 'Email Uji SMTP URD',
      text: 'Email ini dikirim untuk menguji pengaturan SMTP PT Upaya Riksa Daya.'
    });
    if (!result.accepted?.length) throw new Error('Server SMTP tidak menerima email uji.');
    return {
      success: true,
      mode: 'LIVE',
      message: 'Email uji diterima oleh server SMTP. Periksa kotak masuk dan folder spam penerima.'
    };
  }

  await testTransporter.verify();
  return {
    success: true,
    mode: 'LIVE',
    message: `Koneksi SMTP ke ${conf.host}:${conf.port} berhasil diverifikasi.`
  };
}

function postWhatsApp(conf, target, message, { fetchImpl = fetch, timeout = 8000, test = false } = {}) {
  if (conf.provider !== 'OPENWA') {
    assertSafeExternalUrl(conf.apiUrl, 'Endpoint URL API WhatsApp Gateway');
  }
  const token = conf.token || conf.apiKey;
  const waba = conf.provider === 'WABA';
  const payload = test
    ? { type: 'template', template: { name: 'hello_world', language: { code: 'en_US' } } }
    : { type: 'text', text: { body: message } };
  return fetchImpl(conf.apiUrl, {
    method: 'POST',
    headers: waba ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : { Authorization: token },
    body: waba
      ? JSON.stringify({ messaging_product: 'whatsapp', to: normalizePhone(target), ...payload })
      : new URLSearchParams({ target, message, countryCode: '62' }),
    signal: AbortSignal.timeout(timeout),
    redirect: 'error'
  });
}

export async function testWhatsAppConnection(customConfig = null) {
  const stored = await getWhatsAppConfig();
  const rawToken = customConfig?.token ?? customConfig?.api_key;
  const provider = (customConfig?.provider || stored.provider || 'FONNTE').trim().toUpperCase();
  const conf = resolveWhatsAppProvider({
    provider: customConfig?.provider || stored.provider || 'FONNTE',
    apiUrl: customConfig?.apiUrl || customConfig?.api_url || stored.apiUrl,
    token: !isMaskedSecret(rawToken) ? rawToken : provider === stored.provider.trim().toUpperCase() ? stored.token : '',
    senderNumber: customConfig?.senderNumber ?? customConfig?.sender_number ?? stored.senderNumber,
    phoneNumberId: customConfig?.phone_number_id ?? stored.phoneNumberId,
    graphVersion: customConfig?.graph_version ?? stored.graphVersion
  });

  if (!conf.apiUrl) {
    throw new Error('Endpoint URL API WhatsApp Gateway wajib diisi.');
  }
  if (conf.provider !== 'OPENWA') {
    assertSafeExternalUrl(conf.apiUrl, 'Endpoint URL API WhatsApp Gateway');
  }
  if (isMaskedSecret(conf.token)) {
    throw new Error('Token / API Key WhatsApp Gateway belum dikonfigurasi. Silakan isi API Key yang valid sebelum menguji koneksi.');
  }

  const target = normalizePhone(conf.senderNumber);
  if (!/^\d{8,15}$/.test(target)) {
    throw new Error('Isi nomor pengirim terdaftar untuk menerima pesan uji.');
  }

  if (env.isTest) {
    return {
      success: true,
      mode: 'TEST_ENV',
      message: `Konfigurasi WhatsApp Gateway (${conf.provider}) tervalidasi (mode pengujian).`
    };
  }

  const res = await postWhatsApp(conf, target, 'URD Gateway Connectivity Check', { test: true });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.reason || data.message || data.error?.message || `Server WhatsApp Gateway menolak koneksi (HTTP ${res.status}).`);
  }
  if (conf.provider === 'WABA' ? !data.messages?.[0]?.id : data?.status !== true) {
    throw new Error(`Gateway WhatsApp (${conf.provider}) menolak otorisasi: ${data?.reason || data?.detail || 'Token API Key tidak valid atau perangkat belum terhubung.'}`);
  }

  return {
    success: true,
    mode: 'LIVE',
    message: `Koneksi Gateway WhatsApp (${conf.provider}) berhasil diverifikasi (HTTP ${res.status}).`
  };
}
