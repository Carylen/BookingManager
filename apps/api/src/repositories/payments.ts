// payouts + payables (small tables, kept together)
import { type Db, payables, payouts } from '@bm/db';
import { desc, eq } from 'drizzle-orm';

export type PayoutRow = typeof payouts.$inferSelect;
export type PayableRow = typeof payables.$inferSelect;

export const listPayouts = (db: Db) => db.select().from(payouts).orderBy(payouts.periodFrom).all();

export const getPayout = (db: Db, id: string) => db.select().from(payouts).where(eq(payouts.id, id)).get();

export const markPayoutReceived = (db: Db, id: string, amount: number, at: string) =>
  db.update(payouts).set({ receivedAmount: amount, receivedAt: at }).where(eq(payouts.id, id));

export const listPayables = (db: Db) => db.select().from(payables).orderBy(desc(payables.createdAt)).all();

export const getPayable = (db: Db, id: string) => db.select().from(payables).where(eq(payables.id, id)).get();

export const markPayablePaid = (db: Db, id: string, at: string) =>
  db.update(payables).set({ paidAt: at }).where(eq(payables.id, id));

export const upsertEazyPayable = (
  db: Db,
  row: { id: string; bookingId: string; title: string; amount: number },
) =>
  db
    .insert(payables)
    .values({ ...row, kind: 'eazy_stock' })
    .onConflictDoUpdate({ target: payables.bookingId, set: { amount: row.amount, title: row.title } });

export const deleteUnpaidPayableForBooking = (db: Db, bookingId: string) =>
  db.delete(payables).where(eq(payables.bookingId, bookingId));

export const getPayableByBooking = (db: Db, bookingId: string) =>
  db.select().from(payables).where(eq(payables.bookingId, bookingId)).get();
