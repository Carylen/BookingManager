import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { AppEnv, Env } from '../env';
import { AppError, forbidden } from '../lib/errors';
import { findUserWithPermissions } from '../repositories/users';
import { bootstrapOwner, ownerEmail } from '../services/bootstrap';

// One key set per isolate so jose can cache the fetched keys
const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
const keySetFor = (domain: string) => {
  let set = keySets.get(domain);
  if (!set) {
    set = createRemoteJWKSet(new URL(`https://${domain}/cdn-cgi/access/certs`));
    keySets.set(domain, set);
  }
  return set;
};

async function resolveEmail(env: Env, token: string | undefined): Promise<string> {
  const { ACCESS_TEAM_DOMAIN: domain, ACCESS_AUD: aud } = env;
  if (!domain || !aud) {
    if (!env.DEV_USER_EMAIL) throw new AppError('unauthorized', 401, 'Login diperlukan');
    return env.DEV_USER_EMAIL;
  }
  if (!token) throw new AppError('unauthorized', 401, 'Login diperlukan');
  try {
    const { payload } = await jwtVerify(token, keySetFor(domain), {
      issuer: `https://${domain}`,
      audience: aud,
    });
    if (typeof payload.email !== 'string') throw new Error('missing email claim');
    return payload.email;
  } catch {
    throw new AppError('unauthorized', 401, 'Sesi login tidak valid');
  }
}

/** Cloudflare Access in front of UI + API; roles come from our own users table. */
export const accessAuth = createMiddleware<AppEnv>(async (c, next) => {
  const email = (await resolveEmail(c.env, c.req.header('Cf-Access-Jwt-Assertion'))).trim().toLowerCase();
  const db = c.get('db');

  let user = await findUserWithPermissions(db, email);
  if (!user && email === ownerEmail(c.env)) {
    await bootstrapOwner(db, c.env, email);
    user = await findUserWithPermissions(db, email);
  }
  if (!user) throw forbidden('Email ini belum terdaftar sebagai pengguna');

  c.set('user', user);
  await next();
});
