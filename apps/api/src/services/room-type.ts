import {
  type QuotaDto,
  type QuotaInput,
  type RoomTypeDto,
  rangesOverlap,
  type roomTypeInput,
} from '@bm/shared';
import type { z } from 'zod';
import { conflict, notFound } from '../lib/errors';
import { newId } from '../lib/ids';
import { insertAudit } from '../repositories/audit-log';
import { listMappings } from '../repositories/channels';
import {
  type QuotaRow,
  getQuota,
  insertQuota,
  listActiveQuotas,
  supersedeQuota,
} from '../repositories/quota-allocations';
import { getRoomType, insertRoomType, updateRoomType } from '../repositories/room-types';
import { type Ctx, runBatch } from './context';
import { loadLookups } from './lookups';
import { recomputeStockSources } from './stock-source';

const toQuotaDto = (q: QuotaRow): QuotaDto => ({
  id: q.id,
  roomTypeId: q.roomTypeId,
  n: q.n,
  validFrom: q.validFrom,
  validTo: q.validTo,
  createdAt: q.createdAt,
  createdBy: q.createdBy,
});

export async function listRoomTypeDtos(ctx: Ctx): Promise<RoomTypeDto[]> {
  const today = ctx.clock.today();
  const lk = await loadLookups(ctx);
  const [quotas, maps] = await Promise.all([
    listActiveQuotas(
      ctx.db,
      lk.typeList.map((t) => t.id),
    ),
    listMappings(ctx.db),
  ]);
  return lk.typeList.map((t) => {
    const mine = quotas.filter((q) => q.roomTypeId === t.id);
    const current =
      mine.find((q) => q.validFrom <= today && today <= q.validTo) ??
      mine.find((q) => q.validFrom > today) ??
      null;
    return {
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      agodaName: t.agodaName,
      eazyName: t.eazyName,
      capacity: t.capacity,
      sizeM2: t.sizeM2,
      basePrice: t.basePrice,
      eazyPrice: t.eazyPrice,
      sort: t.sort,
      quota: current ? toQuotaDto(current) : null,
      mappedFrom: maps
        .filter((m) => m.roomTypeId === t.id && lk.channels.get(m.channelId)?.active)
        .map((m) => ({ channelName: lk.channels.get(m.channelId)!.name, externalName: m.externalName })),
    };
  });
}

export async function createRoomType(ctx: Ctx, input: z.infer<typeof roomTypeInput>) {
  const lk = await loadLookups(ctx);
  if (lk.typeList.some((t) => t.agodaName === input.agodaName))
    throw conflict('Nama Agoda sudah dipakai tipe lain');
  const id = newId('rt');
  const at = ctx.clock.nowIso();
  await runBatch(ctx.db, [
    insertRoomType(ctx.db, { id, propertyId: ctx.propertyId, ...input, sort: lk.typeList.length }),
    insertAudit(ctx.db, {
      entity: 'room_type',
      entityId: id,
      action: 'create',
      after: input,
      actor: ctx.actor,
      at,
    }),
  ]);
  return id;
}

export async function patchRoomType(ctx: Ctx, id: string, patch: Partial<z.infer<typeof roomTypeInput>>) {
  const t = await getRoomType(ctx.db, id);
  if (!t || t.propertyId !== ctx.propertyId) throw notFound('Tipe kamar');
  const at = ctx.clock.nowIso();
  await runBatch(ctx.db, [
    updateRoomType(ctx.db, id, patch),
    insertAudit(ctx.db, {
      entity: 'room_type',
      entityId: id,
      action: 'update',
      before: t,
      after: patch,
      actor: ctx.actor,
      at,
    }),
  ]);
}

export async function listQuotaDtos(ctx: Ctx) {
  const lk = await loadLookups(ctx);
  return (
    await listActiveQuotas(
      ctx.db,
      lk.typeList.map((t) => t.id),
    )
  ).map(toQuotaDto);
}

/**
 * Quota change = new allocation row (old one is superseded, never overwritten),
 * so history and old reports stay correct. Overlapping periods → 409.
 */
export async function createQuota(ctx: Ctx, input: QuotaInput) {
  const t = await getRoomType(ctx.db, input.roomTypeId);
  if (!t || t.propertyId !== ctx.propertyId) throw notFound('Tipe kamar');
  const active = await listActiveQuotas(ctx.db, [input.roomTypeId]);
  const replaced = input.supersedesId ? await getQuota(ctx.db, input.supersedesId) : undefined;
  if (input.supersedesId && (!replaced || replaced.roomTypeId !== input.roomTypeId || replaced.supersededAt))
    throw conflict('Alokasi kuota yang diubah sudah tidak berlaku. Muat ulang.');
  const clash = active.find(
    (q) =>
      q.id !== input.supersedesId && rangesOverlap(q.validFrom, q.validTo, input.validFrom, input.validTo),
  );
  if (clash)
    throw conflict(`Periode bertumpuk dengan kuota ${clash.validFrom} – ${clash.validTo}`, {
      clashId: clash.id,
    });

  const id = newId('qa');
  const at = ctx.clock.nowIso();
  await runBatch(ctx.db, [
    ...(replaced ? [supersedeQuota(ctx.db, replaced.id, at)] : []),
    insertQuota(ctx.db, {
      id,
      roomTypeId: input.roomTypeId,
      n: input.n,
      validFrom: input.validFrom,
      validTo: input.validTo,
      createdBy: ctx.actor,
      createdAt: at,
    }),
    insertAudit(ctx.db, {
      entity: 'quota_allocation',
      entityId: id,
      action: replaced ? 'replace' : 'create',
      before: replaced ? toQuotaDto(replaced) : undefined,
      after: input,
      actor: ctx.actor,
      at,
    }),
  ]);
  const moved = await recomputeStockSources(ctx, input.roomTypeId);
  return { id, movedBookings: moved };
}
