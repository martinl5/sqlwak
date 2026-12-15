import { PGlite, types } from '@electric-sql/pglite';
import { buildSeedSql } from './seed';
import type { QueryResult } from '@/types';

const asText = (v: string) => v;

/**
 * A fresh, seeded PostgreSQL instance. Numbers reach the UI as JS numbers and
 * dates/timestamps as the ISO text Postgres prints, so results render and
 * compare the same everywhere.
 */
export async function createSeededDatabase(): Promise<PGlite> {
  const pg = await PGlite.create({
    parsers: {
      [types.NUMERIC]: (v: string) => Number(v),
      [types.INT8]: (v: string) => Number(v),
      [types.DATE]: asText,
      [types.TIMESTAMP]: asText,
      [types.TIMESTAMPTZ]: asText,
    },
  });
  await pg.exec(buildSeedSql());
  return pg;
}

function stripCommentsAndLiterals(sql: string): string {
  return sql
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""')
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ');
}

/**
 * Friendly up-front message for the common mistakes. The real guard is the
 * read-only, rolled-back transaction in runReadOnlyQuery.
 */
export function assertReadOnlyQuery(sql: string): void {
  const stripped = stripCommentsAndLiterals(sql).trim();
  if (!/^(SELECT|WITH)\b/i.test(stripped)) {
    throw new Error(
      'Only read-only queries are allowed in the terminal. Start your query with SELECT (or WITH for CTEs).'
    );
  }
  if (/;\s*\S/.test(stripped)) {
    throw new Error('Run one SQL statement at a time.');
  }
}

/**
 * Runs one statement inside a READ ONLY transaction that is always rolled
 * back, so no query (including a data-modifying CTE or set_config call) can
 * change the shared database or its session settings.
 */
export async function runReadOnlyQuery(pg: PGlite, sql: string): Promise<QueryResult> {
  assertReadOnlyQuery(sql);
  let result: QueryResult = { columns: [], values: [] };
  try {
    await pg.transaction(async (tx) => {
      await tx.exec('SET TRANSACTION READ ONLY');
      const res = await tx.query<unknown[]>(sql, [], { rowMode: 'array' });
      result = { columns: res.fields.map((f) => f.name), values: res.rows };
      await tx.rollback();
    });
  } catch (err) {
    // 25006 read_only_sql_transaction: Postgres names the outer SELECT, which
    // reads as nonsense when the write was hidden in a CTE.
    if ((err as { code?: string }).code === '25006') {
      throw new Error('The terminal is read-only: queries cannot change data.');
    }
    throw err;
  }
  return result;
}
