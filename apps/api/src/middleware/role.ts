import type { Permission } from '@bm/shared';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { forbidden } from '../lib/errors';

export const can = (c: Context<AppEnv>, p: Permission) => c.get('user').permissions.includes(p);

export const requirePerm = (p: Permission) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!can(c, p)) throw forbidden(`Butuh izin ${p}`);
    await next();
  });
