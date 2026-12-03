import { type Db, quotaAllocations } from '@bm/db';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';

export type QuotaRow = typeof quotaAllocations.$inferSelect;

/** Active (not superseded) allocations */
export const listActiveQuotas = (db: Db, roomTypeIds: string[]) =>
  roomTypeIds.length === 0
    ? Promise.resolve([] as QuotaRow[])
    : db
        .select()
        .from(quotaAllocations)
        .where(and(inArray(quotaAllocations.roomTypeId, roomTypeIds), isNull(quotaAllocations.supersededAt)))
        .orderBy(asc(quotaAllocations.validFrom))
        .all();

export const getQuota = (db: Db, id: string) =>
  db.select().from(quotaAllocations).where(eq(quotaAllocations.id, id)).get();

export const insertQuota = (db: Db, row: typeof quotaAllocations.$inferInsert) =>
  db.insert(quotaAllocations).values(row);

export const supersedeQuota = (db: Db, id: string, at: string) =>
  db.update(quotaAllocations).set({ supersededAt: at }).where(eq(quotaAllocations.id, id));
