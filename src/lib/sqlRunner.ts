import { PGlite, types } from '@electric-sql/pglite';
import { buildSeedSql } from './seed';
import type { QueryResult } from '@/types';

const asText = (v: string) => v;

const PLAIN_VALUE_PARSERS = {
  [types.NUMERIC]: (v: string) => Number(v),
  [types.INT8]: (v: string) => Number(v),
  [types.DATE]: asText,
  [types.TIMESTAMP]: asText,
  [types.TIMESTAMPTZ]: asText,
  [types.JSON]: asText,
  [types.JSONB]: asText,
  [types.BYTEA]: asText,
};

const READ_ONLY_SQL_TRANSACTION = '25006';

export async function createSeededDatabase(): Promise<PGlite> {
  const pg = await PGlite.create({ parsers: PLAIN_VALUE_PARSERS });
  const arrayTypes = await pg.query<{ oid: number }>(
    "SELECT oid FROM pg_type WHERE typcategory = 'A'"
  );
  for (const { oid } of arrayTypes.rows) pg.parsers[oid] = asText;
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

export function assertSingleSelect(sql: string): void {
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

export async function runReadOnlyQuery(pg: PGlite, sql: string): Promise<QueryResult> {
  assertSingleSelect(sql);
  let result: QueryResult = { columns: [], values: [] };
  try {
    await pg.transaction(async (tx) => {
      await tx.exec('SET TRANSACTION READ ONLY');
      const res = await tx.query<unknown[]>(sql, [], { rowMode: 'array' });
      result = { columns: res.fields.map((f) => f.name), values: res.rows };
      await tx.rollback();
    });
  } catch (err) {
    // Postgres names the outer SELECT, which reads as nonsense when the
    // write was hidden in a CTE.
    if ((err as { code?: string }).code === READ_ONLY_SQL_TRANSACTION) {
      throw new Error('The terminal is read-only. Queries cannot change data.');
    }
    throw err;
  }
  return result;
}
