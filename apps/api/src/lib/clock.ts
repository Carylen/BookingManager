// All WIB conversions go through here.
import { type IsoDate, diffDays, wibDate, wibTime } from '@bm/shared';

export interface Clock {
  now(): Date;
  nowIso(): string;
  /** Property-local (WIB) date */
  today(): IsoDate;
  wibTime(ts: string): string;
}

/** `demoToday` shifts the clock by whole days so demo data stays "current" */
export function createClock(demoToday?: string, base: () => number = Date.now): Clock {
  const offset = demoToday ? diffDays(wibDate(base()), demoToday) * 86_400_000 : 0;
  const now = () => new Date(base() + offset);
  return {
    now,
    nowIso: () => now().toISOString(),
    today: () => wibDate(now()),
    wibTime: (ts) => wibTime(ts),
  };
}

/** Fixed clock for tests (e.g. simulate 00:47 WIB) */
export const fixedClock = (iso: string): Clock => createClock(undefined, () => Date.parse(iso));
