import type { Level } from '@/types';

export const expertLevels: Level[] = [
  // ============================================================
  // EXPERT BANKING (Levels 45–54)
  // Recursive CTEs, Advanced Windows, Multi-CTE Analysis
  // ============================================================

  {
    id: 45,
    title: 'Customer Lifetime Value Estimate',
    description: `Strategic Finance estimates Customer Lifetime Value (CLV) using a simplified formula:
\`LTV = total_balance × 0.015 + total_transacted × 0.001\`

Use two CTEs — one for account balances, one for transaction totals — then compute LTV.

Return \`customer_name\`, \`segment\`, \`total_balance\`, \`total_transacted\`, and \`estimated_ltv\` (2dp), ordered by estimated_ltv descending.

A customer with accounts but no transactions has no row in the transaction CTE, so the LEFT JOIN gives NULL. NULL in arithmetic makes the whole LTV NULL, and NULL sorts first under DESC. Use COALESCE(tt.total_transacted, 0): no transactions means 0 transacted, not unknown.`,
    hint: 'Define two CTEs: one summing balances per customer, one summing transaction amounts per customer. LEFT JOIN the transaction totals and wrap them in COALESCE(..., 0).',
    seedQuery: `WITH balance_totals AS (
  SELECT
    FROM accounts
   GROUP BY
),
tx_totals AS (
  SELECT
    FROM transactions t
    JOIN accounts a ON
   GROUP BY
)
SELECT
  FROM customers c
  JOIN balance_totals bt ON
  LEFT JOIN tx_totals tt ON
 ORDER BY `,
    solutionQuery: `WITH balance_totals AS (
  SELECT customer_id, SUM(balance) AS total_balance
    FROM accounts
   GROUP BY customer_id
),
tx_totals AS (
  SELECT a.customer_id, SUM(t.amount) AS total_transacted
    FROM transactions t
    JOIN accounts a ON t.account_id = a.account_id
   GROUP BY a.customer_id
)
SELECT c.customer_name,
       c.segment,
       ROUND(bt.total_balance, 2)                 AS total_balance,
       ROUND(COALESCE(tt.total_transacted, 0), 2) AS total_transacted,
       ROUND(bt.total_balance * 0.015
             + COALESCE(tt.total_transacted, 0) * 0.001, 2) AS estimated_ltv
  FROM customers c
  JOIN balance_totals bt ON c.customer_id = bt.customer_id
  LEFT JOIN tx_totals tt ON c.customer_id = tt.customer_id
 ORDER BY estimated_ltv DESC`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 46,
    title: 'Transaction Spike Detection',
    description: `Fraud Operations flags customers whose single largest transaction is more than 3× their personal average. Compute the anomaly ratio.

Return \`customer_name\`, \`segment\`, \`avg_transaction\`, \`largest_transaction\`, and \`anomaly_ratio\` (1dp) for customers meeting this threshold, ordered by anomaly_ratio descending.

Keep the average unrounded in the CTE and round only in the final SELECT. Testing the 3× threshold against a rounded average can let a borderline customer in or out.`,
    hint: 'Use a CTE to compute AVG and MAX per customer via a join chain, then filter WHERE max_tx > 3 * avg_tx in the outer query and round only for display.',
    seedQuery: `WITH spend_stats AS (
  SELECT
    FROM transactions t
    JOIN accounts a ON
   GROUP BY
)
SELECT
  FROM customers c
  JOIN spend_stats s ON
 WHERE
 ORDER BY `,
    solutionQuery: `WITH spend_stats AS (
  SELECT a.customer_id,
         AVG(t.amount) AS avg_tx,
         MAX(t.amount) AS max_tx
    FROM transactions t
    JOIN accounts a ON t.account_id = a.account_id
   GROUP BY a.customer_id
)
SELECT c.customer_name,
       c.segment,
       ROUND(s.avg_tx, 2)            AS avg_transaction,
       s.max_tx                      AS largest_transaction,
       ROUND(s.max_tx / s.avg_tx, 1) AS anomaly_ratio
  FROM customers c
  JOIN spend_stats s ON c.customer_id = s.customer_id
 WHERE s.max_tx > 3 * s.avg_tx
 ORDER BY anomaly_ratio DESC`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 47,
    title: 'Rolling 30-Day Debit Spend',
    description: `Treasury's liquidity desk monitors a rolling 30-day debit spend window to detect unusual cash outflow patterns.

Aggregate daily debit totals, then compute a 30-day rolling sum using a window frame. Return \`transaction_date\`, \`daily_amount\`, and \`rolling_30d\` (rounded to 2dp), ordered by date. Limit to 30 rows.

"30 days" is calendar time, not 30 rows. Days with no debits have no row, so ROWS BETWEEN 29 PRECEDING AND CURRENT ROW would reach back across 30 *trading* days, which can be far more than 30 calendar days. A RANGE frame measures distance in the ORDER BY value itself: RANGE BETWEEN INTERVAL '29 days' PRECEDING AND CURRENT ROW covers the current date and the 29 days before it, whatever rows exist.`,
    hint: 'GROUP BY transaction_date for daily_amount, then SUM(SUM(amount)) OVER (ORDER BY transaction_date RANGE BETWEEN INTERVAL \'29 days\' PRECEDING AND CURRENT ROW).',
    seedQuery: `SELECT transaction_date,
        AS daily_amount,
        AS rolling_30d
  FROM transactions
 WHERE
 GROUP BY transaction_date
 ORDER BY transaction_date
 LIMIT 30`,
    solutionQuery: `SELECT transaction_date,
       ROUND(SUM(amount), 2) AS daily_amount,
       ROUND(SUM(SUM(amount)) OVER (
         ORDER BY transaction_date
         RANGE BETWEEN INTERVAL '29 days' PRECEDING AND CURRENT ROW
       ), 2)                 AS rolling_30d
  FROM transactions
 WHERE transaction_type = 'Debit'
 GROUP BY transaction_date
 ORDER BY transaction_date
 LIMIT 30`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 48,
    title: 'Loan Amortisation Schedule (Recursive CTE)',
    description: `Using a recursive CTE, generate the first 12 months of the repayment schedule for Loan #1 (SGD 380,000 at 2.5% p.a.). The customer pays a fixed SGD 1,760 a month, a little above the 300-month amortising payment of SGD 1,704.74, so the loan pays down early.

Each month: add one month of interest (balance × 0.025 / 12), subtract the payment, and round the new balance to cents, as a bank ledger does. Rounding every step matters: rounding only at the end drifts by a cent or more within a year.

Return \`month_num\` and \`remaining_balance\` for months 1 through 12. Month 1 is the opening balance, before any payment.`,
    hint: 'Start the recursive CTE with month_num = 1 and balance = 380000, then each step: ROUND(balance * (1 + 0.025 / 12) - 1760, 2), rounding to cents every month. Stop at month_num < 12.',
    seedQuery: `WITH RECURSIVE schedule(month_num, balance) AS (
  SELECT 1, 380000.0
  UNION ALL
  SELECT month_num + 1,

    FROM schedule
   WHERE
)
SELECT month_num,
       balance AS remaining_balance
  FROM schedule`,
    solutionQuery: `WITH RECURSIVE schedule(month_num, balance) AS (
  SELECT 1, 380000.0
  UNION ALL
  SELECT month_num + 1,
         ROUND(balance * (1.0 + 0.025 / 12) - 1760.0, 2)
    FROM schedule
   WHERE month_num < 12
)
SELECT month_num,
       balance AS remaining_balance
  FROM schedule`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 49,
    title: 'Customer Acquisition Cohort Analysis',
    description: `Cohort analysis: group customers by the year they joined LCB, then measure total accounts opened and average balance per cohort.

Return \`cohort_year\`, \`customers_acquired\`, \`total_accounts\`, and \`avg_balance_per_customer\` (2dp), ordered by cohort_year.`,
    hint: 'Use TO_CHAR(join_date, \'YYYY\') to extract the cohort year, then aggregate with a join to accounts.',
    seedQuery: `WITH cohorts AS (
  SELECT customer_id,
          AS cohort_year
    FROM customers
)
SELECT
  FROM cohorts c
  JOIN accounts a ON
 GROUP BY
 ORDER BY `,
    solutionQuery: `WITH cohorts AS (
  SELECT customer_id,
         TO_CHAR(join_date, 'YYYY') AS cohort_year
    FROM customers
)
SELECT c.cohort_year,
       COUNT(DISTINCT c.customer_id)                            AS customers_acquired,
       COUNT(a.account_id)                                      AS total_accounts,
       ROUND(SUM(a.balance) / COUNT(DISTINCT c.customer_id), 2) AS avg_balance_per_customer
  FROM cohorts c
  JOIN accounts a ON c.customer_id = a.customer_id
 GROUP BY c.cohort_year
 ORDER BY c.cohort_year`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 50,
    title: 'Portfolio Risk Concentration',
    description: `The Board requires a risk concentration report: for each risk grade, show the loan count, total exposure, average rate, and its percentage of the overall portfolio.

Return \`risk_grade\`, \`loan_count\`, \`total_exposure\` (rounded), \`avg_rate\` (2dp), and \`portfolio_pct\` (1dp), ordered by risk_grade.

You need each grade's total and the grand total in the same row. A second query or CTE that sums the whole table again would scan loans twice. Instead, nest an aggregate inside a window: SUM(SUM(principal_amount)) OVER () adds up the per-grade sums across all groups, in the same pass. OVER () with nothing inside means "the whole result".

Divide the unrounded sums and round only the final percentage. Rounding the inputs first can shift the last digit.`,
    hint: 'GROUP BY risk_grade. portfolio_pct = ROUND(100.0 * SUM(principal_amount) / SUM(SUM(principal_amount)) OVER (), 1).',
    seedQuery: `SELECT risk_grade,
       COUNT(*)                        AS loan_count,
       ROUND(SUM(principal_amount), 0) AS total_exposure,
       ROUND(AVG(interest_rate), 2)    AS avg_rate,
        AS portfolio_pct
  FROM loans
 GROUP BY
 ORDER BY `,
    solutionQuery: `SELECT risk_grade,
       COUNT(*)                        AS loan_count,
       ROUND(SUM(principal_amount), 0) AS total_exposure,
       ROUND(AVG(interest_rate), 2)    AS avg_rate,
       ROUND(100.0 * SUM(principal_amount)
             / SUM(SUM(principal_amount)) OVER (), 1) AS portfolio_pct
  FROM loans
 GROUP BY risk_grade
 ORDER BY risk_grade`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 51,
    title: 'Customer Churn Risk Signals',
    description: `Retention Analytics flags customers showing churn signals: they have at least one Dormant account, their last transaction was before March 2024, or they have no transactions at all.

The last rule is easy to drop. A customer with no transactions has no row in last_tx, so the LEFT JOIN leaves last_transaction NULL, and NULL < '2024-03-01' is not true. Test for it with IS NULL.

Use two CTEs (last_tx and dormant_check) and a LEFT JOIN to combine signals.

Return \`customer_name\`, \`segment\`, \`join_date\`, \`last_transaction\`, and \`dormant_accounts\`, ordered by segment then customer_name.`,
    hint: 'CTE 1: MAX transaction date per customer. CTE 2: COUNT dormant accounts per customer. LEFT JOIN both to customers and keep rows WHERE dormant count > 0 OR last_transaction < \'2024-03-01\' OR last_transaction IS NULL.',
    seedQuery: `WITH last_tx AS (
  SELECT
    FROM transactions t
    JOIN accounts a ON
   GROUP BY
),
dormant_check AS (
  SELECT
    FROM accounts
   WHERE
   GROUP BY
)
SELECT
  FROM customers c
  LEFT JOIN last_tx       lt ON
  LEFT JOIN dormant_check dc ON
 WHERE
 ORDER BY `,
    solutionQuery: `WITH last_tx AS (
  SELECT a.customer_id,
         MAX(t.transaction_date) AS last_transaction
    FROM transactions t
    JOIN accounts a ON t.account_id = a.account_id
   GROUP BY a.customer_id
),
dormant_check AS (
  SELECT customer_id,
         COUNT(*) AS dormant_accounts
    FROM accounts
   WHERE status = 'Dormant'
   GROUP BY customer_id
)
SELECT c.customer_name,
       c.segment,
       c.join_date,
       lt.last_transaction,
       COALESCE(dc.dormant_accounts, 0) AS dormant_accounts
  FROM customers c
  LEFT JOIN last_tx       lt ON c.customer_id = lt.customer_id
  LEFT JOIN dormant_check dc ON c.customer_id = dc.customer_id
 WHERE COALESCE(dc.dormant_accounts, 0) > 0
    OR lt.last_transaction < '2024-03-01'
    OR lt.last_transaction IS NULL
 ORDER BY c.segment, c.customer_name`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 52,
    title: 'Total Interest Income Projection',
    description: `Finance needs the projected total interest income for all active loans using the simple interest formula:
\`total_interest = principal × rate / 100 / 12 × term_months\`

Return \`loan_id\`, \`customer_name\`, \`principal_amount\`, \`interest_rate\`, \`term_months\`, \`total_interest\` (2dp), and \`total_repayment\` (2dp), ordered by total_interest descending. Limit 10.`,
    hint: 'Calculate total_interest as ROUND(principal * rate / 100.0 / 12 * term_months, 2) and total_repayment as principal + that value.',
    seedQuery: `SELECT
  FROM loans l
  JOIN customers c ON
 WHERE
 ORDER BY
 LIMIT 10`,
    solutionQuery: `SELECT l.loan_id,
       c.customer_name,
       l.principal_amount,
       l.interest_rate,
       l.term_months,
       ROUND(l.principal_amount * l.interest_rate / 100.0 / 12 * l.term_months, 2) AS total_interest,
       ROUND(l.principal_amount + l.principal_amount * l.interest_rate / 100.0 / 12 * l.term_months, 2) AS total_repayment
  FROM loans l
  JOIN customers c ON l.customer_id = c.customer_id
 WHERE l.status = 'Active'
 ORDER BY total_interest DESC
 LIMIT 10`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 53,
    title: 'Transaction Anomaly Z-Score',
    description: `Advanced fraud detection: compute a Z-score for each transaction relative to its account's mean and population standard deviation. Flag those with an absolute Z-score > 1.5.

z = (amount − account mean) / account standard deviation

Use window functions so each transaction row carries its account's statistics in one pass, with no join back to the table: AVG(amount) OVER w and STDDEV_POP(amount) OVER w, with WINDOW w AS (PARTITION BY account_id). Use the built-in STDDEV_POP rather than hand-rolling SQRT(AVG(x²) − AVG(x)²): the identity loses precision in floating point when values are large and close together. Skip accounts whose standard deviation is 0 (all amounts equal), where z is undefined.

Return \`transaction_id\`, \`account_id\`, \`amount\`, \`merchant_category\`, \`account_avg\` (2dp), and \`z_score\` (2dp), ordered by z_score descending. Limit 15.`,
    hint: 'CTE: SELECT the transaction columns plus AVG(amount) OVER w AS avg_amt, STDDEV_POP(amount) OVER w AS sd_amt FROM transactions WINDOW w AS (PARTITION BY account_id). Outer: WHERE sd_amt > 0 AND ABS(amount - avg_amt) > 1.5 * sd_amt, z_score = ROUND((amount - avg_amt) / sd_amt, 2).',
    seedQuery: `WITH account_stats AS (
  SELECT transaction_id,
         account_id,
         amount,
         merchant_category,
          OVER w AS avg_amt,
          OVER w AS sd_amt
    FROM transactions
  WINDOW w AS ( )
)
SELECT
  FROM account_stats
 WHERE
 ORDER BY
 LIMIT 15`,
    solutionQuery: `WITH account_stats AS (
  SELECT transaction_id,
         account_id,
         amount,
         merchant_category,
         AVG(amount)        OVER w AS avg_amt,
         STDDEV_POP(amount) OVER w AS sd_amt
    FROM transactions
  WINDOW w AS (PARTITION BY account_id)
)
SELECT transaction_id,
       account_id,
       amount,
       merchant_category,
       ROUND(avg_amt, 2)                     AS account_avg,
       ROUND((amount - avg_amt) / sd_amt, 2) AS z_score
  FROM account_stats
 WHERE sd_amt > 0
   AND ABS(amount - avg_amt) > 1.5 * sd_amt
 ORDER BY z_score DESC
 LIMIT 15`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 54,
    title: 'LCB Executive Dashboard',
    description: `The CEO requests a single-row summary KPI dashboard for the Board pack. Compute all key metrics in one query.

Return these columns:
- \`total_customers\`
- \`active_accounts\`
- \`total_deposits_sgd\` — balance of active accounts (rounded)
- \`total_loans_sgd\` — principal of active loans (rounded)
- \`net_position_sgd\` (deposits minus loans, rounded)
- \`june_transactions\` — transactions dated in June 2024
- \`salary_inflow_sgd\` (rounded)

Read each table once. Write one single-row CTE per table, then CROSS JOIN them: each CTE returns one row, so the join yields exactly one row. When one table feeds two KPIs with different conditions, use FILTER: COUNT(*) FILTER (WHERE ...) and SUM(amount) FILTER (WHERE ...) aggregate different subsets in the same scan. A scalar subquery per KPI would also work, and the checker accepts it, but it rescans a table for every column.

Two details matter in a Board pack. Bound June on both sides (>= '2024-06-01' AND < '2024-07-01'), so July data can't leak in later. Compute net position from the unrounded totals and round once: ROUND(a − b) can differ from ROUND(a) − ROUND(b).`,
    hint: 'CTEs: customer_kpis (COUNT(*) FROM customers), deposit_kpis (COUNT(*), SUM(balance) FROM accounts WHERE status = \'Active\'), loan_kpis (SUM(principal_amount) FROM loans WHERE status = \'Active\'), transaction_kpis (COUNT(*) FILTER (WHERE June) and SUM(amount) FILTER (WHERE merchant_category = \'Salary Credit\')). CROSS JOIN all four and round in the final SELECT.',
    seedQuery: `WITH customer_kpis AS (
  SELECT  AS total_customers
    FROM customers
),
deposit_kpis AS (
  SELECT  AS active_accounts,
          AS total_deposits
    FROM accounts
   WHERE
),
loan_kpis AS (
  SELECT  AS total_loans
    FROM loans
   WHERE
),
transaction_kpis AS (
  SELECT COUNT(*)    FILTER (WHERE  ) AS june_transactions,
         SUM(amount) FILTER (WHERE  ) AS salary_inflow
    FROM transactions
)
SELECT
  FROM customer_kpis ck
 CROSS JOIN deposit_kpis dk
 CROSS JOIN loan_kpis lk
 CROSS JOIN transaction_kpis tk`,
    solutionQuery: `WITH customer_kpis AS (
  SELECT COUNT(*) AS total_customers
    FROM customers
),
deposit_kpis AS (
  SELECT COUNT(*)     AS active_accounts,
         SUM(balance) AS total_deposits
    FROM accounts
   WHERE status = 'Active'
),
loan_kpis AS (
  SELECT SUM(principal_amount) AS total_loans
    FROM loans
   WHERE status = 'Active'
),
transaction_kpis AS (
  SELECT COUNT(*)    FILTER (WHERE transaction_date >= DATE '2024-06-01'
                               AND transaction_date <  DATE '2024-07-01') AS june_transactions,
         SUM(amount) FILTER (WHERE merchant_category = 'Salary Credit')   AS salary_inflow
    FROM transactions
)
SELECT ck.total_customers,
       dk.active_accounts,
       ROUND(dk.total_deposits, 0)                  AS total_deposits_sgd,
       ROUND(lk.total_loans, 0)                     AS total_loans_sgd,
       ROUND(dk.total_deposits - lk.total_loans, 0) AS net_position_sgd,
       tk.june_transactions,
       ROUND(tk.salary_inflow, 0)                   AS salary_inflow_sgd
  FROM customer_kpis ck
 CROSS JOIN deposit_kpis dk
 CROSS JOIN loan_kpis lk
 CROSS JOIN transaction_kpis tk`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // MARITIME TRADE FINANCE EXPERT (Levels 55–63)
  // Complex analytics: UNION ALL, multi-CTE, advanced window functions
  // ============================================================

  {
    id: 55,
    title: 'Port Throughput Analysis',
    description: `Strategic Planning wants to know which ports handle the most LCB-financed cargo — combining both origin and destination appearances in a single report.

Use two CTEs: one combining origin and destination ports via \`UNION ALL\`, another aggregating by port. Then rank ports by \`total_cargo_value\` using \`RANK() OVER\`.

Return \`port\`, \`shipment_count\`, \`total_cargo_value\`, and \`cargo_rank\`, ordered by \`total_cargo_value\` descending.`,
    hint: 'CTE 1: UNION ALL of (origin_port, cargo_value_usd) and (destination_port, cargo_value_usd). CTE 2: GROUP BY port. Outer: RANK() OVER (ORDER BY total_cargo_value DESC).',
    seedQuery: `WITH port_activity AS (
  SELECT  AS port, cargo_value_usd FROM cargo_shipments
  UNION ALL
  SELECT  AS port, cargo_value_usd FROM cargo_shipments
),
port_totals AS (
  SELECT port,
         COUNT(*)                          AS shipment_count,
         ROUND(SUM(cargo_value_usd), 0)    AS total_cargo_value
    FROM port_activity
   GROUP BY port
)
SELECT port, shipment_count, total_cargo_value,
        AS cargo_rank
  FROM port_totals
 ORDER BY `,
    solutionQuery: `WITH port_activity AS (
  SELECT origin_port      AS port, cargo_value_usd FROM cargo_shipments
  UNION ALL
  SELECT destination_port AS port, cargo_value_usd FROM cargo_shipments
),
port_totals AS (
  SELECT port,
         COUNT(*)                       AS shipment_count,
         ROUND(SUM(cargo_value_usd), 0) AS total_cargo_value
    FROM port_activity
   GROUP BY port
)
SELECT port,
       shipment_count,
       total_cargo_value,
       RANK() OVER (ORDER BY total_cargo_value DESC) AS cargo_rank
  FROM port_totals
 ORDER BY total_cargo_value DESC`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // SENIOR DS PATTERNS (Levels 56–57)
  // Moving average with explicit window frame; top-N per group
  // ============================================================

  {
    id: 56,
    title: 'Voyage Revenue 7-Day Moving Average',
    description: `Treasury's Risk desk needs a 7-day moving average of daily cargo revenue to smooth out scheduling noise and spot revenue trends.

Step 1: Use a CTE to compute \`daily_revenue_usd\` by grouping \`cargo_shipments\` by \`departure_date\`.
Step 2: Sum it over the current departure date and the 6 calendar days before it, then divide by 7: \`SUM(daily_revenue_usd) OVER (ORDER BY departure_date RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW) / 7.0\`.

Return \`departure_date\`, \`daily_revenue_usd\`, and \`revenue_7d_avg_usd\` (rounded to 0 dp), ordered by \`departure_date\`.

Ships don't sail every day, so most dates have no row. ROWS BETWEEN 6 PRECEDING AND CURRENT ROW would reach back 7 *departure dates*, which here can span weeks. RANGE measures the distance in dates, so the window covers exactly 7 calendar days. Divide the sum by 7, not with AVG: AVG divides by the number of rows in the window, i.e. sailing days, which overstates a daily average whenever some days had no sailings. A day with no sailing earned 0.`,
    hint: 'WITH daily AS (SELECT departure_date, ROUND(SUM(cargo_value_usd), 0) AS daily_revenue_usd FROM cargo_shipments GROUP BY departure_date), then ROUND(SUM(daily_revenue_usd) OVER (ORDER BY departure_date RANGE BETWEEN INTERVAL \'6 days\' PRECEDING AND CURRENT ROW) / 7.0, 0).',
    seedQuery: `WITH daily AS (
  SELECT departure_date,
         ROUND(SUM(cargo_value_usd), 0) AS daily_revenue_usd
    FROM cargo_shipments
   GROUP BY
)
SELECT departure_date,
       daily_revenue_usd,
        AS revenue_7d_avg_usd
  FROM daily
 ORDER BY departure_date`,
    solutionQuery: `WITH daily AS (
  SELECT departure_date,
         ROUND(SUM(cargo_value_usd), 0) AS daily_revenue_usd
    FROM cargo_shipments
   GROUP BY departure_date
)
SELECT departure_date,
       daily_revenue_usd,
       ROUND(SUM(daily_revenue_usd) OVER (
         ORDER BY departure_date
         RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW
       ) / 7.0, 0) AS revenue_7d_avg_usd
  FROM daily
 ORDER BY departure_date`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 57,
    title: 'Top-2 Voyages per Cargo Type',
    description: `The Fleet Analytics team wants to spotlight the two highest-value voyages for every cargo category — a classic top-N-per-group pattern used in product analytics and portfolio reporting.

Use a CTE with \`DENSE_RANK() OVER (PARTITION BY cargo_type ORDER BY cargo_value_usd DESC)\`, join to \`vessels\` for the vessel name, then filter in the outer query where \`revenue_rank <= 2\`.

Return \`cargo_type\`, \`vessel_name\`, \`cargo_value_usd\`, \`departure_date\`, and \`revenue_rank\`, ordered by \`cargo_type\` then \`revenue_rank\`.`,
    hint: 'CTE: JOIN cargo_shipments s to vessels v ON vessel_id, compute DENSE_RANK() OVER (PARTITION BY s.cargo_type ORDER BY s.cargo_value_usd DESC) AS revenue_rank. Outer query: SELECT ... WHERE revenue_rank <= 2.',
    seedQuery: `WITH ranked_voyages AS (
  SELECT s.shipment_id,
         v.vessel_name,
         s.cargo_type,
         s.cargo_value_usd,
         s.departure_date,
         DENSE_RANK() OVER (
           PARTITION BY
               ORDER BY
         ) AS revenue_rank
    FROM cargo_shipments s
    JOIN vessels v ON
)
SELECT cargo_type, vessel_name, cargo_value_usd, departure_date, revenue_rank
  FROM ranked_voyages
 WHERE
 ORDER BY cargo_type, revenue_rank`,
    solutionQuery: `WITH ranked_voyages AS (
  SELECT s.shipment_id,
         v.vessel_name,
         s.cargo_type,
         s.cargo_value_usd,
         s.departure_date,
         DENSE_RANK() OVER (
           PARTITION BY s.cargo_type
               ORDER BY s.cargo_value_usd DESC
         ) AS revenue_rank
    FROM cargo_shipments s
    JOIN vessels v ON s.vessel_id = v.vessel_id
)
SELECT cargo_type,
       vessel_name,
       cargo_value_usd,
       departure_date,
       revenue_rank
  FROM ranked_voyages
 WHERE revenue_rank <= 2
 ORDER BY cargo_type, revenue_rank`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // SENIOR DS PATTERNS (Levels 58–59)
  // A/B test conversion analysis; LAG-based MoM revenue growth
  // ============================================================

  {
    id: 58,
    title: 'Digital Onboarding A/B Test: Conversion Analysis',
    description: `LCB's Digital Banking team ran a controlled experiment on a new onboarding flow.
Customers in ab_test_group = 'A' received the redesigned digital UI; group 'B' saw the original.

The conversion metric is account activation: any customer who opened at least one account with opened_date ≥ '2022-01-01' (the test launch date).

Compute per group:
  • total_customers — COUNT DISTINCT customer_id from customers
  • converted — COUNT DISTINCT customer_id who have a qualifying account
  • conversion_rate_pct — ROUND to 1 dp

Use a LEFT JOIN to accounts so customers with no qualifying account are still counted in the denominator.

Return ab_test_group, total_customers, converted, conversion_rate_pct, ordered by ab_test_group.`,
    hint: "LEFT JOIN accounts a ON a.customer_id = c.customer_id, GROUP BY c.ab_test_group. Use COUNT(DISTINCT CASE WHEN a.opened_date >= '2022-01-01' THEN c.customer_id END) for converted, then divide by COUNT(DISTINCT c.customer_id) for the rate.",
    seedQuery: `SELECT
  c.ab_test_group,
  COUNT(DISTINCT c.customer_id)                                     AS total_customers,
  COUNT(DISTINCT CASE WHEN  THEN c.customer_id END)                 AS converted,
  ROUND(100.0 *  /  , 1)                                            AS conversion_rate_pct
FROM customers c
LEFT JOIN  ON a.customer_id = c.customer_id
GROUP BY c.ab_test_group
ORDER BY c.ab_test_group`,
    solutionQuery: `SELECT
  c.ab_test_group,
  COUNT(DISTINCT c.customer_id) AS total_customers,
  COUNT(DISTINCT CASE WHEN a.opened_date >= '2022-01-01' THEN c.customer_id END) AS converted,
  ROUND(
    100.0 * COUNT(DISTINCT CASE WHEN a.opened_date >= '2022-01-01' THEN c.customer_id END)
          / COUNT(DISTINCT c.customer_id),
    1
  ) AS conversion_rate_pct
FROM customers c
LEFT JOIN accounts a ON a.customer_id = c.customer_id
GROUP BY c.ab_test_group
ORDER BY c.ab_test_group`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 59,
    title: 'Month-over-Month Cargo Revenue Growth (LAG)',
    description: `The CFO's dashboard needs a monthly revenue trend for the cargo fleet with explicit month-on-month percentage change.

Step 1 — CTE 'monthly': GROUP cargo_shipments by TO_CHAR(departure_date, 'YYYY-MM'), compute monthly_revenue_usd = ROUND(SUM(cargo_value_usd), 0).
Step 2 — CTE 'with_lag': apply LAG(monthly_revenue_usd) OVER (ORDER BY month) as prev_month_revenue_usd.
Step 3 — Outer SELECT: compute mom_growth_pct = ROUND(100.0 * (monthly_revenue_usd - prev_month_revenue_usd) / NULLIF(prev_month_revenue_usd, 0), 1). NULLIF turns a zero prior month into NULL, so the division can never fail.

Return month, monthly_revenue_usd, prev_month_revenue_usd, mom_growth_pct, ordered by month.
(The first row will have NULL for prev_month_revenue_usd and mom_growth_pct — that is correct.)`,
    hint: 'Two CTEs: first aggregates by month, second adds LAG(...) OVER (ORDER BY month). The outer query computes 100.0 * (current - prev) / NULLIF(prev, 0) for the growth rate.',
    seedQuery: `WITH monthly AS (
  SELECT TO_CHAR(departure_date, 'YYYY-MM') AS month,
         ROUND(SUM(cargo_value_usd), 0)     AS monthly_revenue_usd
    FROM cargo_shipments
   GROUP BY
),
with_lag AS (
  SELECT month,
         monthly_revenue_usd,
         LAG(monthly_revenue_usd) OVER (ORDER BY ) AS prev_month_revenue_usd
    FROM monthly
)
SELECT month, monthly_revenue_usd, prev_month_revenue_usd,
       ROUND(100.0 * (monthly_revenue_usd - prev_month_revenue_usd) / NULLIF(  ), 1) AS mom_growth_pct
  FROM with_lag
 ORDER BY month`,
    solutionQuery: `WITH monthly AS (
  SELECT TO_CHAR(departure_date, 'YYYY-MM') AS month,
         ROUND(SUM(cargo_value_usd), 0)     AS monthly_revenue_usd
    FROM cargo_shipments
   GROUP BY TO_CHAR(departure_date, 'YYYY-MM')
),
with_lag AS (
  SELECT month,
         monthly_revenue_usd,
         LAG(monthly_revenue_usd) OVER (ORDER BY month) AS prev_month_revenue_usd
    FROM monthly
)
SELECT month,
       monthly_revenue_usd,
       prev_month_revenue_usd,
       ROUND(100.0 * (monthly_revenue_usd - prev_month_revenue_usd) / NULLIF(prev_month_revenue_usd, 0), 1) AS mom_growth_pct
  FROM with_lag
 ORDER BY month`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // SENIOR DS PATTERNS (Levels 60–61)
  // LEAD look-ahead; window-based median (ROW_NUMBER + COUNT)
  // ============================================================

  {
    id: 60,
    title: 'Vessel Maintenance Window Planner (LEAD)',
    description: `Port Operations needs to identify idle periods between consecutive voyages for each vessel — the windows when dry-dock maintenance or crew rotations can be scheduled.

For every vessel with multiple voyages, show where each voyage was headed and the gap in days between its departure and the vessel's next departure.

Use LEAD() in a CTE to look ahead to the next departure_date within the same vessel_id, ordered by departure_date. A vessel can depart twice on one date, so add shipment_id as a tie-breaker; without it, which of the two voyages gets the 0-day gap is arbitrary. In the outer query, compute idle_days by subtracting departure_date from the next departure, and filter out rows with no next departure. In PostgreSQL, subtracting one DATE from another gives whole days.

Return \`vessel_name\`, \`vessel_type\`, \`departure_date\`, \`destination_port\`, \`next_departure\`, and \`idle_days\` (integer), ordered by vessel_name then departure_date.`,
    hint: 'CTE: LEAD(departure_date) OVER (PARTITION BY vessel_id ORDER BY departure_date, shipment_id) AS next_departure; shipment_id breaks the tie when a vessel departs twice on one date. Outer: next_departure - departure_date AS idle_days, WHERE next_departure IS NOT NULL.',
    seedQuery: `WITH vessel_schedule AS (
  SELECT v.vessel_name,
         v.vessel_type,
         cs.departure_date,
         cs.destination_port,
         LEAD(cs.departure_date) OVER (
           PARTITION BY cs.vessel_id
           ORDER BY cs.departure_date, cs.shipment_id
         ) AS next_departure
    FROM cargo_shipments cs
    JOIN vessels v ON cs.vessel_id = v.vessel_id
)
SELECT vessel_name,
       vessel_type,
       departure_date,
       destination_port,
       next_departure,
        AS idle_days
  FROM vessel_schedule
 WHERE
 ORDER BY vessel_name, departure_date`,
    solutionQuery: `WITH vessel_schedule AS (
  SELECT v.vessel_name,
         v.vessel_type,
         cs.departure_date,
         cs.destination_port,
         LEAD(cs.departure_date) OVER (
           PARTITION BY cs.vessel_id
           ORDER BY cs.departure_date, cs.shipment_id
         ) AS next_departure
    FROM cargo_shipments cs
    JOIN vessels v ON cs.vessel_id = v.vessel_id
)
SELECT vessel_name,
       vessel_type,
       departure_date,
       destination_port,
       next_departure,
       next_departure - departure_date AS idle_days
  FROM vessel_schedule
 WHERE next_departure IS NOT NULL
 ORDER BY vessel_name, departure_date`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 61,
    title: 'Segment Balance Median (Window-Based)',
    description: `Risk Analytics wants the median account balance per customer segment. Unlike the mean, the median resists distortion from ultra-high-net-worth Private Banking clients.

PostgreSQL has a built-in for this: PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY balance). It returns double precision, so cast it with ::numeric before ROUND. The game accepts it, but this level teaches the window-based median, which works in any SQL dialect. Assign a rank to each account within its segment using ROW_NUMBER() OVER (PARTITION BY segment ORDER BY balance), then count group size with COUNT(*) OVER (PARTITION BY segment). The middle row(s) satisfy rn IN ((cnt+1)/2, (cnt+2)/2); taking AVG of those rows gives the median for both odd and even group sizes.

Return \`segment\` and \`median_balance\` (2dp), ordered by \`median_balance\` descending.`,
    hint: 'CTE: JOIN accounts to customers, compute ROW_NUMBER() OVER (PARTITION BY c.segment ORDER BY a.balance) AS rn and COUNT(*) OVER (PARTITION BY c.segment) AS cnt. Outer: WHERE rn IN ((cnt+1)/2, (cnt+2)/2), GROUP BY segment, SELECT ROUND(AVG(balance),2) AS median_balance.',
    seedQuery: `WITH ranked AS (
  SELECT c.segment,
         a.balance,
         ROW_NUMBER() OVER (PARTITION BY c.segment ORDER BY a.balance) AS rn,
         COUNT(*)     OVER (PARTITION BY c.segment)                    AS cnt
    FROM accounts a
    JOIN customers c ON a.customer_id = c.customer_id
)
SELECT segment,
        AS median_balance
  FROM ranked
 WHERE rn IN (     ,     )
 GROUP BY segment
 ORDER BY median_balance DESC`,
    solutionQuery: `WITH ranked AS (
  SELECT c.segment,
         a.balance,
         ROW_NUMBER() OVER (PARTITION BY c.segment ORDER BY a.balance) AS rn,
         COUNT(*)     OVER (PARTITION BY c.segment)                    AS cnt
    FROM accounts a
    JOIN customers c ON a.customer_id = c.customer_id
)
SELECT segment,
       ROUND(AVG(balance), 2) AS median_balance
  FROM ranked
 WHERE rn IN ((cnt + 1) / 2, (cnt + 2) / 2)
 GROUP BY segment
 ORDER BY median_balance DESC`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // SENIOR DS PATTERNS (Levels 62–63)
  // Conditional aggregation pivot; rolling population std-dev
  // ============================================================

  {
    id: 62,
    title: 'Monthly Payment Channel Mix (Pivot)',
    description: `The Digital Banking team wants to track the monthly transaction count per payment channel — a pivot table that reveals the shift from branch and ATM to digital channels.

Use conditional aggregation: for each month, count how many transactions used each of five key channels: PayNow, FAST, GIRO, Card, and ATM.

Return \`month\` (YYYY-MM), \`paynow\`, \`fast\`, \`giro\`, \`card\`, and \`atm\` (all as integers), ordered by \`month\`.

This is the standard SQL pivot pattern. PostgreSQL has no PIVOT keyword, so you pivot with \`COUNT(CASE WHEN channel = '...' THEN 1 END)\` inside a GROUP BY. PostgreSQL also accepts the shorter \`COUNT(*) FILTER (WHERE channel = '...')\`.`,
    hint: 'Use COUNT(CASE WHEN channel = \'PayNow\' THEN 1 END) AS paynow (and similar) inside GROUP BY TO_CHAR(transaction_date, \'YYYY-MM\').',
    seedQuery: `SELECT TO_CHAR(transaction_date, 'YYYY-MM') AS month,
       COUNT(CASE WHEN channel =        THEN 1 END) AS paynow,
       COUNT(CASE WHEN channel =        THEN 1 END) AS fast,
       COUNT(CASE WHEN channel =        THEN 1 END) AS giro,
       COUNT(CASE WHEN channel =        THEN 1 END) AS card,
       COUNT(CASE WHEN channel =        THEN 1 END) AS atm
  FROM transactions
 GROUP BY
 ORDER BY month`,
    solutionQuery: `SELECT TO_CHAR(transaction_date, 'YYYY-MM')           AS month,
       COUNT(CASE WHEN channel = 'PayNow' THEN 1 END) AS paynow,
       COUNT(CASE WHEN channel = 'FAST'   THEN 1 END) AS fast,
       COUNT(CASE WHEN channel = 'GIRO'   THEN 1 END) AS giro,
       COUNT(CASE WHEN channel = 'Card'   THEN 1 END) AS card,
       COUNT(CASE WHEN channel = 'ATM'    THEN 1 END) AS atm
  FROM transactions
 GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')
 ORDER BY month`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 63,
    title: 'Cargo Revenue Rolling 3-Month Volatility',
    description: `Risk Management wants to quantify how much monthly cargo revenue varies over rolling 3-month windows — a measure of freight-market volatility that informs hedging decisions.

Use a CTE to aggregate total monthly cargo revenue (in USD millions, 2dp). In the outer query, use a \`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW\` window to produce both a 3-month moving average and a 3-month rolling volatility (population standard deviation).

PostgreSQL aggregate functions also work as window functions, so \`STDDEV_POP(x) OVER w\` gives the rolling volatility directly. Name the window once with a \`WINDOW w AS (...)\` clause instead of repeating it.

Return \`month\`, \`revenue_musd\`, \`moving_avg\` (2dp), and \`rolling_3m_vol\` (2dp, population std dev), ordered by \`month\`.

For dialects without a standard-deviation function, the same number comes from the identity σ = SQRT( AVG(x²) − AVG(x)² ).`,
    hint: 'CTE: GROUP BY TO_CHAR(departure_date, \'YYYY-MM\'), SUM(cargo_value_usd)/1e6. Outer: ROUND(AVG(revenue_musd) OVER w, 2) and ROUND(STDDEV_POP(revenue_musd) OVER w, 2), with WINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW).',
    seedQuery: `WITH monthly AS (
  SELECT TO_CHAR(departure_date, 'YYYY-MM')          AS month,
         ROUND(SUM(cargo_value_usd) / 1000000.0, 2) AS revenue_musd
    FROM cargo_shipments
   GROUP BY TO_CHAR(departure_date, 'YYYY-MM')
)
SELECT month,
       revenue_musd,
       ROUND(     OVER w, 2) AS moving_avg,
       ROUND(     OVER w, 2) AS rolling_3m_vol
  FROM monthly
WINDOW w AS (ORDER BY month ROWS BETWEEN     PRECEDING AND CURRENT ROW)
 ORDER BY month`,
    solutionQuery: `WITH monthly AS (
  SELECT TO_CHAR(departure_date, 'YYYY-MM')          AS month,
         ROUND(SUM(cargo_value_usd) / 1000000.0, 2) AS revenue_musd
    FROM cargo_shipments
   GROUP BY TO_CHAR(departure_date, 'YYYY-MM')
)
SELECT month,
       revenue_musd,
       ROUND(AVG(revenue_musd) OVER w, 2)        AS moving_avg,
       ROUND(STDDEV_POP(revenue_musd) OVER w, 2) AS rolling_3m_vol
  FROM monthly
WINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
 ORDER BY month`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // SENIOR DS PATTERNS (Levels 64–65)
  // NTILE portfolio tranching; running cumulative cash-flow balance
  // ============================================================

  {
    id: 64,
    title: 'Loan Book Risk Tranching (NTILE)',
    description: `LCB's Credit Risk team must divide the loan portfolio into four equal-sized tranches by principal exposure — a regulatory requirement for capital adequacy reporting (Basel III / MAS Notice 637).

Use \`NTILE(4) OVER (ORDER BY principal_amount DESC, loan_id)\` in a CTE to assign each loan to a tranche (1 = largest exposure, 4 = smallest). NTILE splits by row position, so two loans with the same principal on a tranche boundary could land in either tranche; loan_id fixes the order. In the outer query, aggregate per tranche:

- \`loan_count\` — number of loans in the tranche
- \`avg_principal\` — average principal, rounded to the nearest dollar
- \`avg_rate_pct\` — average interest rate, rounded to 2 dp
- \`total_exposure\` — sum of principal, rounded to the nearest dollar
- \`default_count\` — number of loans with status \`'Default'\`

Order by \`tranche\`.

This NTILE bucketing pattern is the standard approach for portfolio segmentation at sovereign wealth funds, investment banks, and insurance firms — used whenever you need equal-count bins rather than equal-width intervals.`,
    hint: "CTE: SELECT loan_id, principal_amount, interest_rate, status, NTILE(4) OVER (ORDER BY principal_amount DESC, loan_id) AS tranche FROM loans. Outer: GROUP BY tranche, use ROUND(AVG(...), 0) for principal, ROUND(AVG(...), 2) for rate, SUM(CASE WHEN status='Default' THEN 1 ELSE 0 END) for default_count.",
    seedQuery: `WITH tranches AS (
  SELECT loan_id,
         principal_amount,
         interest_rate,
         status,
         NTILE( ) OVER (ORDER BY principal_amount DESC, loan_id) AS tranche
    FROM loans
)
SELECT tranche,
       COUNT(*)                                              AS loan_count,
       ROUND(AVG(principal_amount), 0)                      AS avg_principal,
       ROUND(AVG(interest_rate), 2)                         AS avg_rate_pct,
       ROUND(SUM(principal_amount), 0)                      AS total_exposure,
       SUM(CASE WHEN status =         THEN 1 ELSE 0 END)    AS default_count
  FROM tranches
 GROUP BY
 ORDER BY tranche`,
    solutionQuery: `WITH tranches AS (
  SELECT loan_id,
         principal_amount,
         interest_rate,
         status,
         NTILE(4) OVER (ORDER BY principal_amount DESC, loan_id) AS tranche
    FROM loans
)
SELECT tranche,
       COUNT(*)                                                    AS loan_count,
       ROUND(AVG(principal_amount), 0)                            AS avg_principal,
       ROUND(AVG(interest_rate), 2)                               AS avg_rate_pct,
       ROUND(SUM(principal_amount), 0)                            AS total_exposure,
       SUM(CASE WHEN status = 'Default' THEN 1 ELSE 0 END)        AS default_count
  FROM tranches
 GROUP BY tranche
 ORDER BY tranche`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 65,
    title: 'Monthly Portfolio Cash Flow & Running Balance',
    description: `The Treasury desk needs a daily liquidity dashboard. As a first step, produce a month-by-month cash-flow summary across all accounts, plus a **running net balance** — the cumulative sum of monthly net flows from January through June 2024.

Use a CTE to aggregate per month:
- \`total_credits\` — sum of all Credit transactions (2 dp)
- \`total_debits\` — sum of all Debit transactions (2 dp)
- \`net_flow\` — credits minus debits (2 dp)

In the outer query, add:
- \`running_net_balance\` — cumulative \`net_flow\` from the start of the period to the current month, using \`SUM(net_flow) OVER (ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)\`, rounded to 2 dp

Return all six months ordered by \`month\`.

Running totals with \`SUM() OVER (ROWS UNBOUNDED PRECEDING)\` underpin every treasury ledger, account statement, and real-time P&L feed at banks, fintechs, and trading desks. Spell the frame out: the default frame (RANGE) would give months that tie on the ORDER BY key the same running total.`,
    hint: "CTE: GROUP BY TO_CHAR(transaction_date, 'YYYY-MM'), SUM CASE WHEN transaction_type = 'Credit' / 'Debit'. Outer: ROUND(SUM(net_flow) OVER (ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 2) AS running_net_balance.",
    seedQuery: `WITH monthly_flows AS (
  SELECT TO_CHAR(transaction_date, 'YYYY-MM')                                         AS month,
         ROUND(SUM(CASE WHEN transaction_type =        THEN amount ELSE 0 END), 2)   AS total_credits,
         ROUND(SUM(CASE WHEN transaction_type =        THEN amount ELSE 0 END), 2)   AS total_debits,
         ROUND(SUM(CASE WHEN transaction_type = 'Credit' THEN amount ELSE -amount END), 2) AS net_flow
    FROM transactions
   GROUP BY month
)
SELECT month,
       total_credits,
       total_debits,
       net_flow,
       ROUND(SUM(net_flow) OVER (ORDER BY month ROWS BETWEEN            AND CURRENT ROW), 2)
         AS running_net_balance
  FROM monthly_flows
 ORDER BY month`,
    solutionQuery: `WITH monthly_flows AS (
  SELECT TO_CHAR(transaction_date, 'YYYY-MM')                                              AS month,
         ROUND(SUM(CASE WHEN transaction_type = 'Credit' THEN amount ELSE 0 END), 2)     AS total_credits,
         ROUND(SUM(CASE WHEN transaction_type = 'Debit'  THEN amount ELSE 0 END), 2)     AS total_debits,
         ROUND(SUM(CASE WHEN transaction_type = 'Credit' THEN amount ELSE -amount END), 2) AS net_flow
    FROM transactions
   GROUP BY month
)
SELECT month,
       total_credits,
       total_debits,
       net_flow,
       ROUND(SUM(net_flow) OVER (ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 2)
         AS running_net_balance
  FROM monthly_flows
 ORDER BY month`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // ANTI-JOIN PATTERNS (Levels 66–67)
  // LEFT JOIN … IS NULL; correlated NOT EXISTS
  // ============================================================

  {
    id: 66,
    title: 'Unfinanced Fleet Exposure (Anti-Join)',
    description: `Trade Finance Compliance has flagged a gap: some vessels moving cargo through our network have **no trade finance facility on file** — no Letter of Credit, no Shipping Guarantee, nothing. Every one of them is uncollateralised operational risk.

Find every vessel with no row in \`trade_finance_facilities\`. Return \`vessel_name\`, \`vessel_type\`, \`flag_state\`, and \`dwt_tonnes\`, ordered by \`dwt_tonnes\` descending (largest exposure first).

Use the **anti-join** pattern: \`LEFT JOIN\` the facilities table, then keep only the rows where the join found no match — \`WHERE f.facility_id IS NULL\`. Test a column that can never be NULL in a real match (the primary key is the safe choice): if it's NULL after a LEFT JOIN, the match doesn't exist.

"Find the rows in A with no match in B" is one of the most common interview questions there is — customers with no orders, users with no logins, products never sold. This LEFT JOIN form is the classic answer.`,
    hint: "LEFT JOIN trade_finance_facilities f ON f.vessel_id = v.vessel_id, then WHERE f.facility_id IS NULL. The NULL test must be on the right-hand (facilities) table — that's what marks an unmatched row.",
    seedQuery: `SELECT v.vessel_name,
       v.vessel_type,
       v.flag_state,
       v.dwt_tonnes
  FROM vessels v
  LEFT JOIN trade_finance_facilities f ON
 WHERE f.facility_id IS
 ORDER BY v.dwt_tonnes DESC`,
    solutionQuery: `SELECT v.vessel_name,
       v.vessel_type,
       v.flag_state,
       v.dwt_tonnes
  FROM vessels v
  LEFT JOIN trade_finance_facilities f ON f.vessel_id = v.vessel_id
 WHERE f.facility_id IS NULL
 ORDER BY v.dwt_tonnes DESC`,
    epoch: 'Expert',
    difficulty: 3,
  },

  {
    id: 67,
    title: 'Lending Whitespace: Depositors Without Loans (NOT EXISTS)',
    description: `The Retail Lending desk wants a cross-sell target list: customers who keep deposits with LCB but have **never taken a loan** from us. Their balances tell us they trust the bank — the lending relationship is pure whitespace.

Find every customer who holds at least one account but has no row in \`loans\`. Return \`customer_name\`, \`segment\`, \`credit_score\`, and \`total_deposits\` — the sum of their account balances, rounded to 2 dp — ordered by \`total_deposits\` descending.

Use a correlated \`NOT EXISTS\` subquery: \`WHERE NOT EXISTS (SELECT 1 FROM loans l WHERE l.customer_id = c.customer_id)\`. The inner JOIN to \`accounts\` already restricts the list to account holders, so the aggregation and the anti-join compose in one pass.

Prefer \`NOT EXISTS\` over \`NOT IN\` for anti-joins: if the \`NOT IN\` subquery ever returns a NULL, the whole predicate goes unknown and you silently get **zero rows** — a classic production bug. \`NOT EXISTS\` has no such trap, and optimisers handle it well.`,
    hint: "JOIN accounts for the deposit sum, GROUP BY the customer, and add WHERE NOT EXISTS (SELECT 1 FROM loans l WHERE l.customer_id = c.customer_id). The subquery is correlated — it references the outer customer row.",
    seedQuery: `SELECT c.customer_name,
       c.segment,
       c.credit_score,
       ROUND(SUM(a.balance), 2) AS total_deposits
  FROM customers c
  JOIN accounts a ON a.customer_id = c.customer_id
 WHERE NOT EXISTS (
         SELECT 1
           FROM loans l
          WHERE
       )
 GROUP BY
 ORDER BY total_deposits DESC`,
    solutionQuery: `SELECT c.customer_name,
       c.segment,
       c.credit_score,
       ROUND(SUM(a.balance), 2) AS total_deposits
  FROM customers c
  JOIN accounts a ON a.customer_id = c.customer_id
 WHERE NOT EXISTS (
         SELECT 1
           FROM loans l
          WHERE l.customer_id = c.customer_id
       )
 GROUP BY c.customer_id, c.customer_name, c.segment, c.credit_score
 ORDER BY total_deposits DESC`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // COHORT RETENTION (Level 68)
  // ============================================================

  {
    id: 68,
    title: 'Portal Onboarding Cohort: Month-1 Retention',
    description: `The Digital Banking squad needs to know how well our onboarding funnel retains new users. Every customer who logs into the portal for the first time in a given month forms a **cohort**. Measure how many returned the following month.

Using the \`portal_logins\` table:
1. A first CTE (\`first_logins\`) gives each customer their **cohort start**: \`DATE_TRUNC('month', MIN(login_at))\`, midnight on the first day of the month of their first login.
2. A second CTE (\`retained\`) finds the \`DISTINCT\` customers who logged in during **the month immediately after** their cohort month: \`login_at >= cohort_start + INTERVAL '1 month'\` and \`login_at < cohort_start + INTERVAL '2 months'\`.
3. The outer query LEFT JOINs \`first_logins\` to \`retained\` and aggregates per cohort:
   - \`cohort_month\` — \`TO_CHAR(cohort_start, 'YYYY-MM')\`
   - \`cohort_size\` — customers whose first login was in that month
   - \`retained_month2\` — how many came back the following month
   - \`retention_rate_pct\` — \`ROUND(100.0 * retained_month2 / cohort_size, 1)\`

Order by \`cohort_month\`.

Compare timestamps with a half-open range, not formatted strings. TO_CHAR(login_at, 'YYYY-MM') = '...' has to format every row before comparing, and no index on login_at can help; a range on the raw column can use one. Format with TO_CHAR only for display, at the end.

You don't need COUNT(DISTINCT) here. \`first_logins\` has one row per customer, and \`retained\` is already DISTINCT, so the LEFT JOIN keeps one row per customer: COUNT(*) is the cohort size and COUNT(r.customer_id) counts the matches.

Cohort retention is the first metric every Head of Growth asks for and a fixture in FAANG and fintech DS interviews. This three-CTE pattern (cohort definition → activity join → aggregation) appears in Stripe, Revolut, and DBS DS take-home tests.`,
    hint: "CTE 1: SELECT customer_id, DATE_TRUNC('month', MIN(login_at)) AS cohort_start FROM portal_logins GROUP BY customer_id. CTE 2: SELECT DISTINCT fl.customer_id ... WHERE pl.login_at >= fl.cohort_start + INTERVAL '1 month' AND pl.login_at < fl.cohort_start + INTERVAL '2 months'. Outer: LEFT JOIN, GROUP BY fl.cohort_start, COUNT(*) and COUNT(r.customer_id).",
    seedQuery: `WITH first_logins AS (
  SELECT customer_id,
          AS cohort_start
    FROM portal_logins
   GROUP BY customer_id
),
retained AS (
  SELECT DISTINCT fl.customer_id
    FROM first_logins fl
    JOIN portal_logins pl ON pl.customer_id = fl.customer_id
   WHERE pl.login_at >=
     AND pl.login_at <
)
SELECT TO_CHAR(fl.cohort_start, 'YYYY-MM') AS cohort_month,
        AS cohort_size,
        AS retained_month2,
        AS retention_rate_pct
  FROM first_logins fl
  LEFT JOIN retained r ON r.customer_id = fl.customer_id
 GROUP BY fl.cohort_start
 ORDER BY cohort_month`,
    solutionQuery: `WITH first_logins AS (
  SELECT customer_id,
         DATE_TRUNC('month', MIN(login_at)) AS cohort_start
    FROM portal_logins
   GROUP BY customer_id
),
retained AS (
  SELECT DISTINCT fl.customer_id
    FROM first_logins fl
    JOIN portal_logins pl ON pl.customer_id = fl.customer_id
   WHERE pl.login_at >= fl.cohort_start + INTERVAL '1 month'
     AND pl.login_at <  fl.cohort_start + INTERVAL '2 months'
)
SELECT TO_CHAR(fl.cohort_start, 'YYYY-MM')               AS cohort_month,
       COUNT(*)                                          AS cohort_size,
       COUNT(r.customer_id)                              AS retained_month2,
       ROUND(100.0 * COUNT(r.customer_id) / COUNT(*), 1) AS retention_rate_pct
  FROM first_logins fl
  LEFT JOIN retained r ON r.customer_id = fl.customer_id
 GROUP BY fl.cohort_start
 ORDER BY cohort_month`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 69,
    title: 'Portal Session Reconstruction (Gaps & Islands)',
    description: `The UX Insights team needs to understand how deeply customers engage during each visit. A **session** is a continuous run of logins by the same customer where each consecutive login arrives within **30 minutes** of the previous one. A gap larger than 30 minutes — or the customer's very first login — marks the start of a new session.

Using \`portal_logins\`, reconstruct sessions and return per-customer session statistics:
- \`customer_id\`
- \`total_sessions\` — count of distinct sessions
- \`longest_session_mins\` — duration in whole minutes of the longest session (start → last login in that session)

The four-CTE approach:
1. **\`lag_applied\`**: use \`LAG(login_at) OVER (PARTITION BY customer_id ORDER BY login_at)\` to fetch each row's previous login timestamp.
2. **\`session_flags\`**: \`CASE WHEN prev_login_at IS NULL OR login_at - prev_login_at > INTERVAL '30 minutes' THEN 1 ELSE 0 END AS is_new_session\`. Subtracting one TIMESTAMP from another gives an INTERVAL, which you can compare with \`INTERVAL '30 minutes'\`.
3. **\`sessions_numbered\`**: \`SUM(is_new_session) OVER (PARTITION BY customer_id ORDER BY login_at)\` gives each row a stable session ID within the customer.
4. **\`session_stats\`**: GROUP BY customer_id and session_id, then compute \`ROUND(EXTRACT(EPOCH FROM MAX(login_at) - MIN(login_at)) / 60)::INTEGER AS duration_mins\`. \`EXTRACT(EPOCH FROM interval)\` returns the interval in seconds.

Outer query: COUNT sessions and MAX duration per customer, ORDER BY \`customer_id\`.

Sessionization is the canonical "gaps and islands" interview question at FAANG, fintech, and product-analytics roles. The four CTEs apply LAG, flag new sessions, take a running sum, and aggregate. The same logic works in BigQuery, Redshift, Snowflake, and Spark SQL; only the date and interval functions change.`,
    hint: "CTE 1: LAG(login_at) OVER (PARTITION BY customer_id ORDER BY login_at). CTE 2: CASE WHEN prev IS NULL OR login_at - prev > INTERVAL '30 minutes' THEN 1 ELSE 0 END. CTE 3: SUM(is_new_session) OVER (...) AS session_id. CTE 4: GROUP BY customer_id, session_id → ROUND(EXTRACT(EPOCH FROM MAX(login_at) - MIN(login_at)) / 60)::INTEGER. Final: COUNT + MAX per customer.",
    seedQuery: `WITH lag_applied AS (
  SELECT customer_id,
         login_at,
         LAG(login_at) OVER (PARTITION BY customer_id ORDER BY login_at) AS prev_login_at
    FROM portal_logins
),
session_flags AS (
  SELECT customer_id,
         login_at,
         CASE
           WHEN prev_login_at IS NULL
             OR login_at - prev_login_at > INTERVAL '          '
           THEN 1
           ELSE 0
         END AS is_new_session
    FROM lag_applied
),
sessions_numbered AS (
  SELECT customer_id,
         login_at,
         SUM(is_new_session) OVER (PARTITION BY customer_id ORDER BY login_at) AS session_id
    FROM session_flags
),
session_stats AS (
  SELECT customer_id,
         session_id,
         ROUND(EXTRACT(EPOCH FROM MAX(login_at) - MIN(login_at)) / 60)::INTEGER AS duration_mins
    FROM sessions_numbered
   GROUP BY customer_id, session_id
)
SELECT customer_id,
       COUNT(session_id)  AS total_sessions,
       MAX(duration_mins) AS longest_session_mins
  FROM session_stats
 GROUP BY
 ORDER BY customer_id`,
    solutionQuery: `WITH lag_applied AS (
  SELECT customer_id,
         login_at,
         LAG(login_at) OVER (PARTITION BY customer_id ORDER BY login_at) AS prev_login_at
    FROM portal_logins
),
session_flags AS (
  SELECT customer_id,
         login_at,
         CASE
           WHEN prev_login_at IS NULL
             OR login_at - prev_login_at > INTERVAL '30 minutes'
           THEN 1
           ELSE 0
         END AS is_new_session
    FROM lag_applied
),
sessions_numbered AS (
  SELECT customer_id,
         login_at,
         SUM(is_new_session) OVER (PARTITION BY customer_id ORDER BY login_at) AS session_id
    FROM session_flags
),
session_stats AS (
  SELECT customer_id,
         session_id,
         ROUND(EXTRACT(EPOCH FROM MAX(login_at) - MIN(login_at)) / 60)::INTEGER AS duration_mins
    FROM sessions_numbered
   GROUP BY customer_id, session_id
)
SELECT customer_id,
       COUNT(session_id)  AS total_sessions,
       MAX(duration_mins) AS longest_session_mins
  FROM session_stats
 GROUP BY customer_id
 ORDER BY customer_id`,
    epoch: 'Expert',
    difficulty: 5,
  },

  // ============================================================
  // RISK SCORECARD & YoY GROWTH (Levels 70–71)
  // ============================================================

  {
    id: 70,
    title: 'Loan Book Risk Scorecard — Weighted Rate & Running Exposure',
    description: `The Risk Management division needs a capital adequacy scorecard for the active loan portfolio, grouped by risk grade. Compute for each grade:
- \`risk_grade\`
- \`loan_count\` — number of active loans
- \`total_principal\` — sum of original principals
- \`wa_rate_pct\` — **weighted-average** interest rate (weighted by principal), ROUND to 2 dp — use \`ROUND(SUM(principal_amount * interest_rate) / SUM(principal_amount), 2)\`
- \`portfolio_pct\` — this grade's share of total active principal, ROUND to 1 dp
- \`cumulative_exposure\` — running cumulative principal ordered A → C using \`SUM(...) OVER (ORDER BY risk_grade ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)\`

Use **two CTEs**:
1. **\`grade_stats\`**: \`FROM loans WHERE status = 'Active' GROUP BY risk_grade\` — compute loan_count, total_principal, wa_rate_pct.
2. **\`total\`**: \`SELECT SUM(total_principal) AS grand_total FROM grade_stats\` — scalar aggregate for the denominator.

In the final SELECT, \`CROSS JOIN grade_stats g\` with \`total t\`, compute portfolio_pct and the window-function cumulative_exposure. \`ORDER BY risk_grade\`.

This pattern appears in Basel III capital adequacy reports, credit risk dashboards at GIC, JPMorgan, and DBS, and is a staple of senior DS interviews at investment banks and sovereign wealth funds.`,
    hint: 'CTE grade_stats: FROM loans WHERE status = \'Active\' GROUP BY risk_grade → COUNT, SUM(principal_amount), ROUND(SUM(principal_amount * interest_rate)/SUM(principal_amount), 2). CTE total: SELECT SUM(total_principal) AS grand_total FROM grade_stats. Final: CROSS JOIN the two CTEs, ROUND(100.0 * g.total_principal / t.grand_total, 1) AS portfolio_pct, SUM(g.total_principal) OVER (ORDER BY g.risk_grade ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_exposure. ORDER BY risk_grade.',
    seedQuery: `WITH grade_stats AS (
  SELECT risk_grade,
         COUNT(*) AS loan_count,
         SUM(principal_amount) AS total_principal,
         ROUND(SUM(principal_amount * ) / SUM(principal_amount), 2) AS wa_rate_pct
    FROM loans
   WHERE status =
   GROUP BY risk_grade
),
total AS (
  SELECT SUM(total_principal) AS grand_total FROM grade_stats
)
SELECT g.risk_grade,
       g.loan_count,
       g.total_principal,
       g.wa_rate_pct,
       ROUND(100.0 * g.total_principal / t.grand_total, 1) AS portfolio_pct,
       SUM(g.total_principal) OVER (ORDER BY g.risk_grade                          ) AS cumulative_exposure
  FROM grade_stats g
  CROSS JOIN total t
 ORDER BY g.risk_grade`,
    solutionQuery: `WITH grade_stats AS (
  SELECT risk_grade,
         COUNT(*) AS loan_count,
         SUM(principal_amount) AS total_principal,
         ROUND(SUM(principal_amount * interest_rate) / SUM(principal_amount), 2) AS wa_rate_pct
    FROM loans
   WHERE status = 'Active'
   GROUP BY risk_grade
),
total AS (
  SELECT SUM(total_principal) AS grand_total FROM grade_stats
)
SELECT g.risk_grade,
       g.loan_count,
       g.total_principal,
       g.wa_rate_pct,
       ROUND(100.0 * g.total_principal / t.grand_total, 1) AS portfolio_pct,
       SUM(g.total_principal) OVER (ORDER BY g.risk_grade ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_exposure
  FROM grade_stats g
  CROSS JOIN total t
 ORDER BY g.risk_grade`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 71,
    title: 'Loan Portfolio Year-over-Year Disbursement Growth',
    description: `Strategy Analytics needs a historical view of LCB's loan origination volume. For **every year** in which loans were originated, compute:
- \`loan_year\` — \`TO_CHAR(start_date, 'YYYY')\`
- \`loan_count\` — number of loans originated that year
- \`total_disbursed\` — total principal disbursed
- \`yoy_growth_pct\` — year-over-year change in total_disbursed, ROUND to 1 dp — **NULL for the first year**

Include **all loans** regardless of current status (disbursement is a historical fact).

Use **two CTEs**:
1. **\`yearly\`**: GROUP BY loan_year, aggregate loan_count and total_disbursed.
2. **\`with_lag\`**: add \`LAG(total_disbursed) OVER (ORDER BY loan_year) AS prev_disbursed\` to carry the prior year's total forward.

Outer SELECT:
\`ROUND(100.0 * (total_disbursed - prev_disbursed) / NULLIF(prev_disbursed, 0), 1) AS yoy_growth_pct\`

ORDER BY loan_year.

No CASE is needed for the first year: LAG returns NULL there, and any arithmetic with NULL is NULL. NULLIF(prev_disbursed, 0) turns a zero prior year into NULL too, so the division can never fail.

LAG looks at the previous *row*, not the previous calendar year. This works because every year from first to last has loans. If a year could be missing, build a year spine first (see level 76) so LAG compares adjacent years.

This is the Year-over-Year growth pattern used in strategic planning decks, investor relations reporting, and loan-book analytics at commercial banks, DBS, and GIC.`,
    hint: 'CTE yearly: SELECT TO_CHAR(start_date, \'YYYY\') AS loan_year, COUNT(*) AS loan_count, SUM(principal_amount) AS total_disbursed FROM loans GROUP BY loan_year. CTE with_lag: add LAG(total_disbursed) OVER (ORDER BY loan_year) AS prev_disbursed. Outer: ROUND(100.0 * (total_disbursed - prev_disbursed) / NULLIF(prev_disbursed, 0), 1) AS yoy_growth_pct. ORDER BY loan_year.',
    seedQuery: `WITH yearly AS (
  SELECT TO_CHAR(start_date, 'YYYY') AS loan_year,
         COUNT(*) AS loan_count,
         SUM(principal_amount) AS total_disbursed
    FROM loans
   GROUP BY loan_year
),
with_lag AS (
  SELECT loan_year,
         loan_count,
         total_disbursed,
         LAG(          ) OVER (ORDER BY loan_year) AS prev_disbursed
    FROM yearly
)
SELECT loan_year,
       loan_count,
       total_disbursed,
       ROUND(100.0 * (total_disbursed - prev_disbursed) / NULLIF(        ), 1) AS yoy_growth_pct
  FROM with_lag
 ORDER BY loan_year`,
    solutionQuery: `WITH yearly AS (
  SELECT TO_CHAR(start_date, 'YYYY') AS loan_year,
         COUNT(*) AS loan_count,
         SUM(principal_amount) AS total_disbursed
    FROM loans
   GROUP BY loan_year
),
with_lag AS (
  SELECT loan_year,
         loan_count,
         total_disbursed,
         LAG(total_disbursed) OVER (ORDER BY loan_year) AS prev_disbursed
    FROM yearly
)
SELECT loan_year,
       loan_count,
       total_disbursed,
       ROUND(100.0 * (total_disbursed - prev_disbursed) / NULLIF(prev_disbursed, 0), 1) AS yoy_growth_pct
  FROM with_lag
 ORDER BY loan_year`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ============================================================
  // FUNNEL ANALYSIS & DEDUPLICATION (Levels 72–73)
  // ============================================================

  {
    id: 72,
    title: 'Loan Product Acquisition Funnel',
    description: `Product Strategy needs a multi-stage acquisition funnel showing how many LCB customers progress through each stage of the loan product journey. Build a **vertical funnel** with four stages and a conversion percentage:

| step | stage | customer_count | conversion_pct |
|---|---|---|---|
| 1 | All Customers | 21 | 100.0 |
| 2 | Loan Applicants | 15 | 71.4 |
| 3 | Active Loan Holders | 12 | 57.1 |
| 4 | Active Home Loan Holders | 5 | 23.8 |

Use **two CTEs**:
1. **\`funnel\`**: a \`UNION ALL\` of four scalar aggregate queries, each tagged with an \`ord\` (1–4) and a \`stage\` label — one row per funnel stage. The four stages:
   - \`ord=1\`: \`COUNT(*) FROM customers\`
   - \`ord=2\`: \`COUNT(DISTINCT customer_id) FROM loans\`
   - \`ord=3\`: \`COUNT(DISTINCT customer_id) FROM loans WHERE status = 'Active'\`
   - \`ord=4\`: \`COUNT(DISTINCT l.customer_id) FROM loans l JOIN products p ON l.product_id = p.product_id WHERE l.status = 'Active' AND p.product_name = 'LCB HDB Home Loan'\`. Join to the product by name rather than hard-coding its id: ids differ between environments, names are what the business means.
2. **\`total\`**: \`SELECT customer_count AS total_customers FROM funnel WHERE ord = 1\` — a scalar CTE for the denominator.

Final SELECT: \`CROSS JOIN funnel f\` with \`total t\`, compute \`ROUND(100.0 * f.customer_count / t.total_customers, 1) AS conversion_pct\`. Return \`f.ord AS step\` as the first column and \`ORDER BY step\`. Order a funnel by its stage number, never by its counts: two stages with equal counts would come out in arbitrary order.

This UNION ALL + CROSS JOIN scalar CTE pattern is the standard SQL funnel in BigQuery, Redshift, and Snowflake product-analytics pipelines at FAANG, digital banks, and MAS-regulated fintechs.`,
    hint: 'CTE funnel: SELECT 1 AS ord, \'All Customers\' AS stage, COUNT(*) AS customer_count FROM customers UNION ALL SELECT 2, \'Loan Applicants\', COUNT(DISTINCT customer_id) FROM loans UNION ALL ... (stage 3 adds WHERE status=\'Active\'; stage 4 joins products and also filters p.product_name=\'LCB HDB Home Loan\'). CTE total: SELECT customer_count AS total_customers FROM funnel WHERE ord=1. Final: f.ord AS step, f.stage, f.customer_count, ROUND(100.0 * f.customer_count / t.total_customers, 1) AS conversion_pct FROM funnel f CROSS JOIN total t ORDER BY step.',
    seedQuery: `WITH funnel AS (
  SELECT 1 AS ord, 'All Customers'        AS stage,
         COUNT(*)                          AS customer_count
    FROM customers
  UNION ALL
  SELECT 2, 'Loan Applicants',
         COUNT(DISTINCT               )
    FROM loans
  UNION ALL
  SELECT 3, 'Active Loan Holders',
         COUNT(DISTINCT customer_id)
    FROM loans
   WHERE status =
  UNION ALL
  SELECT 4, 'Active Home Loan Holders',
         COUNT(DISTINCT l.customer_id)
    FROM loans l
    JOIN products p ON
   WHERE l.status = 'Active'
     AND p.product_name =
),
total AS (
  SELECT customer_count AS total_customers
    FROM funnel
   WHERE ord = 1
)
SELECT f.ord AS step,
       f.stage,
       f.customer_count,
       ROUND(100.0 * f.customer_count /       , 1) AS conversion_pct
  FROM funnel f
  CROSS JOIN total t
 ORDER BY step`,
    solutionQuery: `WITH funnel AS (
  SELECT 1 AS ord, 'All Customers'        AS stage,
         COUNT(*)                          AS customer_count
    FROM customers
  UNION ALL
  SELECT 2, 'Loan Applicants',
         COUNT(DISTINCT customer_id)
    FROM loans
  UNION ALL
  SELECT 3, 'Active Loan Holders',
         COUNT(DISTINCT customer_id)
    FROM loans
   WHERE status = 'Active'
  UNION ALL
  SELECT 4, 'Active Home Loan Holders',
         COUNT(DISTINCT l.customer_id)
    FROM loans l
    JOIN products p ON l.product_id = p.product_id
   WHERE l.status = 'Active'
     AND p.product_name = 'LCB HDB Home Loan'
),
total AS (
  SELECT customer_count AS total_customers
    FROM funnel
   WHERE ord = 1
)
SELECT f.ord AS step,
       f.stage,
       f.customer_count,
       ROUND(100.0 * f.customer_count / t.total_customers, 1) AS conversion_pct
  FROM funnel f
  CROSS JOIN total t
 ORDER BY step`,
    epoch: 'Expert',
    difficulty: 4,
  },

  {
    id: 73,
    title: 'First Salary Credit Per Account (ROW_NUMBER Dedup)',
    description: `The Compliance team needs to verify when each LCB account first received a salary credit — a mandatory check for income-verification under MAS Notice 632. Some accounts have received multiple salary credits over the months; you must return **exactly one row per account**: the earliest one.

Return:
- \`account_id\`
- \`customer_name\`
- \`amount\` — salary of the first credit
- \`first_salary_date\` — \`transaction_date\` of the earliest salary credit

**Pattern: ROW_NUMBER deduplication**

Use a single CTE \`ranked\`:
\`\`\`sql
WITH ranked AS (
  SELECT t.account_id, c.customer_name, t.amount,
         t.transaction_date AS first_salary_date,
         ROW_NUMBER() OVER (
           PARTITION BY t.account_id
           ORDER BY t.transaction_date, t.transaction_id
         ) AS rn
    FROM transactions t
    JOIN accounts  a ON t.account_id  = a.account_id
    JOIN customers c ON a.customer_id = c.customer_id
   WHERE t.merchant_category = 'Salary Credit'
)
SELECT account_id, customer_name, amount, first_salary_date
  FROM ranked
 WHERE rn = 1
 ORDER BY first_salary_date
\`\`\`

\`PARTITION BY account_id ORDER BY transaction_date, transaction_id\` assigns \`rn = 1\` to the earliest salary transaction per account. \`WHERE rn = 1\` in the outer query selects exactly one row per account — the dedup step. The transaction_id tie-breaker matters: if two salary credits landed on the same first day, ordering by date alone would pick one arbitrarily, and reruns could disagree.

In PostgreSQL, \`SELECT DISTINCT ON (t.account_id) ... ORDER BY t.account_id, t.transaction_date, t.transaction_id\` does the same dedup without the subquery; ROW_NUMBER is the portable form.

This ROW_NUMBER PARTITION BY pattern is the universal deduplication and **latest/earliest record per group** technique used across every SQL dialect (BigQuery, Redshift, Snowflake, Spark SQL, PostgreSQL) in ETL pipelines, slowly-changing dimension snapshots, and data-quality remediations at FAANG, hedge funds, and GIC.`,
    hint: 'CTE ranked: SELECT t.account_id, c.customer_name, t.amount, t.transaction_date AS first_salary_date, ROW_NUMBER() OVER (PARTITION BY t.account_id ORDER BY t.transaction_date, t.transaction_id) AS rn FROM transactions t JOIN accounts a ON t.account_id=a.account_id JOIN customers c ON a.customer_id=c.customer_id WHERE t.merchant_category=\'Salary Credit\'. Outer: SELECT account_id, customer_name, amount, first_salary_date FROM ranked WHERE rn=1 ORDER BY first_salary_date.',
    seedQuery: `WITH ranked AS (
  SELECT
    t.account_id,
    c.customer_name,
    t.amount,
    t.transaction_date                                     AS first_salary_date,
    ROW_NUMBER() OVER (
      PARTITION BY
      ORDER BY t.transaction_date,
    ) AS rn
  FROM transactions t
  JOIN accounts   a ON t.account_id = a.account_id
  JOIN customers  c ON a.customer_id = c.customer_id
  WHERE t.merchant_category =
)
SELECT account_id, customer_name, amount, first_salary_date
  FROM ranked
 WHERE rn =
 ORDER BY first_salary_date`,
    solutionQuery: `WITH ranked AS (
  SELECT
    t.account_id,
    c.customer_name,
    t.amount,
    t.transaction_date                                     AS first_salary_date,
    ROW_NUMBER() OVER (
      PARTITION BY t.account_id
      ORDER BY t.transaction_date, t.transaction_id
    ) AS rn
  FROM transactions t
  JOIN accounts   a ON t.account_id = a.account_id
  JOIN customers  c ON a.customer_id = c.customer_id
  WHERE t.merchant_category = 'Salary Credit'
)
SELECT account_id, customer_name, amount, first_salary_date
  FROM ranked
 WHERE rn = 1
 ORDER BY first_salary_date`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ── Level 74 ── Interest Accrual (date arithmetic) ─────────────────────────
  {
    id: 74,
    title: 'Active Loan Interest Accrual',
    description: `The MAS Liquidity Coverage Ratio report requires LCB to quantify the simple interest accrued since origination on every active loan (on the original principal, ignoring repayments) as of today (2026-07-06). Using simple-interest accrual — the standard approximation for MAS regulatory reporting — compute how much interest has accumulated on each active loan from its start date to the reference date.

Formula: accrued_interest = principal × (rate / 100) × days_elapsed / 365

Return \`loan_id\`, \`customer_name\`, \`principal_amount\`, \`interest_rate\`, and \`accrued_interest_sgd\` (rounded to 2 dp), ordered by accrued_interest_sgd descending.

Note: Use DATE '2026-07-06' - l.start_date for days_elapsed. Subtracting one DATE from another gives whole days. Include only loans with status = 'Active'.`,
    hint: "JOIN loans to customers on customer_id. Filter WHERE l.status = 'Active'. Compute ROUND(l.principal_amount * (l.interest_rate / 100.0) * (DATE '2026-07-06' - l.start_date) / 365.0, 2) AS accrued_interest_sgd. No CTE needed. A single SELECT with the arithmetic expression is enough. ORDER BY accrued_interest_sgd DESC.",
    seedQuery: `SELECT
  l.loan_id,
  c.customer_name,
  l.principal_amount,
  l.interest_rate,
  ROUND(
    l.principal_amount * (l.interest_rate / 100.0) *
    (DATE '    ' - l.start_date) / 365.0,
  2) AS accrued_interest_sgd
FROM loans l
JOIN customers c ON l.customer_id =
WHERE l.status =
ORDER BY accrued_interest_sgd DESC`,
    solutionQuery: `SELECT
  l.loan_id,
  c.customer_name,
  l.principal_amount,
  l.interest_rate,
  ROUND(
    l.principal_amount * (l.interest_rate / 100.0) *
    (DATE '2026-07-06' - l.start_date) / 365.0,
    2
  ) AS accrued_interest_sgd
FROM loans l
JOIN customers c ON l.customer_id = c.customer_id
WHERE l.status = 'Active'
ORDER BY accrued_interest_sgd DESC`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ── Level 75 ── A/B Test Sample-Ratio Mismatch ──────────────────────────────
  {
    id: 75,
    title: 'A/B Test Sample-Ratio Mismatch (SRM) Check',
    description: `LCB ran an A/B test on a new digital onboarding UI (captured in customers.ab_test_group). Before analysing conversion rates, the Experimentation team must verify that the traffic split is valid — a sample-ratio mismatch (SRM) means the assignment mechanism was broken and results cannot be trusted.

The design is a 50/50 split. SRM is tested with a **chi-square goodness-of-fit test**, not a fixed percentage gap. A 5% gap means nothing on its own: on 20 users it is noise, on 2 million it is a broken pipeline. The chi-square statistic accounts for sample size:

χ² = Σ (actual_n − expected_n)² / expected_n, summed over both groups

With two groups there is 1 degree of freedom. The industry convention is to declare SRM at p < 0.001, which is χ² > 10.828.

Build a multi-CTE query:
 1. \`counts\` — actual group sizes (GROUP BY ab_test_group)
 2. \`expected\` — each group's expected_n = 0.5 × the grand total, using \`0.5 * SUM(actual_n) OVER ()\` so you don't need a separate totals CTE
 3. \`chi\` — the χ² statistic on every row: \`SUM((actual_n − expected_n) * (actual_n − expected_n) / expected_n) OVER ()\`

Return \`ab_test_group\`, \`actual_n\`, \`expected_n\` (1 dp), \`deviation_pct\` (ROUND(100*(actual−expected)/expected, 1)), \`chi_square\` (2 dp), and \`srm_check\` ('FAIL — SRM detected' when χ² > 10.828, else 'PASS'), ordered by ab_test_group.`,
    hint: "WITH counts AS (SELECT ab_test_group, COUNT(*) AS actual_n FROM customers GROUP BY ab_test_group), expected AS (SELECT ab_test_group, actual_n, 0.5 * SUM(actual_n) OVER () AS expected_n FROM counts), chi AS (SELECT *, SUM((actual_n - expected_n) * (actual_n - expected_n) / expected_n) OVER () AS chi_square FROM expected). Outer: round the columns and CASE WHEN chi_square > 10.828 THEN 'FAIL — SRM detected' ELSE 'PASS' END AS srm_check.",
    seedQuery: `WITH counts AS (
  SELECT ab_test_group,
         COUNT(*) AS actual_n
    FROM customers
   GROUP BY ab_test_group
),
expected AS (
  SELECT ab_test_group,
         actual_n,
          AS expected_n
    FROM counts
),
chi AS (
  SELECT ab_test_group,
         actual_n,
         expected_n,
          AS chi_square
    FROM expected
)
SELECT ab_test_group,
       actual_n,
       ROUND(expected_n, 1)                                    AS expected_n,
       ROUND(100.0 * (actual_n - expected_n) / expected_n, 1) AS deviation_pct,
       ROUND(chi_square, 2)                                    AS chi_square,
       CASE
         WHEN chi_square >       THEN 'FAIL — SRM detected'
         ELSE 'PASS'
       END                                                     AS srm_check
  FROM chi
 ORDER BY ab_test_group`,
    solutionQuery: `WITH counts AS (
  SELECT ab_test_group,
         COUNT(*) AS actual_n
    FROM customers
   GROUP BY ab_test_group
),
expected AS (
  SELECT ab_test_group,
         actual_n,
         0.5 * SUM(actual_n) OVER () AS expected_n
    FROM counts
),
chi AS (
  SELECT ab_test_group,
         actual_n,
         expected_n,
         SUM((actual_n - expected_n) * (actual_n - expected_n) / expected_n) OVER () AS chi_square
    FROM expected
)
SELECT ab_test_group,
       actual_n,
       ROUND(expected_n, 1)                                    AS expected_n,
       ROUND(100.0 * (actual_n - expected_n) / expected_n, 1) AS deviation_pct,
       ROUND(chi_square, 2)                                    AS chi_square,
       CASE
         WHEN chi_square > 10.828 THEN 'FAIL — SRM detected'
         ELSE 'PASS'
       END                                                     AS srm_check
  FROM chi
 ORDER BY ab_test_group`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ── Level 76 ── WITH RECURSIVE date spine ──────────────────────────────────
  {
    id: 76,
    title: 'Monthly Revenue Completeness Check (WITH RECURSIVE)',
    description: `The LCB Data Quality team needs to confirm that cargo revenue data is present for **every** month in the Jan–Jun 2024 reporting window — not just the months that have shipments. Missing months must appear as zeros, not invisible gaps.

The standard SQL technique is a **date spine**: a recursive CTE that generates every month in the range, then LEFT JOINs the actual data so zero-activity months show up explicitly.

**Step 1 — Generate the date spine:**
\`\`\`sql
WITH RECURSIVE months(month) AS (
  SELECT '2024-01'
  UNION ALL
  SELECT TO_CHAR(TO_DATE(month, 'YYYY-MM') + INTERVAL '1 month', 'YYYY-MM')
  FROM months
  WHERE month < '2024-06'
)
\`\`\`
\`WITH RECURSIVE\` is the standard SQL mechanism for iterative computation. Each step parses the month with \`TO_DATE\`, adds \`INTERVAL '1 month'\`, and formats the result back to YYYY-MM with \`TO_CHAR\`. The \`WHERE\` clause stops the recursion.

In PostgreSQL day to day, the built-in \`generate_series(DATE '2024-01-01', DATE '2024-06-01', INTERVAL '1 month')\` produces the same months in one call. It returns timestamps, not 'YYYY-MM' text, so wrap it in TO_CHAR(..., 'YYYY-MM') before joining. The recursive CTE is the portable version, and the one to know for dialects without generate_series.

**Step 2 — Aggregate actual revenue by month**, then LEFT JOIN the spine to it.

Return \`month\`, \`shipments\` (COALESCE to 0), \`revenue_m_usd\` (SUM of cargo_value_usd ÷ 1 000 000, ROUND to 2 dp, COALESCE to 0.00), and \`status\` ('No shipments' when the month had no data, 'Active' otherwise), ordered by month.

**Why it matters:** Date spines are fundamental to every BI pipeline at FAANG, digital banks, and sovereign wealth funds. Without them, a simple GROUP BY silently hides zero-activity periods — which masquerades as missing ETL runs in production dashboards.`,
    hint: "WITH RECURSIVE months(month) AS (SELECT '2024-01' UNION ALL SELECT TO_CHAR(TO_DATE(month, 'YYYY-MM') + INTERVAL '1 month', 'YYYY-MM') FROM months WHERE month < '2024-06'), monthly_revenue AS (SELECT TO_CHAR(departure_date, 'YYYY-MM') AS month, COUNT(*) AS shipment_count, ROUND(SUM(cargo_value_usd)/1000000.0,2) AS revenue_m_usd FROM cargo_shipments GROUP BY month). Outer: SELECT m.month, COALESCE(r.shipment_count,0) AS shipments, COALESCE(r.revenue_m_usd,0.00) AS revenue_m_usd, CASE WHEN r.month IS NULL THEN 'No shipments' ELSE 'Active' END AS status FROM months m LEFT JOIN monthly_revenue r ON m.month = r.month ORDER BY m.month.",
    seedQuery: `WITH RECURSIVE months(month) AS (
  SELECT '2024-01'
  UNION ALL
  SELECT TO_CHAR(TO_DATE(month, 'YYYY-MM') + INTERVAL '1 month', 'YYYY-MM')
  FROM months
  WHERE month <
),
monthly_revenue AS (
  SELECT
    TO_CHAR(departure_date, 'YYYY-MM') AS month,
    COUNT(*)                                        AS shipment_count,
    ROUND(SUM(cargo_value_usd) / 1000000.0, 2)    AS revenue_m_usd
  FROM cargo_shipments
  GROUP BY month
)
SELECT
  m.month,
  COALESCE(r.shipment_count, 0)   AS shipments,
  COALESCE(r.revenue_m_usd, 0.00) AS revenue_m_usd,
  CASE WHEN r.month IS NULL THEN 'No shipments' ELSE 'Active' END AS status
FROM months m
LEFT JOIN monthly_revenue r ON m.month = r.month
ORDER BY m.month`,
    solutionQuery: `WITH RECURSIVE months(month) AS (
  SELECT '2024-01'
  UNION ALL
  SELECT TO_CHAR(TO_DATE(month, 'YYYY-MM') + INTERVAL '1 month', 'YYYY-MM')
  FROM months
  WHERE month < '2024-06'
),
monthly_revenue AS (
  SELECT
    TO_CHAR(departure_date, 'YYYY-MM') AS month,
    COUNT(*)                                        AS shipment_count,
    ROUND(SUM(cargo_value_usd) / 1000000.0, 2)    AS revenue_m_usd
  FROM cargo_shipments
  GROUP BY month
)
SELECT
  m.month,
  COALESCE(r.shipment_count, 0)   AS shipments,
  COALESCE(r.revenue_m_usd, 0.00) AS revenue_m_usd,
  CASE WHEN r.month IS NULL THEN 'No shipments' ELSE 'Active' END AS status
FROM months m
LEFT JOIN monthly_revenue r ON m.month = r.month
ORDER BY m.month`,
    epoch: 'Expert',
    difficulty: 4,
  },

  // ── Level 77 ── FIRST_VALUE + LAST_VALUE ────────────────────────────────────
  {
    id: 77,
    title: 'Fleet Voyage Bookends (FIRST_VALUE + LAST_VALUE)',
    description: `The LCB Fleet Operations desk needs a vessel utilisation summary showing each ship's **first ever** departure port and **most recent** departure port — the bookends of its service history in the LCB data. This reveals routing evolution: did a tanker's homebase shift from Singapore to Bangkok over the year?

Use \`FIRST_VALUE\` and \`LAST_VALUE\` window functions partitioned by vessel, combined with a \`ROW_NUMBER\` dedup to return exactly one row per vessel.

**Critical gotcha — LAST_VALUE and window frames:**
With an ORDER BY, the *default* frame is \`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW\`: it ends at the current row (and its ties), so \`LAST_VALUE\` returns the current row's value, not the partition's last. You must specify an explicit frame:
\`\`\`sql
LAST_VALUE(s.origin_port) OVER (
  PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
  ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
)
\`\`\`

Simpler alternative: \`FIRST_VALUE(s.origin_port) OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date DESC, s.shipment_id DESC)\` gives the last port with the default frame.

Add shipment_id after departure_date in every window's ORDER BY. If a vessel had two departures on the same date, the "first" and "last" would otherwise be arbitrary.

**Pattern:** Single CTE \`voyage_data\` computes all four window expressions together (FIRST_VALUE, LAST_VALUE, COUNT, ROW_NUMBER), then the outer query filters \`WHERE rn = 1\` to collapse each vessel to one row.

Return \`vessel_id\`, \`vessel_name\`, \`vessel_type\`, \`voyage_count\`, \`first_origin\`, \`last_origin\`, ordered by \`vessel_id\`.

This exact FIRST_VALUE / LAST_VALUE frame pattern appears in FAANG DS interviews, trading-desk settlement-gap analysis, and logistics routing pipelines at sovereign wealth funds.`,
    hint: "WITH voyage_data AS (SELECT v.vessel_id, v.vessel_name, v.vessel_type, COUNT(*) OVER (PARTITION BY v.vessel_id) AS voyage_count, FIRST_VALUE(s.origin_port) OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id) AS first_origin, LAST_VALUE(s.origin_port) OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_origin, ROW_NUMBER() OVER (PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id) AS rn FROM cargo_shipments s JOIN vessels v ON s.vessel_id = v.vessel_id) — outer: SELECT vessel_id, vessel_name, vessel_type, voyage_count, first_origin, last_origin FROM voyage_data WHERE rn = 1 ORDER BY vessel_id.",
    seedQuery: `WITH voyage_data AS (
  SELECT
    v.vessel_id,
    v.vessel_name,
    v.vessel_type,
    COUNT(*) OVER (PARTITION BY v.vessel_id)              AS voyage_count,
    FIRST_VALUE(s.origin_port) OVER (
      PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
    )                                                      AS first_origin,
    LAST_VALUE(s.origin_port) OVER (
      PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
      ROWS BETWEEN UNBOUNDED PRECEDING AND
    )                                                      AS last_origin,
    ROW_NUMBER() OVER (
      PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
    )                                                      AS rn
  FROM cargo_shipments s
  JOIN vessels v ON s.vessel_id = v.vessel_id
)
SELECT vessel_id, vessel_name, vessel_type, voyage_count,
       first_origin, last_origin
FROM voyage_data
WHERE rn = 1
ORDER BY vessel_id`,
    solutionQuery: `WITH voyage_data AS (
  SELECT
    v.vessel_id,
    v.vessel_name,
    v.vessel_type,
    COUNT(*) OVER (PARTITION BY v.vessel_id)              AS voyage_count,
    FIRST_VALUE(s.origin_port) OVER (
      PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
    )                                                      AS first_origin,
    LAST_VALUE(s.origin_port) OVER (
      PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
      ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
    )                                                      AS last_origin,
    ROW_NUMBER() OVER (
      PARTITION BY v.vessel_id ORDER BY s.departure_date, s.shipment_id
    )                                                      AS rn
  FROM cargo_shipments s
  JOIN vessels v ON s.vessel_id = v.vessel_id
)
SELECT vessel_id, vessel_name, vessel_type, voyage_count,
       first_origin, last_origin
FROM voyage_data
WHERE rn = 1
ORDER BY vessel_id`,
    epoch: 'Expert',
    difficulty: 4,
  },
];
