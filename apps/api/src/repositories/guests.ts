import { type Db, guests } from '@bm/db';
import { and, eq, inArray } from 'drizzle-orm';

export type GuestRow = typeof guests.$inferSelect;

/** Normalized name + phone digits */
export const guestDedupeKey = (name: string, phone?: string | null) =>
  `${name.trim().toLowerCase().replace(/\s+/g, ' ')}|${(phone ?? '').replace(/\D/g, '').replace(/^62/, '0')}`;

export const listGuests = (db: Db, propertyId: string) =>
  db.select().from(guests).where(eq(guests.propertyId, propertyId)).all();

export const getGuest = (db: Db, id: string) => db.select().from(guests).where(eq(guests.id, id)).get();

export const getGuestsByIds = (db: Db, ids: string[]) =>
  ids.length
    ? db.select().from(guests).where(inArray(guests.id, ids)).all()
    : Promise.resolve([] as GuestRow[]);

export const findGuestByKey = (db: Db, propertyId: string, key: string) =>
  db
    .select()
    .from(guests)
    .where(and(eq(guests.propertyId, propertyId), eq(guests.dedupeKey, key)))
    .get();

export const insertGuest = (db: Db, row: typeof guests.$inferInsert) => db.insert(guests).values(row);

export const updateGuestNotes = (db: Db, id: string, notes: string) =>
  db.update(guests).set({ notes }).where(eq(guests.id, id));
