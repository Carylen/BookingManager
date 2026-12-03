import { Hono } from 'hono';
import type { AppEnv } from '../env';

/** Channel logos from R2, cached long (keys are content-hashed) */
export const mediaRoutes = new Hono<AppEnv>().get('/logos/:channel/:file', async (c) => {
  const key = `logos/${c.req.param('channel')}/${c.req.param('file')}`;
  const obj = await c.env.MEDIA.get(key);
  if (!obj) return c.notFound();
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('x-content-type-options', 'nosniff');
  return new Response(obj.body, { headers });
});
