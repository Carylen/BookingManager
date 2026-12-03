import {
  type BookingDetailDto,
  type BookingListDto,
  type BookingRowDto,
  type BookingTab,
  type DisplayStatus,
  type ManualBookingInput,
  type PatchBookingInput,
  diffDays,
} from '@bm/shared';
import { conflict, notFound, unprocessable } from '../lib/errors';
import { newId } from '../lib/ids';
import { insertEvent, listEvents } from '../repositories/booking-events';
import {
  getBooking,
  insertBooking,
  listBookings,
  maxManualSeq,
  updateBookingVersioned,
} from '../repositories/bookings';
import { insertEazyJob, latestJobByBooking, updateEazyJob } from '../repositories/eazy-jobs';
import {
  findGuestByKey,
  getGuest,
  getGuestsByIds,
  guestDedupeKey,
  insertGuest,
} from '../repositories/guests';
import {
  deleteUnpaidPayableForBooking,
  getPayableByBooking,
  upsertEazyPayable,
} from '../repositories/payments';
import { type Ctx, changes, runBatch } from './context';
import { advanceSimulatedJobs, toJobDto } from './eazy';
import { loadLookups, toBookingRow } from './lookups';
import { checkAvailability } from './stock-source';

const TAB_FILTER: Record<BookingTab, (d: DisplayStatus) => boolean> = {
  all: () => true,
  upcoming: (d) => d === 'upcoming' || d === 'new',
  in_house: (d) => d === 'in_house',
  done: (d) => d === 'done',
  cancelled: (d) => d === 'cancelled',
};
const PAGE = 50;

export async function listBookingRows(ctx: Ctx, opts: { tab: BookingTab; q?: string; cursor?: string }) {
  const [rows, lk] = await Promise.all([listBookings(ctx.db, ctx.propertyId), loadLookups(ctx)]);
  const [guests, jobs] = await Promise.all([
    getGuestsByIds(ctx.db, [...new Set(rows.map((r) => r.guestId))]),
    latestJobByBooking(
      ctx.db,
      rows.map((r) => r.id),
    ),
  ]);
  const gName = new Map(guests.map((g) => [g.id, g.name]));
  const today = ctx.clock.today();
  const q = opts.q?.trim().toLowerCase();
  const all = rows
    .map((b) => toBookingRow(b, gName.get(b.guestId) ?? '—', lk, jobs.get(b.id), today, ctx.canFinance))
    .filter(
      (r) =>
        !q ||
        r.guest.name.toLowerCase().includes(q) ||
        r.externalId.toLowerCase().replace(/\s/g, '').includes(q.replace(/\s/g, '')) ||
        r.channel.name.toLowerCase().includes(q),
    );
  const counts = Object.fromEntries(
    (Object.keys(TAB_FILTER) as BookingTab[]).map((t) => [
      t,
      all.filter((r) => TAB_FILTER[t](r.display)).length,
    ]),
  ) as Record<BookingTab, number>;
  const filtered = all.filter((r) => TAB_FILTER[opts.tab](r.display));
  const start = Number(opts.cursor ?? 0) || 0;
  const items: BookingRowDto[] = filtered.slice(start, start + PAGE);
  const result: BookingListDto = {
    counts,
    items,
    nextCursor: start + PAGE < filtered.length ? String(start + PAGE) : null,
  };
  return result;
}

export async function getBookingDetail(ctx: Ctx, id: string): Promise<BookingDetailDto> {
  await advanceSimulatedJobs(ctx);
  const b = await getBooking(ctx.db, id);
  if (!b) throw notFound('Booking');
  const [lk, guest, jobs, events] = await Promise.all([
    loadLookups(ctx),
    getGuest(ctx.db, b.guestId),
    latestJobByBooking(ctx.db, [id]),
    listEvents(ctx.db, id),
  ]);
  const job = jobs.get(id);
  const row = toBookingRow(b, guest?.name ?? '—', lk, job, ctx.clock.today(), ctx.canFinance);
  const fin = ctx.canFinance;
  return {
    ...row,
    status: b.status,
    pax: b.pax,
    specialRequest: b.specialRequest,
    paymentStatus: b.paymentStatus,
    collectionModel: b.collectionModel,
    commission: fin ? b.commissionAmount : null,
    commissionPctBp: fin ? b.commissionPctBp : null,
    eazyCost: fin ? b.eazyCost : null,
    net: fin ? b.totalAmount - b.commissionAmount - b.eazyCost : null,
    eazyOrderNo: b.eazyOrderNo,
    eazyRoomNo: b.eazyRoomNo,
    eazyJob: job ? toJobDto(job) : null,
    guestPhone: ctx.canSeePhone ? (guest?.phone ?? null) : null,
    notes: b.notes,
    receivedAt: b.receivedAt,
    acknowledgedAt: b.acknowledgedAt,
    acknowledgedBy: b.acknowledgedBy,
    version: b.version,
    events: events.map((e) => ({
      id: e.id,
      type: e.type,
      at: e.at,
      actor: e.actor,
      payload: JSON.parse(e.payloadJson) as Record<string, unknown>,
    })),
  };
}

/** Walk-in / WhatsApp booking. Manual bookings carry no commission (doc: Pendapatan bersih). */
export async function createManualBooking(ctx: Ctx, input: ManualBookingInput) {
  const today = ctx.clock.today();
  if (input.checkIn < today) throw unprocessable('Check-in tidak boleh sebelum hari ini');
  const lk = await loadLookups(ctx);
  const channel = lk.channels.get(input.channelId);
  const type = lk.types.get(input.roomTypeId);
  if (!channel || !channel.active) throw unprocessable('Channel tidak aktif');
  if (!type) throw unprocessable('Tipe kamar tidak dikenal');
  if (input.pax > type.capacity) throw unprocessable(`Maksimal ${type.capacity} tamu untuk ${type.name}`);

  const avail = await checkAvailability(ctx, type.id, input.checkIn, input.checkOut);
  const nights = diffDays(input.checkIn, input.checkOut);
  const eazyCost = avail.stockSource === 'eazy_stock' ? type.eazyPrice * nights : 0;
  const at = ctx.clock.nowIso();

  const key = guestDedupeKey(input.guestName, input.phone);
  const existing = await findGuestByKey(ctx.db, ctx.propertyId, key);
  const guestId = existing?.id ?? newId('gs');
  const id = newId('bk');
  const seq = (await maxManualSeq(ctx.db)) + 1;
  const externalId = `MAN-${String(seq).padStart(4, '0')}`;
  const jobStatus =
    channel.eazyMode === 'auto' ? 'queued' : channel.eazyMode === 'confirm' ? 'draft' : 'skipped';

  await runBatch(ctx.db, [
    ...(existing
      ? []
      : [
          insertGuest(ctx.db, {
            id: guestId,
            propertyId: ctx.propertyId,
            name: input.guestName,
            dedupeKey: key,
            phone: input.phone || null,
            tag: 'Langsung',
            firstSeenAt: at,
          }),
        ]),
    insertBooking(ctx.db, {
      id,
      propertyId: ctx.propertyId,
      roomTypeId: type.id,
      channelId: channel.id,
      source: 'manual',
      externalId,
      status: 'confirmed',
      guestId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      pax: input.pax,
      totalAmount: input.total,
      commissionAmount: 0,
      commissionPctBp: 0,
      stockSource: avail.stockSource,
      eazyCost,
      collectionModel: channel.collectionModel,
      paymentStatus: input.paymentStatus,
      receivedAt: at,
      acknowledgedAt: at,
      acknowledgedBy: ctx.actor,
      createdAt: at,
      updatedAt: at,
    }),
    insertEvent(ctx.db, {
      bookingId: id,
      type: 'created',
      actor: ctx.actor,
      at,
      payload: { via: 'manual', channel: channel.name, ycsClosed: input.ycsClosed },
    }),
    insertEvent(ctx.db, {
      bookingId: id,
      type: 'priced',
      actor: 'system',
      at,
      payload: { commission: 0, pctBp: 0, stockSource: avail.stockSource, eazyCost },
    }),
    insertEazyJob(ctx.db, {
      id: newId('ej'),
      bookingId: id,
      kind: 'create',
      status: jobStatus,
      createdAt: at,
      updatedAt: at,
    }),
    insertEvent(ctx.db, { bookingId: id, type: `eazy_${jobStatus}`, actor: 'system', at }),
    ...(eazyCost
      ? [upsertEazyPayable(ctx.db, { id: newId('pa'), bookingId: id, title: 'Stok Eazy', amount: eazyCost })]
      : []),
  ]);
  return getBookingDetail(ctx, id);
}

export async function patchBooking(ctx: Ctx, id: string, input: PatchBookingInput) {
  const b = await getBooking(ctx.db, id);
  if (!b) throw notFound('Booking');
  const at = ctx.clock.nowIso();
  const patch: Parameters<typeof updateBookingVersioned>[3] = { updatedAt: at };
  if (input.status) patch.status = input.status;
  if (input.notes !== undefined) patch.notes = input.notes;
  const res = await updateBookingVersioned(ctx.db, id, input.version, patch);
  if (changes(res) === 0) throw conflict('Booking sudah diubah dari tempat lain. Muat ulang lalu coba lagi.');

  const extra = [];
  if (input.status && input.status !== b.status) {
    extra.push(
      insertEvent(ctx.db, {
        bookingId: id,
        type: 'status_changed',
        actor: ctx.actor,
        at,
        payload: { from: b.status, to: input.status },
      }),
    );
    if (input.status === 'cancelled') {
      const job = (await latestJobByBooking(ctx.db, [id])).get(id);
      if (job?.status === 'done' && job.kind === 'create') {
        extra.push(
          insertEazyJob(ctx.db, {
            id: newId('ej'),
            bookingId: id,
            kind: 'cancel',
            status: 'queued',
            createdAt: at,
            updatedAt: at,
          }),
        );
      } else if (job && job.status !== 'done') {
        extra.push(updateEazyJob(ctx.db, job.id, { status: 'skipped', updatedAt: at }));
      }
      const payable = await getPayableByBooking(ctx.db, id);
      if (payable && !payable.paidAt) extra.push(deleteUnpaidPayableForBooking(ctx.db, id));
    }
  }
  if (input.notes !== undefined && input.notes !== b.notes) {
    extra.push(insertEvent(ctx.db, { bookingId: id, type: 'notes_updated', actor: ctx.actor, at }));
  }
  await runBatch(ctx.db, extra);
  return getBookingDetail(ctx, id);
}
