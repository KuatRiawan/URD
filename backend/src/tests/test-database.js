import { env } from '../config/env.js';

// Several integration fixtures truncate tables. Fail before any test module runs.
export function assertTestDatabase(connectionString) {
  const url = URL.parse(connectionString);
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !/^\/(?:[a-z0-9_]+_)?test$/i.test(url.pathname) ||
      ['db', 'database', 'connectionString'].some(key => url.searchParams.has(key))) {
    throw new Error('TEST_DATABASE_URL harus menunjuk database khusus pengujian dengan akhiran _test.');
  }
}

assertTestDatabase(env.databaseUrl);
