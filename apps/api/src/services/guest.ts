import {
  type DisplayStatus,
  type GuestDetailDto,
  type GuestRowDto,
  diffDays,
  displayStatus,
} from '@bm/shared';
import { notFound } from '../lib/errors';
import { type BookingRow, listBookings } from '../repositories/bookings';
import { type GuestRow, getGuest, listGuests, updateGuestNotes } from '../repositories/guests';
import type { Ctx } from './context';
import { type Lookups, loadLookups } from './lookups';

// Lower = more relevant for the "now" line in the list
const PRIORITY: Record<DisplayStatus, number> = { in_house: 0, new: 1, upcoming: 1, done: 2, cancelled: 3 };

function buildRow(ctx: Ctx, g: GuestRow, stays: BookingRow[], lk: Lookups): GuestRowDto {
  const today = ctx.clock.today();
  const live = stays.filter((b) => b.status !== 'cancelled');
  const withDisplay = live.map((b) => ({ b, d: displayStatus(b, today) }));
  const pick = withDisplay.sort(
    (x, y) =>
      PRIORITY[x.d] - PRIORITY[y.d] ||
      (x.d === 'done' ? y.b.checkOut.localeCompare(x.b.checkOut) : x.b.checkIn.localeCompare(y.b.checkIn)),
  )[0];
  const first = [...stays].sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];
  return {
    id: g.id,
    name: g.name,
    source: first ? (lk.channels.get(first.channelId)?.name ?? '—') : '—',
    tag: g.tag,
    stays: live.length,
    nights: live.reduce((a, b) => a + diffDays(b.checkIn, b.checkOut), 0),
    spend: ctx.canFinance ? live.reduce((a, b) => a + b.totalAmount, 0) : null,
    highlight: pick
      ? {
          display: pick.d,
          roomTypeName: lk.types.get(pick.b.roomTypeId)?.name ?? '—',
          checkIn: pick.b.checkIn,
          checkOut: pick.b.checkOut,
        }
      : null,
  };
}

const rank = (r: GuestRowDto) => (r.highlight ? PRIORITY[r.highlight.display] : 9);

export async function listGuestRows(ctx: Ctx, q?: string) {
  const [guests, bookings, lk] = await Promise.all([
    listGuests(ctx.db, ctx.propertyId),
    listBookings(ctx.db, ctx.propertyId),
    loadLookups(ctx),
  ]);
  const byGuest = new Map<string, BookingRow[]>();
  for (const b of bookings) byGuest.set(b.guestId, [...(byGuest.get(b.guestId) ?? []), b]);
  const needle = q?.trim().toLowerCase();
  return guests
    .filter((g) => !needle || g.name.toLowerCase().includes(needle))
    .map((g) => buildRow(ctx, g, byGuest.get(g.id) ?? [], lk))
    .sort(
      (a, b) => rank(a) - rank(b) || (a.highlight?.checkIn ?? '').localeCompare(b.highlight?.checkIn ?? ''),
    );
}

export async function getGuestDetail(ctx: Ctx, id: string): Promise<GuestDetailDto> {
  const g = await getGuest(ctx.db, id);
  if (!g) throw notFound('Tamu');
  const [bookings, lk] = await Promise.all([listBookings(ctx.db, ctx.propertyId), loadLookups(ctx)]);
  const stays = bookings.filter((b) => b.guestId === id).sort((a, b) => b.checkIn.localeCompare(a.checkIn));
  const today = ctx.clock.today();
  return {
    ...buildRow(ctx, g, stays, lk),
    phone: ctx.canSeePhone ? g.phone : null,
    notes: g.notes,
    history: stays.map((b) => ({
      bookingId: b.id,
      roomTypeName: lk.types.get(b.roomTypeId)?.name ?? '—',
      roomNo: b.eazyRoomNo,
      stockSource: b.stockSource,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      total: ctx.canFinance ? b.totalAmount : null,
      display: displayStatus(b, today),
    })),
  };
}

export async function saveGuestNotes(ctx: Ctx, id: string, notes: string) {
  const g = await getGuest(ctx.db, id);
  if (!g) throw notFound('Tamu');
  await updateGuestNotes(ctx.db, id, notes);
  return getGuestDetail(ctx, id);
}

export async function guestsCsv(ctx: Ctx) {
  const rows = await listGuestRows(ctx);
  const head = 'nama,sumber,label,menginap,malam,belanja';
  const esc = (s: string | number | null) => {
    const v = String(s ?? '');
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  return [
    head,
    ...rows.map((r) => [r.name, r.source, r.tag, r.stays, r.nights, r.spend].map(esc).join(',')),
  ].join('\n');
}
