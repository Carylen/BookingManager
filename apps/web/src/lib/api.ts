// Thin typed fetch client. Contracts live in @bm/shared (types.ts / schemas.ts).
import type { ApiError } from '@bm/shared';

export class HttpError extends Error {
  constructor(
    public status: number,
    public body: ApiError,
    /** Correlates with the backend's request-log line (x-request-id header) */
    public requestId: string | null = null,
  ) {
    super(body.message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const start = performance.now();
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body && !isForm ? { 'content-type': 'application/json' } : undefined,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const requestId = res.headers.get('x-request-id');
  // Dev-only request trace; requestId lets you find the matching line in `wrangler dev`'s output
  if (import.meta.env.DEV) {
    const entry = { method, path, status: res.status, ms: Math.round(performance.now() - start), requestId };
    if (res.status >= 500) console.error('[api]', entry);
    else if (!res.ok) console.warn('[api]', entry);
    else console.log('[api]', entry);
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({ code: 'http', message: `HTTP ${res.status}` }))) as ApiError;
    throw new HttpError(res.status, err, requestId);
  }
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

/** Query string from defined values */
export const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Prefer the server message; it is already localized enough for toasts. */
export const errMsg = (e: unknown) => {
  if (e instanceof HttpError) return e.body.message;
  return e instanceof Error ? e.message : '';
};
