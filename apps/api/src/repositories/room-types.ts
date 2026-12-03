import { type Db, roomTypes } from '@bm/db';
import { and, asc, eq } from 'drizzle-orm';

export type RoomTypeRow = typeof roomTypes.$inferSelect;

export const listRoomTypes = (db: Db, propertyId: string) =>
  db
    .select()
    .from(roomTypes)
    .where(and(eq(roomTypes.propertyId, propertyId), eq(roomTypes.active, true)))
    .orderBy(asc(roomTypes.sort))
    .all();

export const getRoomType = (db: Db, id: string) =>
  db.select().from(roomTypes).where(eq(roomTypes.id, id)).get();

export const insertRoomType = (db: Db, row: typeof roomTypes.$inferInsert) =>
  db.insert(roomTypes).values(row);

export const updateRoomType = (db: Db, id: string, patch: Partial<typeof roomTypes.$inferInsert>) =>
  db.update(roomTypes).set(patch).where(eq(roomTypes.id, id));
