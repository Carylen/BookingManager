import {
  type IsoDate,
  MAX_CUSTOM_REPORT_DAYS,
  type ReportDto,
  type ReportPreset,
  addDays,
  addMonths,
  diffDays,
  eachDate,
  endOfMonth,
  quotaForNight,
  startOfMonth,
} from '@bm/shared';
import { unprocessable } from '../lib/errors';
import { type BookingRow, listBookingsOverlapping } from '../repositories/bookings';
import { getGuestsByIds } from '../repositories/guests';
import type { Ctx } from './context';
import { type Lookups, loadLookups, loadQuotaMap } from './lookups';
import { prorate } from './summary';

interface Range {
  from: IsoDate;
  to: IsoDate;
}

/** Calendar-aligned presets compare against the previous calendar block */
function resolve(
  today: IsoDate,
  q: { preset?: ReportPreset; from?: IsoDate; to?: IsoDate; compare: 'prev' | 'yoy' },
) {
  let preset: ReportPreset | 'custom' = q.preset ?? 'this_month';
  let cur: Range;
  let prev: Range;
  let shiftToday: (d: IsoDate) => IsoDate;
  if (q.from && q.to && !q.preset) {
    preset = 'custom';
    if (q.to < q.from) throw unprocessable('Tanggal selesai harus sama atau setelah tanggal mulai');
    const days = diffDays(q.from, q.to) + 1;
    if (days > MAX_CUSTOM_REPORT_DAYS)
      throw unprocessable(`Maksimal ${MAX_CUSTOM_REPORT_DAYS} hari untuk periode kustom`);
    cur = { from: q.from, to: q.to };
    prev = { from: addDays(q.from, -days), to: addDays(q.from, -1) };
    shiftToday = (d) => addDays(d, -days);
  } else {
    switch (preset) {
      case 'last_month': {
        const m = startOfMonth(addMonths(startOfMonth(today), -1));
        cur = { from: m, to: endOfMonth(m) };
        prev = { from: addMonths(m, -1), to: endOfMonth(addMonths(m, -1)) };
        shiftToday = (d) => addMonths(d, -1);
        break;
      }
      case 'last_30d':
        cur = { from: addDays(today, -29), to: today };
        prev = { from: addDays(today, -59), to: addDays(today, -30) };
        shiftToday = (d) => addDays(d, -30);
        break;
      case 'last_3m': {
        const m = startOfMonth(addMonths(startOfMonth(today), -2));
        cur = { from: m, to: endOfMonth(today) };
        prev = { from: addMonths(m, -3), to: endOfMonth(addMonths(m, -1)) };
        shiftToday = (d) => addMonths(d, -3);
        break;
      }
      case 'this_year':
        cur = { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
        prev = { from: addMonths(cur.from, -12), to: addMonths(cur.to, -12) };
        shiftToday = (d) => addMonths(d, -12);
        break;
      default: {
        const m = startOfMonth(today);
        cur = { from: m, to: endOfMonth(today) };
        prev = { from: addMonths(m, -1), to: endOfMonth(addMonths(m, -1)) };
        shiftToday = (d) => addMonths(d, -1);
      }
    }
  }
  const comp = q.compare === 'yoy' ? { from: addMonths(cur.from, -12), to: addMonths(cur.to, -12) } : prev;
  const running = cur.from <= today && today <= cur.to;
  // On-the-books: same relative date in the comparison period (end of that WIB day)
  const cutoffDate = running ? (q.compare === 'yoy' ? addMonths(today, -12) : shiftToday(today)) : null;
  const cutoff = cutoffDate ? `${cutoffDate}T16:59:59.999Z` : null;
  return { preset, cur, comp, running, cutoff };
}

interface Agg {
  gross: number;
  commission: number;
  eazyCost: number;
  nights: number;
  ownNights: number;
  bookings: number;
  cancellations: number;
}

function aggregate(
  rows: BookingRow[],
  r: Range,
  cutoff: string | null,
  filter: (b: BookingRow) => boolean = () => true,
): Agg {
  const a: Agg = {
    gross: 0,
    commission: 0,
    eazyCost: 0,
    nights: 0,
    ownNights: 0,
    bookings: 0,
    cancellations: 0,
  };
  for (const b of rows) {
    if (!filter(b) || (cutoff && b.receivedAt > cutoff)) continue;
    const startsIn = b.checkIn >= r.from && b.checkIn <= r.to;
    if (b.status === 'cancelled') {
      if (startsIn) a.cancellations++;
      continue;
    }
    const { share, nightsIn } = prorate(b, r.from, r.to);
    if (nightsIn === 0) continue;
    a.gross += b.totalAmount * share;
    a.commission += b.commissionAmount * share;
    a.eazyCost += b.eazyCost * share;
    a.nights += nightsIn;
    if (b.stockSource === 'own_quota') a.ownNights += nightsIn;
    if (startsIn) a.bookings++;
  }
  return a;
}

const net = (a: Agg) => Math.round(a.gross - a.commission - a.eazyCost);

async function loadReportData(ctx: Ctx, ranges: Range[]) {
  const lo = ranges.reduce((m, r) => (r.from < m ? r.from : m), ranges[0]!.from);
  const hi = ranges.reduce((m, r) => (r.to > m ? r.to : m), ranges[0]!.to);
  const lk = await loadLookups(ctx);
  const [rows, quotas] = await Promise.all([
    listBookingsOverlapping(ctx.db, ctx.propertyId, lo, addDays(hi, 1)),
    loadQuotaMap(
      ctx,
      lk.typeList.map((t) => t.id),
    ),
  ]);
  const capacity = (r: Range, typeId?: string) =>
    eachDate(r.from, r.to).reduce(
      (a, d) =>
        a +
        lk.typeList
          .filter((t) => !typeId || t.id === typeId)
          .reduce((s, t) => s + quotaForNight(quotas.get(t.id) ?? [], d), 0),
      0,
    );
  return { lk, rows, capacity };
}

export async function getReport(
  ctx: Ctx,
  q: { preset?: ReportPreset; from?: IsoDate; to?: IsoDate; compare: 'prev' | 'yoy' },
): Promise<ReportDto> {
  const today = ctx.clock.today();
  const { preset, cur, comp, running, cutoff } = resolve(today, q);
  const year = cur.to.slice(0, 4);
  const yearRange = { from: `${year}-01-01`, to: `${year}-12-31` };
  const { lk, rows, capacity } = await loadReportData(ctx, [cur, comp, yearRange]);

  const a = aggregate(rows, cur, null);
  const c = aggregate(rows, comp, cutoff);
  const capA = capacity(cur);
  const capC = capacity(comp);
  const ratio = (x: number, y: number) => (y ? x / y : 0);

  return {
    period: { preset, from: cur.from, to: cur.to, days: diffDays(cur.from, cur.to) + 1, running },
    comparison: { mode: q.compare, from: comp.from, to: comp.to, onTheBooksAt: cutoff },
    metrics: {
      net: { current: net(a), comparison: net(c) },
      occupancy: { current: ratio(a.ownNights, capA), comparison: ratio(c.ownNights, capC) },
      adr: {
        current: Math.round(ratio(a.gross, a.nights)),
        comparison: Math.round(ratio(c.gross, c.nights)),
      },
      revpar: { current: Math.round(ratio(a.gross, capA)), comparison: Math.round(ratio(c.gross, capC)) },
      cancellations: { current: a.cancellations, comparison: c.cancellations },
    },
    bookings: a.bookings,
    nightsSold: a.ownNights,
    nightCapacity: capA,
    gross: Math.round(a.gross),
    commission: Math.round(a.commission),
    eazyCost: Math.round(a.eazyCost),
    net: net(a),
    bySource: lk.channelList
      .map((ch) => {
        const s = aggregate(rows, cur, null, (b) => b.channelId === ch.id);
        return {
          channelId: ch.id,
          name: ch.name,
          color: ch.color,
          bookings: s.bookings,
          gross: Math.round(s.gross),
          commission: Math.round(s.commission),
          eazyCost: Math.round(s.eazyCost),
          net: net(s),
        };
      })
      .filter((s) => s.gross > 0 || s.bookings > 0),
    byRoomType: lk.typeList.map((t) => {
      const s = aggregate(rows, cur, null, (b) => b.roomTypeId === t.id);
      return {
        roomTypeId: t.id,
        name: t.name,
        nights: s.ownNights,
        capacity: capacity(cur, t.id),
        net: net(s),
      };
    }),
    byMonth: Array.from({ length: 12 }, (_, i) => {
      const from = `${year}-${String(i + 1).padStart(2, '0')}-01`;
      return { month: from.slice(0, 7), net: net(aggregate(rows, { from, to: endOfMonth(from) }, null)) };
    }),
  };
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function reportCsv(
  ctx: Ctx,
  q: { preset?: ReportPreset; from?: IsoDate; to?: IsoDate; compare: 'prev' | 'yoy' },
) {
  const { cur } = resolve(ctx.clock.today(), q);
  const { lk, rows } = await loadReportData(ctx, [cur]);
  const guests = new Map(
    (await getGuestsByIds(ctx.db, [...new Set(rows.map((r) => r.guestId))])).map((g) => [g.id, g.name]),
  );
  const head = [
    'id',
    'tamu',
    'channel',
    'tipe_kamar',
    'sumber_stok',
    'check_in',
    'check_out',
    'status',
    'malam_dalam_periode',
    'kotor',
    'komisi',
    'biaya_eazy',
    'bersih',
  ];
  const lines = rows
    .map((b) => ({ b, p: prorate(b, cur.from, cur.to) }))
    .filter(
      ({ p, b }) =>
        p.nightsIn > 0 || (b.status === 'cancelled' && b.checkIn >= cur.from && b.checkIn <= cur.to),
    )
    .map(({ b, p }) => {
      const live = b.status !== 'cancelled';
      const g = live ? Math.round(b.totalAmount * p.share) : 0;
      const c = live ? Math.round(b.commissionAmount * p.share) : 0;
      const e = live ? Math.round(b.eazyCost * p.share) : 0;
      return [
        b.externalId,
        guests.get(b.guestId) ?? '',
        nameOf(lk, b),
        lk.types.get(b.roomTypeId)?.name ?? '',
        b.stockSource,
        b.checkIn,
        b.checkOut,
        b.status,
        p.nightsIn,
        g,
        c,
        e,
        g - c - e,
      ]
        .map(csvCell)
        .join(',');
    });
  return { filename: `laporan-${cur.from}-${cur.to}.csv`, body: [head.join(','), ...lines].join('\n') };
}

const nameOf = (lk: Lookups, b: BookingRow) => lk.channels.get(b.channelId)?.name ?? '';
