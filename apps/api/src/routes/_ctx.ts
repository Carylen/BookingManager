import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { can } from '../middleware/role';
import type { Ctx } from '../services/context';
import { eazyConfigured } from '../services/eazy-live';

/** Builds service deps from the request */
export const svc = (c: Context<AppEnv>): Ctx => ({
  db: c.get('db'),
  clock: c.get('clock'),
  propertyId: c.env.PROPERTY_ID,
  actor: c.get('user').email,
  eazyMode: c.env.EAZY_RPA_MODE === 'simulate' ? 'simulate' : 'off',
  canFinance: can(c, 'report.finance.view'),
  canSeePhone: can(c, 'role.manage'),
  eazyVerify: eazyConfigured(c.env),
});
