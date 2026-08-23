import Database from 'better-sqlite3';

/**
 * Generates the next "PREFIX-0001"-style identifier for a table, based on
 * the MAX numeric suffix actually in use — never COUNT(*) + 1.
 *
 * COUNT(*)-based numbering breaks the moment any row with that prefix is
 * ever removed (e.g. Payments can be hard-deleted while unallocated — see
 * payments.ts deletePayment): the count drops, so the "next" number
 * collides with one that's still in use by a surviving row. MAX-based
 * numbering can only ever go up, so it's collision-proof regardless of
 * deletions, archiving, or any future soft-delete pattern.
 *
 * This never rewrites existing numbers — it only decides what the next
 * new one should be.
 */
export function nextSequenceNumber(
  db: Database.Database,
  table: string,
  column: string,
  prefix: string,
  padLength = 4
): string {
  // table/column/prefix are all internal constants passed by call sites
  // (never user input), so string interpolation here carries no injection
  // risk — better-sqlite3 can't parameterize identifiers in any case.
  const row = db.prepare(`
    SELECT MAX(CAST(SUBSTR(${column}, LENGTH(?) + 1) AS INTEGER)) as maxNum
    FROM ${table}
    WHERE ${column} LIKE ?
  `).get(prefix, prefix + '%') as { maxNum: number | null };

  const next = (row.maxNum ?? 0) + 1;
  return prefix + String(next).padStart(padLength, '0');
}
