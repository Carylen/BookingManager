import { type Db, properties } from '@bm/db';
import { eq } from 'drizzle-orm';

export const getProperty = (db: Db, id: string) =>
  db.select().from(properties).where(eq(properties.id, id)).get();

export const insertPropertyIfMissing = (db: Db, row: { id: string; name: string }) =>
  db.insert(properties).values(row).onConflictDoNothing();
