// Channels, room types, quotas, settings, roles, notifications
import {
  channelInput,
  channelPatch,
  commissionRuleInput,
  commissionSimInput,
  emailRuleDraftInput,
  mappingsInput,
  quotaInput,
  rolePermissionInput,
  roomTypeInput,
  roomTypePatch,
  settingsInput,
} from '@bm/shared';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { unprocessable } from '../lib/errors';
import { validate } from '../lib/validate';
import { requirePerm } from '../middleware/role';
import { listInboundByStatus } from '../repositories/inbound-emails';
import {
  addCommissionRule,
  createChannel,
  deleteChannelLogo,
  getChannelDetail,
  listChannelCards,
  patchChannel,
  publishRuleDraft,
  putChannelLogo,
  saveMappings,
  saveRuleDraft,
  simulateCommission,
  testRuleDraft,
} from '../services/channel';
import {
  createQuota,
  createRoomType,
  listQuotaDtos,
  listRoomTypeDtos,
  patchRoomType,
} from '../services/room-type';
import {
  getAppSettings,
  getNotificationLog,
  getRolesMatrix,
  saveAppSettings,
  setRolePermission,
} from '../services/settings';
import { svc } from './_ctx';

export const adminRoutes = new Hono<AppEnv>()
  // ---- channels ----
  .get('/channels', requirePerm('booking.view'), async (c) =>
    c.json({ items: await listChannelCards(svc(c)) }),
  )
  .post('/channels', requirePerm('channel.manage'), validate('json', channelInput), async (c) =>
    c.json(await createChannel(svc(c), c.req.valid('json')), 201),
  )
  .get('/channels/:id', requirePerm('booking.view'), async (c) =>
    c.json(await getChannelDetail(svc(c), c.req.param('id'))),
  )
  .patch('/channels/:id', requirePerm('channel.manage'), validate('json', channelPatch), async (c) =>
    c.json(await patchChannel(svc(c), c.req.param('id'), c.req.valid('json'))),
  )
  .put('/channels/:id/logo', requirePerm('channel.manage'), async (c) => {
    const form = await c.req.formData();
    const file = form.get('file') as unknown;
    if (!file || typeof file === 'string') throw unprocessable('File logo wajib');
    return c.json(await putChannelLogo(svc(c), c.env.MEDIA, c.req.param('id'), file as File));
  })
  .delete('/channels/:id/logo', requirePerm('channel.manage'), async (c) =>
    c.json(await deleteChannelLogo(svc(c), c.env.MEDIA, c.req.param('id'))),
  )
  .post(
    '/channels/:id/rules/draft',
    requirePerm('channel.manage'),
    validate('json', emailRuleDraftInput),
    async (c) => c.json(await saveRuleDraft(svc(c), c.req.param('id'), c.req.valid('json').fields)),
  )
  .post('/channels/:id/rules/test', requirePerm('channel.manage'), async (c) =>
    c.json(await testRuleDraft(svc(c), c.req.param('id'))),
  )
  .post('/channels/:id/rules/publish', requirePerm('channel.manage'), async (c) =>
    c.json(await publishRuleDraft(svc(c), c.req.param('id'))),
  )
  .put('/channels/:id/mappings', requirePerm('channel.manage'), validate('json', mappingsInput), async (c) =>
    c.json(await saveMappings(svc(c), c.req.param('id'), c.req.valid('json'))),
  )
  .get('/channels/:id/commission-rules', requirePerm('booking.view'), async (c) =>
    c.json({ items: (await getChannelDetail(svc(c), c.req.param('id'))).commissionRules }),
  )
  .post(
    '/channels/:id/commission-rules',
    requirePerm('commission.manage'),
    validate('json', commissionRuleInput),
    async (c) => c.json(await addCommissionRule(svc(c), c.req.param('id'), c.req.valid('json')), 201),
  )
  .post(
    '/channels/:id/commission-rules/simulate',
    requirePerm('booking.view'),
    validate('json', commissionSimInput),
    async (c) => c.json(await simulateCommission(svc(c), c.req.param('id'), c.req.valid('json'))),
  )
  // ---- room types & quotas ----
  .get('/room-types', requirePerm('booking.view'), async (c) =>
    c.json({ items: await listRoomTypeDtos(svc(c)) }),
  )
  .post('/room-types', requirePerm('quota.manage'), validate('json', roomTypeInput), async (c) =>
    c.json({ id: await createRoomType(svc(c), c.req.valid('json')) }, 201),
  )
  .patch('/room-types/:id', requirePerm('quota.manage'), validate('json', roomTypePatch), async (c) => {
    await patchRoomType(svc(c), c.req.param('id'), c.req.valid('json'));
    return c.json({ ok: true });
  })
  .get('/quotas', requirePerm('booking.view'), async (c) => c.json({ items: await listQuotaDtos(svc(c)) }))
  .post('/quotas', requirePerm('quota.manage'), validate('json', quotaInput), async (c) =>
    c.json(await createQuota(svc(c), c.req.valid('json')), 201),
  )
  // ---- settings, roles, notifications ----
  .get('/settings', requirePerm('booking.view'), async (c) => c.json(await getAppSettings(svc(c))))
  .put('/settings', requirePerm('role.manage'), validate('json', settingsInput), async (c) =>
    c.json(await saveAppSettings(svc(c), c.req.valid('json'))),
  )
  .get('/roles', requirePerm('booking.view'), async (c) => c.json(await getRolesMatrix(svc(c))))
  .put(
    '/roles/:id/permissions',
    requirePerm('role.manage'),
    validate('json', rolePermissionInput),
    async (c) => {
      const { permission, enabled } = c.req.valid('json');
      return c.json(await setRolePermission(svc(c), c.req.param('id'), permission, enabled));
    },
  )
  .get('/notifications', requirePerm('booking.view'), async (c) =>
    c.json({ items: await getNotificationLog(svc(c)) }),
  )
  .get('/inbound', requirePerm('booking.view'), async (c) => {
    const status = c.req.query('status') === 'pending' ? 'pending' : 'failed';
    return c.json({ items: await listInboundByStatus(c.get('db'), status) });
  });
