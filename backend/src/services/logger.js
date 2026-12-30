import { env } from '../config/env.js';

const SENSITIVE_KEY_PATTERN = /(password|pass|token|secret|cookie|authorization|signature|encryptionkey|apikey)/i;
const ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const alertCooldowns = new Map();

// Search parameters and portal credentials must never leave the request context.
export function safeRequestPath(req) {
  return String(req?.originalUrl || req?.url || '').split(/[?#]/, 1)[0]
    .replace(/(\/api\/v1\/portal\/access\/)[^/]+/i, '$1:token');
}

export function maskEmail(email) {
  const raw = String(email || '').trim();
  const atIdx = raw.indexOf('@');
  if (atIdx <= 1) return raw ? '***' : '';
  return `${raw[0]}***${raw.slice(atIdx)}`;
}

export function maskPhone(phone) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length <= 4) return digits ? '***' : '';
  return `${digits.slice(0, 4)}***${digits.slice(-2)}`;
}

export function redactSensitive(value, depth = 0) {
  if (depth > 6) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: String(value.message || '').slice(0, 500),
      ...(value.code ? { code: value.code } : {})
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v, depth + 1);
      }
    }
    return out;
  }
  if (typeof value === 'string') {
    // Redact inline Bearer tokens or postgres credentials if accidentally included in strings
    return value
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
      .replace(/postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@/gi, 'postgres://[REDACTED]@');
  }
  return value;
}

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function shouldLog(level) {
  if (env.isTest && level !== 'error') return false;
  const configured = LEVELS[env.logLevel] ?? LEVELS.info;
  return (LEVELS[level] ?? LEVELS.info) >= configured;
}

function emit(level, event, meta = {}) {
  if (!shouldLog(level)) return;
  const safeMeta = redactSensitive(meta);
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'urd-api',
    env: env.nodeEnv,
    event,
    ...(safeMeta && typeof safeMeta === 'object' ? safeMeta : { detail: safeMeta })
  };
  const line = JSON.stringify(entry);
  if (level === 'error' || level === 'warn') {
    console.error(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (event, meta) => emit('debug', event, meta),
  info: (event, meta) => emit('info', event, meta),
  warn: (event, meta) => emit('warn', event, meta),
  error: (event, meta) => emit('error', event, meta)
};

export async function sendOperationalAlert({ severity = 'HIGH', key, title, details = {}, requestId = null }) {
  if (!env.alertWebhookUrl || env.isTest) {
    return { sent: false, reason: env.isTest ? 'TEST_ENV' : 'NO_WEBHOOK_CONFIGURED' };
  }

  const dedupeKey = key || `${severity}:${title}`;
  const now = Date.now();
  const prev = alertCooldowns.get(dedupeKey);
  if (prev && now - prev < ALERT_COOLDOWN_MS) {
    return { sent: false, reason: 'COOLDOWN' };
  }
  alertCooldowns.set(dedupeKey, now);
  if (alertCooldowns.size > 500) {
    const oldestKey = alertCooldowns.keys().next().value;
    if (oldestKey) alertCooldowns.delete(oldestKey);
  }

  try {
    const payload = {
      timestamp: new Date().toISOString(),
      service: 'urd-api',
      env: env.nodeEnv,
      severity,
      title,
      requestId,
      details: redactSensitive(details)
    };
    const res = await fetch(env.alertWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000)
    });
    return { sent: res.ok, status: res.status };
  } catch (err) {
    logger.warn('alert.dispatch_failed', {
      alertKey: dedupeKey,
      error: String(err?.message || err)
    });
    return { sent: false, reason: 'FETCH_ERROR' };
  }
}

export function clearAlertCooldowns() {
  alertCooldowns.clear();
}
