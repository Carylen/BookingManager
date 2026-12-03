import { type Db, bookings } from '@bm/db';
import { and, desc, eq, gt, inArray, isNull, like, lt, ne, sql } from 'drizzle-orm';

export type BookingRow = typeof bookings.$inferSelect;
export type BookingInsert = typeof bookings.$inferInsert;

export const listBookings = (db: Db, propertyId: string) =>
  db
    .select()
    .from(bookings)
    .where(eq(bookings.propertyId, propertyId))
    .orderBy(desc(bookings.receivedAt))
    .all();

/** Stays overlapping [from, to) — any status */
export const listBookingsOverlapping = (db: Db, propertyId: string, from: string, to: string) =>
  db
    .select()
    .from(bookings)
    .where(and(eq(bookings.propertyId, propertyId), lt(bookings.checkIn, to), gt(bookings.checkOut, from)))
    .all();

/** Non-cancelled stays overlapping [from, to) */
export const listLiveOverlapping = (db: Db, propertyId: string, from: string, to: string) =>
  db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.propertyId, propertyId),
        ne(bookings.status, 'cancelled'),
        lt(bookings.checkIn, to),
        gt(bookings.checkOut, from),
      ),
    )
    .all();

/** New bookings nobody has acknowledged yet, newest first */
export const listUnacked = (db: Db, propertyId: string) =>
  db
    .select()
    .from(bookings)
    .where(
      and(eq(bookings.propertyId, propertyId), eq(bookings.status, 'new'), isNull(bookings.acknowledgedAt)),
    )
    .orderBy(desc(bookings.receivedAt))
    .all();

export const getBooking = (db: Db, id: string) => db.select().from(bookings).where(eq(bookings.id, id)).get();

export const getBookingsByIds = (db: Db, ids: string[]) =>
  ids.length
    ? db.select().from(bookings).where(inArray(bookings.id, ids)).all()
    : Promise.resolve([] as BookingRow[]);

export const listBookingsByGuest = (db: Db, guestId: string) =>
  db.select().from(bookings).where(eq(bookings.guestId, guestId)).orderBy(desc(bookings.checkIn)).all();

export const listBookingsByType = (db: Db, roomTypeId: string) =>
  db
    .select()
    .from(bookings)
    .where(and(eq(bookings.roomTypeId, roomTypeId), ne(bookings.status, 'cancelled')))
    .all();

/** Highest MAN-xxxx number in use */
export const maxManualSeq = async (db: Db) =>
  (
    await db
      .select({ n: sql<number>`max(cast(substr(${bookings.externalId}, 5) as integer))` })
      .from(bookings)
      .where(like(bookings.externalId, 'MAN-%'))
      .get()
  )?.n ?? 0;

export const insertBooking = (db: Db, row: BookingInsert) => db.insert(bookings).values(row);

/** Idempotent: only the first acknowledge changes the row */
export const acknowledgeBooking = (db: Db, id: string, actor: string, at: string) =>
  db
    .update(bookings)
    .set({
      acknowledgedAt: at,
      acknowledgedBy: actor,
      status: sql`CASE WHEN ${bookings.status} = 'new' THEN 'confirmed' ELSE ${bookings.status} END`,
      version: sql`${bookings.version} + 1`,
      updatedAt: at,
    })
    .where(and(eq(bookings.id, id), isNull(bookings.acknowledgedAt)));

/** Written by RPA; bumps version so concurrent edits notice */
export const setBookingEazyOrder = (
  db: Db,
  id: string,
  orderNo: string | null,
  roomNo: string | null,
  at: string,
) =>
  db
    .update(bookings)
    .set({ eazyOrderNo: orderNo, eazyRoomNo: roomNo, version: sql`${bookings.version} + 1`, updatedAt: at })
    .where(eq(bookings.id, id));

/** Optimistic update; caller checks `meta.changes` */
export const updateBookingVersioned = (db: Db, id: string, version: number, patch: Partial<BookingInsert>) =>
  db
    .update(bookings)
    .set({ ...patch, version: version + 1 })
    .where(and(eq(bookings.id, id), eq(bookings.version, version)));
