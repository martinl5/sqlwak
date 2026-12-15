import { executeQuery } from './db';
import type { QueryResult } from '@/types';

interface ValidationResult {
  success: boolean;
  message: string;
  userResult?: QueryResult;
  expectedResult?: QueryResult;
}

interface ValidateOptions {
  /** Overrides the ORDER BY inference; see solutionRequiresOrder. */
  orderMatters?: boolean;
}

// Expected results are cached per solution query. Safe because executeQuery
// runs every statement in a rolled-back read-only transaction, so the seeded
// data never changes.
const expectedCache = new Map<string, QueryResult>();

async function expectedFor(solutionQuery: string): Promise<QueryResult> {
  let expected = expectedCache.get(solutionQuery);
  if (!expected) {
    expected = await executeQuery(solutionQuery);
    expectedCache.set(solutionQuery, expected);
  }
  return expected;
}

export async function validateQuery(
  userQuery: string,
  solutionQuery: string,
  options: ValidateOptions = {}
): Promise<ValidationResult> {
  let userResult: QueryResult;
  try {
    userResult = await executeQuery(userQuery);
  } catch (error) {
    return { success: false, message: getErrorMessage(error) };
  }

  const expectedResult = await expectedFor(solutionQuery);

  const orderMatters = options.orderMatters ?? solutionRequiresOrder(solutionQuery);
  const orderKeys = orderMatters
    ? extractOrderKeyIndices(solutionQuery, expectedResult.columns)
    : null;
  const failure = compareResults(userResult, expectedResult, orderMatters, orderKeys);

  if (!failure) {
    return {
      success: true,
      message: 'Query accepted — results match the expected report.',
      userResult,
      expectedResult,
    };
  }
  return { success: false, message: failure, userResult, expectedResult };
}

/**
 * Shape of a level's expected result (columns and row count) for escalating
 * hints — reveals structure without revealing values.
 */
export async function getExpectedShape(
  solutionQuery: string
): Promise<{ columns: string[]; rows: number } | null> {
  try {
    const expected = await expectedFor(solutionQuery);
    return { columns: expected.columns, rows: expected.values.length };
  } catch {
    return null;
  }
}

/**
 * True if the solution has an ORDER BY outside any parentheses (i.e. not just
 * inside a window OVER(...) or a subquery), meaning the task expects the
 * final rows in a specific order.
 */
export function solutionRequiresOrder(solutionQuery: string): boolean {
  let sql = solutionQuery.replace(/'(?:[^']|'')*'/g, "''");
  let prev = '';
  while (prev !== sql) {
    prev = sql;
    sql = sql.replace(/\([^()]*\)/g, ' ');
  }
  return /\border\s+by\b/i.test(sql);
}

/**
 * Maps the solution's outer ORDER BY terms to indices in the result columns.
 * Returns null when any term can't be resolved to a column (e.g. it's an
 * expression not in the select list), in which case callers should fall back
 * to strict positional comparison.
 */
export function extractOrderKeyIndices(
  solutionQuery: string,
  columns: string[]
): number[] | null {
  let sql = solutionQuery.replace(/'(?:[^']|'')*'/g, "''");
  let prev = '';
  while (prev !== sql) {
    prev = sql;
    sql = sql.replace(/\([^()]*\)/g, ' ');
  }
  const match = sql.match(/\border\s+by\b([\s\S]*)$/i);
  if (!match) return null;
  const clause = match[1].replace(/\b(limit|offset)\b[\s\S]*$/i, '');

  const indices: number[] = [];
  for (const rawTerm of clause.split(',')) {
    const term = rawTerm
      .replace(/\b(asc|desc|collate\s+\w+|nulls\s+(first|last))\b/gi, ' ')
      .trim();
    if (/^\d+$/.test(term)) {
      const idx = Number(term) - 1;
      if (idx < 0 || idx >= columns.length) return null;
      indices.push(idx);
      continue;
    }
    // Strip a table/alias qualifier so e.g. `c.segment` matches `segment`.
    const name = term.includes('.') ? term.slice(term.lastIndexOf('.') + 1) : term;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return null;
    const idx = columns.findIndex((c) => c.toLowerCase() === name.toLowerCase());
    if (idx === -1) return null;
    indices.push(idx);
  }
  return indices.length > 0 ? indices : null;
}

/**
 * Compares the user's result to the expected one. Returns null when they
 * match, otherwise a message describing the first difference found.
 * When orderMatters is false, rows are compared as a multiset so any row
 * order is accepted. When orderMatters is true and orderKeys (column indices
 * of the solution's ORDER BY terms) are given, rows that tie on those keys
 * are compared as a multiset — an ORDER BY only constrains relative order
 * between rows with different key values, so any tie order is correct.
 */
export function compareResults(
  user: QueryResult,
  expected: QueryResult,
  orderMatters: boolean,
  orderKeys?: number[] | null
): string | null {
  if (user.columns.length !== expected.columns.length) {
    return `Expected ${expected.columns.length} column(s) (${expected.columns.join(', ')}) but your query returned ${user.columns.length} (${user.columns.join(', ') || 'none'}).`;
  }

  // SQL identifiers are case-insensitive, so accept any casing of the
  // expected column names/aliases.
  for (let i = 0; i < user.columns.length; i++) {
    if (user.columns[i].toLowerCase() !== expected.columns[i].toLowerCase()) {
      return `Column ${i + 1} should be named \`${expected.columns[i]}\` but your query returned \`${user.columns[i]}\`. Check your column order and aliases (AS).`;
    }
  }

  if (user.values.length !== expected.values.length) {
    return `Your query returned ${user.values.length} row(s) but ${expected.values.length} were expected. Check your WHERE / GROUP BY / LIMIT clauses.`;
  }

  if (orderMatters && orderKeys && orderKeys.length > 0) {
    // Within each run of expected rows tied on the ORDER BY keys, accept the
    // user's rows in any order by comparing both slices canonically sorted.
    let start = 0;
    while (start < expected.values.length) {
      let end = start + 1;
      while (
        end < expected.values.length &&
        orderKeys.every((k) => valuesEqual(expected.values[end][k], expected.values[start][k]))
      ) {
        end++;
      }
      const userGroup = sortedForComparison(user.values.slice(start, end));
      const expectedGroup = sortedForComparison(expected.values.slice(start, end));
      const failure = firstDifference(userGroup, expectedGroup, expected.columns, true, start);
      if (failure) return failure;
      start = end;
    }
    return null;
  }

  const userRows = orderMatters ? user.values : sortedForComparison(user.values);
  const expectedRows = orderMatters ? expected.values : sortedForComparison(expected.values);
  return firstDifference(userRows, expectedRows, expected.columns, orderMatters, 0);
}

function firstDifference(
  userRows: unknown[][],
  expectedRows: unknown[][],
  columns: string[],
  orderMatters: boolean,
  rowOffset: number
): string | null {
  for (let row = 0; row < userRows.length; row++) {
    for (let col = 0; col < userRows[row].length; col++) {
      if (!valuesEqual(userRows[row][col], expectedRows[row][col])) {
        if (orderMatters) {
          return `Row ${rowOffset + row + 1} differs from the expected result in \`${columns[col]}\` (got ${formatValue(userRows[row][col])}, expected ${formatValue(expectedRows[row][col])}). If the values look right, check your ORDER BY.`;
        }
        return `The values in \`${columns[col]}\` don't match the expected result (e.g. got ${formatValue(userRows[row][col])} where ${formatValue(expectedRows[row][col])} was expected).`;
      }
    }
  }
  return null;
}

/** Canonical row ordering for order-insensitive comparison. */
function sortedForComparison(rows: unknown[][]): unknown[][] {
  return [...rows].sort((a, b) => {
    const ka = rowKey(a);
    const kb = rowKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

function rowKey(row: unknown[]): string {
  return row
    .map((v) => {
      if (v === null || v === undefined) return '\u0000null';
      // Fixed precision so float noise doesn't change the sort key.
      if (typeof v === 'number') return `n:${v.toFixed(6)}`;
      return `s:${String(v)}`;
    })
    .join('\u0001');
}

export function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a === 'number' && typeof b === 'number') {
    // Relative tolerance: absorbs float arithmetic noise without letting
    // large monetary aggregates drift (an absolute epsilon would).
    const scale = Math.max(Math.abs(a), Math.abs(b));
    return Math.abs(a - b) <= Math.max(1e-9, scale * 1e-9);
  }
  // Strings compare exactly: PostgreSQL's = is case-sensitive, and the game
  // shouldn't teach otherwise.
  return false;
}

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'string') return `'${v}'`;
  return String(v);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unknown error occurred';
}
