import { toJakartaDateKey } from './duration-sla.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const DEFAULT_COMPANY_PROFILE = {
  company_name: 'PT UPAYA RIKSA DAYA',
  legal_name: 'PT Upaya Riksa Daya',
  brand_name: 'URD',
  tagline: 'Perusahaan Jasa Keselamatan dan Kesehatan Kerja (PJK3)',
  address: 'Jl. Pondasi No. 50B RT. 003 RW. 002, Kel. Kayu Putih, Kec. Pulo Gadung, Jakarta Timur 13210',
  phone: '(021) 489 1409',
  email: 'urd@upayariksadaya.com',
  website: 'https://upayariksadaya.com',
  pjk3_license_no: 'KEP.5/123/AS.01.03/I/2024',
  director_name: 'Direktur PT Upaya Riksa Daya'
};

export const DEFAULT_AUTO_NUMBERING = {
  order_prefix: 'PO-URD/{YEAR}/{MONTH}/{COUNTER}',
  assignment_prefix: 'ST-URD/{YEAR}/{ROMAN_MONTH}/{COUNTER}',
  bap_prefix: 'BAP/URD/{ROMAN_MONTH}/{YEAR}/{COUNTER}',
  lhpp_prefix: '{COUNTER}/INSP-{BIDANG_CODE}/PJK3-URD/{ROMAN_MONTH}/{YEAR}',
  suket_prefix: '566/{COUNTER}/DTKT/{YEAR}',
  bast_prefix: 'BAST-URD/{YEAR}/{MONTH}/{COUNTER}'
};

const LEGACY_PATTERN_KEY_MAP = {
  order_prefix: 'po_pattern',
  assignment_prefix: 'assignment_pattern',
  bap_prefix: 'bap_pattern',
  lhpp_prefix: 'lhpp_pattern',
  suket_prefix: 'suket_pattern',
  bast_prefix: 'bast_pattern'
};

const LEGACY_PREFIX_KEY_MAP = {
  order_prefix: 'po_prefix'
};

function convertLegacyTokens(rawPattern) {
  return String(rawPattern || '')
    .trim()
    .replace(/\{YYYY\}/g, '{YEAR}')
    .replace(/\{MM\}/g, '{MONTH}')
    .replace(/\{CAT\}/g, '{BIDANG_CODE}')
    .replace(/\{SEQ(?::\d+)?\}/g, '{COUNTER}');
}

function hasCounterToken(pattern) {
  const s = String(pattern || '').trim();
  return s.length >= 5 && (s.includes('{COUNTER}') || s.includes('{SEQ}'));
}

export function normalizeAutoNumbering(stored) {
  const src = stored && typeof stored === 'object' ? stored : {};
  const result = { ...DEFAULT_AUTO_NUMBERING };

  for (const field of Object.keys(DEFAULT_AUTO_NUMBERING)) {
    const rawCanonical = typeof src[field] === 'string' ? src[field].trim() : '';
    const convertedCanonical = convertLegacyTokens(rawCanonical);
    if (hasCounterToken(convertedCanonical)) {
      result[field] = convertedCanonical;
      continue;
    }

    const legacyPatternKey = LEGACY_PATTERN_KEY_MAP[field];
    const rawLegacyPattern = legacyPatternKey && typeof src[legacyPatternKey] === 'string'
      ? src[legacyPatternKey].trim()
      : '';
    const convertedLegacyPattern = convertLegacyTokens(rawLegacyPattern);
    if (hasCounterToken(convertedLegacyPattern)) {
      result[field] = convertedLegacyPattern;
      continue;
    }

    const legacyPrefixKey = LEGACY_PREFIX_KEY_MAP[field];
    const barePrefix = rawCanonical || (legacyPrefixKey && typeof src[legacyPrefixKey] === 'string' ? src[legacyPrefixKey].trim() : '');
    if (barePrefix) {
      const cleaned = barePrefix.replace(/\/+$/, '');
      result[field] = `${cleaned}/{YEAR}/{ROMAN_MONTH}/{COUNTER}`;
    } else {
      result[field] = DEFAULT_AUTO_NUMBERING[field];
    }
  }

  return result;
}

let cachedSettings = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 15000; // 15 detik

export function invalidateSettingsCache() {
  cachedSettings = null;
  lastCacheTime = 0;
}

export async function getAllSystemSettings() {
  const now = Date.now();
  if (cachedSettings && now - lastCacheTime < CACHE_TTL_MS) {
    return cachedSettings;
  }

  try {
    const { rows } = await query('SELECT key, value FROM system_settings');
    const map = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }
    cachedSettings = map;
    lastCacheTime = now;
    return map;
  } catch {
    return cachedSettings || {};
  }
}

export async function getCompanyProfile() {
  const settings = await getAllSystemSettings();
  const stored = settings.company_profile;
  if (!stored || typeof stored !== 'object') {
    return { ...DEFAULT_COMPANY_PROFILE };
  }
  return {
    ...DEFAULT_COMPANY_PROFILE,
    ...stored
  };
}

export async function getAutoNumbering() {
  const settings = await getAllSystemSettings();
  return normalizeAutoNumbering(settings.auto_numbering);
}

// Approval reads the same pattern as the settings screen on the transaction connection.
// A failed lookup must abort issuance, never silently switch to the default format.
export async function formatDocumentNumber(docType, { counter, categoryCode = 'K3', date = new Date() }, db = { query }) {
  let numbering;
  if (docType === 'lhpp') {
    const { rows } = await db.query("SELECT value FROM system_settings WHERE key = 'auto_numbering'");
    numbering = normalizeAutoNumbering(rows[0]?.value);
  } else {
    numbering = await getAutoNumbering();
  }
  const d = date instanceof Date ? date : new Date(date);
  const jakartaDate = toJakartaDateKey(d);
  const [year, month] = jakartaDate
    ? jakartaDate.split('-')
    : [String(d.getUTCFullYear()), String(d.getUTCMonth() + 1).padStart(2, '0')];
  const romanMonth = ROMAN_MONTHS[Number(month) - 1] || 'I';
  const paddedCounter = String(counter || 1).padStart(4, '0');

  let template = numbering[`${docType}_prefix`] || DEFAULT_AUTO_NUMBERING[`${docType}_prefix`];
  if (!template) {
    if (docType === 'bap') template = DEFAULT_AUTO_NUMBERING.bap_prefix;
    else if (docType === 'lhpp') template = DEFAULT_AUTO_NUMBERING.lhpp_prefix;
    else if (docType === 'order') template = DEFAULT_AUTO_NUMBERING.order_prefix;
    else if (docType === 'assignment') template = DEFAULT_AUTO_NUMBERING.assignment_prefix;
    else if (docType === 'suket') template = DEFAULT_AUTO_NUMBERING.suket_prefix;
    else if (docType === 'bast') template = DEFAULT_AUTO_NUMBERING.bast_prefix;
    else template = `${docType.toUpperCase()}-URD/{YEAR}/{COUNTER}`;
  }

  const normalizedTemplate = template.replace(/\{SEQ\}/g, '{COUNTER}');
  const finalTemplate = normalizedTemplate.includes('{COUNTER}')
    ? normalizedTemplate
    : `${normalizedTemplate}/{YEAR}/{ROMAN_MONTH}/{COUNTER}`;

  return finalTemplate
    .replace(/\{COUNTER\}/g, paddedCounter)
    .replace(/\{YEAR\}/g, year)
    .replace(/\{MONTH\}/g, month)
    .replace(/\{ROMAN_MONTH\}/g, romanMonth)
    .replace(/\{BIDANG_CODE\}/g, String(categoryCode || 'K3').toUpperCase());
}

export async function getReminderTemplates() {
  const settings = await getAllSystemSettings();
  const stored = settings.reminder_templates;
  return stored && typeof stored === 'object' ? stored : {};
}

export async function getSmtpConfig() {
  const settings = await getAllSystemSettings();
  const stored = settings.smtp_configuration || {};
  return {
    host: stored.host || env.smtp?.host,
    port: Number(stored.port || env.smtp?.port || 587),
    secure: stored.secure !== undefined ? Boolean(stored.secure) : Boolean(env.smtp?.secure),
    user: stored.user || env.smtp?.user,
    pass: stored.pass || env.smtp?.pass,
    from: stored.from || env.smtp?.from || 'URD Operasional <noreply@upayariksadaya.com>'
  };
}

export function resolveWhatsAppProvider(config) {
  const provider = String(config.provider || 'FONNTE').trim().toUpperCase();
  if (provider === 'OPENWA') return {
    ...config, provider, apiUrl: `${env.whatsapp.openWaBridge}/send`, token: env.whatsapp.openWaToken
  };
  if (provider === 'WABA') {
    const { phoneNumberId, graphVersion } = config;
    if (!/^\d{5,30}$/.test(phoneNumberId || '') || !/^v\d{1,2}\.0$/.test(graphVersion || '')) {
      throw new Error('Isi Phone Number ID dan versi Graph API yang valid.');
    }
    return { ...config, provider, apiUrl: `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages` };
  }
  return { ...config, provider };
}

export const DEFAULT_WA_NOTIFICATION_SETTINGS = {
  enabled: false,
  events: {
    assignment: true,
    order: true,
    lhpp_review: true,
    lhpp_revision: true,
    lhpp_approved: true,
    issues: true
  }
};

export async function getWhatsAppNotificationSettings() {
  const settings = await getAllSystemSettings();
  const stored = settings.whatsapp_notifications || {};
  return {
    enabled: Boolean(stored.enabled),
    events: {
      ...DEFAULT_WA_NOTIFICATION_SETTINGS.events,
      ...(stored.events && typeof stored.events === 'object' ? stored.events : {})
    }
  };
}

export async function getWhatsAppConfig() {
  const settings = await getAllSystemSettings();
  const stored = settings.whatsapp_gateway || {};
  return {
    provider: stored.provider || 'FONNTE',
    apiUrl: stored.api_url || env.whatsapp?.apiUrl || 'https://api.fonnte.com/send',
    token: stored.api_key || stored.token || (stored.provider === 'WABA' ? '' : env.whatsapp?.token),
    senderNumber: stored.sender_number || '',
    phoneNumberId: stored.phone_number_id || '',
    graphVersion: stored.graph_version || ''
  };
}
