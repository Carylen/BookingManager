import { type Db, settings } from '@bm/db';
import { eq, inArray } from 'drizzle-orm';

export async function getSetting<T>(db: Db, key: string, fallback: T): Promise<T> {
  const row = await db.select().from(settings).where(eq(settings.key, key)).get();
  return row ? (JSON.parse(row.valueJson) as T) : fallback;
}

export async function getSettings(db: Db, keys: string[]) {
  const rows = await db.select().from(settings).where(inArray(settings.key, keys)).all();
  return new Map(rows.map((r) => [r.key, JSON.parse(r.valueJson) as unknown]));
}

export const putSetting = (db: Db, key: string, value: unknown) =>
  db
    .insert(settings)
    .values({ key, valueJson: JSON.stringify(value) })
    .onConflictDoUpdate({ target: settings.key, set: { valueJson: JSON.stringify(value) } });
