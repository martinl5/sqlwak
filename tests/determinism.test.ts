import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { levels } from '@/data/levels';
import { createSeededDatabase, runReadOnlyQuery } from '@/lib/sqlRunner';
import { extractOrderKeyIndices, solutionRequiresOrder, valuesEqual } from '@/lib/validator';

let db: PGlite;

beforeAll(async () => {
  db = await createSeededDatabase();
});

const rows = async (sql: string) => (await runReadOnlyQuery(db, sql)).values;

const orderedLevels = levels.filter(
  (l) => l.orderMatters ?? solutionRequiresOrder(l.solutionQuery)
);

describe.each(orderedLevels)('level $id — $title', (level) => {
  it('ORDER BY keys resolve to result columns (tie-aware compare applies)', async () => {
    const expected = await runReadOnlyQuery(db, level.solutionQuery);
    expect(extractOrderKeyIndices(level.solutionQuery, expected.columns)).not.toBeNull();
  });
});

describe.each(levels.filter((l) => /\blimit\s+\d+\s*$/i.test(l.solutionQuery)))(
  'level $id — $title',
  (level) => {
    it('LIMIT does not cut through a tie on the ORDER BY keys', async () => {
      const match = level.solutionQuery.match(/^([\s\S]*)\blimit\s+(\d+)\s*$/i)!;
      const limit = Number(match[2]);
      const full = await runReadOnlyQuery(db, match[1]);
      if (full.values.length <= limit) return;
      const keys = extractOrderKeyIndices(level.solutionQuery, full.columns);
      expect(keys).not.toBeNull();
      const boundaryTie = keys!.every((k) =>
        valuesEqual(full.values[limit - 1][k], full.values[limit][k])
      );
      expect(boundaryTie).toBe(false);
    });
  }
);

describe('window-function determinism (seed-data invariants)', () => {
  it('level 36: no duplicate account balance straddles an NTILE(4) quartile boundary', async () => {
    expect(
      await rows(`WITH t AS (SELECT a.balance,
                              NTILE(4) OVER (ORDER BY a.balance DESC) AS quartile
                         FROM accounts a
                         JOIN customers c ON a.customer_id = c.customer_id)
            SELECT balance FROM t GROUP BY balance HAVING COUNT(DISTINCT quartile) > 1`)
    ).toEqual([]);
  });

  it('level 64: no duplicate loan principal straddles an NTILE(4) tranche boundary', async () => {
    expect(
      await rows(`WITH t AS (SELECT principal_amount,
                              NTILE(4) OVER (ORDER BY principal_amount DESC) AS tranche
                         FROM loans)
            SELECT principal_amount FROM t
             GROUP BY principal_amount HAVING COUNT(DISTINCT tranche) > 1`)
    ).toEqual([]);
  });

  it('level 37: each account has exactly one transaction on its earliest date', async () => {
    expect(
      await rows(`SELECT t.account_id
              FROM transactions t
              JOIN (SELECT account_id, MIN(transaction_date) AS d
                      FROM transactions GROUP BY account_id) f
                ON t.account_id = f.account_id AND t.transaction_date = f.d
             GROUP BY t.account_id HAVING COUNT(*) > 1`)
    ).toEqual([]);
  });

  it('level 60: departure dates are unique per vessel', async () => {
    expect(
      await rows(`SELECT vessel_id, departure_date FROM cargo_shipments
             GROUP BY vessel_id, departure_date HAVING COUNT(*) > 1`)
    ).toEqual([]);
  });
});
