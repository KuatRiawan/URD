import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';

const local = process.argv.includes('--local');
const openWaUrl = local ? 'http://127.0.0.1:18080' : 'http://openwa:8080';
const key = process.env.WA_API_KEY;
if (!key || key.length < 32) throw new Error('WA_API_KEY is required');

function sendJson(response, code, body) {
  response.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

function authenticated(value) {
  const input = Buffer.from(value || '');
  const expected = Buffer.from(key);
  return input.length === expected.length && timingSafeEqual(input, expected);
}

async function readForm(request) {
  const parts = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 32768) return null;
    parts.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(parts).toString('utf8'));
}

createServer(async (request, response) => {
  if (!authenticated(request.headers.authorization)) {
    return sendJson(response, 401, { status: false, reason: 'Kunci gateway tidak valid.' });
  }
  if (request.method === 'GET' && request.url === '/session') {
    try {
      const upstream = await fetch(`${openWaUrl}/health`, { signal: AbortSignal.timeout(1800) });
      if (!upstream.ok) throw new Error('OpenWA unavailable');
      const health = await upstream.json();
      const connected = health.connected === true && health.session?.ready === true;
      const qr = !connected && typeof health.qr === 'string' && health.qr.length <= 2048 ? health.qr : null;
      return sendJson(response, 200, { connected, qr });
    } catch {
      return sendJson(response, 503, { reason: 'Layanan OpenWA belum dapat dijangkau.' });
    }
  }
  if (request.method !== 'POST' || request.url !== '/send') {
    return sendJson(response, 404, { status: false, reason: 'Endpoint tidak ditemukan.' });
  }
  try {
    const form = await readForm(request);
    const number = form?.get('target')?.replace(/[+\s-]/g, '').replace(/^0/, '62');
    const message = form?.get('message');
    if (!/^\d{8,15}$/.test(number || '') || !message?.trim() || message.length > 4096) {
      return sendJson(response, 400, { status: false, reason: 'Nomor atau isi pesan tidak valid.' });
    }
    const health = await fetch(`${openWaUrl}/health`, { signal: AbortSignal.timeout(1800) });
    const state = await health.json();
    if (!state.connected || !state.session?.ready) {
      return sendJson(response, 409, { status: false, reason: 'Sesi WhatsApp belum siap.' });
    }

    const upstream = await fetch(`${openWaUrl}/api/messages/sendText`, {
      method: 'POST',
      redirect: 'error',
      headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: `${number}@c.us`, content: message }),
      signal: AbortSignal.timeout(4000)
    });
    const result = await upstream.json();
    if (upstream.ok && result.success === true && result.data) {
      return sendJson(response, 200, { status: true, id: result.data });
    }
    // URD retries 5xx and 429. Once OpenWA handled the request, avoid automatic
    // duplicate sends if WhatsApp accepted it but the acknowledgement was lost.
    const rawErr = String(result?.error || result?.message || result?.detail || '');
    const reason = /unknown_number|new number|license/i.test(rawErr)
      ? 'OpenWA menolak nomor baru (butuh lisensi OpenWA atau penerima harus memulai chat terlebih dahulu ke nomor WA kantor).'
      : 'OpenWA belum mengonfirmasi pengiriman. Periksa percakapan.';
    return sendJson(response, 422, { status: false, reason });
  } catch {
    return sendJson(response, 422, { status: false, reason: 'Pengiriman belum terkonfirmasi. Periksa sesi OpenWA.' });
  }
}).listen(local ? 18081 : 8080, local ? '127.0.0.1' : '0.0.0.0');
