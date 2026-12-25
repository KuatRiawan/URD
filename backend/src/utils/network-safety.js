import net from 'node:net';
import { AppError } from './http.js';

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(raw) {
  const ip = raw.toLowerCase().replace(/^\[|\]$/g, '');
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
  if (ip.startsWith('::ffff:')) {
    const v4 = ip.slice(7);
    if (net.isIPv4(v4)) return isPrivateIpv4(v4);
  }
  return false;
}

function isBlockedHostname(hostname) {
  const h = String(hostname || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal' ||
    h.startsWith('urd-')
  ) {
    return true;
  }
  const stripped = h.replace(/^\[|\]$/g, '');
  const ipVer = net.isIP(stripped);
  if (ipVer === 4) return isPrivateIpv4(stripped);
  if (ipVer === 6) return isPrivateIpv6(stripped);
  return false;
}

export function assertSafeExternalUrl(rawUrl, fieldLabel = 'URL gateway') {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new AppError(400, 'INVALID_GATEWAY_URL', `${fieldLabel} wajib diisi.`);
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AppError(400, 'INVALID_GATEWAY_URL', `Format ${fieldLabel} tidak valid.`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new AppError(400, 'UNSAFE_GATEWAY_URL', `${fieldLabel} hanya mengizinkan protokol http atau https.`);
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new AppError(400, 'UNSAFE_GATEWAY_URL', `${fieldLabel} tidak diizinkan mengarah ke alamat lokal atau jaringan internal.`);
  }
  return parsed.toString();
}

export function assertSafeSmtpHost(host) {
  const h = String(host || '').trim();
  if (!h) {
    throw new AppError(400, 'INVALID_SMTP_HOST', 'Host SMTP wajib diisi.');
  }
  if (isBlockedHostname(h)) {
    throw new AppError(400, 'UNSAFE_SMTP_HOST', 'Host SMTP tidak diizinkan mengarah ke alamat lokal atau jaringan internal.');
  }
  return h;
}
