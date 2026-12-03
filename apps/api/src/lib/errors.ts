import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class AppError extends Error {
  constructor(
    public code: string,
    public status: ContentfulStatusCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError('not_found', 404, `${what} tidak ditemukan`);
export const conflict = (message: string, details?: unknown) =>
  new AppError('conflict', 409, message, details);
export const forbidden = (message = 'Tidak punya izin') => new AppError('forbidden', 403, message);
export const unprocessable = (message: string, details?: unknown) =>
  new AppError('unprocessable', 422, message, details);
