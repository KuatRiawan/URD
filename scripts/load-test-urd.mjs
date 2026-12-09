#!/usr/bin/env node
/**
 * Controlled Load & Performance Benchmark Script — PT Upaya Riksa Daya (URD)
 * Uses Node 22 built-in fetch (zero external packages).
 * Usage:
 *   URD_BASE_URL=http://localhost:4000 \
 *   URD_TEST_EMAIL=... URD_TEST_PASSWORD=... \
 *   node scripts/load-test-urd.mjs
 */
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../.env');

function loadEnvFallback() {
  if (!fsSync.existsSync(rootEnvPath)) return {};
  const out = {};
  for (const raw of fsSync.readFileSync(rootEnvPath, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return out;
}

const fileEnv = loadEnvFallback();
const BASE_URL = (process.env.URD_BASE_URL || `http://localhost:${fileEnv.PORT || 4000}`).replace(/\/$/, '');
const EMAIL = process.env.URD_TEST_EMAIL || 'admin.sistem@upayariksadaya.com';
const PASSWORD = process.env.URD_TEST_PASSWORD || fileEnv.SEED_DEFAULT_PASSWORD || '';
const OUTPUT_JSON = process.env.URD_LOAD_OUT_JSON || '';
const OUTPUT_TXT = process.env.URD_LOAD_OUT_TXT || '';

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function summarizeLatencies(samples, elapsedMs, statusCounts) {
  const sorted = [...samples].sort((a, b) => a - b);
  const total = samples.length;
  const avg = total ? Math.round((sorted.reduce((s, v) => s + v, 0) / total) * 100) / 100 : 0;
  return {
    totalRequests: total,
    elapsedMs: Math.round(elapsedMs),
    throughputReqPerSec: elapsedMs > 0 ? Math.round((total / (elapsedMs / 1000)) * 100) / 100 : 0,
    statusCounts,
    latencyMs: {
      min: sorted.length ? Math.round(sorted[0] * 100) / 100 : 0,
      p50: percentile(sorted, 0.5),
      p95: percentile(sorted, 0.95),
      p99: percentile(sorted, 0.99),
      max: sorted.length ? Math.round(sorted[sorted.length - 1] * 100) / 100 : 0,
      avg
    }
  };
}

async function timedFetch(url, options = {}) {
  const started = performance.now();
  try {
    const res = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
    await res.arrayBuffer();
    return { status: res.status, durationMs: performance.now() - started };
  } catch {
    return { status: 0, durationMs: performance.now() - started };
  }
}

async function login() {
  if (!EMAIL || !PASSWORD) {
    throw new Error('URD_TEST_EMAIL dan URD_TEST_PASSWORD wajib disetel untuk menjalankan benchmark terautentikasi.');
  }
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await res.json();
  if (!res.ok || !data?.accessToken) {
    throw new Error(`Login benchmark gagal: HTTP ${res.status}`);
  }
  return data.accessToken;
}

async function runConcurrencyTier(concurrency, iterationsPerVu, token) {
  const headers = { Authorization: `Bearer ${token}` };
  const endpoints = [
    '/api/v1/health',
    '/api/v1/ready',
    '/api/v1/dashboard/summary',
    '/api/v1/orders?limit=20',
    '/api/v1/inspections?limit=20',
    '/api/v1/lhpp?limit=20'
  ];

  const latencies = [];
  const statusCounts = { s2xx: 0, s4xx: 0, s5xx: 0, netErr: 0 };
  const tierStart = performance.now();

  const workers = Array.from({ length: concurrency }, async (_, vuIdx) => {
    for (let i = 0; i < iterationsPerVu; i += 1) {
      const target = endpoints[(vuIdx + i) % endpoints.length];
      const useAuth = !target.endsWith('/health') && !target.endsWith('/ready');
      const r = await timedFetch(`${BASE_URL}${target}`, useAuth ? { headers } : {});
      latencies.push(r.durationMs);
      if (r.status >= 200 && r.status < 300) statusCounts.s2xx += 1;
      else if (r.status >= 400 && r.status < 500) statusCounts.s4xx += 1;
      else if (r.status >= 500) statusCounts.s5xx += 1;
      else statusCounts.netErr += 1;
    }
  });

  await Promise.all(workers);
  return {
    concurrency,
    iterationsPerVu,
    ...summarizeLatencies(latencies, performance.now() - tierStart, statusCounts)
  };
}

async function findSampleLhppId(token) {
  const res = await fetch(`${BASE_URL}/api/v1/lhpp?limit=5`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return null;
  const data = await res.json();
  const rows = Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : [];
  return rows[0]?.id || null;
}

async function runDocxBenchmark(lhppId, token, concurrency = 5) {
  if (!lhppId) return { skipped: true, reason: 'No LHPP record available in database' };
  const headers = { Authorization: `Bearer ${token}` };
  const latencies = [];
  const statusCounts = { s2xx: 0, s4xx: 0, s5xx: 0, netErr: 0 };
  const start = performance.now();

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      const r = await timedFetch(`${BASE_URL}/api/v1/lhpp/${lhppId}/docx`, { headers });
      latencies.push(r.durationMs);
      if (r.status >= 200 && r.status < 300) statusCounts.s2xx += 1;
      else if (r.status >= 400 && r.status < 500) statusCounts.s4xx += 1;
      else if (r.status >= 500) statusCounts.s5xx += 1;
      else statusCounts.netErr += 1;
    })
  );

  return {
    skipped: false,
    concurrency,
    ...summarizeLatencies(latencies, performance.now() - start, statusCounts)
  };
}

async function main() {
  const healthRes = await fetch(`${BASE_URL}/api/v1/health`);
  if (!healthRes.ok) throw new Error(`/api/v1/health failed: HTTP ${healthRes.status}`);

  const token = await login();
  const beforeMetricsRes = await fetch(`${BASE_URL}/api/v1/metrics`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const beforeMetrics = beforeMetricsRes.ok ? await beforeMetricsRes.json() : null;

  const tiers = [];
  for (const vu of [10, 25, 50]) {
    tiers.push(await runConcurrencyTier(vu, 4, token));
  }

  const sampleLhppId = await findSampleLhppId(token);
  const docxBenchmark = await runDocxBenchmark(sampleLhppId, token, 5);

  const afterMetricsRes = await fetch(`${BASE_URL}/api/v1/metrics`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const afterMetrics = afterMetricsRes.ok ? await afterMetricsRes.json() : null;

  const report = {
    timestampUtc: new Date().toISOString(),
    environment: 'local-staging-equivalent',
    nodeVersion: process.version,
    tiers,
    docxConcurrentBenchmark: docxBenchmark,
    serverMetricsBefore: beforeMetrics ? { memoryMb: beforeMetrics.memoryMb, databasePool: beforeMetrics.databasePool } : null,
    serverMetricsAfter: afterMetrics
      ? {
          memoryMb: afterMetrics.memoryMb,
          databasePool: afterMetrics.databasePool,
          http: afterMetrics.http
        }
      : null
  };

  if (OUTPUT_JSON) {
    await fs.mkdir(path.dirname(OUTPUT_JSON), { recursive: true });
    await fs.writeFile(OUTPUT_JSON, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }

  const lines = [
    `URD Controlled Load & Performance Test Report (${report.timestampUtc})`,
    `Environment: ${report.environment} | Runner: Node ${report.nodeVersion}`,
    ''
  ];
  for (const t of tiers) {
    lines.push(
      `Tier ${t.concurrency} VUs (${t.totalRequests} reqs in ${t.elapsedMs}ms): ` +
        `RPS=${t.throughputReqPerSec} | p50=${t.latencyMs.p50}ms | p95=${t.latencyMs.p95}ms | ` +
        `p99=${t.latencyMs.p99}ms | max=${t.latencyMs.max}ms | ` +
        `2xx=${t.statusCounts.s2xx} 4xx=${t.statusCounts.s4xx} 5xx=${t.statusCounts.s5xx} err=${t.statusCounts.netErr}`
    );
  }
  lines.push('');
  if (docxBenchmark.skipped) {
    lines.push(`Concurrent LHPP DOCX Benchmark: SKIPPED (${docxBenchmark.reason})`);
  } else {
    lines.push(
      `Concurrent LHPP DOCX (5 VUs): total=${docxBenchmark.totalRequests}, elapsed=${docxBenchmark.elapsedMs}ms, ` +
        `p50=${docxBenchmark.latencyMs.p50}ms, p95=${docxBenchmark.latencyMs.p95}ms, ` +
        `2xx=${docxBenchmark.statusCounts.s2xx}, 5xx=${docxBenchmark.statusCounts.s5xx}`
    );
  }
  if (report.serverMetricsAfter) {
    lines.push(
      `Server Memory After: rss=${report.serverMetricsAfter.memoryMb.rss}MB, heapUsed=${report.serverMetricsAfter.memoryMb.heapUsed}MB | ` +
        `DB Pool: total=${report.serverMetricsAfter.databasePool.totalCount}, idle=${report.serverMetricsAfter.databasePool.idleCount}, waiting=${report.serverMetricsAfter.databasePool.waitingCount}`
    );
  }

  const txtOutput = `${lines.join('\n')}\n`;
  if (OUTPUT_TXT) {
    await fs.mkdir(path.dirname(OUTPUT_TXT), { recursive: true });
    await fs.writeFile(OUTPUT_TXT, txtOutput, 'utf8');
  }
  console.log(txtOutput);
}

main().catch((err) => {
  console.error('Load test failed:', err.message);
  process.exit(1);
});
