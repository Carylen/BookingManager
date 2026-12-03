import {
  type CalendarDto,
  type IsoDate,
  NightUsage,
  addDays,
  displayStatus,
  eachDate,
  quotaForNight,
} from '@bm/shared';
import { unprocessable } from '../lib/errors';
import { listBookingsOverlapping } from '../repositories/bookings';
import { getGuestsByIds } from '../repositories/guests';
import type { Ctx } from './context';
import { loadLookups, loadQuotaMap } from './lookups';

/** Per room type: quota, remaining quota and bookings for each night in [from, to] */
export async function getCalendar(ctx: Ctx, from?: IsoDate, to?: IsoDate): Promise<CalendarDto> {
  const today = ctx.clock.today();
  const f = from ?? addDays(today, -2);
  const t = to ?? addDays(f, 13);
  if (t < f) throw unprocessable('Rentang tanggal tidak valid');
  if (eachDate(f, t).length > 62) throw unprocessable('Maksimal 62 hari');

  const lk = await loadLookups(ctx);
  const [rows, quotas] = await Promise.all([
    listBookingsOverlapping(ctx.db, ctx.propertyId, f, addDays(t, 1)),
    loadQuotaMap(
      ctx,
      lk.typeList.map((x) => x.id),
    ),
  ]);
  const live = rows.filter((r) => r.status !== 'cancelled');
  const usage = NightUsage.from(live);
  const guests = new Map(
    (await getGuestsByIds(ctx.db, [...new Set(live.map((r) => r.guestId))])).map((g) => [g.id, g.name]),
  );
  const days = eachDate(f, t);

  return {
    from: f,
    to: t,
    today,
    days,
    groups: lk.typeList.map((rt) => {
      const allocs = quotas.get(rt.id) ?? [];
      const quota = days.map((d) => quotaForNight(allocs, d));
      const current =
        allocs.find((a) => a.validFrom <= today && today <= a.validTo) ?? allocs[allocs.length - 1];
      return {
        roomType: { id: rt.id, name: rt.name, shortName: rt.shortName },
        quota,
        validTo: current?.validTo ?? null,
        free: days.map((d, i) => quota[i]! - usage.ownUsed(rt.id, d)),
        eazyCount: days.map((d) => usage.eazyUsed(rt.id, d)),
        bookings: live
          .filter((b) => b.roomTypeId === rt.id)
          .map((b) => ({
            id: b.id,
            guest: guests.get(b.guestId) ?? '—',
            display: displayStatus(b, today),
            checkIn: b.checkIn,
            checkOut: b.checkOut,
            stockSource: b.stockSource,
          })),
      };
    }),
  };
}
