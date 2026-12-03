import { type IsoDate, eachNight } from '../dates';
import type { StockSource } from '../enums';

export interface QuotaPeriod {
  n: number;
  validFrom: IsoDate;
  validTo: IsoDate;
}

export interface StayLike {
  id: string;
  roomTypeId: string;
  checkIn: IsoDate;
  checkOut: IsoDate;
  stockSource: StockSource;
}

/** Quota for one night = sum of active allocations covering it */
export const quotaForNight = (allocs: QuotaPeriod[], night: IsoDate) =>
  allocs.reduce((a, q) => (q.validFrom <= night && night <= q.validTo ? a + q.n : a), 0);

/** Per-night usage counter keyed by `${roomTypeId}|${night}` */
export class NightUsage {
  private own = new Map<string, number>();
  private eazy = new Map<string, number>();

  static from(stays: StayLike[]) {
    const u = new NightUsage();
    for (const s of stays) u.add(s);
    return u;
  }

  add(s: Pick<StayLike, 'roomTypeId' | 'checkIn' | 'checkOut' | 'stockSource'>) {
    const m = s.stockSource === 'own_quota' ? this.own : this.eazy;
    for (const night of eachNight(s.checkIn, s.checkOut)) {
      const k = `${s.roomTypeId}|${night}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
  }

  ownUsed(roomTypeId: string, night: IsoDate) {
    return this.own.get(`${roomTypeId}|${night}`) ?? 0;
  }

  eazyUsed(roomTypeId: string, night: IsoDate) {
    return this.eazy.get(`${roomTypeId}|${night}`) ?? 0;
  }
}

/** Remaining own quota per night (can be negative if quota was lowered) */
export const freeQuota = (allocs: QuotaPeriod[], usage: NightUsage, roomTypeId: string, night: IsoDate) =>
  quotaForNight(allocs, night) - usage.ownUsed(roomTypeId, night);

/** Lowest remaining quota across the stay; Infinity for zero-night stays */
export const minFreeForStay = (
  allocs: QuotaPeriod[],
  usage: NightUsage,
  roomTypeId: string,
  checkIn: IsoDate,
  checkOut: IsoDate,
) =>
  eachNight(checkIn, checkOut).reduce(
    (min, night) => Math.min(min, freeQuota(allocs, usage, roomTypeId, night)),
    Number.POSITIVE_INFINITY,
  );

/** own_quota only if every night still has quota left, else eazy_stock */
export const decideStockSource = (
  allocs: QuotaPeriod[],
  usage: NightUsage,
  roomTypeId: string,
  checkIn: IsoDate,
  checkOut: IsoDate,
): StockSource =>
  minFreeForStay(allocs, usage, roomTypeId, checkIn, checkOut) > 0 ? 'own_quota' : 'eazy_stock';

/**
 * Recompute stock sources after a quota change.
 * Locked stays (Eazy order already made) keep their source and are counted first;
 * unlocked stays are re-assigned in arrival order.
 */
export function reassignStockSources(
  stays: (StayLike & { locked: boolean; receivedAt: string })[],
  allocsByType: Map<string, QuotaPeriod[]>,
): Map<string, StockSource> {
  const usage = NightUsage.from(stays.filter((s) => s.locked));
  const result = new Map<string, StockSource>();
  const unlocked = stays.filter((s) => !s.locked).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  for (const s of unlocked) {
    const src = decideStockSource(
      allocsByType.get(s.roomTypeId) ?? [],
      usage,
      s.roomTypeId,
      s.checkIn,
      s.checkOut,
    );
    usage.add({ ...s, stockSource: src });
    result.set(s.id, src);
  }
  return result;
}
