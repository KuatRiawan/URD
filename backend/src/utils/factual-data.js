const FABRICATED_PLACEHOLDER_SET = new Set([
  '-',
  '—',
  '–',
  'n/a',
  'lokasi utama pabrik / site',
  'lokasi utama',
  'alamat belum dilengkapi',
  'alamat belum diisi',
  'pic k3 / operasional',
  'perwakilan perusahaan',
  'tidak ada no seri'
]);

const UNIT_ORDER_SUFFIX_RE = /\s*\(Unit\s*#\d+\)\s*$/i;

export function cleanFactualText(value) {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  if (!text) return '';
  if (FABRICATED_PLACEHOLDER_SET.has(text.toLowerCase())) return '';
  return text;
}

export function stripUnitOrderSuffix(value) {
  const cleaned = cleanFactualText(value);
  if (!cleaned) return '';
  return cleaned.replace(UNIT_ORDER_SUFFIX_RE, '').trim();
}

export function toJakartaDateInput(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

export function pickGeneralField(gdVal, ...fallbacks) {
  if (gdVal !== undefined && gdVal !== null) {
    return cleanFactualText(gdVal) || '-';
  }
  for (const fallback of fallbacks) {
    const cleaned = cleanFactualText(fallback);
    if (cleaned) return cleaned;
  }
  return '-';
}
