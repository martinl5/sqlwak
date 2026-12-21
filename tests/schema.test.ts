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

  it('runs every sample query', async () => {
    for (const info of Object.values(SCHEMA)) {
      await expect(db.query(info.sample)).resolves.toBeDefined();
    }
  });
});
