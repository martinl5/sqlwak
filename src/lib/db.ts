import type { PGlite } from '@electric-sql/pglite';
import { createSeededDatabase, runReadOnlyQuery } from './sqlRunner';
import type { QueryResult } from '@/types';

let initPromise: Promise<PGlite> | null = null;

export function initDatabase(): Promise<PGlite> {
  initPromise ??= createSeededDatabase();
  return initPromise;
}

export async function executeReadOnlyQuery(sql: string): Promise<QueryResult> {
  return runReadOnlyQuery(await initDatabase(), sql);
}
