import type { PayableDto, PayoutDto } from '@bm/shared';
import { conflict, notFound } from '../lib/errors';
import { getBookingsByIds, listBookingsOverlapping } from '../repositories/bookings';
import { getGuestsByIds } from '../repositories/guests';
import {
  getPayable,
  getPayout,
  listPayables,
  listPayouts,
  markPayablePaid,
  markPayoutReceived,
} from '../repositories/payments';
import type { Ctx } from './context';
import { loadLookups } from './lookups';

/** Agent receivables. Periods that have not ended are computed live from bookings. */
export async function listPayoutDtos(ctx: Ctx): Promise<PayoutDto[]> {
  const today = ctx.clock.today();
  const [rows, lk] = await Promise.all([listPayouts(ctx.db), loadLookups(ctx)]);
  const out: PayoutDto[] = [];
  for (const p of rows) {
    let count = p.bookingCount;
    let expected = p.expectedAmount;
    if (p.periodTo >= today && p.receivedAt === null) {
      const live = (await listBookingsOverlapping(ctx.db, ctx.propertyId, p.periodFrom, p.periodTo)).filter(
        (b) =>
          b.channelId === p.channelId &&
          b.status !== 'cancelled' &&
          b.collectionModel === 'agent_collect' &&
          b.checkIn >= p.periodFrom &&
          b.checkIn <= p.periodTo,
      );
      count = live.length;
      expected = live.reduce((a, b) => a + b.totalAmount - b.commissionAmount, 0);
    }
    out.push({
      id: p.id,
      channelName: lk.channels.get(p.channelId)?.name ?? '—',
      periodFrom: p.periodFrom,
      periodTo: p.periodTo,
      dueDate: p.dueDate,
      bookingCount: count,
      expected,
      received: p.receivedAmount,
      receivedAt: p.receivedAt,
      status: p.receivedAt ? 'received' : p.periodTo < today ? 'due' : 'open',
    });
  }
  return out;
}

export async function receivePayout(ctx: Ctx, id: string, amount: number) {
  const p = await getPayout(ctx.db, id);
  if (!p) throw notFound('Piutang');
  if (p.receivedAt) throw conflict('Transfer ini sudah ditandai diterima');
  await markPayoutReceived(ctx.db, id, amount, ctx.clock.nowIso());
}

/** Payables: Eazy stock cost per booking + other items. 'pending' until the Eazy order exists. */
export async function listPayableDtos(ctx: Ctx): Promise<PayableDto[]> {
  const [rows, lk] = await Promise.all([listPayables(ctx.db), loadLookups(ctx)]);
  const bookings = new Map(
    (
      await getBookingsByIds(
        ctx.db,
        rows.flatMap((r) => (r.bookingId ? [r.bookingId] : [])),
      )
    ).map((b) => [b.id, b]),
  );
  const guests = new Map(
    (
      await getGuestsByIds(
        ctx.db,
        [...bookings.values()].map((b) => b.guestId),
      )
    ).map((g) => [g.id, g.name]),
  );
  return rows
    .filter((r) => !r.bookingId || bookings.get(r.bookingId)?.status !== 'cancelled' || r.paidAt)
    .map((r) => {
      const b = r.bookingId ? bookings.get(r.bookingId) : undefined;
      const status: PayableDto['status'] = r.paidAt ? 'paid' : b && !b.eazyOrderNo ? 'pending' : 'unpaid';
      return {
        id: r.id,
        kind: r.kind,
        title: r.title,
        amount: r.amount,
        status,
        paidAt: r.paidAt,
        note: r.note,
        booking: b
          ? {
              id: b.id,
              guest: guests.get(b.guestId) ?? '—',
              roomTypeName: lk.types.get(b.roomTypeId)?.name ?? '—',
              checkIn: b.checkIn,
              checkOut: b.checkOut,
              eazyOrderNo: b.eazyOrderNo,
            }
          : null,
      };
    })
    .sort(
      (a, b) =>
        ['unpaid', 'pending', 'paid'].indexOf(a.status) - ['unpaid', 'pending', 'paid'].indexOf(b.status),
    );
}

export async function payPayable(ctx: Ctx, id: string) {
  const p = await getPayable(ctx.db, id);
  if (!p) throw notFound('Utang');
  if (p.paidAt) return;
  if (p.bookingId) {
    const [b] = await getBookingsByIds(ctx.db, [p.bookingId]);
    if (b && !b.eazyOrderNo) throw conflict('Order Eazy belum dibuat, belum bisa ditandai lunas');
  }
  await markPayablePaid(ctx.db, id, ctx.clock.nowIso());
}
