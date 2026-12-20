import type { Level } from '@/types';

export const advancedLevels: Level[] = [
  {
    id: 31,
    title: 'Running Cumulative Deposits',
    description: `Treasury wants to see the cumulative total of account balances ordered from highest to lowest — a running total window function.

Return \`account_id\`, \`balance\`, and \`running_total\` using SUM() OVER, ordered by balance descending, then account_id ascending to break ties.

Watch the frame. With only an ORDER BY, the default frame is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, which treats tied balances as one step: every account with the same balance gets the same running total. A running total should grow one row at a time, so spell out ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW and add account_id to the window's ORDER BY so the row order is fixed.`,
    hint: 'Use SUM(balance) OVER (ORDER BY balance DESC, account_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) as running_total, and ORDER BY balance DESC, account_id.',
    seedQuery: `SELECT account_id,
       balance,
       SUM(balance) OVER (
         ORDER BY
         ROWS BETWEEN
       ) AS running_total
  FROM accounts
 ORDER BY balance DESC, account_id`,
    solutionQuery: `SELECT account_id,
       balance,
       SUM(balance) OVER (
         ORDER BY balance DESC, account_id
         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
       ) AS running_total
  FROM accounts
 ORDER BY balance DESC, account_id`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 32,
    title: 'Rank Customers Within Segment',
    description: `Private Banking wants to rank customers by their total balance within each segment to identify the top-ranked client per tier. A customer can hold several accounts, so add up each customer's balances first, then rank the customers.

Return \`customer_name\`, \`segment\`, \`total_balance\`, and \`rank_in_segment\` using RANK() OVER PARTITION BY segment, ordered by segment then rank.

Window functions run after GROUP BY, so one query can do both: group by customer, then rank on the aggregate with RANK() OVER (PARTITION BY c.segment ORDER BY SUM(a.balance) DESC).`,
    hint: 'JOIN customers to accounts, GROUP BY c.customer_id, c.customer_name, c.segment, select SUM(a.balance) AS total_balance, and rank with RANK() OVER (PARTITION BY c.segment ORDER BY SUM(a.balance) DESC).',
    seedQuery: `SELECT
  FROM customers c
  JOIN accounts a ON
 GROUP BY
 ORDER BY `,
    solutionQuery: `SELECT c.customer_name,
       c.segment,
       SUM(a.balance) AS total_balance,
       RANK() OVER (
         PARTITION BY c.segment
             ORDER BY SUM(a.balance) DESC
       ) AS rank_in_segment
  FROM customers c
  JOIN accounts a ON a.customer_id = c.customer_id
 GROUP BY c.customer_id, c.customer_name, c.segment
 ORDER BY c.segment, rank_in_segment`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 33,
    title: 'Month-over-Month Transaction Growth',
    description: `Finance tracks monthly transaction growth using LAG() to compare each month's volume to the prior month.

Return \`month\`, \`total_amount\`, \`prev_month_amount\`, and \`growth_pct\` (rounded to 2dp), ordered by month.

Compute LAG once and reuse it: aggregate by month in one CTE, add the LAG column in a second, then do the arithmetic. Divide by NULLIF(prev_month_amount, 0) so a zero month gives NULL instead of a division-by-zero error. The first month has no previous month, so its growth is NULL.`,
    hint: 'CTE monthly: TO_CHAR(transaction_date, \'YYYY-MM\') AS month, ROUND(SUM(amount), 2) AS total_amount, GROUP BY month. CTE with_prev: add LAG(total_amount) OVER (ORDER BY month) AS prev_month_amount. Outer: ROUND((total_amount - prev_month_amount) / NULLIF(prev_month_amount, 0) * 100, 2).',
    seedQuery: `WITH monthly AS (
  SELECT  AS month,
          AS total_amount
    FROM transactions
   GROUP BY
),
with_prev AS (
  SELECT month,
         total_amount,
          AS prev_month_amount
    FROM monthly
)
SELECT month,
       total_amount,
       prev_month_amount,
        AS growth_pct
  FROM with_prev
 ORDER BY month`,
    solutionQuery: `WITH monthly AS (
  SELECT TO_CHAR(transaction_date, 'YYYY-MM') AS month,
         ROUND(SUM(amount), 2)                AS total_amount
    FROM transactions
   GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')
),
with_prev AS (
  SELECT month,
         total_amount,
         LAG(total_amount) OVER (ORDER BY month) AS prev_month_amount
    FROM monthly
)
SELECT month,
       total_amount,
       prev_month_amount,
       ROUND((total_amount - prev_month_amount) / NULLIF(prev_month_amount, 0) * 100, 2) AS growth_pct
  FROM with_prev
 ORDER BY month`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 34,
    title: 'High-Balance Accounts CTE',
    description: `Using a CTE, first identify all active accounts with a balance above SGD 50,000, then summarise them by customer segment.

Return \`segment\`, \`account_count\`, and \`avg_balance\` (2dp), ordered by avg_balance descending.`,
    hint: 'Define a WITH high_balance AS (...) CTE that filters balance > 50000 and joins customers, then aggregate in the outer query.',
    seedQuery: `WITH high_balance AS (
  SELECT
    FROM accounts a
    JOIN customers c ON
   WHERE
)
SELECT
  FROM high_balance
 GROUP BY
 ORDER BY `,
    solutionQuery: `WITH high_balance AS (
  SELECT a.account_id, a.balance, c.segment
    FROM accounts a
    JOIN customers c ON a.customer_id = c.customer_id
   WHERE a.balance > 50000
     AND a.status = 'Active'
)
SELECT segment,
       COUNT(*)                   AS account_count,
       ROUND(AVG(balance), 2)     AS avg_balance
  FROM high_balance
 GROUP BY segment
 ORDER BY avg_balance DESC`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 35,
    title: 'At-Risk Loan Customers CTE',
    description: `Using a CTE, isolate loans that are in Default or carry a risk grade of D, then return the full customer and loan detail for immediate escalation.

Return \`customer_name\`, \`segment\`, \`principal_amount\`, \`interest_rate\`, \`risk_grade\`, and \`status\`, ordered by principal_amount descending.`,
    hint: 'Build a WITH at_risk AS (...) CTE joining loans and customers, filtering by status = \'Default\' OR risk_grade = \'D\'.',
    seedQuery: `WITH at_risk AS (
  SELECT
    FROM loans l
    JOIN customers c ON
   WHERE
)
SELECT
  FROM at_risk
 ORDER BY `,
    solutionQuery: `WITH at_risk AS (
  SELECT l.loan_id, l.principal_amount, l.interest_rate, l.risk_grade, l.status,
         c.customer_name, c.segment
    FROM loans l
    JOIN customers c ON l.customer_id = c.customer_id
   WHERE l.status = 'Default'
      OR l.risk_grade = 'D'
)
SELECT customer_name,
       segment,
       principal_amount,
       interest_rate,
       risk_grade,
       status
  FROM at_risk
 ORDER BY principal_amount DESC`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 36,
    title: 'Balance Quartiles with NTILE',
    description: `Wealth segmentation: bucket all active accounts into four equal-sized quartiles by balance using NTILE(4), so the top 25% can be targeted for Private Banking upgrade.

Return \`customer_name\`, \`balance\`, and \`quartile\`, ordered by balance descending.

NTILE splits by row position, so tied balances on a quartile boundary could land in either bucket. Add a unique tie-breaker (a.account_id) to the window's ORDER BY so the split is fixed.`,
    hint: 'Filter WHERE a.status = \'Active\' and use NTILE(4) OVER (ORDER BY a.balance DESC, a.account_id) as quartile.',
    seedQuery: `SELECT
  FROM accounts a
  JOIN customers c ON
 WHERE
 ORDER BY `,
    solutionQuery: `SELECT c.customer_name,
       a.balance,
       NTILE(4) OVER (ORDER BY a.balance DESC, a.account_id) AS quartile
  FROM accounts a
  JOIN customers c ON a.customer_id = c.customer_id
 WHERE a.status = 'Active'
 ORDER BY a.balance DESC`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 37,
    title: 'First Transaction per Account',
    description: `Onboarding analytics: find each account's very first transaction using ROW_NUMBER() partitioned by account.

Return \`account_id\`, \`transaction_date\`, \`amount\`, and \`merchant_category\` for only the first transaction per account, ordered by account_id.

Always give ROW_NUMBER a unique tie-breaker. If an account had two transactions on its first day, ORDER BY transaction_date alone would pick one of them arbitrarily, and the same query could return different rows on different runs. Adding transaction_id makes the choice fixed. PostgreSQL also has a shortcut for "first row per group": SELECT DISTINCT ON (account_id) ... ORDER BY account_id, transaction_date, transaction_id.`,
    hint: 'Assign ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY transaction_date, transaction_id), then filter WHERE rn = 1 in an outer query.',
    seedQuery: `SELECT account_id,
       transaction_date,
       amount,
       merchant_category
  FROM (
    SELECT
           ROW_NUMBER() OVER (
             PARTITION BY
                 ORDER BY
           ) AS rn
      FROM transactions
  )
 WHERE rn = 1
 ORDER BY account_id`,
    solutionQuery: `SELECT account_id,
       transaction_date,
       amount,
       merchant_category
  FROM (
    SELECT account_id,
           transaction_date,
           amount,
           merchant_category,
           ROW_NUMBER() OVER (
             PARTITION BY account_id
                 ORDER BY transaction_date, transaction_id
           ) AS rn
      FROM transactions
  )
 WHERE rn = 1
 ORDER BY account_id`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 38,
    title: 'Account Age in Days',
    description: `Retention analysis: calculate how many days each active account has been open as of 30 Jun 2024, to identify long-tenured customers for loyalty rewards.

Return \`account_id\`, \`customer_name\`, \`opened_date\`, and \`days_open\` for accounts with status \`Active\`, ordered by days_open descending.`,
    hint: 'Subtracting one DATE from another gives whole days in PostgreSQL: DATE \'2024-06-30\' - opened_date AS days_open. Filter WHERE a.status = \'Active\'.',
    seedQuery: `SELECT
  FROM accounts a
  JOIN customers c ON
 WHERE
 ORDER BY `,
    solutionQuery: `SELECT a.account_id,
       c.customer_name,
       a.opened_date,
       DATE '2024-06-30' - a.opened_date AS days_open
  FROM accounts a
  JOIN customers c ON a.customer_id = c.customer_id
 WHERE a.status = 'Active'
 ORDER BY days_open DESC`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 39,
    title: 'Transactions Above Personal Average',
    description: `Fraud pre-screening: flag transactions where the amount exceeds that customer's own average transaction value — an early signal of unusual activity.

Return \`transaction_id\`, \`customer_name\`, \`amount\`, and \`merchant_category\` for such transactions, ordered by amount descending. Limit 20 rows.

Mind the grain: the average is per customer, not per account. A customer can hold several accounts, so partition by customer_id.

Use a window function: AVG(t.amount) OVER (PARTITION BY c.customer_id) puts each customer's average on every one of their rows in a single pass over transactions. Window functions can't appear in WHERE, so compute the average in a CTE and filter in the outer query.

A correlated subquery also works (WHERE t.amount > (SELECT AVG(t2.amount) ... WHERE a2.customer_id = a.customer_id)), and the checker accepts it. It must return one value, so select only the AVG and correlate on the customer. It reads and joins transactions a second time, though, so the window version is the better habit.`,
    hint: 'CTE: join transactions → accounts → customers and add AVG(t.amount) OVER (PARTITION BY c.customer_id) AS customer_avg_amount. Outer query: WHERE amount > customer_avg_amount ORDER BY amount DESC LIMIT 20.',
    seedQuery: `WITH customer_transactions AS (
  SELECT t.transaction_id,
         c.customer_name,
         t.amount,
         t.merchant_category,
          AS customer_avg_amount
    FROM transactions t
    JOIN accounts a  ON
    JOIN customers c ON
)
SELECT transaction_id,
       customer_name,
       amount,
       merchant_category
  FROM customer_transactions
 WHERE
 ORDER BY
 LIMIT 20`,
    solutionQuery: `WITH customer_transactions AS (
  SELECT t.transaction_id,
         c.customer_name,
         t.amount,
         t.merchant_category,
         AVG(t.amount) OVER (PARTITION BY c.customer_id) AS customer_avg_amount
    FROM transactions t
    JOIN accounts a  ON t.account_id  = a.account_id
    JOIN customers c ON a.customer_id = c.customer_id
)
SELECT transaction_id,
       customer_name,
       amount,
       merchant_category
  FROM customer_transactions
 WHERE amount > customer_avg_amount
 ORDER BY amount DESC
 LIMIT 20`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 40,
    title: 'Investment Cross-Sell Targets',
    description: `Cross-sell opportunity: identify customers who hold an active account but have never opened an Investment-type product — prime targets for the LCB CPF / Wealth Management pitch.

Return \`customer_name\`, \`segment\`, and \`credit_score\`, ordered by credit_score descending.

Two conditions, two correlated subqueries: EXISTS (an account with status \`Active\`) AND NOT EXISTS (an account whose product_type is \`Investment\`). Each stops at the first matching row.

Avoid NOT IN for "has none of these". If its subquery ever returns a NULL, NOT IN is never true and you silently get zero rows. NOT EXISTS has no such trap. The checker accepts a NOT IN answer here, because customer_id is never NULL, but NOT EXISTS is the habit to build.`,
    hint: 'WHERE EXISTS (SELECT 1 FROM accounts a WHERE a.customer_id = c.customer_id AND a.status = \'Active\') AND NOT EXISTS (SELECT 1 FROM accounts a JOIN products p ON a.product_id = p.product_id WHERE a.customer_id = c.customer_id AND p.product_type = \'Investment\').',
    seedQuery: `SELECT
  FROM customers c
 WHERE EXISTS (
         SELECT 1
           FROM accounts a
          WHERE
       )
   AND NOT EXISTS (
         SELECT 1
           FROM accounts a
           JOIN products p ON
          WHERE
       )
 ORDER BY `,
    solutionQuery: `SELECT c.customer_name,
       c.segment,
       c.credit_score
  FROM customers c
 WHERE EXISTS (
         SELECT 1
           FROM accounts a
          WHERE a.customer_id = c.customer_id
            AND a.status = 'Active'
       )
   AND NOT EXISTS (
         SELECT 1
           FROM accounts a
           JOIN products p ON a.product_id = p.product_id
          WHERE a.customer_id = c.customer_id
            AND p.product_type = 'Investment'
       )
 ORDER BY c.credit_score DESC`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  // ============================================================
  // MARITIME TRADE FINANCE INTRO (Levels 41–44)
  // New tables: vessels, cargo_shipments, trade_finance_facilities
  // Introductory difficulty before Expert-tier maritime analytics
  // ============================================================

  {
    id: 41,
    title: 'LCB Fleet Registry',
    description: `LCB's Trade Finance division finances a fleet of merchant vessels. The shipping desk needs the complete vessel registry sorted by cargo capacity.

Return \`vessel_name\`, \`vessel_type\`, \`flag_state\`, and \`dwt_tonnes\` from the \`vessels\` table, ordered by \`dwt_tonnes\` descending.`,
    hint: 'SELECT four columns FROM vessels ORDER BY dwt_tonnes DESC.',
    seedQuery: `SELECT
  FROM vessels
 ORDER BY `,
    solutionQuery: `SELECT vessel_name,
       vessel_type,
       flag_state,
       dwt_tonnes
  FROM vessels
 ORDER BY dwt_tonnes DESC`,
    epoch: 'Advanced',
    difficulty: 2,
  },

  {
    id: 42,
    title: 'Delayed Cargo Alert',
    description: `Operations Control has flagged all shipments currently showing a \`Delayed\` status — the bank needs to assess cargo insurance exposure immediately.

Return \`shipment_id\`, \`vessel_name\`, \`origin_port\`, \`destination_port\`, and \`cargo_value_usd\` for delayed shipments, ordered by \`cargo_value_usd\` descending.`,
    hint: 'JOIN cargo_shipments to vessels on vessel_id, filter WHERE status = \'Delayed\'.',
    seedQuery: `SELECT
  FROM cargo_shipments s
  JOIN vessels v ON
 WHERE
 ORDER BY `,
    solutionQuery: `SELECT s.shipment_id,
       v.vessel_name,
       s.origin_port,
       s.destination_port,
       s.cargo_value_usd
  FROM cargo_shipments s
  JOIN vessels v ON s.vessel_id = v.vessel_id
 WHERE s.status = 'Delayed'
 ORDER BY s.cargo_value_usd DESC`,
    epoch: 'Advanced',
    difficulty: 2,
  },

  {
    id: 43,
    title: 'Trade Finance Utilisation Rate',
    description: `Risk Management monitors how much of each customer's active trade finance facilities are drawn down. High utilisation (>85%) signals liquidity pressure.

Using a CTE, aggregate active \`trade_finance_facilities\` per customer. Return \`customer_name\`, \`segment\`, \`facility_count\`, \`total_facility\`, \`total_utilised\`, and \`utilisation_pct\` (1dp), ordered by \`utilisation_pct\` descending.`,
    hint: 'CTE: SUM facility_amount and utilised_amount per customer_id WHERE status = \'Active\'. Outer query: JOIN to customers, compute ROUND(utilised*100.0/facility, 1).',
    seedQuery: `WITH facility_summary AS (
  SELECT customer_id,
         COUNT(*)                              AS facility_count,
         ROUND(SUM(facility_amount), 0)        AS total_facility,
         ROUND(SUM(utilised_amount), 0)        AS total_utilised,
          AS utilisation_pct
    FROM trade_finance_facilities
   WHERE
   GROUP BY customer_id
)
SELECT
  FROM facility_summary fs
  JOIN customers c ON
 ORDER BY `,
    solutionQuery: `WITH facility_summary AS (
  SELECT customer_id,
         COUNT(*)                                              AS facility_count,
         ROUND(SUM(facility_amount), 0)                       AS total_facility,
         ROUND(SUM(utilised_amount), 0)                       AS total_utilised,
         ROUND(SUM(utilised_amount) * 100.0 / SUM(facility_amount), 1) AS utilisation_pct
    FROM trade_finance_facilities
   WHERE status = 'Active'
   GROUP BY customer_id
)
SELECT c.customer_name,
       c.segment,
       fs.facility_count,
       fs.total_facility,
       fs.total_utilised,
       fs.utilisation_pct
  FROM facility_summary fs
  JOIN customers c ON fs.customer_id = c.customer_id
 ORDER BY fs.utilisation_pct DESC`,
    epoch: 'Advanced',
    difficulty: 3,
  },

  {
    id: 44,
    title: 'Vessel Cargo Revenue Ranking',
    description: `The Fleet Analytics team wants each vessel ranked by total cargo value within its vessel type — to identify the highest-earning ship per category.

Use a CTE to compute per-vessel stats, then apply \`RANK() OVER (PARTITION BY vessel_type ORDER BY total_cargo_value DESC)\`.

Return \`vessel_name\`, \`vessel_type\`, \`shipment_count\`, \`total_cargo_value\`, and \`rank_in_type\`, ordered by \`vessel_type\` then \`rank_in_type\`.`,
    hint: 'CTE: JOIN vessels to cargo_shipments, GROUP BY vessel, SUM cargo_value_usd. Outer query: RANK() OVER (PARTITION BY vessel_type ORDER BY total_cargo_value DESC).',
    seedQuery: `WITH vessel_stats AS (
  SELECT v.vessel_id, v.vessel_name, v.vessel_type,
         COUNT(s.shipment_id)                AS shipment_count,
         ROUND(SUM(s.cargo_value_usd), 0)    AS total_cargo_value
    FROM vessels v
    JOIN cargo_shipments s ON
   GROUP BY
)
SELECT vessel_name, vessel_type, shipment_count, total_cargo_value,
        AS rank_in_type
  FROM vessel_stats
 ORDER BY `,
    solutionQuery: `WITH vessel_stats AS (
  SELECT v.vessel_id, v.vessel_name, v.vessel_type,
         COUNT(s.shipment_id)             AS shipment_count,
         ROUND(SUM(s.cargo_value_usd), 0) AS total_cargo_value
    FROM vessels v
    JOIN cargo_shipments s ON v.vessel_id = s.vessel_id
   GROUP BY v.vessel_id, v.vessel_name, v.vessel_type
)
SELECT vessel_name,
       vessel_type,
       shipment_count,
       total_cargo_value,
       RANK() OVER (
         PARTITION BY vessel_type
             ORDER BY total_cargo_value DESC
       ) AS rank_in_type
  FROM vessel_stats
 ORDER BY vessel_type, rank_in_type`,
    epoch: 'Advanced',
    difficulty: 3,
  },
];
