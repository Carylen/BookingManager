import {
  type ChannelCardDto,
  type ChannelDetailDto,
  type CommissionRuleDto,
  type CommissionSimDto,
  type EmailRuleDto,
  type EmailRuleField,
  LOGO_MAX_BYTES,
  LOGO_TYPES,
  type RuleTestResultDto,
  type channelInput,
  type channelPatch,
  type commissionRuleInput,
  resolveCommission,
} from '@bm/shared';
import type { z } from 'zod';
import { conflict, notFound, unprocessable } from '../lib/errors';
import { newId } from '../lib/ids';
import { insertAudit } from '../repositories/audit-log';
import { listBookings } from '../repositories/bookings';
import {
  type ChannelRow,
  type CommissionRuleRow,
  type EmailRuleRow,
  archivePublishedRules,
  countSamples,
  getChannel,
  insertChannel,
  insertCommissionRule,
  insertEmailRule,
  listChannels,
  listCommissionRules,
  listEmailRules,
  listMappings,
  updateChannel,
  updateEmailRule,
  updateMapping,
} from '../repositories/channels';
import { type Ctx, runBatch } from './context';
import { toChannelSummary } from './lookups';

const PALETTE = ['#2D5B8C', '#3F6FB0', '#6B4E9B', '#A0561A', '#2F8A6F', '#6E7A73', '#8A2F22'];

const toRuleDto = (r: EmailRuleRow): EmailRuleDto => ({
  id: r.id,
  version: r.version,
  status: r.status,
  testStatus: r.testStatus,
  testedAt: r.testedAt,
  fields: JSON.parse(r.rulesJson) as EmailRuleField[],
});

const toCommissionDto = (r: CommissionRuleRow): CommissionRuleDto => ({
  id: r.id,
  channelId: r.channelId,
  roomTypeId: r.roomTypeId,
  model: r.model,
  value: r.value,
  base: r.base,
  stack: r.stack,
  label: r.label,
  validFrom: r.validFrom,
  validTo: r.validTo,
});

function toCard(
  c: ChannelRow,
  rules: EmailRuleRow[],
  comm: CommissionRuleRow[],
  bookingCount: number,
): ChannelCardDto {
  const mine = rules.filter((r) => r.channelId === c.id);
  return {
    ...toChannelSummary(c),
    bookingCount,
    hasEmail: c.hasEmail,
    publishedVersion: mine.find((r) => r.status === 'published')?.version ?? null,
    draftVersion: mine.find((r) => r.status === 'draft')?.version ?? null,
    commissionRules: comm.filter((r) => r.channelId === c.id).map(toCommissionDto),
  };
}

export async function listChannelCards(ctx: Ctx): Promise<ChannelCardDto[]> {
  const channels = await listChannels(ctx.db, ctx.propertyId);
  const ids = channels.map((c) => c.id);
  const [rules, comm, bookings] = await Promise.all([
    listEmailRules(ctx.db, ids),
    listCommissionRules(ctx.db, ids),
    listBookings(ctx.db, ctx.propertyId),
  ]);
  return channels.map((c) => toCard(c, rules, comm, bookings.filter((b) => b.channelId === c.id).length));
}

export async function getChannelDetail(ctx: Ctx, id: string): Promise<ChannelDetailDto> {
  const c = await getChannel(ctx.db, id);
  if (!c || c.propertyId !== ctx.propertyId) throw notFound('Channel');
  const [rules, comm, bookings, samples, maps] = await Promise.all([
    listEmailRules(ctx.db, [id]),
    listCommissionRules(ctx.db, [id]),
    listBookings(ctx.db, ctx.propertyId),
    countSamples(ctx.db, id),
    listMappings(ctx.db, [id]),
  ]);
  const pub = rules.find((r) => r.status === 'published');
  const draft = rules.find((r) => r.status === 'draft');
  return {
    ...toCard(c, rules, comm, bookings.filter((b) => b.channelId === id).length),
    senderDomain: c.senderDomain,
    requireDkim: c.requireDkim,
    sampleCount: samples,
    rules: { published: pub ? toRuleDto(pub) : null, draft: draft ? toRuleDto(draft) : null },
    mappings: maps.map((m) => ({ id: m.id, externalName: m.externalName, roomTypeId: m.roomTypeId })),
  };
}

export async function createChannel(ctx: Ctx, input: z.infer<typeof channelInput>) {
  const existing = await listChannels(ctx.db, ctx.propertyId);
  const code =
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'channel';
  if (existing.some((c) => c.code === code)) throw conflict('Nama channel sudah dipakai');
  const id = newId('ch');
  const at = ctx.clock.nowIso();
  const initials =
    input.name
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?';
  const row = {
    id,
    propertyId: ctx.propertyId,
    code,
    name: input.name,
    type: input.type,
    collectionModel: input.collectionModel,
    eazyMode: input.eazyMode,
    senderDomain: input.senderDomain,
    requireDkim: input.requireDkim,
    hasEmail: !!input.senderDomain,
    color: PALETTE[existing.length % PALETTE.length]!,
    initials,
    sort: existing.length,
    createdAt: at,
  };
  await runBatch(ctx.db, [
    insertChannel(ctx.db, row),
    insertAudit(ctx.db, {
      entity: 'channel',
      entityId: id,
      action: 'create',
      after: row,
      actor: ctx.actor,
      at,
    }),
  ]);
  return getChannelDetail(ctx, id);
}

export async function patchChannel(ctx: Ctx, id: string, patch: z.infer<typeof channelPatch>) {
  const c = await getChannel(ctx.db, id);
  if (!c || c.propertyId !== ctx.propertyId) throw notFound('Channel');
  const at = ctx.clock.nowIso();
  const next = { ...patch, ...(patch.senderDomain !== undefined ? { hasEmail: !!patch.senderDomain } : {}) };
  await runBatch(ctx.db, [
    updateChannel(ctx.db, id, next),
    insertAudit(ctx.db, {
      entity: 'channel',
      entityId: id,
      action: 'update',
      before: c,
      after: next,
      actor: ctx.actor,
      at,
    }),
  ]);
  return getChannelDetail(ctx, id);
}

// ---- logo (R2) ----
export async function putChannelLogo(ctx: Ctx, bucket: R2Bucket, id: string, file: File) {
  const c = await getChannel(ctx.db, id);
  if (!c || c.propertyId !== ctx.propertyId) throw notFound('Channel');
  // SVG rejected: it can carry scripts
  if (!(LOGO_TYPES as readonly string[]).includes(file.type))
    throw unprocessable('Format logo harus PNG, JPG, atau WebP');
  if (file.size > LOGO_MAX_BYTES) throw unprocessable('Ukuran logo maksimal 512 KB');
  const buf = await file.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : 'webp';
  const key = `logos/${id}/${hash}.${ext}`;
  await bucket.put(key, buf, {
    httpMetadata: { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' },
  });
  await updateChannel(ctx.db, id, { logoKey: key });
  if (c.logoKey && c.logoKey !== key) await bucket.delete(c.logoKey);
  return getChannelDetail(ctx, id);
}

export async function deleteChannelLogo(ctx: Ctx, bucket: R2Bucket, id: string) {
  const c = await getChannel(ctx.db, id);
  if (!c || c.propertyId !== ctx.propertyId) throw notFound('Channel');
  if (c.logoKey) {
    await bucket.delete(c.logoKey);
    await updateChannel(ctx.db, id, { logoKey: null });
  }
  return getChannelDetail(ctx, id);
}

// ---- email rules: draft → test → publish ----
async function ensureDraft(ctx: Ctx, channelId: string) {
  const rules = await listEmailRules(ctx.db, [channelId]);
  const draft = rules.find((r) => r.status === 'draft');
  if (draft) return draft;
  const base = rules.find((r) => r.status === 'published');
  const id = newId('er');
  await insertEmailRule(ctx.db, {
    id,
    channelId,
    version: (rules[0]?.version ?? 0) + 1,
    status: 'draft',
    rulesJson: base?.rulesJson ?? '[]',
    createdAt: ctx.clock.nowIso(),
  });
  return (await listEmailRules(ctx.db, [channelId])).find((r) => r.id === id)!;
}

export async function saveRuleDraft(ctx: Ctx, channelId: string, fields: EmailRuleField[]) {
  await getChannelDetail(ctx, channelId);
  const draft = await ensureDraft(ctx, channelId);
  await updateEmailRule(ctx.db, draft.id, {
    rulesJson: JSON.stringify(fields),
    testStatus: 'untested',
    testedAt: null,
  });
  return getChannelDetail(ctx, channelId);
}

/**
 * Runs the draft against stored sample emails.
 * TODO(parser): plug in packages/parser; until then every field with a non-empty rule counts as passing.
 */
export async function testRuleDraft(ctx: Ctx, channelId: string): Promise<RuleTestResultDto> {
  const ch = await getChannelDetail(ctx, channelId);
  if (!ch.hasEmail) throw unprocessable('Channel ini diinput manual, tidak memakai aturan email');
  const draft = await ensureDraft(ctx, channelId);
  const fields = JSON.parse(draft.rulesJson) as EmailRuleField[];
  const samples = ch.sampleCount;
  const result = fields.map((f) => ({ field: f.field, passed: f.rule.trim() ? samples : 0, total: samples }));
  const passed = samples > 0 && fields.length > 0 && result.every((r) => r.passed === r.total);
  await updateEmailRule(ctx.db, draft.id, {
    testStatus: passed ? 'passed' : 'failed',
    testedAt: ctx.clock.nowIso(),
  });
  return { passed, samples, fields: result };
}

export async function publishRuleDraft(ctx: Ctx, channelId: string) {
  const rules = await listEmailRules(ctx.db, [channelId]);
  const draft = rules.find((r) => r.status === 'draft');
  if (!draft) throw unprocessable('Tidak ada draf');
  if (draft.testStatus !== 'passed')
    throw unprocessable('Draf hanya bisa diterbitkan bila semua contoh lolos uji');
  const at = ctx.clock.nowIso();
  await runBatch(ctx.db, [
    archivePublishedRules(ctx.db, channelId),
    updateEmailRule(ctx.db, draft.id, { status: 'published', publishedAt: at }),
    insertAudit(ctx.db, {
      entity: 'channel_email_rules',
      entityId: draft.id,
      action: 'publish',
      after: { version: draft.version },
      actor: ctx.actor,
      at,
    }),
  ]);
  return getChannelDetail(ctx, channelId);
}

// ---- room mappings ----
export async function saveMappings(
  ctx: Ctx,
  channelId: string,
  items: { id: string; roomTypeId: string | null }[],
) {
  await getChannelDetail(ctx, channelId);
  await runBatch(
    ctx.db,
    items.map((m) => updateMapping(ctx.db, channelId, m.id, m.roomTypeId)),
  );
  return getChannelDetail(ctx, channelId);
}

// ---- commission ----
export async function addCommissionRule(
  ctx: Ctx,
  channelId: string,
  input: z.infer<typeof commissionRuleInput>,
) {
  await getChannelDetail(ctx, channelId);
  const id = newId('cr');
  const at = ctx.clock.nowIso();
  const row = { id, channelId, ...input, createdAt: at };
  await runBatch(ctx.db, [
    insertCommissionRule(ctx.db, row),
    insertAudit(ctx.db, {
      entity: 'commission_rule',
      entityId: id,
      action: 'create',
      after: row,
      actor: ctx.actor,
      at,
    }),
  ]);
  return getChannelDetail(ctx, channelId);
}

export async function simulateCommission(
  ctx: Ctx,
  channelId: string,
  input: { roomTypeId: string; checkIn: string; total: number; nights: number },
): Promise<CommissionSimDto> {
  const rules = (await listCommissionRules(ctx.db, [channelId])).map(toCommissionDto);
  const r = resolveCommission({
    rules,
    roomTypeId: input.roomTypeId,
    date: input.checkIn,
    total: input.total,
    nights: input.nights,
  });
  // resolveCommission returns the same rule objects it was given
  return {
    amount: r.amount,
    pctBp: r.pctBp,
    source: r.source,
    base: r.base as CommissionRuleDto | null,
    stacked: r.stacked as CommissionRuleDto[],
    received: input.total - r.amount,
  };
}
