import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.databaseUrl,
  max: env.dbPoolMax,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (err) => {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      service: 'urd-api',
      event: 'db.pool_error',
      message: String(err?.message || err),
      code: err?.code || null
    })
  );
});

const SLOW_QUERY_MS = Number(process.env.DB_SLOW_QUERY_MS || 1000);

function logSlowQuery(text, durationMs) {
  if (durationMs < SLOW_QUERY_MS) return;
  const sqlPreview = String(typeof text === 'string' ? text : text?.text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  console.warn(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'warn',
      service: 'urd-api',
      event: 'db.slow_query',
      durationMs,
      thresholdMs: SLOW_QUERY_MS,
      sqlPreview
    })
  );
}

export async function query(text, params) {
  const start = Date.now();
  try {
    return await pool.query(text, params);
  } finally {
    logSlowQuery(text, Date.now() - start);
  }
}

const pendingEffects = new WeakMap();

// Never deliver a push or WhatsApp message for a transaction that rolled back.
export function afterCommit(client, effect) {
  const pending = pendingEffects.get(client);
  if (pending) pending.push(effect);
  else setImmediate(effect);
}

export async function withTransaction(fn) {
  const client = await pool.connect();
  const pending = [];
  pendingEffects.set(client, pending);
  let rollbackError = null;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    for (const effect of pending) setImmediate(effect);
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rbErr) {
      rollbackError = rbErr;
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: 'error',
          service: 'urd-api',
          event: 'db.rollback_failed',
          message: String(rbErr?.message || rbErr),
          originalError: String(err?.message || err)
        })
      );
    }
    throw err;
  } finally {
    pendingEffects.delete(client);
    client.release(rollbackError || undefined);
  }
}

export function getPoolStats() {
  return {
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
    max: env.dbPoolMax
  };
}

export async function checkDatabaseHealth() {
  const start = Date.now();
  await pool.query('SELECT 1 AS ok');
  return {
    status: 'ok',
    latencyMs: Date.now() - start,
    pool: getPoolStats()
  };
}
