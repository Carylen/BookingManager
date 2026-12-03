import { createDb } from '@bm/db';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { createClock } from '../lib/clock';
import { ulid } from '../lib/ids';

/** Sets request id, db and clock for every request */
export const requestContext = createMiddleware<AppEnv>(async (c, next) => {
  const id = c.req.header('cf-ray') ?? ulid();
  c.set('requestId', id);
  c.set('db', createDb(c.env.DB));
  c.set('clock', createClock(c.env.DEMO_TODAY));
  await next();
  c.header('x-request-id', id);
});
