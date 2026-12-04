import type { Db } from '@bm/db';
import type { Env } from '../env';
import { newId } from '../lib/ids';
import { insertPropertyIfMissing } from '../repositories/properties';
import { insertUserIfMissing } from '../repositories/users';
import { runBatch } from './context';

const OWNER_ROLE_ID = 'ro_owner';
const DEFAULT_PROPERTY_NAME = 'Properti saya';

/** In local dev (no Cloudflare Access) the dev user doubles as owner. */
export function ownerEmail(env: Env): string | null {
  const email = env.OWNER_EMAIL ?? (env.ACCESS_TEAM_DOMAIN ? undefined : env.DEV_USER_EMAIL);
  return email ? email.trim().toLowerCase() : null;
}

/** Creates the property and the owner account on the owner's first login. Idempotent. */
export async function bootstrapOwner(db: Db, env: Env, email: string) {
  await runBatch(db, [
    insertPropertyIfMissing(db, { id: env.PROPERTY_ID, name: env.PROPERTY_NAME ?? DEFAULT_PROPERTY_NAME }),
    insertUserIfMissing(db, { id: newId('us'), email, name: email.split('@')[0]!, roleId: OWNER_ROLE_ID }),
  ]);
}
