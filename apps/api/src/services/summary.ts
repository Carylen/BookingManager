import {
  type ActivityDto,
  MONTHS_ID_LONG,
  NightUsage,
  type SummaryDto,
  addDays,
  eachDate,
  eachNight,
  endOfMonth,
  monthIndex,
  quotaForNight,
  startOfMonth,
} from '@bm/shared';
import { latestEvents } from '../repositories/booking-events';
import {
  type BookingRow,
  getBookingsByIds,
  listLiveOverlapping,
  listUnacked,
} from '../repositories/bookings';
import { getGuestsByIds } from '../repositories/guests';
import type { Ctx } from './context';
import { advanceSimulatedJobs, pendingEazyCount } from './eazy';
import { type Lookups, loadLookups, loadQuotaMap } from './lookups';

const FEED_TYPES = [
  'created',
  'eazy_done',
  'eazy_needs_manual',
  'eazy_draft',
  'status_changed',
  'amended',
  'acknowledged',
];

/** Share of a stay's money that falls on nights within [from, to] */
export function prorate(b: BookingRow, from: string, to: string) {
  const nights = eachNight(b.checkIn, b.checkOut);
  if (nights.length === 0) return { share: 0, nightsIn: 0 };
  const nightsIn = nights.filter((n) => n >= from && n <= to).length;
  return { share: nightsIn / nights.length, nightsIn };
}

const shortName = (name: string) => {
  const [a, b] = name.split(' ');
  return a + (b ? ` ${b[0]}.` : '');
};

export function toActivity(
  e: { id: string; type: string; at: string; payloadJson: string },
  b: BookingRow,
  guest: string,
  lk: Lookups,
  canFinance: boolean,
): ActivityDto {
  return {
    id: e.id,
    type: e.type,
    at: e.at,
    bookingId: b.id,
    guest,
    channelName: lk.channels.get(b.channelId)?.name ?? '—',
    roomTypeName: lk.types.get(b.roomTypeId)?.name ?? '—',
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    total: canFinance ? b.totalAmount : null,
    stockSource: b.stockSource,
    payload: JSON.parse(e.payloadJson) as Record<string, unknown>,
    needsAck: b.status === 'new' && !b.acknowledgedAt,
    acknowledgedAt: b.acknowledgedAt,
  };
}

export async function getSummary(ctx: Ctx): Promise<SummaryDto> {
  await advanceSimulatedJobs(ctx);
  const today = ctx.clock.today();
  const occFrom = addDays(today, -2);
  const occTo = addDays(today, 11);
  const mFrom = startOfMonth(today);
  const mTo = endOfMonth(today);
  const lo = occFrom < mFrom ? occFrom : mFrom;
  const hi = occTo > mTo ? occTo : mTo;

  const lk = await loadLookups(ctx);
  const typeIds = lk.typeList.map((t) => t.id);
  const [live, quotas, pending, events, unacked] = await Promise.all([
    listLiveOverlapping(ctx.db, ctx.propertyId, lo, addDays(hi, 1)),
    loadQuotaMap(ctx, typeIds),
    pendingEazyCount(ctx),
    latestEvents(ctx.db, FEED_TYPES, 40),
    listUnacked(ctx.db, ctx.propertyId),
  ]);
  const usage = NightUsage.from(live);
  const q = (typeId: string, night: string) => quotaForNight(quotas.get(typeId) ?? [], night);

  const byType = lk.typeList.map((t) => ({
    roomTypeId: t.id,
    shortName: t.shortName,
    quota: q(t.id, today),
    used: usage.ownUsed(t.id, today),
    eazy: usage.eazyUsed(t.id, today),
  }));

  // Feed: newest event per booking
  const seen = new Set<string>();
  const feedEvents = events
    .filter((e) => {
      if (seen.has(e.bookingId)) return false;
      seen.add(e.bookingId);
      return true;
    })
    .slice(0, 6);
  const feedBookings = await getBookingsByIds(ctx.db, [
    ...new Set([...feedEvents.map((e) => e.bookingId), ...unacked.map((u) => u.id)]),
  ]);
  const bMap = new Map(feedBookings.map((b) => [b.id, b]));
  const guests = new Map(
    (await getGuestsByIds(ctx.db, [...new Set([...feedBookings, ...live].map((b) => b.guestId))])).map(
      (g) => [g.id, g.name],
    ),
  );
  const activity = feedEvents
    .filter((e) => bMap.has(e.bookingId))
    .map((e) =>
      toActivity(
        e,
        bMap.get(e.bookingId)!,
        guests.get(bMap.get(e.bookingId)!.guestId) ?? '—',
        lk,
        ctx.canFinance,
      ),
    );

  const top = unacked[0];
  const alert = top
    ? toActivity(
        { id: `alert_${top.id}`, type: 'created', at: top.receivedAt, payloadJson: '{}' },
        top,
        guests.get(top.guestId) ?? '—',
        lk,
        ctx.canFinance,
      )
    : null;

  let month: SummaryDto['month'] = null;
  if (ctx.canFinance) {
    let gross = 0;
    let commission = 0;
    let eazyCost = 0;
    for (const b of live) {
      const { share } = prorate(b, mFrom, mTo);
      gross += b.totalAmount * share;
      commission += b.commissionAmount * share;
      eazyCost += b.eazyCost * share;
    }
    month = {
      label: MONTHS_ID_LONG[monthIndex(today)]!,
      gross: Math.round(gross),
      commission: Math.round(commission),
      eazyCost: Math.round(eazyCost),
      net: Math.round(gross - commission - eazyCost),
    };
  }

  const days = eachDate(occFrom, occTo).map((date) => ({
    date,
    own: typeIds.reduce((a, id) => a + usage.ownUsed(id, date), 0),
    eazy: typeIds.reduce((a, id) => a + usage.eazyUsed(id, date), 0),
  }));
  const cap = eachDate(occFrom, occTo).reduce((a, d) => a + typeIds.reduce((s, id) => s + q(id, d), 0), 0);
  const checkIns = live.filter((b) => b.checkIn === today);

  return {
    today,
    tonight: {
      used: byType.reduce((a, t) => a + t.used, 0),
      quotaTotal: byType.reduce((a, t) => a + t.quota, 0),
      byType,
    },
    checkInsToday: {
      count: checkIns.length,
      names: checkIns.map((b) => shortName(guests.get(b.guestId) ?? '—')),
    },
    pending: { count: pending },
    month,
    occupancy: {
      from: occFrom,
      to: occTo,
      quotaTotal: byType.reduce((a, t) => a + t.quota, 0),
      avgPct: cap ? Math.round((days.reduce((a, d) => a + d.own, 0) / cap) * 100) : 0,
      days,
    },
    activity,
    alert,
  };
}
