// Eazy Hospitality order queue. Real RPA is pending (login method unknown);
// with EAZY_RPA_MODE=simulate jobs advance queued → running → done on read/cron.
import { type EazyJobDto, type EazyQueueDto, diffDays } from '@bm/shared';
import { conflict, notFound } from '../lib/errors';
import { newId } from '../lib/ids';
import { insertEvent } from '../repositories/booking-events';
import { getBooking, getBookingsByIds, setBookingEazyOrder } from '../repositories/bookings';
import {
  type EazyJobRow,
  getEazyJob,
  insertEazyJob,
  latestJobByBooking,
  listEazyJobs,
  listJobsByStatus,
  updateEazyJob,
} from '../repositories/eazy-jobs';
import { getGuestsByIds } from '../repositories/guests';
import { getSetting } from '../repositories/settings';
import { type Ctx, runBatch } from './context';
import { loadLookups } from './lookups';

const QUEUED_MS = 1000;
const RUNNING_MS = 2500;

export const toJobDto = (j: EazyJobRow): EazyJobDto => ({
  id: j.id,
  bookingId: j.bookingId,
  kind: j.kind,
  status: j.status,
  attempts: j.attempts,
  error: j.error,
  orderNo: j.orderNo,
  roomNo: j.roomNo,
  createdAt: j.createdAt,
  updatedAt: j.updatedAt,
});

/** Simulated RPA step. Safe to call often; each transition is idempotent. */
export async function advanceSimulatedJobs(ctx: Ctx) {
  if (ctx.eazyMode !== 'simulate') return;
  const jobs = await listJobsByStatus(ctx.db, ['queued', 'running']);
  if (jobs.length === 0) return;
  const now = ctx.clock.now().getTime();
  const at = ctx.clock.nowIso();
  for (const j of jobs) {
    if (j.status === 'queued' && now - Date.parse(j.updatedAt) >= QUEUED_MS) {
      await updateEazyJob(ctx.db, j.id, {
        status: 'running',
        startedAt: at,
        updatedAt: at,
        attempts: j.attempts + 1,
      });
    } else if (j.status === 'running' && now - Date.parse(j.startedAt ?? j.updatedAt) >= RUNNING_MS) {
      const b = await getBooking(ctx.db, j.bookingId);
      if (!b) continue;
      const orderNo = j.kind === 'create' ? `EZ-${88200 + Math.floor(Math.random() * 800)}` : b.eazyOrderNo;
      await runBatch(ctx.db, [
        updateEazyJob(ctx.db, j.id, { status: 'done', orderNo, finishedAt: at, updatedAt: at, error: null }),
        ...(j.kind === 'create' ? [setBookingEazyOrder(ctx.db, b.id, orderNo, b.eazyRoomNo, at)] : []),
        insertEvent(ctx.db, {
          bookingId: b.id,
          type: j.kind === 'cancel' ? 'eazy_cancelled' : 'eazy_done',
          actor: 'rpa',
          at,
          payload: { orderNo, stockSource: b.stockSource },
        }),
      ]);
    }
  }
}

/** "Kirim ke Eazy" / "Coba lagi". Idempotent while a job is in flight. */
export async function sendToEazy(ctx: Ctx, bookingId: string) {
  const b = await getBooking(ctx.db, bookingId);
  if (!b) throw notFound('Booking');
  const job = (await latestJobByBooking(ctx.db, [bookingId])).get(bookingId);
  const at = ctx.clock.nowIso();
  if (job && (job.status === 'queued' || job.status === 'running')) return toJobDto(job);
  if (job?.status === 'done' && job.kind === 'create' && b.status !== 'cancelled')
    throw conflict('Order Eazy untuk booking ini sudah dibuat');
  if (b.status === 'cancelled' && !(job && job.kind === 'cancel')) throw conflict('Booking sudah dibatalkan');

  let id: string;
  if (job && ['draft', 'failed', 'needs_manual', 'skipped'].includes(job.status)) {
    id = job.id;
    await runBatch(ctx.db, [
      updateEazyJob(ctx.db, job.id, { status: 'queued', error: null, updatedAt: at }),
      insertEvent(ctx.db, {
        bookingId,
        type: 'eazy_queued',
        actor: ctx.actor,
        at,
        payload: { retry: job.status !== 'draft' },
      }),
    ]);
  } else {
    id = newId('ej');
    await runBatch(ctx.db, [
      insertEazyJob(ctx.db, {
        id,
        bookingId,
        kind: 'create',
        status: 'queued',
        createdAt: at,
        updatedAt: at,
      }),
      insertEvent(ctx.db, { bookingId, type: 'eazy_queued', actor: ctx.actor, at }),
    ]);
  }
  const fresh = await getEazyJob(ctx.db, id);
  return toJobDto(fresh!);
}

export async function markManualDone(ctx: Ctx, jobId: string, orderNo?: string) {
  const job = await getEazyJob(ctx.db, jobId);
  if (!job) throw notFound('Order Eazy');
  if (job.status === 'done') return toJobDto(job);
  const b = await getBooking(ctx.db, job.bookingId);
  const at = ctx.clock.nowIso();
  const no = orderNo?.trim() || null;
  await runBatch(ctx.db, [
    updateEazyJob(ctx.db, job.id, {
      status: 'done',
      orderNo: no,
      finishedAt: at,
      updatedAt: at,
      error: null,
    }),
    ...(job.kind === 'create' && b
      ? [setBookingEazyOrder(ctx.db, b.id, no ?? 'manual', b.eazyRoomNo, at)]
      : []),
    insertEvent(ctx.db, {
      bookingId: job.bookingId,
      type: 'eazy_manual_done',
      actor: ctx.actor,
      at,
      payload: { orderNo: no },
    }),
  ]);
  return toJobDto((await getEazyJob(ctx.db, jobId))!);
}

const RANK: Record<EazyJobRow['status'], number> = {
  needs_manual: 0,
  failed: 0,
  draft: 1,
  running: 2,
  queued: 3,
  done: 4,
  skipped: 5,
};

export async function eazyQueue(ctx: Ctx): Promise<EazyQueueDto> {
  await advanceSimulatedJobs(ctx);
  const [jobs, lk, lastRead] = await Promise.all([
    listEazyJobs(ctx.db),
    loadLookups(ctx),
    getSetting<string | null>(ctx.db, 'eazy.last_quota_read_at', null),
  ]);
  // One row per booking: its newest job
  const latest = new Map<string, EazyJobRow>();
  for (const j of jobs) if (!latest.has(j.bookingId)) latest.set(j.bookingId, j);
  const list = [...latest.values()];
  const bookings = new Map(
    (
      await getBookingsByIds(
        ctx.db,
        list.map((j) => j.bookingId),
      )
    ).map((b) => [b.id, b]),
  );
  const guests = new Map(
    (await getGuestsByIds(ctx.db, [...new Set([...bookings.values()].map((b) => b.guestId))])).map((g) => [
      g.id,
      g,
    ]),
  );
  const items = list
    .filter((j) => bookings.has(j.bookingId))
    .sort((a, b) => RANK[a.status] - RANK[b.status] || b.createdAt.localeCompare(a.createdAt))
    .map((j) => {
      const b = bookings.get(j.bookingId)!;
      return {
        job: toJobDto(j),
        booking: {
          id: b.id,
          guest: guests.get(b.guestId)?.name ?? '—',
          channelName: lk.channels.get(b.channelId)?.name ?? '—',
          roomTypeName: lk.types.get(b.roomTypeId)?.name ?? '—',
          checkIn: b.checkIn,
          checkOut: b.checkOut,
          nights: diffDays(b.checkIn, b.checkOut),
          stockSource: b.stockSource,
          cancelled: b.status === 'cancelled',
        },
      };
    });
  const n = (s: EazyJobRow['status'][]) => list.filter((j) => s.includes(j.status)).length;
  return {
    summary: {
      draft: n(['draft']),
      needsManual: n(['needs_manual', 'failed']),
      processing: n(['queued', 'running']),
      done: n(['done']),
    },
    items,
    lastQuotaReadAt: lastRead,
  };
}

export async function pendingEazyCount(ctx: Ctx) {
  const jobs = await listJobsByStatus(ctx.db, ['draft', 'needs_manual', 'failed']);
  const latest = await latestJobByBooking(ctx.db, [...new Set(jobs.map((j) => j.bookingId))]);
  return [...latest.values()].filter((j) => ['draft', 'needs_manual', 'failed'].includes(j.status)).length;
}
