import type { Db } from '@bm/db';
import type { BatchItem } from 'drizzle-orm/batch';
import type { Clock } from '../lib/clock';

/** Dependencies passed to every service, so they can run against local D1 and a fake clock */
export interface Ctx {
  db: Db;
  clock: Clock;
  propertyId: string;
  /** Email of the user, or 'system' / 'rpa' */
  actor: string;
  eazyMode: 'simulate' | 'off';
  canFinance: boolean;
  /** Guest phone numbers are owner-only */
  canSeePhone: boolean;
  /** Eazy credentials present → read-only verify endpoint is usable */
  eazyVerify: boolean;
}

/** D1 has no interactive transactions; atomic writes go through one batch */
export async function runBatch(db: Db, items: BatchItem<'sqlite'>[]) {
  if (items.length === 0) return;
  const [first, ...rest] = items;
  await db.batch([first!, ...rest]);
}

/** Rows changed by a single UPDATE (D1 meta) */
export const changes = (res: unknown) => (res as { meta?: { changes?: number } }).meta?.changes ?? 0;
