import {
  type BookingRowDto,
  type ChannelSummaryDto,
  type IsoDate,
  type QuotaPeriod,
  diffDays,
  displayStatus,
} from '@bm/shared';
import type { BookingRow } from '../repositories/bookings';
import { type ChannelRow, listChannels } from '../repositories/channels';
import type { EazyJobRow } from '../repositories/eazy-jobs';
import { listActiveQuotas } from '../repositories/quota-allocations';
import { type RoomTypeRow, listRoomTypes } from '../repositories/room-types';
import type { Ctx } from './context';

export interface Lookups {
  types: Map<string, RoomTypeRow>;
  typeList: RoomTypeRow[];
  channels: Map<string, ChannelRow>;
  channelList: ChannelRow[];
}

export async function loadLookups(ctx: Ctx): Promise<Lookups> {
  const [typeList, channelList] = await Promise.all([
    listRoomTypes(ctx.db, ctx.propertyId),
    listChannels(ctx.db, ctx.propertyId),
  ]);
  return {
    typeList,
    channelList,
    types: new Map(typeList.map((t) => [t.id, t])),
    channels: new Map(channelList.map((c) => [c.id, c])),
  };
}

export async function loadQuotaMap(ctx: Ctx, roomTypeIds: string[]) {
  const map = new Map<string, QuotaPeriod[]>();
  for (const q of await listActiveQuotas(ctx.db, roomTypeIds)) {
    const list = map.get(q.roomTypeId) ?? [];
    list.push({ n: q.n, validFrom: q.validFrom, validTo: q.validTo });
    map.set(q.roomTypeId, list);
  }
  return map;
}

export const logoUrl = (c: Pick<ChannelRow, 'logoKey'>) => (c.logoKey ? `/media/${c.logoKey}` : null);

export const toChannelSummary = (c: ChannelRow): ChannelSummaryDto => ({
  id: c.id,
  code: c.code,
  name: c.name,
  type: c.type,
  active: c.active,
  collectionModel: c.collectionModel,
  eazyMode: c.eazyMode,
  color: c.color,
  initials: c.initials,
  logoUrl: logoUrl(c),
});

export const displayOf = (b: BookingRow, today: IsoDate) => displayStatus(b, today);

export function toBookingRow(
  b: BookingRow,
  guestName: string,
  lk: Lookups,
  job: EazyJobRow | undefined,
  today: IsoDate,
  canFinance: boolean,
): BookingRowDto {
  const ch = lk.channels.get(b.channelId);
  return {
    id: b.id,
    source: b.source,
    externalId: b.externalId,
    guest: { id: b.guestId, name: guestName },
    channel: {
      id: b.channelId,
      name: ch?.name ?? '—',
      initials: ch?.initials ?? '?',
      color: ch?.color ?? '#6E7A73',
      logoUrl: ch ? logoUrl(ch) : null,
    },
    roomType: { id: b.roomTypeId, name: lk.types.get(b.roomTypeId)?.name ?? '—' },
    stockSource: b.stockSource,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    nights: diffDays(b.checkIn, b.checkOut),
    total: canFinance ? b.totalAmount : null,
    eazy: { status: job?.status ?? null, kind: job?.kind ?? null },
    display: displayStatus(b, today),
  };
}
