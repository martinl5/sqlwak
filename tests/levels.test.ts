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

// Lessons the seed data once let players skip. Each case pairs the query a
// player who skipped the lesson writes with the same query plus only the
// lesson's fix. The seed has an empty branch (16), a month with no shipments
// (76), a customer with an account but no transactions (45, 51), and sort-key
// ties that only a unique tie-breaker resolves (36, 37, 60, 73, 77). For the
// tie cases, the naive query is rejected because PostgreSQL happens to break
// the tie the other way; if an engine upgrade flips that, move the tie.
const seededLessons: { id: number; lesson: string; naive: string; taught: string }[] = [
  {
    id: 16,
    lesson: 'COALESCE(SUM, 0) for a branch with no accounts',
    naive: `SELECT b.branch_name, COUNT(a.account_id) AS account_count, SUM(a.balance) AS total_balance
  FROM branches b LEFT JOIN accounts a ON b.branch_id = a.branch_id
 GROUP BY b.branch_id, b.branch_name
 ORDER BY total_balance DESC`,
    taught: `SELECT b.branch_name, COUNT(a.account_id) AS account_count, COALESCE(SUM(a.balance), 0) AS total_balance
  FROM branches b LEFT JOIN accounts a ON b.branch_id = a.branch_id
 GROUP BY b.branch_id, b.branch_name
 ORDER BY total_balance DESC`,
  },
  {
    id: 36,
    lesson: 'account_id tie-breaker in NTILE',
    naive: `SELECT c.customer_name, a.balance, NTILE(4) OVER (ORDER BY a.balance DESC) AS quartile
  FROM accounts a JOIN customers c ON a.customer_id = c.customer_id
 WHERE a.status = 'Active'
 ORDER BY a.balance DESC`,
    taught: `SELECT c.customer_name, a.balance, NTILE(4) OVER (ORDER BY a.balance DESC, a.account_id) AS quartile
  FROM accounts a JOIN customers c ON a.customer_id = c.customer_id
 WHERE a.status = 'Active'
 ORDER BY a.balance DESC`,
  },
  {
    id: 37,
    lesson: 'transaction_id tie-breaker in ROW_NUMBER',
    naive: `SELECT account_id, transaction_date, amount, merchant_category
  FROM (SELECT t.*, ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY transaction_date) AS rn
          FROM transactions t)
 WHERE rn = 1
 ORDER BY account_id`,
    taught: `SELECT account_id, transaction_date, amount, merchant_category
  FROM (SELECT t.*, ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY transaction_date, transaction_id) AS rn
          FROM transactions t)
 WHERE rn = 1
 ORDER BY account_id`,
  },
  {
    id: 45,
    lesson: 'COALESCE for a customer with no transactions',
    naive: `WITH bt AS (SELECT customer_id, SUM(balance) AS total_balance FROM accounts GROUP BY customer_id),
tt AS (SELECT a.customer_id, SUM(t.amount) AS total_transacted
         FROM transactions t JOIN accounts a ON t.account_id = a.account_id GROUP BY a.customer_id)
SELECT c.customer_name, c.segment,
       ROUND(bt.total_balance, 2) AS total_balance,
       ROUND(tt.total_transacted, 2) AS total_transacted,
       ROUND(bt.total_balance * 0.015 + tt.total_transacted * 0.001, 2) AS estimated_ltv
  FROM customers c JOIN bt ON c.customer_id = bt.customer_id
  LEFT JOIN tt ON c.customer_id = tt.customer_id
 ORDER BY estimated_ltv DESC`,
    taught: `WITH bt AS (SELECT customer_id, SUM(balance) AS total_balance FROM accounts GROUP BY customer_id),
tt AS (SELECT a.customer_id, SUM(t.amount) AS total_transacted
         FROM transactions t JOIN accounts a ON t.account_id = a.account_id GROUP BY a.customer_id)
SELECT c.customer_name, c.segment,
       ROUND(bt.total_balance, 2) AS total_balance,
       ROUND(COALESCE(tt.total_transacted, 0), 2) AS total_transacted,
       ROUND(bt.total_balance * 0.015 + COALESCE(tt.total_transacted, 0) * 0.001, 2) AS estimated_ltv
  FROM customers c JOIN bt ON c.customer_id = bt.customer_id
  LEFT JOIN tt ON c.customer_id = tt.customer_id
 ORDER BY estimated_ltv DESC`,
  },
  {
    id: 51,
    lesson: 'last_transaction IS NULL churn rule',
    naive: `WITH lt AS (SELECT a.customer_id, MAX(t.transaction_date) AS last_transaction
              FROM transactions t JOIN accounts a ON t.account_id = a.account_id GROUP BY a.customer_id),
dc AS (SELECT customer_id, COUNT(*) AS dormant_accounts FROM accounts WHERE status = 'Dormant' GROUP BY customer_id)
SELECT c.customer_name, c.segment, c.join_date, lt.last_transaction,
       COALESCE(dc.dormant_accounts, 0) AS dormant_accounts
  FROM customers c
  LEFT JOIN lt ON c.customer_id = lt.customer_id
  LEFT JOIN dc ON c.customer_id = dc.customer_id
 WHERE COALESCE(dc.dormant_accounts, 0) > 0 OR lt.last_transaction < '2024-03-01'
 ORDER BY c.segment, c.customer_name`,
    taught: `WITH lt AS (SELECT a.customer_id, MAX(t.transaction_date) AS last_transaction
              FROM transactions t JOIN accounts a ON t.account_id = a.account_id GROUP BY a.customer_id),
dc AS (SELECT customer_id, COUNT(*) AS dormant_accounts FROM accounts WHERE status = 'Dormant' GROUP BY customer_id)
SELECT c.customer_name, c.segment, c.join_date, lt.last_transaction,
       COALESCE(dc.dormant_accounts, 0) AS dormant_accounts
  FROM customers c
  LEFT JOIN lt ON c.customer_id = lt.customer_id
  LEFT JOIN dc ON c.customer_id = dc.customer_id
 WHERE COALESCE(dc.dormant_accounts, 0) > 0 OR lt.last_transaction < '2024-03-01' OR lt.last_transaction IS NULL
 ORDER BY c.segment, c.customer_name`,
  },
  {
    id: 60,
    lesson: 'shipment_id tie-breaker in LEAD',
    naive: `WITH s AS (
  SELECT v.vessel_name, v.vessel_type, cs.departure_date, cs.destination_port,
         LEAD(cs.departure_date) OVER (PARTITION BY cs.vessel_id ORDER BY cs.departure_date) AS next_departure
    FROM cargo_shipments cs JOIN vessels v ON cs.vessel_id = v.vessel_id)
SELECT vessel_name, vessel_type, departure_date, destination_port, next_departure,
       next_departure - departure_date AS idle_days
  FROM s WHERE next_departure IS NOT NULL
 ORDER BY vessel_name, departure_date`,
    taught: `WITH s AS (
  SELECT v.vessel_name, v.vessel_type, cs.departure_date, cs.destination_port,
         LEAD(cs.departure_date) OVER (PARTITION BY cs.vessel_id ORDER BY cs.departure_date, cs.shipment_id) AS next_departure
    FROM cargo_shipments cs JOIN vessels v ON cs.vessel_id = v.vessel_id)
SELECT vessel_name, vessel_type, departure_date, destination_port, next_departure,
       next_departure - departure_date AS idle_days
  FROM s WHERE next_departure IS NOT NULL
 ORDER BY vessel_name, departure_date`,
  },
  {
    id: 73,
    lesson: 'transaction_id tie-breaker in ROW_NUMBER dedup',
    naive: `WITH ranked AS (
  SELECT t.account_id, c.customer_name, t.amount, t.transaction_date AS first_salary_date,
         ROW_NUMBER() OVER (PARTITION BY t.account_id ORDER BY t.transaction_date) AS rn
    FROM transactions t
    JOIN accounts a ON t.account_id = a.account_id
    JOIN customers c ON a.customer_id = c.customer_id
   WHERE t.merchant_category = 'Salary Credit')
SELECT account_id, customer_name, amount, first_salary_date FROM ranked WHERE rn = 1
 ORDER BY first_salary_date`,
    taught: `WITH ranked AS (
  SELECT t.account_id, c.customer_name, t.amount, t.transaction_date AS first_salary_date,
         ROW_NUMBER() OVER (PARTITION BY t.account_id ORDER BY t.transaction_date, t.transaction_id) AS rn
    FROM transactions t
    JOIN accounts a ON t.account_id = a.account_id
    JOIN customers c ON a.customer_id = c.customer_id
   WHERE t.merchant_category = 'Salary Credit')
SELECT account_id, customer_name, amount, first_salary_date FROM ranked WHERE rn = 1
 ORDER BY first_salary_date`,
  },
  {
    id: 76,
    lesson: 'date spine for a month with no shipments',
    naive: `SELECT TO_CHAR(departure_date, 'YYYY-MM') AS month,
       COUNT(*) AS shipments,
       ROUND(SUM(cargo_value_usd) / 1000000.0, 2) AS revenue_m_usd,
       'Active' AS status
  FROM cargo_shipments
 WHERE departure_date >= '2024-01-01' AND departure_date < '2024-07-01'
 GROUP BY month
 ORDER BY month`,
    taught: `WITH m AS (
  SELECT TO_CHAR(d, 'YYYY-MM') AS month
    FROM generate_series(DATE '2024-01-01', DATE '2024-06-01', INTERVAL '1 month') AS d),
r AS (
  SELECT TO_CHAR(departure_date, 'YYYY-MM') AS month, COUNT(*) AS n,
         ROUND(SUM(cargo_value_usd) / 1000000.0, 2) AS rev
    FROM cargo_shipments GROUP BY 1)
SELECT m.month,
       COALESCE(r.n, 0) AS shipments,
       COALESCE(r.rev, 0.00) AS revenue_m_usd,
       CASE WHEN r.month IS NULL THEN 'No shipments' ELSE 'Active' END AS status
  FROM m LEFT JOIN r ON m.month = r.month
 ORDER BY m.month`,
  },
  {
    id: 77,
    lesson: 'shipment_id tie-breaker in FIRST_VALUE/LAST_VALUE',
    naive: `WITH vd AS (
  SELECT v.vessel_id, v.vessel_name, v.vessel_type,
         COUNT(*) OVER (PARTITION BY v.vessel_id) AS voyage_count,
         FIRST_VALUE(s.origin_port) OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date) AS first_origin,
         LAST_VALUE(s.origin_port) OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date
           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_origin,
         ROW_NUMBER() OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date) AS rn
    FROM cargo_shipments s JOIN vessels v ON s.vessel_id = v.vessel_id)
SELECT vessel_id, vessel_name, vessel_type, voyage_count, first_origin, last_origin
  FROM vd WHERE rn = 1 ORDER BY vessel_id`,
    taught: `WITH vd AS (
  SELECT v.vessel_id, v.vessel_name, v.vessel_type,
         COUNT(*) OVER (PARTITION BY v.vessel_id) AS voyage_count,
         FIRST_VALUE(s.origin_port) OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id) AS first_origin,
         LAST_VALUE(s.origin_port) OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_origin,
         ROW_NUMBER() OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id) AS rn
    FROM cargo_shipments s JOIN vessels v ON s.vessel_id = v.vessel_id)
SELECT vessel_id, vessel_name, vessel_type, voyage_count, first_origin, last_origin
  FROM vd WHERE rn = 1 ORDER BY vessel_id`,
  },
];

describe.each(seededLessons)('level $id grades the $lesson', ({ id, naive, taught }) => {
  const grade = async (query: string) => {
    const level = levels.find((l) => l.id === id)!;
    const expected = await runReadOnlyQuery(db, level.solutionQuery);
    const user = await runReadOnlyQuery(db, query);
    const orderMatters = level.orderMatters ?? solutionRequiresOrder(level.solutionQuery);
    const orderKeys = orderMatters ? extractOrderKeyIndices(level.solutionQuery, expected.columns) : null;
    return compareResults(user, expected, orderMatters, orderKeys);
  };

  it('rejects the answer that skips the lesson', async () => {
    expect(await grade(naive)).not.toBeNull();
  });

  it('accepts the same answer with the lesson applied', async () => {
    expect(await grade(taught)).toBeNull();
  });
});
