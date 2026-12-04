import {
  type MeDto,
  type MetaDto,
  type NotificationDto,
  PERMISSIONS,
  type Permission,
  type RolesDto,
  type SettingsDto,
  type SettingsInput,
} from '@bm/shared';
import { forbidden, notFound } from '../lib/errors';
import { listUnacked } from '../repositories/bookings';
import { lastInboundAt } from '../repositories/inbound-emails';
import { listNotifications } from '../repositories/notifications';
import { getProperty } from '../repositories/properties';
import { getSettings, putSetting } from '../repositories/settings';
import {
  getRole,
  grantPermission,
  listRolePermissions,
  listRoles,
  listUsers,
  revokePermission,
} from '../repositories/users';
import { type Ctx, runBatch } from './context';
import { advanceSimulatedJobs, pendingEazyCount } from './eazy';
import { loadLookups, toChannelSummary } from './lookups';
import { listRoomTypeDtos } from './room-type';

export const DEFAULT_SETTINGS: Omit<SettingsDto, 'integrations'> = {
  reminder: {
    repeatIfCheckInWithinHours: 24,
    escalateAfterMinutes: 15,
    quietStart: '23:00',
    quietEnd: '06:00',
  },
  notify: { telegram: true, repeat: true, push: false, escalation: true, digest: true },
};

export async function getAppSettings(ctx: Ctx): Promise<SettingsDto> {
  const [s, lastEmail] = await Promise.all([
    getSettings(ctx.db, ['reminder', 'notify', 'eazy.last_quota_read_at']),
    lastInboundAt(ctx.db),
  ]);
  const lastEazyRead = (s.get('eazy.last_quota_read_at') as string | undefined) ?? null;
  return {
    reminder: (s.get('reminder') as SettingsDto['reminder']) ?? DEFAULT_SETTINGS.reminder,
    notify: (s.get('notify') as SettingsDto['notify']) ?? DEFAULT_SETTINGS.notify,
    integrations: [
      { key: 'inbox', status: lastEmail ? 'ok' : 'warn', lastAt: lastEmail },
      { key: 'parser', status: 'off', lastAt: null },
      { key: 'eazy', status: ctx.eazyVerify ? 'ok' : 'off', lastAt: lastEazyRead },
      { key: 'telegram', status: 'off', lastAt: null },
      { key: 'alarm', status: 'off', lastAt: null },
    ],
  };
}

export async function saveAppSettings(ctx: Ctx, input: SettingsInput) {
  await runBatch(ctx.db, [
    putSetting(ctx.db, 'reminder', input.reminder),
    putSetting(ctx.db, 'notify', input.notify),
  ]);
  return getAppSettings(ctx);
}

export async function getRolesMatrix(ctx: Ctx): Promise<RolesDto> {
  const [roles, perms, users] = await Promise.all([
    listRoles(ctx.db),
    listRolePermissions(ctx.db),
    listUsers(ctx.db),
  ]);
  return {
    permissions: [...PERMISSIONS],
    roles: roles.map((r) => ({
      id: r.id,
      name: r.name,
      locked: r.locked,
      permissions: PERMISSIONS.filter((p) => perms.some((x) => x.roleId === r.id && x.permission === p)),
    })),
    users,
  };
}

export async function setRolePermission(ctx: Ctx, roleId: string, permission: Permission, enabled: boolean) {
  const role = await getRole(ctx.db, roleId);
  if (!role) throw notFound('Peran');
  if (role.locked) throw forbidden('Peran Pemilik tidak bisa diubah');
  await (enabled
    ? grantPermission(ctx.db, roleId, permission)
    : revokePermission(ctx.db, roleId, permission));
  return getRolesMatrix(ctx);
}

export async function getNotificationLog(ctx: Ctx): Promise<NotificationDto[]> {
  return (await listNotifications(ctx.db)).map((n) => ({
    id: n.id,
    channel: n.channel,
    kind: n.kind,
    title: n.title,
    body: n.body,
    status: n.status,
    at: n.sentAt ?? n.createdAt,
  }));
}

export async function getMeta(ctx: Ctx, me: MeDto): Promise<MetaDto> {
  await advanceSimulatedJobs(ctx);
  const [prop, roomTypes, lk, lastEmail, s, pending, unacked] = await Promise.all([
    getProperty(ctx.db, ctx.propertyId),
    listRoomTypeDtos(ctx),
    loadLookups(ctx),
    lastInboundAt(ctx.db),
    getSettings(ctx.db, ['eazy.last_quota_read_at']),
    pendingEazyCount(ctx),
    listUnacked(ctx.db, ctx.propertyId),
  ]);
  if (!prop) throw notFound('Properti');
  return {
    property: { id: prop.id, name: prop.name, timezone: prop.timezone },
    today: ctx.clock.today(),
    now: ctx.clock.nowIso(),
    quotaTotal: roomTypes.reduce((a, t) => a + (t.quota?.n ?? 0), 0),
    roomTypes,
    channels: lk.channelList.map(toChannelSummary),
    me,
    health: {
      lastEmailAt: lastEmail,
      lastEazyReadAt: (s.get('eazy.last_quota_read_at') as string | undefined) ?? null,
    },
    badges: { pendingEazy: pending, unackedNew: unacked.length },
    eazyVerify: ctx.eazyVerify,
  };
}
