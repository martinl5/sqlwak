import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { levels } from '@/data/levels';
import { createSeededDatabase, runReadOnlyQuery, assertSingleSelect } from '@/lib/sqlRunner';
import { compareResults, extractOrderKeyIndices, solutionRequiresOrder } from '@/lib/validator';
import type { Epoch, QueryResult } from '@/types';


let db: PGlite;

beforeAll(async () => {
  db = await createSeededDatabase();
});

describe('level catalog integrity', () => {
  it('has unique, contiguous ids starting at 1', async () => {
    expect(levels.map((l) => l.id)).toEqual(levels.map((_, i) => i + 1));
  });

  it('keeps epochs contiguous and in difficulty order', async () => {
    const order: Epoch[] = ['Foundational', 'Intermediate', 'Advanced', 'Expert'];
    const seen = levels.map((l) => l.epoch).filter((e, i, arr) => i === 0 || arr[i - 1] !== e);
    expect(seen).toEqual(order.filter((e) => seen.includes(e)));
  });
});

describe.each(levels)('level $id — $title', (level) => {
  let expected: QueryResult;

  it('solution query is read-only and executes', async () => {
    expect(() => assertSingleSelect(level.solutionQuery)).not.toThrow();
    expected = await runReadOnlyQuery(db, level.solutionQuery);
  });

  it('solution returns a non-empty result', async () => {
    expect(expected.columns.length).toBeGreaterThan(0);
    expect(expected.values.length).toBeGreaterThan(0);
  });

  it('solution output matches the snapshot', () => {
    expect(expected).toMatchSnapshot();
  });

  it('solution validates against itself', async () => {
    const orderMatters = level.orderMatters ?? solutionRequiresOrder(level.solutionQuery);
    expect(compareResults(expected, expected, orderMatters)).toBeNull();
  });

  it('seed query is not already a passing answer', async () => {
    let seedResult: QueryResult;
    try {
      seedResult = await runReadOnlyQuery(db, level.seedQuery);
    } catch {
      return; // seed scaffold doesn't even parse — that's fine
    }
    const orderMatters = level.orderMatters ?? solutionRequiresOrder(level.solutionQuery);
    const orderKeys = orderMatters
      ? extractOrderKeyIndices(level.solutionQuery, expected.columns)
      : null;
    expect(compareResults(seedResult, expected, orderMatters, orderKeys)).not.toBeNull();
  });
});

describe('order-only ties accept any tie order (level 20 regression)', () => {
  it('accepts a correct query whose tied rows come out in a different order', async () => {
    const level = levels.find((l) => l.id === 20)!;
    const userQuery = `SELECT
  customer_name,
  count(distinct account_id) as account_count
  FROM customers c
  JOIN accounts a ON c.customer_id = a.customer_id
 GROUP BY customer_name
HAVING count(distinct account_id) > 1
 ORDER BY account_count desc`;
    const expected = await runReadOnlyQuery(db, level.solutionQuery);
    const user = await runReadOnlyQuery(db, userQuery);
    const orderMatters = level.orderMatters ?? solutionRequiresOrder(level.solutionQuery);
    const orderKeys = extractOrderKeyIndices(level.solutionQuery, expected.columns);
    expect(orderMatters).toBe(true);
    expect(orderKeys).toEqual([1]);
    expect(compareResults(user, expected, orderMatters, orderKeys)).toBeNull();
  });
});

describe('level 61 accepts the PERCENTILE_CONT built-in its description offers', () => {
  it('matches the window-based median once the double result is cast to numeric', async () => {
    const level = levels.find((l) => l.id === 61)!;
    const userQuery = `SELECT c.segment,
       ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY a.balance))::numeric, 2) AS median_balance
  FROM accounts a
  JOIN customers c ON a.customer_id = c.customer_id
 GROUP BY c.segment
 ORDER BY median_balance DESC`;
    const expected = await runReadOnlyQuery(db, level.solutionQuery);
    const user = await runReadOnlyQuery(db, userQuery);
    const orderMatters = level.orderMatters ?? solutionRequiresOrder(level.solutionQuery);
    const orderKeys = extractOrderKeyIndices(level.solutionQuery, expected.columns);
    expect(compareResults(user, expected, orderMatters, orderKeys)).toBeNull();
  });
});
