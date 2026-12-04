import { Hono } from 'hono';
import type { AppEnv } from './env';
import { accessAuth } from './middleware/access-jwt';
import { onError } from './middleware/error';
import { requestContext } from './middleware/request-id';
import { requestLog } from './middleware/request-log';
import { adminRoutes } from './routes/admin';
import { bookingRoutes } from './routes/bookings';
import { financeRoutes } from './routes/finance';
import { mediaRoutes } from './routes/media';
import { metaRoutes } from './routes/meta';
import { operationRoutes } from './routes/operations';

export const app = new Hono<AppEnv>()
  .use('*', requestContext)
  .use('*', requestLog)
  // Excluded from Cloudflare Access
  .get('/api/health', (c) => c.json({ ok: true, now: c.get('clock').nowIso() }))
  .use('/api/*', accessAuth)
  .use('/media/*', accessAuth)
  .route('/api', metaRoutes)
  .route('/api', bookingRoutes)
  .route('/api', operationRoutes)
  .route('/api', financeRoutes)
  .route('/api', adminRoutes)
  .route('/media', mediaRoutes)
  .notFound((c) =>
    c.req.path.startsWith('/api/')
      ? c.json({ code: 'not_found', message: 'Endpoint tidak ditemukan' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
  )
  .onError(onError);

export type AppType = typeof app;
