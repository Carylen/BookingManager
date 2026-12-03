import {
  type IsoDate,
  NightUsage,
  type ReconDto,
  type ReconSystem,
  addDays,
  eachDate,
  quotaForNight,
  reconIssues,
} from '@bm/shared';
import { unprocessable } from '../lib/errors';
import { listLiveOverlapping } from '../repositories/bookings';
import { listReconEntries, upsertReconEntry } from '../repositories/reconciliation-entries';
import { getSettings, putSetting } from '../repositories/settings';
import { type Ctx, runBatch } from './context';
import { loadLookups, loadQuotaMap } from './lookups';

/** BM remaining quota vs last entered YCS value vs Eazy value read by RPA. Diffs are computed, never stored. */
export async function getReconciliation(ctx: Ctx, from?: IsoDate, to?: IsoDate): Promise<ReconDto> {
  const today = ctx.clock.today();
  const f = from ?? today;
  const t = to ?? addDays(f, 11);
  if (t < f || eachDate(f, t).length > 62) throw unprocessable('Rentang tanggal tidak valid');
  const nights = eachDate(f, t);
  const lk = await loadLookups(ctx);
  const [live, quotas, entries, s] = await Promise.all([
    listLiveOverlapping(ctx.db, ctx.propertyId, f, addDays(t, 1)),
    loadQuotaMap(
      ctx,
      lk.typeList.map((x) => x.id),
    ),
    listReconEntries(ctx.db, f, t),
    getSettings(ctx.db, [
      'reconciliation.last_checked_at',
      'reconciliation.last_checked_by',
      'eazy.last_quota_read_at',
    ]),
  ]);
  const usage = NightUsage.from(live);
  const val = new Map(entries.map((e) => [`${e.system}|${e.roomTypeId}|${e.night}`, e.value]));

  const groups = lk.typeList.map((rt) => {
    const allocs = quotas.get(rt.id) ?? [];
    return {
      roomType: { id: rt.id, name: rt.name },
      quota: quotaForNight(allocs, today),
      cells: nights.map((night) => ({
        night,
        bookingManager: Math.max(0, quotaForNight(allocs, night) - usage.ownUsed(rt.id, night)),
        ycs: val.get(`ycs|${rt.id}|${night}`) ?? null,
        eazy: val.get(`eazy|${rt.id}|${night}`) ?? null,
      })),
    };
  });

  return {
    from: f,
    to: t,
    nights,
    groups,
    issues: reconIssues(groups.map((g) => ({ roomTypeId: g.roomType.id, cells: g.cells }))),
    lastCheckedAt: (s.get('reconciliation.last_checked_at') as string | undefined) ?? null,
    lastCheckedBy: (s.get('reconciliation.last_checked_by') as string | undefined) ?? null,
    eazyReadAt: (s.get('eazy.last_quota_read_at') as string | undefined) ?? null,
  };
}

export async function saveReconEntries(
  ctx: Ctx,
  entries: { roomTypeId: string; night: IsoDate; system: ReconSystem; value: number }[],
) {
  const at = ctx.clock.nowIso();
  await runBatch(
    ctx.db,
    entries.map((e) => upsertReconEntry(ctx.db, { ...e, enteredBy: ctx.actor, enteredAt: at })),
  );
}

export async function markReconChecked(ctx: Ctx) {
  await runBatch(ctx.db, [
    putSetting(ctx.db, 'reconciliation.last_checked_at', ctx.clock.nowIso()),
    putSetting(ctx.db, 'reconciliation.last_checked_by', ctx.actor),
  ]);
}
