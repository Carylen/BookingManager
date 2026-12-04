import type { ErrorHandler } from 'hono';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';

/** Maps every error to `{ code, message }` with a proper status. Logging lives in requestLog. */
export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof AppError) {
    return c.json({ code: err.code, message: err.message, details: err.details }, err.status);
  }
  return c.json({ code: 'internal', message: 'Terjadi kesalahan di server' }, 500);
};
