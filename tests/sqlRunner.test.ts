import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { createSeededDatabase, runReadOnlyQuery } from '@/lib/sqlRunner';

let db: PGlite;
const customerCount = async () => (await runReadOnlyQuery(db, 'SELECT COUNT(*) FROM customers')).values[0][0];

beforeAll(async () => {
  db = await createSeededDatabase();
});

describe('runReadOnlyQuery', () => {
  it('returns columns and rows with numbers as numbers and dates as ISO text', async () => {
    const r = await runReadOnlyQuery(
      db,
      'SELECT COUNT(*) AS n, SUM(balance) AS total, MIN(opened_date) AS first_opened FROM accounts'
    );
    expect(r.columns).toEqual(['n', 'total', 'first_opened']);
    expect(typeof r.values[0][0]).toBe('number');
    expect(typeof r.values[0][1]).toBe('number');
    expect(r.values[0][2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('returns JSON, arrays and bytea in the text form psql prints', async () => {
    const r = await runReadOnlyQuery(
      db,
      "SELECT json_build_object('n', 1) AS j, '{\"a\": [1]}'::jsonb AS jb, ARRAY['Mass', 'SME'] AS segs, '\\xdead'::bytea AS raw"
    );
    expect(r.values[0]).toEqual(['{"n" : 1}', '{"a": [1]}', '{Mass,SME}', '\\xdead']);
  });

  it('rejects statements that do not start with SELECT or WITH', async () => {
    await expect(runReadOnlyQuery(db, 'DELETE FROM customers')).rejects.toThrow(/read-only/);
  });

  it('rejects a write hidden in a CTE and leaves the data intact', async () => {
    const before = await customerCount();
    await expect(
      runReadOnlyQuery(db, 'WITH gone AS (DELETE FROM customers RETURNING *) SELECT * FROM gone')
    ).rejects.toThrow('The terminal is read-only. Queries cannot change data.');
    expect(await customerCount()).toBe(before);
  });

  it('cannot switch the session out of read-only mode', async () => {
    await expect(
      runReadOnlyQuery(db, "SELECT set_config('default_transaction_read_only', 'off', false)")
    ).resolves.toBeDefined();
    await expect(
      runReadOnlyQuery(db, 'WITH gone AS (DELETE FROM customers RETURNING *) SELECT * FROM gone')
    ).rejects.toThrow(/read-only/);
  });

  it('rejects a second statement', async () => {
    await expect(runReadOnlyQuery(db, 'SELECT 1; DROP TABLE customers')).rejects.toThrow(
      'Run one SQL statement at a time.'
    );
  });
});
