// Eazy queue, guests, reconciliation
import { guestPatch, isoDate, manualDoneInput, reconEntriesInput } from '@bm/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { validate } from '../lib/validate';
import { requirePerm } from '../middleware/role';
import { eazyQueue, markManualDone } from '../services/eazy';
import { getGuestDetail, guestsCsv, listGuestRows, saveGuestNotes } from '../services/guest';
import { getReconciliation, markReconChecked, saveReconEntries } from '../services/reconciliation';
import { svc } from './_ctx';

export const operationRoutes = new Hono<AppEnv>()
  .get('/eazy-jobs', requirePerm('booking.view'), async (c) => c.json(await eazyQueue(svc(c))))
  .post(
    '/eazy-jobs/:id/manual-done',
    requirePerm('eazy.order.send'),
    validate('json', manualDoneInput),
    async (c) => c.json(await markManualDone(svc(c), c.req.param('id'), c.req.valid('json').orderNo)),
  )
  .get(
    '/guests',
    requirePerm('booking.view'),
    validate('query', z.object({ q: z.string().max(80).optional() })),
    async (c) => c.json({ items: await listGuestRows(svc(c), c.req.valid('query').q) }),
  )
  .get('/guests/export.csv', requirePerm('booking.view'), async (c) => {
    c.header('content-type', 'text/csv; charset=utf-8');
    c.header('content-disposition', 'attachment; filename="tamu.csv"');
    return c.body(await guestsCsv(svc(c)));
  })
  .get('/guests/:id', requirePerm('booking.view'), async (c) =>
    c.json(await getGuestDetail(svc(c), c.req.param('id'))),
  )
  .patch('/guests/:id', requirePerm('booking.manage'), validate('json', guestPatch), async (c) =>
    c.json(await saveGuestNotes(svc(c), c.req.param('id'), c.req.valid('json').notes)),
  )
  .get(
    '/reconciliation',
    requirePerm('booking.view'),
    validate('query', z.object({ from: isoDate.optional(), to: isoDate.optional() })),
    async (c) => {
      const q = c.req.valid('query');
      return c.json(await getReconciliation(svc(c), q.from, q.to));
    },
  )
  .put(
    '/reconciliation/entries',
    requirePerm('booking.manage'),
    validate('json', reconEntriesInput),
    async (c) => {
      await saveReconEntries(svc(c), c.req.valid('json'));
      return c.json({ ok: true });
    },
  )
  .post('/reconciliation/checked', requirePerm('booking.manage'), async (c) => {
    await markReconChecked(svc(c));
    return c.json({ ok: true });
  });
