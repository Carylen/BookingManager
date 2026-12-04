import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';

/** One JSON log line per request (level by status) plus an x-response-time header. */
export const requestLog = createMiddleware<AppEnv>(async (c, next) => {
  const start = Date.now();
  try {
    await next();
    const ms = Date.now() - start;
    c.header('x-response-time', `${ms}ms`);
    const status = c.res.status;
    // Covers responses built without throwing too, e.g. .notFound()
    const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
    const entry = JSON.stringify({
      level,
      requestId: c.get('requestId'),
      method: c.req.method,
      path: c.req.path,
      status,
      ms,
      user: c.get('user')?.email ?? null,
    });
    (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(entry);
  } catch (err) {
    const ms = Date.now() - start;
    const status = err instanceof AppError ? err.status : 500;
    const entry = {
      level: status >= 500 ? 'error' : 'warn',
      requestId: c.get('requestId'),
      method: c.req.method,
      path: c.req.path,
      status,
      ms,
      user: c.get('user')?.email ?? null,
      error: err instanceof Error ? err.message : String(err),
      ...(status >= 500 && err instanceof Error ? { stack: err.stack } : {}),
    };
    (status >= 500 ? console.error : console.warn)(JSON.stringify(entry));
    throw err; // onError still builds the response; this middleware only logs
  }
});
