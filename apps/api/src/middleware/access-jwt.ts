import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { AppEnv } from '../env';
import { AppError, forbidden } from '../lib/errors';
import { findUserWithPermissions } from '../repositories/users';

/** Cloudflare Access in front of UI + API; roles are resolved from our own users table */
export const accessAuth = createMiddleware<AppEnv>(async (c, next) => {
  const { ACCESS_TEAM_DOMAIN: domain, ACCESS_AUD: aud, DEV_USER_EMAIL } = c.env;
  let email: string | undefined;

  if (domain && aud) {
    const token = c.req.header('Cf-Access-Jwt-Assertion');
    if (!token) throw new AppError('unauthorized', 401, 'Login diperlukan');
    const jwks = createRemoteJWKSet(new URL(`https://${domain}/cdn-cgi/access/certs`));
    try {
      const { payload } = await jwtVerify(token, jwks, { issuer: `https://${domain}`, audience: aud });
      email = typeof payload.email === 'string' ? payload.email : undefined;
    } catch {
      throw new AppError('unauthorized', 401, 'Sesi login tidak valid');
    }
  } else {
    email = DEV_USER_EMAIL;
  }
  if (!email) throw new AppError('unauthorized', 401, 'Login diperlukan');

  const user = await findUserWithPermissions(c.get('db'), email.toLowerCase());
  if (!user) throw forbidden('Email ini belum terdaftar sebagai pengguna');
  c.set('user', user);
  await next();
});
