import { type Db, reconciliationEntries } from '@bm/db';
import type { ReconSystem } from '@bm/shared';
import { and, gte, lte, sql } from 'drizzle-orm';
import { newId } from '../lib/ids';

export const listReconEntries = (db: Db, from: string, to: string) =>
  db
    .select()
    .from(reconciliationEntries)
    .where(and(gte(reconciliationEntries.night, from), lte(reconciliationEntries.night, to)))
    .all();

export const upsertReconEntry = (
  db: Db,
  e: {
    roomTypeId: string;
    night: string;
    system: ReconSystem;
    value: number;
    enteredBy: string;
    enteredAt: string;
  },
) =>
  db
    .insert(reconciliationEntries)
    .values({ id: newId('re'), ...e })
    .onConflictDoUpdate({
      target: [reconciliationEntries.roomTypeId, reconciliationEntries.night, reconciliationEntries.system],
      set: {
        value: sql`excluded.value`,
        enteredBy: sql`excluded.entered_by`,
        enteredAt: sql`excluded.entered_at`,
      },
    });
