import { type Db, inboundEmails } from '@bm/db';
import { and, desc, eq, isNotNull, lt } from 'drizzle-orm';

export const insertInboundEmail = (db: Db, row: typeof inboundEmails.$inferInsert) =>
  db.insert(inboundEmails).values(row).onConflictDoNothing({ target: inboundEmails.messageId });

export const lastInboundAt = async (db: Db) =>
  (
    await db
      .select({ at: inboundEmails.receivedAt })
      .from(inboundEmails)
      .orderBy(desc(inboundEmails.receivedAt))
      .get()
  )?.at ?? null;

export const listInboundByStatus = (db: Db, status: 'pending' | 'parsed' | 'failed' | 'ignored') =>
  db
    .select({
      id: inboundEmails.id,
      from: inboundEmails.from,
      subject: inboundEmails.subject,
      receivedAt: inboundEmails.receivedAt,
      error: inboundEmails.error,
    })
    .from(inboundEmails)
    .where(eq(inboundEmails.parseStatus, status))
    .orderBy(desc(inboundEmails.receivedAt))
    .all();

/** Raw bodies are kept 30 days */
export const purgeOldBodies = (db: Db, before: string) =>
  db
    .update(inboundEmails)
    .set({ body: null })
    .where(and(lt(inboundEmails.receivedAt, before), isNotNull(inboundEmails.body)));
