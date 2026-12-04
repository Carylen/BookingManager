import { notFound } from '../lib/errors';
import { insertEvent } from '../repositories/booking-events';
import { acknowledgeBooking, getBooking } from '../repositories/bookings';
import { ackNotificationsForBooking } from '../repositories/notifications';
import { type Ctx, changes, runBatch } from './context';

/** Single, idempotent acknowledge path for dashboard, Telegram and alarm callbacks. */
export async function acknowledge(ctx: Ctx, bookingId: string, via: 'dashboard' | 'telegram' | 'alarm') {
  const b = await getBooking(ctx.db, bookingId);
  if (!b) throw notFound('Booking');
  const at = ctx.clock.nowIso();
  const res = await acknowledgeBooking(ctx.db, bookingId, ctx.actor, at);
  if (changes(res) > 0) {
    await runBatch(ctx.db, [
      ackNotificationsForBooking(ctx.db, bookingId, at),
      insertEvent(ctx.db, { bookingId, type: 'acknowledged', actor: ctx.actor, at, payload: { via } }),
    ]);
  }
  return { acknowledged: true, first: changes(res) > 0 };
}
