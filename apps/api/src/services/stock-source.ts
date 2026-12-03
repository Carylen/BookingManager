import {
  type IsoDate,
  NightUsage,
  type StockSource,
  decideStockSource,
  diffDays,
  minFreeForStay,
  reassignStockSources,
} from '@bm/shared';
import { newId } from '../lib/ids';
import { insertEvent } from '../repositories/booking-events';
import { listBookingsByType, listLiveOverlapping, updateBookingVersioned } from '../repositories/bookings';
import {
  deleteUnpaidPayableForBooking,
  getPayableByBooking,
  upsertEazyPayable,
} from '../repositories/payments';
import { getRoomType } from '../repositories/room-types';
import { type Ctx, changes, runBatch } from './context';
import { loadQuotaMap } from './lookups';

/** Usage of non-cancelled stays overlapping [from, to) */
export async function usageBetween(ctx: Ctx, from: IsoDate, to: IsoDate, excludeId?: string) {
  const rows = await listLiveOverlapping(ctx.db, ctx.propertyId, from, to);
  return NightUsage.from(rows.filter((r) => r.id !== excludeId));
}

export async function checkAvailability(ctx: Ctx, roomTypeId: string, checkIn: IsoDate, checkOut: IsoDate) {
  const [usage, quotas, type] = await Promise.all([
    usageBetween(ctx, checkIn, checkOut),
    loadQuotaMap(ctx, [roomTypeId]),
    getRoomType(ctx.db, roomTypeId),
  ]);
  const allocs = quotas.get(roomTypeId) ?? [];
  const nights = diffDays(checkIn, checkOut);
  const minFree = nights > 0 ? minFreeForStay(allocs, usage, roomTypeId, checkIn, checkOut) : 0;
  const stockSource: StockSource = decideStockSource(allocs, usage, roomTypeId, checkIn, checkOut);
  return {
    nights,
    minFree: Math.max(0, minFree),
    stockSource,
    eazyCostEstimate: (type?.eazyPrice ?? 0) * nights,
  };
}

/**
 * After a quota change: re-assign stays whose Eazy order is not made yet.
 * Stays with an order (or already finished) are never moved.
 */
export async function recomputeStockSources(ctx: Ctx, roomTypeId: string) {
  const today = ctx.clock.today();
  const [rows, quotas, type] = await Promise.all([
    listBookingsByType(ctx.db, roomTypeId),
    loadQuotaMap(ctx, [roomTypeId]),
    getRoomType(ctx.db, roomTypeId),
  ]);
  if (!type) return 0;
  const stays = rows.map((b) => ({ ...b, locked: !!b.eazyOrderNo || b.checkOut <= today }));
  const next = reassignStockSources(stays, quotas);
  let changed = 0;
  const now = ctx.clock.nowIso();
  for (const b of rows) {
    const src = next.get(b.id);
    if (!src || src === b.stockSource) continue;
    const eazyCost = src === 'eazy_stock' ? type.eazyPrice * diffDays(b.checkIn, b.checkOut) : 0;
    const res = await updateBookingVersioned(ctx.db, b.id, b.version, {
      stockSource: src,
      eazyCost,
      updatedAt: now,
    });
    if (changes(res) === 0) continue;
    changed++;
    const paid = (await getPayableByBooking(ctx.db, b.id))?.paidAt;
    await runBatch(ctx.db, [
      insertEvent(ctx.db, {
        bookingId: b.id,
        type: 'stock_source_changed',
        actor: ctx.actor,
        at: now,
        payload: { from: b.stockSource, to: src, eazyCost },
      }),
      ...(src === 'eazy_stock'
        ? [
            upsertEazyPayable(ctx.db, {
              id: newId('pa'),
              bookingId: b.id,
              title: 'Stok Eazy',
              amount: eazyCost,
            }),
          ]
        : paid
          ? []
          : [deleteUnpaidPayableForBooking(ctx.db, b.id)]),
    ]);
  }
  return changed;
}
