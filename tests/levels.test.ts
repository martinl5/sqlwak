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

describe('hint text', () => {
  it('quotes the string values it compares against, so a copied hint parses', () => {
    // `status = Active` reads as a column named Active; it must be 'Active'.
    const unquoted = levels.filter((l) => /(?:=|<>)\s+(?:[A-Z][a-z]|[A-Z]\b)/.test(l.hint));
    expect(unquoted.map((l) => l.id)).toEqual([]);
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

// Levels teach the best technique, but an older correct technique must still
// pass: a player who writes it is right, just not optimal.
const acceptedAlternatives: { id: number; technique: string; query: string }[] = [
  {
    id: 39,
    technique: 'correlated scalar subquery on the customer',
    query: `SELECT t.transaction_id, c.customer_name, t.amount, t.merchant_category
  FROM transactions t
  JOIN accounts a  ON t.account_id  = a.account_id
  JOIN customers c ON a.customer_id = c.customer_id
 WHERE t.amount > (
   SELECT AVG(t2.amount)
     FROM transactions t2
     JOIN accounts a2 ON t2.account_id = a2.account_id
    WHERE a2.customer_id = c.customer_id
 )
 ORDER BY t.amount DESC
 LIMIT 20`,
  },
  {
    id: 40,
    technique: 'NOT IN anti-join',
    query: `SELECT c.customer_name, c.segment, c.credit_score
  FROM customers c
 WHERE c.customer_id IN (SELECT customer_id FROM accounts WHERE status = 'Active')
   AND c.customer_id NOT IN (
     SELECT a.customer_id
       FROM accounts a
       JOIN products p ON a.product_id = p.product_id
      WHERE p.product_type = 'Investment'
   )
 ORDER BY c.credit_score DESC`,
  },
  {
    id: 54,
    technique: 'one scalar subquery per KPI',
    query: `SELECT
  (SELECT COUNT(*) FROM customers) AS total_customers,
  (SELECT COUNT(*) FROM accounts WHERE status = 'Active') AS active_accounts,
  (SELECT ROUND(SUM(balance), 0) FROM accounts WHERE status = 'Active') AS total_deposits_sgd,
  (SELECT ROUND(SUM(principal_amount), 0) FROM loans WHERE status = 'Active') AS total_loans_sgd,
  ROUND((SELECT SUM(balance) FROM accounts WHERE status = 'Active')
      - (SELECT SUM(principal_amount) FROM loans WHERE status = 'Active'), 0) AS net_position_sgd,
  (SELECT COUNT(*) FROM transactions
    WHERE transaction_date >= '2024-06-01' AND transaction_date < '2024-07-01') AS june_transactions,
  (SELECT ROUND(SUM(amount), 0) FROM transactions
    WHERE merchant_category = 'Salary Credit') AS salary_inflow_sgd`,
  },
];

describe.each(acceptedAlternatives)('level $id accepts the $technique', ({ id, query }) => {
  it('validates against the solution', async () => {
    const level = levels.find((l) => l.id === id)!;
    const expected = await runReadOnlyQuery(db, level.solutionQuery);
    const user = await runReadOnlyQuery(db, query);
    const orderMatters = level.orderMatters ?? solutionRequiresOrder(level.solutionQuery);
    const orderKeys = extractOrderKeyIndices(level.solutionQuery, expected.columns);
    expect(compareResults(user, expected, orderMatters, orderKeys)).toBeNull();
  });
});
