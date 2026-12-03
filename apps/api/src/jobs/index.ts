import { createDb } from '@bm/db';
import { addDays } from '@bm/shared';
import type { Env } from '../env';
import { createClock } from '../lib/clock';
import { purgeOldBodies } from '../repositories/inbound-emails';
import type { Ctx } from '../services/context';
import { advanceSimulatedJobs } from '../services/eazy';

/** Cron entry (every minute). Reminder/escalation/digest jobs land here in Fase 1. */
export async function runScheduled(env: Env) {
  const clock = createClock(env.DEMO_TODAY);
  const ctx: Ctx = {
    db: createDb(env.DB),
    clock,
    propertyId: env.PROPERTY_ID,
    actor: 'system',
    eazyMode: env.EAZY_RPA_MODE === 'simulate' ? 'simulate' : 'off',
    canFinance: true,
    canSeePhone: false,
    eazyVerify: false,
  };
  await advanceSimulatedJobs(ctx);
  // Raw email bodies are kept 30 days
  await purgeOldBodies(ctx.db, `${addDays(clock.today(), -30)}T00:00:00Z`);
}
