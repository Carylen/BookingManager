import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { getMeta } from '../services/settings';
import { svc } from './_ctx';

export const metaRoutes = new Hono<AppEnv>()
  .get('/me', (c) => c.json(c.get('user')))
  .get('/meta', async (c) => c.json(await getMeta(svc(c), c.get('user'))));
