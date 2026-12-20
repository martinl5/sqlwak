import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { levels } from '@/data/levels';
import { createSeededDatabase, runReadOnlyQuery } from '@/lib/sqlRunner';
import { extractOrderKeyIndices, solutionRequiresOrder, valuesEqual } from '@/lib/validator';

// A level can falsely reject a correct answer when its expected result is not
// fully determined by the task: ties on the ORDER BY keys (fixed by the
// tie-aware compare, but only when the keys resolve), a LIMIT that cuts
// through a tie (so the returned row *set* is ambiguous), or a window
// function whose output depends on the arbitrary order of tied rows. These
// tests pin the invariants that keep every level deterministic, so a future
// level or seed-data change that reintroduces the hazard fails loudly here.

let db: PGlite;

beforeAll(async () => {
  db = await createSeededDatabase();
});

const rows = async (sql: string) => (await runReadOnlyQuery(db, sql)).values;

const orderedLevels = levels.filter(
  (l) => l.orderMatters ?? solutionRequiresOrder(l.solutionQuery)
);

describe.each(orderedLevels)('level $id — $title', (level) => {
  it('ORDER BY keys resolve to result columns (tie-aware compare applies)', async () => {
    // If this fails, validateQuery falls back to strict positional comparison
    // and any tie on the sort keys becomes a false rejection (the level 20
    // bug). Order by selected columns/aliases, not bare expressions.
    const expected = await runReadOnlyQuery(db, level.solutionQuery);
    expect(extractOrderKeyIndices(level.solutionQuery, expected.columns)).not.toBeNull();
  });
});

describe.each(levels.filter((l) => /\blimit\s+\d+\s*$/i.test(l.solutionQuery)))(
  'level $id — $title',
  (level) => {
    it('LIMIT does not cut through a tie on the ORDER BY keys', async () => {
      // If rows N and N+1 tie on the sort keys, which of them makes the
      // cut is arbitrary, so two correct queries can return different row
      // sets. Break the tie in the data or add a tie-breaker to the task.
      const match = level.solutionQuery.match(/^([\s\S]*)\blimit\s+(\d+)\s*$/i)!;
      const limit = Number(match[2]);
      const full = await runReadOnlyQuery(db, match[1]);
      if (full.values.length <= limit) return; // LIMIT never truncates
      const keys = extractOrderKeyIndices(level.solutionQuery, full.columns);
      expect(keys).not.toBeNull();
      const boundaryTie = keys!.every((k) =>
        valuesEqual(full.values[limit - 1][k], full.values[limit][k])
      );
      expect(boundaryTie).toBe(false);
    });
  }
);

/** Bodies of every OVER (...) clause in a query, nested parentheses included. */
function overClauses(sql: string): string[] {
  const bodies: string[] = [];
  const re = /\bover\s*\(/gi;
  for (let m = re.exec(sql); m; m = re.exec(sql)) {
    let depth = 1;
    let i = re.lastIndex;
    for (; i < sql.length && depth > 0; i++) {
      if (sql[i] === '(') depth++;
      else if (sql[i] === ')') depth--;
    }
    bodies.push(sql.slice(re.lastIndex, i - 1));
  }
  return bodies;
}

// The seed deliberately ties these windows' sort keys (a balance on a
// quartile boundary, three transactions on account 5's first date, two
// departures for vessel 3 on 2024-05-30) so the tie-breaker lesson is graded.
// That is only fair if each answer's window ends its ORDER BY on a unique key.
const windowTieBreakers: { id: number; key: string }[] = [
  { id: 36, key: 'account_id' },
  { id: 37, key: 'transaction_id' },
  { id: 60, key: 'shipment_id' },
  { id: 73, key: 'transaction_id' },
  { id: 77, key: 'shipment_id' },
];

describe('window-function determinism (seed-data invariants)', () => {
  it.each(windowTieBreakers)(
    'level $id: every ordered window ends on the unique $key',
    ({ id, key }) => {
      const level = levels.find((l) => l.id === id)!;
      const ordered = overClauses(level.solutionQuery).filter((b) => /\border\s+by\b/i.test(b));
      expect(ordered.length).toBeGreaterThan(0);
      for (const body of ordered) {
        const orderBy = body.split(/\border\s+by\b/i)[1].split(/\b(rows|range|groups)\b/i)[0];
        const last = orderBy.split(',').at(-1)!.replace(/\b(asc|desc)\b/gi, '').trim();
        expect(last.slice(last.lastIndexOf('.') + 1)).toBe(key);
      }
    }
  );

  it('level 64: no duplicate loan principal straddles an NTILE(4) tranche boundary', async () => {
    // NTILE splits tied rows across tiles by arbitrary row position; if a
    // duplicated principal lands on a tranche boundary, which loan gets
    // which tranche is undefined and correct answers diverge.
    expect(
      await rows(`WITH t AS (SELECT principal_amount,
                              NTILE(4) OVER (ORDER BY principal_amount DESC) AS tranche
                         FROM loans)
            SELECT principal_amount FROM t
             GROUP BY principal_amount HAVING COUNT(DISTINCT tranche) > 1`)
    ).toEqual([]);
  });
});
