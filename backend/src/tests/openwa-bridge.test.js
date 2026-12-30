import http from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bridgePath = path.resolve(__dirname, '../../../deploy/openwa/bridge.mjs');
const apiKey = randomBytes(32).toString('hex');

describe('OpenWA Bridge HTTP integration (mock upstream, zero external sends)', () => {
  let upstreamServer;
  let upstreamPort;
  let bridgeProc;
  let bridgePort;
  let upstreamMode = 'connected';
  let sendCount = 0;
  let lastSendPayload = null;

  beforeAll(async () => {
    upstreamServer = http.createServer(async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'GET' && req.url === '/health') {
        if (upstreamMode === 'down') {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false }));
          return;
        }
        if (upstreamMode === 'qr') {
          res.end(JSON.stringify({ connected: false, session: { ready: false }, qr: '2@MOCK_QR_DATA' }));
          return;
        }
        res.end(JSON.stringify({ connected: true, session: { ready: true } }));
        return;
      }
      if (req.method === 'POST' && req.url === '/api/messages/sendText') {
        sendCount += 1;
        const chunks = [];
        for await (const c of req) chunks.push(c);
        lastSendPayload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (upstreamMode === 'license_error') {
          res.statusCode = 403;
          res.end(JSON.stringify({
            success: false,
            error: 'Starting a chat with a new number requires an applied restricted or premium license.'
          }));
          return;
        }
        if (upstreamMode === 'generic_error') {
          res.statusCode = 500;
          res.end(JSON.stringify({ success: false, error: 'timeout' }));
          return;
        }
        res.end(JSON.stringify({ success: true, data: 'mock-msg-id-001' }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false }));
    });

    await new Promise((resolve) => upstreamServer.listen(0, '127.0.0.1', resolve));
    upstreamPort = upstreamServer.address().port;

    // Pick a free port for a patched local bridge runner pointing at our mock upstream
    const freeProbe = http.createServer();
    await new Promise((resolve) => freeProbe.listen(0, '127.0.0.1', resolve));
    bridgePort = freeProbe.address().port;
    await new Promise((resolve) => freeProbe.close(resolve));

    const source = readFileSync(bridgePath, 'utf8')
      .replace("const local = process.argv.includes('--local');", 'const local = true;')
      .replace("'http://127.0.0.1:18080'", `'http://127.0.0.1:${upstreamPort}'`)
      .replace('listen(local ? 18081 : 8080', `listen(${bridgePort}`);

    bridgeProc = spawn(process.execPath, ['--input-type=module', '-e', source], {
      env: { ...process.env, WA_API_KEY: apiKey },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    // Wait until bridge accepts TCP
    const start = Date.now();
    while (Date.now() - start < 5000) {
      try {
        await fetch(`http://127.0.0.1:${bridgePort}/session`);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 80));
      }
    }
  });

  afterAll(async () => {
    bridgeProc?.kill('SIGTERM');
    await new Promise((resolve) => upstreamServer?.close(resolve));
  });

  beforeEach(() => {
    upstreamMode = 'connected';
    sendCount = 0;
    lastSendPayload = null;
  });

  it('rejects missing or invalid Authorization header with 401', async () => {
    const r1 = await fetch(`http://127.0.0.1:${bridgePort}/session`);
    expect(r1.status).toBe(401);
    const r2 = await fetch(`http://127.0.0.1:${bridgePort}/session`, {
      headers: { Authorization: 'wrong-key' }
    });
    expect(r2.status).toBe(401);
  });

  it('returns session status for connected, QR pending, and upstream down', async () => {
    upstreamMode = 'connected';
    const okRes = await fetch(`http://127.0.0.1:${bridgePort}/session`, {
      headers: { Authorization: apiKey }
    });
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ connected: true, qr: null });

    upstreamMode = 'qr';
    const qrRes = await fetch(`http://127.0.0.1:${bridgePort}/session`, {
      headers: { Authorization: apiKey }
    });
    expect(qrRes.status).toBe(200);
    expect(await qrRes.json()).toEqual({ connected: false, qr: '2@MOCK_QR_DATA' });

    upstreamMode = 'down';
    const downRes = await fetch(`http://127.0.0.1:${bridgePort}/session`, {
      headers: { Authorization: apiKey }
    });
    expect(downRes.status).toBe(503);
  });

  it('validates target/message (400), blocks disconnected session (409), and delivers valid sendText (200)', async () => {
    const bad = await fetch(`http://127.0.0.1:${bridgePort}/send`, {
      method: 'POST',
      headers: { Authorization: apiKey },
      body: new URLSearchParams({ target: 'abc', message: '' })
    });
    expect(bad.status).toBe(400);
    expect(sendCount).toBe(0);

    upstreamMode = 'qr';
    const notReady = await fetch(`http://127.0.0.1:${bridgePort}/send`, {
      method: 'POST',
      headers: { Authorization: apiKey },
      body: new URLSearchParams({ target: '081234567890', message: 'Uji' })
    });
    expect(notReady.status).toBe(409);
    expect(sendCount).toBe(0);

    upstreamMode = 'connected';
    const ok = await fetch(`http://127.0.0.1:${bridgePort}/send`, {
      method: 'POST',
      headers: { Authorization: apiKey },
      body: new URLSearchParams({ target: '0812-3456-7890', message: 'Tugas Inspeksi Uji' })
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ status: true, id: 'mock-msg-id-001' });
    expect(lastSendPayload).toEqual({ to: '6281234567890@c.us', content: 'Tugas Inspeksi Uji' });
  });

  it('returns clear Indonesian license error (422) and generic fallback (422) without retrying', async () => {
    upstreamMode = 'license_error';
    const lic = await fetch(`http://127.0.0.1:${bridgePort}/send`, {
      method: 'POST',
      headers: { Authorization: apiKey },
      body: new URLSearchParams({ target: '085814490664', message: 'Uji Lisensi' })
    });
    expect(lic.status).toBe(422);
    const licBody = await lic.json();
    expect(licBody.status).toBe(false);
    expect(licBody.reason).toMatch(/lisensi OpenWA/i);
    expect(sendCount).toBe(1);

    upstreamMode = 'generic_error';
    const gen = await fetch(`http://127.0.0.1:${bridgePort}/send`, {
      method: 'POST',
      headers: { Authorization: apiKey },
      body: new URLSearchParams({ target: '085814490664', message: 'Uji Error' })
    });
    expect(gen.status).toBe(422);
    const genBody = await gen.json();
    expect(genBody.status).toBe(false);
    expect(genBody.reason).toMatch(/belum mengonfirmasi/i);
    expect(sendCount).toBe(2);
  });
});
