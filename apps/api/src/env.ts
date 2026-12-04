import type { Db } from '@bm/db';
import type { MeDto } from '@bm/shared';
import type { Clock } from './lib/clock';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  MEDIA: R2Bucket;
  PROPERTY_ID: string;
  PROPERTY_NAME?: string;
  /** Becomes the owner on first login. Falls back to DEV_USER_EMAIL in local dev. */
  OWNER_EMAIL?: string;
  /** 'simulate' advances Eazy jobs without a real RPA; 'off' leaves them queued */
  EAZY_RPA_MODE: 'simulate' | 'off';
  /** Eazy member portal (read-only verify; booking is never submitted). Secrets. */
  EAZY_BASE_URL?: string;
  EAZY_EMAIL?: string;
  EAZY_PASSWORD?: string;
  EAZY_PROPERTY_ID?: string;
  /** Cloudflare Access; when unset, DEV_USER_EMAIL is used (local dev only) */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  DEV_USER_EMAIL?: string;
  /** Optional demo date (YYYY-MM-DD) to shift the clock */
  DEMO_TODAY?: string;
}

export interface Vars {
  db: Db;
  clock: Clock;
  user: MeDto;
  requestId: string;
}

export type AppEnv = { Bindings: Env; Variables: Vars };
