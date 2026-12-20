import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { levels } from '@/data/levels';
import { createSeededDatabase, runReadOnlyQuery } from '@/lib/sqlRunner';

// Snapshots pin whatever a solution returns, right or wrong. These tests pin
// what each task *asks for*: the expected values come from the raw tables
// and the task text, never from the solution query.

let db: PGlite;

beforeAll(async () => {
  db = await createSeededDatabase();
});

type Row = Record<string, unknown>;

async function table(sql: string): Promise<Row[]> {
  const { columns, values } = await runReadOnlyQuery(db, sql);
  return values.map((v) => Object.fromEntries(columns.map((c, i) => [c, v[i]])));
}

const solution = (id: number) => table(levels.find((l) => l.id === id)!.solutionQuery);
const round = (x: number, dp: number) => Math.round(x * 10 ** dp) / 10 ** dp;
const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY_MS;

describe('level answers meet their task text', () => {
  it('31: running_total adds one account at a time, in the returned order', async () => {
    let total = 0;
    for (const row of await solution(31)) {
      total += row.balance as number;
      expect(row.running_total).toBeCloseTo(total, 2);
    }
  });

  it('32: ranks customers, one row each, by their summed balance', async () => {
    const accounts = await table('SELECT customer_id, balance FROM accounts');
    const customers = await table('SELECT customer_id, customer_name FROM customers');
    const totals = new Map<string, number>();
    for (const c of customers) {
      const sum = accounts
        .filter((a) => a.customer_id === c.customer_id)
        .reduce((s, a) => s + (a.balance as number), 0);
      if (accounts.some((a) => a.customer_id === c.customer_id)) totals.set(c.customer_name as string, sum);
    }
    const rows = await solution(32);
    expect(rows.map((r) => r.customer_name).sort()).toEqual([...totals.keys()].sort());
    for (const r of rows) expect(r.total_balance).toBeCloseTo(totals.get(r.customer_name as string)!, 2);
  });

  it('38: returns exactly the active accounts', async () => {
    const active = await table("SELECT account_id FROM accounts WHERE status = 'Active'");
    const rows = await solution(38);
    expect(rows.map((r) => r.account_id).sort()).toEqual(active.map((a) => a.account_id).sort());
  });

  it('40: customers with an active account and no Investment product', async () => {
    const accounts = await table(
      'SELECT a.customer_id, a.status, p.product_type FROM accounts a JOIN products p ON a.product_id = p.product_id'
    );
    const customers = await table('SELECT customer_id, customer_name FROM customers');
    const expected = customers
      .filter((c) => {
        const own = accounts.filter((a) => a.customer_id === c.customer_id);
        return own.some((a) => a.status === 'Active') && !own.some((a) => a.product_type === 'Investment');
      })
      .map((c) => c.customer_name)
      .sort();
    expect((await solution(40)).map((r) => r.customer_name).sort()).toEqual(expected);
  });

  it('47: rolling_30d sums debits dated within the 30 calendar days ending on the row date', async () => {
    const debits = await table(
      "SELECT TO_CHAR(transaction_date, 'YYYY-MM-DD') AS d, amount FROM transactions WHERE transaction_type = 'Debit'"
    );
    for (const row of await solution(47)) {
      const day = row.transaction_date as string;
      const window = debits.filter((t) => {
        const age = daysBetween(t.d as string, day);
        return age >= 0 && age <= 29;
      });
      const expected = round(window.reduce((s, t) => s + (t.amount as number), 0), 2);
      expect(row.rolling_30d).toBeCloseTo(expected, 2);
    }
  });

  it('56: revenue_7d_avg_usd is the 7-calendar-day revenue total divided by 7 (no-sailing days count as 0)', async () => {
    const daily = await table(
      "SELECT TO_CHAR(departure_date, 'YYYY-MM-DD') AS d, ROUND(SUM(cargo_value_usd), 0) AS revenue FROM cargo_shipments GROUP BY departure_date"
    );
    for (const row of await solution(56)) {
      const day = row.departure_date as string;
      const window = daily.filter((x) => {
        const age = daysBetween(x.d as string, day);
        return age >= 0 && age <= 6;
      });
      const mean = window.reduce((s, x) => s + (x.revenue as number), 0) / 7;
      expect(row.revenue_7d_avg_usd).toBeCloseTo(round(mean, 0), 0);
    }
  });

  it('75: flags SRM by chi-square against a 50/50 split at p < 0.001 (chi-square > 10.828, 1 df)', async () => {
    const groups = await table('SELECT ab_test_group, COUNT(*) AS n FROM customers GROUP BY ab_test_group');
    const total = groups.reduce((s, g) => s + (g.n as number), 0);
    const chi = groups.reduce((s, g) => s + ((g.n as number) - total / 2) ** 2 / (total / 2), 0);
    for (const row of await solution(75)) {
      expect(row.chi_square).toBeCloseTo(chi, 2);
      expect(row.srm_check).toBe(chi > 10.828 ? 'FAIL — SRM detected' : 'PASS');
    }
  });
});
