export interface ColumnInfo {
  name: string;
  type: string;
  description: string;
  primaryKey?: boolean;
  foreignKey?: string;
}

export interface TableSchema {
  description: string;
  columns: ColumnInfo[];
  sample: string;
}

export const SCHEMA: Record<string, TableSchema> = {
  customers: {
    description: 'LCB customer profiles with segment and credit data',
    columns: [
      { name: 'customer_id',   type: 'INTEGER', description: 'Unique identifier',                      primaryKey: true },
      { name: 'customer_name', type: 'TEXT',    description: 'Full customer name'                                       },
      { name: 'segment',       type: 'TEXT',    description: 'Banking tier: Mass / Priority / Private / SME'           },
      { name: 'credit_score',  type: 'INTEGER', description: 'Credit score (300–850)'                                  },
      { name: 'join_date',     type: 'DATE',    description: 'Date customer onboarded (YYYY-MM-DD)'                    },
      { name: 'ab_test_group', type: 'TEXT',    description: 'Experiment arm: A (control) or B (variant)'              },
    ],
    sample: 'SELECT * FROM customers LIMIT 5;',
  },
  products: {
    description: 'LCB product catalogue — savings, loans, investments, cards',
    columns: [
      { name: 'product_id',    type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'product_name',  type: 'TEXT',    description: 'Full product name (e.g. LCB EasySave Account)' },
      { name: 'product_type',  type: 'TEXT',    description: 'Category: Savings / Current / Fixed Deposit / Investment / Loan / Credit Card' },
      { name: 'interest_rate', type: 'NUMERIC(5,2)',    description: 'Annual interest rate (%)' },
      { name: 'min_balance',   type: 'NUMERIC(14,2)',    description: 'Minimum balance required (SGD)' },
    ],
    sample: 'SELECT * FROM products;',
  },
  branches: {
    description: 'LCB branch network across Singapore',
    columns: [
      { name: 'branch_id',   type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'branch_name', type: 'TEXT',    description: 'Branch name (e.g. LCB Marina Bay HQ)' },
      { name: 'city',        type: 'TEXT',    description: 'City (all Singapore)' },
      { name: 'region',      type: 'TEXT',    description: 'Planning region: Central / East / West / North' },
      { name: 'branch_type', type: 'TEXT',    description: 'HQ / High Street / Community / Business Centre' },
    ],
    sample: 'SELECT * FROM branches;',
  },
  accounts: {
    description: 'Customer accounts linking customers, products and branches',
    columns: [
      { name: 'account_id',  type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'customer_id', type: 'INTEGER', description: 'FK → customers',    foreignKey: 'customers.customer_id' },
      { name: 'product_id',  type: 'INTEGER', description: 'FK → products',     foreignKey: 'products.product_id'   },
      { name: 'branch_id',   type: 'INTEGER', description: 'FK → branches',     foreignKey: 'branches.branch_id'    },
      { name: 'balance',     type: 'NUMERIC(14,2)',    description: 'Current balance (SGD)' },
      { name: 'opened_date', type: 'DATE',    description: 'Account open date (YYYY-MM-DD)' },
      { name: 'status',      type: 'TEXT',    description: 'Active / Dormant / Closed' },
    ],
    sample: 'SELECT * FROM accounts LIMIT 5;',
  },
  transactions: {
    description: 'All debit and credit transactions on LCB accounts',
    columns: [
      { name: 'transaction_id',   type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'account_id',       type: 'INTEGER', description: 'FK → accounts', foreignKey: 'accounts.account_id' },
      { name: 'amount',           type: 'NUMERIC(14,2)',    description: 'Transaction amount (SGD)' },
      { name: 'transaction_type', type: 'TEXT',    description: 'Credit or Debit' },
      { name: 'transaction_date', type: 'DATE',    description: 'Date (YYYY-MM-DD)' },
      { name: 'merchant_category',type: 'TEXT',    description: 'Category: Salary Credit / Hawker Centre / Grab / MRT Top-up / …' },
      { name: 'channel',          type: 'TEXT',    description: 'Channel: PayNow / FAST / GIRO / ATM / Card / Online / Branch' },
    ],
    sample: 'SELECT * FROM transactions LIMIT 5;',
  },
  loans: {
    description: 'LCB loan book — home loans, car loans, personal credit',
    columns: [
      { name: 'loan_id',          type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'customer_id',      type: 'INTEGER', description: 'FK → customers', foreignKey: 'customers.customer_id' },
      { name: 'product_id',       type: 'INTEGER', description: 'FK → products',  foreignKey: 'products.product_id'   },
      { name: 'principal_amount', type: 'NUMERIC(14,2)',    description: 'Original loan principal (SGD)' },
      { name: 'interest_rate',    type: 'NUMERIC(5,2)',    description: 'Annual interest rate (%)' },
      { name: 'term_months',      type: 'INTEGER', description: 'Loan term in months' },
      { name: 'start_date',       type: 'DATE',    description: 'Loan disbursement date (YYYY-MM-DD)' },
      { name: 'status',           type: 'TEXT',    description: 'Active / Paid Off / Default' },
      { name: 'risk_grade',       type: 'TEXT',    description: 'Risk grade A (best) → E (worst)' },
    ],
    sample: 'SELECT * FROM loans;',
  },
  vessels: {
    description: 'Merchant vessels financed by LCB Trade Finance division',
    columns: [
      { name: 'vessel_id',         type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'vessel_name',       type: 'TEXT',    description: 'Vessel name (e.g. MV Lion Prosperity)' },
      { name: 'vessel_type',       type: 'TEXT',    description: 'Container / Bulk Carrier / Tanker / RORO' },
      { name: 'flag_state',        type: 'TEXT',    description: 'Flag registry (SGP / PAN / LBR / MHL / BHS)' },
      { name: 'dwt_tonnes',        type: 'INTEGER', description: 'Deadweight tonnage (cargo capacity)' },
      { name: 'year_built',        type: 'INTEGER', description: 'Year of construction' },
      { name: 'owner_customer_id', type: 'INTEGER', description: 'FK → customers (nullable)', foreignKey: 'customers.customer_id' },
    ],
    sample: 'SELECT * FROM vessels;',
  },
  cargo_shipments: {
    description: 'Individual cargo voyages on LCB-financed vessels',
    columns: [
      { name: 'shipment_id',      type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'vessel_id',        type: 'INTEGER', description: 'FK → vessels', foreignKey: 'vessels.vessel_id' },
      { name: 'origin_port',      type: 'TEXT',    description: 'Departure port (e.g. Singapore, Port Klang)' },
      { name: 'destination_port', type: 'TEXT',    description: 'Arrival port (e.g. Rotterdam, Shanghai)' },
      { name: 'cargo_type',       type: 'TEXT',    description: 'Electronics / Crude Oil / Grain / Steel / Chemicals / Consumer Goods' },
      { name: 'cargo_value_usd',  type: 'NUMERIC(14,2)',    description: 'Declared cargo value (USD)' },
      { name: 'departure_date',   type: 'DATE',    description: 'Date vessel departed (YYYY-MM-DD)' },
      { name: 'arrival_date',     type: 'DATE',    description: 'Date vessel arrived — NULL if still at sea' },
      { name: 'status',           type: 'TEXT',    description: 'In Transit / Arrived / Delayed' },
    ],
    sample: 'SELECT * FROM cargo_shipments LIMIT 5;',
  },
  trade_finance_facilities: {
    description: 'LCB trade finance credit lines tied to customers and vessels',
    columns: [
      { name: 'facility_id',     type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'customer_id',     type: 'INTEGER', description: 'FK → customers', foreignKey: 'customers.customer_id' },
      { name: 'vessel_id',       type: 'INTEGER', description: 'FK → vessels (nullable)', foreignKey: 'vessels.vessel_id' },
      { name: 'facility_type',   type: 'TEXT',    description: 'Letter of Credit / Shipping Guarantee / Trade Loan / Bills Discount' },
      { name: 'facility_amount', type: 'NUMERIC(14,2)',    description: 'Total approved facility (USD)' },
      { name: 'utilised_amount', type: 'NUMERIC(14,2)',    description: 'Amount currently drawn down (USD)' },
      { name: 'expiry_date',     type: 'DATE',    description: 'Facility expiry date (YYYY-MM-DD)' },
      { name: 'status',          type: 'TEXT',    description: 'Active / Expired / Cancelled' },
    ],
    sample: 'SELECT * FROM trade_finance_facilities;',
  },
  portal_logins: {
    description: 'Customer digital banking portal login events — used for cohort & session analysis',
    columns: [
      { name: 'login_id',    type: 'INTEGER', description: 'Unique identifier', primaryKey: true },
      { name: 'customer_id', type: 'INTEGER', description: 'FK → customers', foreignKey: 'customers.customer_id' },
      { name: 'login_at',    type: 'TIMESTAMP',    description: 'Login timestamp (YYYY-MM-DD HH:MM:SS)' },
    ],
    sample: 'SELECT * FROM portal_logins ORDER BY customer_id, login_at;',
  },
};
