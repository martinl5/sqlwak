import type { PGlite } from '@electric-sql/pglite';
import { createSeededDatabase, runReadOnlyQuery } from './sqlRunner';
import type { QueryResult } from '@/types';

let initPromise: Promise<PGlite> | null = null;

export function initDatabase(): Promise<PGlite> {
  initPromise ??= createSeededDatabase();
  return initPromise;
}

/** Executes a single read-only statement against the game database. */
export async function executeQuery(sql: string): Promise<QueryResult> {
  return runReadOnlyQuery(await initDatabase(), sql);
}
