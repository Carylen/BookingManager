import { type Db, bookingEvents } from '@bm/db';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import { newId } from '../lib/ids';

export type BookingEventRow = typeof bookingEvents.$inferSelect;

export const listEvents = (db: Db, bookingId: string) =>
  db
    .select()
    .from(bookingEvents)
    .where(eq(bookingEvents.bookingId, bookingId))
    .orderBy(asc(bookingEvents.at))
    .all();

export const latestEvents = (db: Db, types: string[], limit: number) =>
  db
    .select()
    .from(bookingEvents)
    .where(inArray(bookingEvents.type, types))
    .orderBy(desc(bookingEvents.at))
    .limit(limit)
    .all();

export const insertEvent = (
  db: Db,
  e: {
    bookingId: string;
    type: string;
    actor: string;
    at: string;
    payload?: Record<string, unknown>;
    inboundEmailId?: string;
  },
) =>
  db.insert(bookingEvents).values({
    id: newId('ev'),
    bookingId: e.bookingId,
    type: e.type,
    actor: e.actor,
    at: e.at,
    payloadJson: JSON.stringify(e.payload ?? {}),
    inboundEmailId: e.inboundEmailId ?? null,
  });
