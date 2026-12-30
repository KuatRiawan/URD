import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { pool } from '../database/pool.js';

it('checks foreign keys as tuples, ignores nullable MATCH SIMPLE and detects a crossed pair', async () => {
  const sql = readFileSync(new URL('../../../scripts/check-foreign-keys.sql', import.meta.url), 'utf8');
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query(`CREATE TABLE qa_region (province int, city int, PRIMARY KEY(province,city));
      CREATE TABLE qa_address (province int, city int);
      INSERT INTO qa_region VALUES (1,10),(2,20);
      INSERT INTO qa_address VALUES (1,10),(NULL,20),(2,NULL);
      ALTER TABLE qa_address ADD FOREIGN KEY (province,city) REFERENCES qa_region NOT VALID`);
    const count = async () => (await db.query(sql)).at(-1).rows[0].orphan_total;
    expect(await count()).toBe('0');
    await db.query('CREATE TABLE qa_crossed (province int, city int)');
    await db.query('INSERT INTO qa_crossed VALUES (1,20)');
    await db.query('ALTER TABLE qa_crossed ADD FOREIGN KEY (province,city) REFERENCES qa_region NOT VALID');
    expect(await count()).toBe('1');
  } finally {
    await db.query('ROLLBACK');
    db.release();
  }
});
