import { type Db, notifications } from '@bm/db';
import { and, desc, eq, ne } from 'drizzle-orm';

export const listNotifications = (db: Db, limit = 30) =>
  db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(limit).all();

/** Stops reminders for a booking (acknowledge) */
export const ackNotificationsForBooking = (db: Db, bookingId: string, at: string) =>
  db
    .update(notifications)
    .set({ status: 'acked', ackedAt: at })
    .where(and(eq(notifications.bookingId, bookingId), ne(notifications.status, 'failed')));
