const FORMULA_PREFIX_RE = /^[\t\r ]*[=+\-@\t\r]/;
const PURE_NUMBER_RE = /^-?\d+(?:\.\d+)?$/;

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) on text cells while
 * preserving genuine numeric values and simple '-' empty placeholders.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const str = String(value);
  if (!str || str === '-' || PURE_NUMBER_RE.test(str)) {
    return str;
  }
  if (FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Escapes and double-quotes a CSV cell after formula-injection sanitization.
 */
export function escapeCsvCell(value) {
  return `"${sanitizeCsvCell(value).replace(/"/g, '""')}"`;
}
