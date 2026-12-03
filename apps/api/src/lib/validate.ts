import { zValidator as zv } from '@hono/zod-validator';
import type { ValidationTargets } from 'hono';
import type { ZodSchema } from 'zod';
import { AppError } from './errors';

/** zValidator that throws AppError (422) so the error middleware formats it */
export const validate = <T extends ZodSchema, Target extends keyof ValidationTargets>(
  target: Target,
  schema: T,
) =>
  zv(target, schema, (result) => {
    if (!result.success) {
      const first = result.error.issues[0];
      throw new AppError('invalid_input', 422, first?.message ?? 'Input tidak valid', result.error.flatten());
    }
  });
