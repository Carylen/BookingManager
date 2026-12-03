// Read-only Eazy check for a booking: is the room available on the portal, at what price,
// and are there enough tickets? It never books — the owner finishes the order in Eazy.
import { type EazyVerifyDto, diffDays } from '@bm/shared';
import { EazyClient, type EazyConfig, EazyError } from '../eazy/client';
import type { Env } from '../env';
import { AppError } from '../lib/errors';
import { getBooking } from '../repositories/bookings';
import { getRoomType } from '../repositories/room-types';
import { getSetting } from '../repositories/settings';
import type { Ctx } from './context';

export const eazyConfigured = (env: Env) => !!(env.EAZY_EMAIL && env.EAZY_PASSWORD);

function configFrom(env: Env): EazyConfig {
  return {
    baseUrl: (env.EAZY_BASE_URL ?? 'https://eazyhospitality.com').replace(/\/$/, ''),
    email: env.EAZY_EMAIL!,
    password: env.EAZY_PASSWORD!,
    propertyId: Number(env.EAZY_PROPERTY_ID ?? '5'),
  };
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export async function verifyEazyForBooking(ctx: Ctx, env: Env, bookingId: string): Promise<EazyVerifyDto> {
  if (!eazyConfigured(env)) throw new AppError('eazy_not_configured', 503, 'Kredensial Eazy belum diatur');
  const booking = await getBooking(ctx.db, bookingId);
  if (!booking) throw new AppError('not_found', 404, 'Booking tidak ditemukan');
  const type = await getRoomType(ctx.db, booking.roomTypeId);
  const nights = diffDays(booking.checkIn, booking.checkOut);
  // Optional explicit roomType → Eazy roomId map, e.g. {"rt_premium":29}
  const roomMap = await getSetting<Record<string, number>>(ctx.db, 'eazy.room_map', {});

  const client = new EazyClient(configFrom(env));
  try {
    const [quota, rooms] = await Promise.all([
      client.getQuota(),
      client.searchRooms({
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        rooms: 1,
        adults: booking.pax,
      }),
    ]);
    const wantName = norm(type?.eazyName || type?.name || '');
    const mappedId = roomMap[booking.roomTypeId];
    const room =
      (mappedId ? rooms.find((r) => r.roomId === mappedId) : undefined) ??
      (wantName ? rooms.find((r) => norm(r.name).includes(wantName)) : undefined) ??
      (wantName ? rooms.find((r) => wantName.includes(norm(r.name))) : undefined) ??
      null;

    let checkoutUrl: string | null = null;
    if (room) {
      const co = await client.loadCheckout(room.roomId);
      checkoutUrl = co.checkoutUrl;
    }
    const ticketsNeeded = 1;
    const bookable =
      !!room && (room.available === null || room.available > 0) && quota.available >= ticketsNeeded;
    return {
      checkedAt: ctx.clock.nowIso(),
      quota: { owned: quota.owned, used: quota.used, available: quota.available },
      room: room
        ? { roomId: room.roomId, name: room.name, memberPrice: room.memberPrice, available: room.available }
        : null,
      nights,
      ticketsNeeded,
      bookable,
      checkoutUrl,
      note: 'Pengecekan hanya membaca data Eazy. Pemesanan tidak dibuat otomatis — selesaikan order di Eazy secara manual.',
    };
  } catch (e) {
    if (e instanceof EazyError) throw new AppError(`eazy_${e.kind}`, 502, e.message);
    throw e;
  }
}
