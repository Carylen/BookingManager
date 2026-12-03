// Reports + payments (all require report.finance.view)
import { payoutReceiveInput, reportQuery } from '@bm/shared';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { validate } from '../lib/validate';
import { requirePerm } from '../middleware/role';
import { listPayableDtos, listPayoutDtos, payPayable, receivePayout } from '../services/payment';
import { getReport, reportCsv } from '../services/report';
import { svc } from './_ctx';

// Per-route: a path-less use() here would leak to every /api route
const fin = requirePerm('report.finance.view');

export const financeRoutes = new Hono<AppEnv>()
  .get('/reports', fin, validate('query', reportQuery), async (c) =>
    c.json(await getReport(svc(c), c.req.valid('query'))),
  )
  .get('/reports/export.csv', fin, validate('query', reportQuery), async (c) => {
    const { filename, body } = await reportCsv(svc(c), c.req.valid('query'));
    c.header('content-type', 'text/csv; charset=utf-8');
    c.header('content-disposition', `attachment; filename="${filename}"`);
    return c.body(body);
  })
  .get('/payouts', fin, async (c) => c.json({ items: await listPayoutDtos(svc(c)) }))
  .post('/payouts/:id/receive', fin, validate('json', payoutReceiveInput), async (c) => {
    await receivePayout(svc(c), c.req.param('id'), c.req.valid('json').amount);
    return c.json({ items: await listPayoutDtos(svc(c)) });
  })
  .get('/payables', fin, async (c) => c.json({ items: await listPayableDtos(svc(c)) }))
  .post('/payables/:id/pay', fin, async (c) => {
    await payPayable(svc(c), c.req.param('id'));
    return c.json({ items: await listPayableDtos(svc(c)) });
  });
