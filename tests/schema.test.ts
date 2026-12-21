import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { SCHEMA } from '@/lib/schema';
import { createSeededDatabase } from '@/lib/sqlRunner';

let db: PGlite;

beforeAll(async () => {
  db = await createSeededDatabase();
});

async function liveColumns(): Promise<Record<string, string[]>> {
  const { rows } = await db.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`
  );
  const byTable: Record<string, string[]> = {};
  for (const { table_name, column_name } of rows) {
    (byTable[table_name] ??= []).push(column_name);
  }
  return byTable;
}

interface LiveColumn {
  type: string;
  primaryKey: boolean;
  foreignKey: string | null;
}

async function liveDetails(): Promise<Record<string, LiveColumn>> {
  const { rows: columns } = await db.query<{ tbl: string; col: string; type: string }>(
    `SELECT c.relname AS tbl, a.attname AS col, format_type(a.atttypid, a.atttypmod) AS type
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped`
  );
  const { rows: keys } = await db.query<{ tbl: string; col: string; kind: string; ref: string | null }>(
    `SELECT c.relname AS tbl, a.attname AS col, k.contype AS kind,
            CASE WHEN k.contype = 'f' THEN rc.relname || '.' || ra.attname END AS ref
       FROM pg_constraint k
       JOIN pg_class c ON c.oid = k.conrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
       JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
       LEFT JOIN pg_class rc ON rc.oid = k.confrelid
       LEFT JOIN pg_attribute ra ON ra.attrelid = k.confrelid AND ra.attnum = k.confkey[1]
      WHERE n.nspname = 'public' AND k.contype IN ('p', 'f') AND array_length(k.conkey, 1) = 1`
  );
  const live: Record<string, LiveColumn> = {};
  for (const { tbl, col, type } of columns) {
    live[`${tbl}.${col}`] = { type, primaryKey: false, foreignKey: null };
  }
  for (const { tbl, col, kind, ref } of keys) {
    if (kind === 'p') live[`${tbl}.${col}`].primaryKey = true;
    else live[`${tbl}.${col}`].foreignKey = ref;
  }
  return live;
}

const PG_TYPE_NAME: Record<string, string> = {
  TIMESTAMP: 'timestamp without time zone',
};

describe('schema catalogue', () => {
  it('documents exactly the tables the seed creates', async () => {
    expect(Object.keys(SCHEMA).sort()).toEqual(Object.keys(await liveColumns()).sort());
  });

  it('documents exactly the columns of each table, in order', async () => {
    const live = await liveColumns();
    for (const [table, info] of Object.entries(SCHEMA)) {
      expect({ table, columns: info.columns.map((c) => c.name) }).toEqual({ table, columns: live[table] });
    }
  });

  it('documents each column\'s type and keys as the database has them', async () => {
    const live = await liveDetails();
    for (const [table, info] of Object.entries(SCHEMA)) {
      for (const col of info.columns) {
        const documented = {
          type: PG_TYPE_NAME[col.type] ?? col.type.toLowerCase(),
          primaryKey: !!col.primaryKey,
          foreignKey: col.foreignKey ?? null,
        };
        expect({ column: `${table}.${col.name}`, ...documented })
          .toEqual({ column: `${table}.${col.name}`, ...live[`${table}.${col.name}`] });
      }
    }
  });

  it('runs every sample query', async () => {
    for (const info of Object.values(SCHEMA)) {
      await expect(db.query(info.sample)).resolves.toBeDefined();
    }
  });
});
