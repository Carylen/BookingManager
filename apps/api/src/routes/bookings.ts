import { availabilityQuery, manualBookingInput, patchBookingInput } from '@bm/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { validate } from '../lib/validate';
import { requirePerm } from '../middleware/role';
import { acknowledge } from '../services/ack';
import { createManualBooking, getBookingDetail, listBookingRows, patchBooking } from '../services/booking';
import { getCalendar } from '../services/calendar';
import { sendToEazy } from '../services/eazy';
import { verifyEazyForBooking } from '../services/eazy-live';
import { checkAvailability } from '../services/stock-source';
import { getSummary } from '../services/summary';
import { svc } from './_ctx';

const listQuery = z.object({
  status: z.enum(['all', 'upcoming', 'in_house', 'done', 'cancelled']).default('all'),
  q: z.string().max(80).optional(),
  cursor: z.string().max(10).optional(),
});
const rangeQuery = z.object({ from: z.string().optional(), to: z.string().optional() });

export const bookingRoutes = new Hono<AppEnv>()
  .get('/summary', requirePerm('booking.view'), async (c) => c.json(await getSummary(svc(c))))
  .get('/calendar', requirePerm('booking.view'), validate('query', rangeQuery), async (c) => {
    const { from, to } = c.req.valid('query');
    return c.json(await getCalendar(svc(c), from, to));
  })
  .get('/availability', requirePerm('booking.view'), validate('query', availabilityQuery), async (c) => {
    const q = c.req.valid('query');
    return c.json(await checkAvailability(svc(c), q.roomTypeId, q.checkIn, q.checkOut));
  })
  .get('/bookings', requirePerm('booking.view'), validate('query', listQuery), async (c) => {
    const q = c.req.valid('query');
    return c.json(await listBookingRows(svc(c), { tab: q.status, q: q.q, cursor: q.cursor }));
  })
  .get('/bookings/:id', requirePerm('booking.view'), async (c) =>
    c.json(await getBookingDetail(svc(c), c.req.param('id'))),
  )
  .post('/bookings', requirePerm('booking.manage'), validate('json', manualBookingInput), async (c) =>
    c.json(await createManualBooking(svc(c), c.req.valid('json')), 201),
  )
  .patch('/bookings/:id', requirePerm('booking.manage'), validate('json', patchBookingInput), async (c) =>
    c.json(await patchBooking(svc(c), c.req.param('id'), c.req.valid('json'))),
  )
  .post('/bookings/:id/ack', requirePerm('booking.view'), async (c) => {
    const ctx = svc(c);
    await acknowledge(ctx, c.req.param('id'), 'dashboard');
    return c.json(await getBookingDetail(ctx, c.req.param('id')));
  })
  .post('/bookings/:id/eazy', requirePerm('eazy.order.send'), async (c) =>
    c.json(await sendToEazy(svc(c), c.req.param('id'))),
  )
  // Read-only Eazy check; never creates a booking on the portal
  .get('/bookings/:id/eazy/verify', requirePerm('eazy.order.send'), async (c) =>
    c.json(await verifyEazyForBooking(svc(c), c.env, c.req.param('id'))),
  );
