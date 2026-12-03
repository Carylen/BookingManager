import { type Db, eazyJobs } from '@bm/db';
import { desc, eq, inArray } from 'drizzle-orm';

export type EazyJobRow = typeof eazyJobs.$inferSelect;

export const listEazyJobs = (db: Db) => db.select().from(eazyJobs).orderBy(desc(eazyJobs.createdAt)).all();

export const listJobsByStatus = (db: Db, statuses: EazyJobRow['status'][]) =>
  db.select().from(eazyJobs).where(inArray(eazyJobs.status, statuses)).all();

export const getEazyJob = (db: Db, id: string) => db.select().from(eazyJobs).where(eq(eazyJobs.id, id)).get();

export const listJobsForBookings = (db: Db, bookingIds: string[]) =>
  bookingIds.length
    ? db
        .select()
        .from(eazyJobs)
        .where(inArray(eazyJobs.bookingId, bookingIds))
        .orderBy(desc(eazyJobs.createdAt))
        .all()
    : Promise.resolve([] as EazyJobRow[]);

/** Newest job per booking */
export async function latestJobByBooking(db: Db, bookingIds: string[]) {
  const map = new Map<string, EazyJobRow>();
  for (const j of await listJobsForBookings(db, bookingIds))
    if (!map.has(j.bookingId)) map.set(j.bookingId, j);
  return map;
}

export const insertEazyJob = (db: Db, row: typeof eazyJobs.$inferInsert) => db.insert(eazyJobs).values(row);

export const updateEazyJob = (db: Db, id: string, patch: Partial<typeof eazyJobs.$inferInsert>) =>
  db.update(eazyJobs).set(patch).where(eq(eazyJobs.id, id));
