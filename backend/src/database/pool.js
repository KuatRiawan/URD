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

export async function query(text, params) {
  return pool.query(text, params);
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
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    for (const effect of pending) setImmediate(effect);
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    pendingEffects.delete(client);
    client.release();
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
