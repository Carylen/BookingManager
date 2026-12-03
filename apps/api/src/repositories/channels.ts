import {
  type Db,
  channelEmailRules,
  channelRoomMappings,
  channelSampleEmails,
  channels,
  commissionRules,
} from '@bm/db';
import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';

export type ChannelRow = typeof channels.$inferSelect;
export type EmailRuleRow = typeof channelEmailRules.$inferSelect;
export type CommissionRuleRow = typeof commissionRules.$inferSelect;

export const listChannels = (db: Db, propertyId: string) =>
  db.select().from(channels).where(eq(channels.propertyId, propertyId)).orderBy(asc(channels.sort)).all();

export const getChannel = (db: Db, id: string) => db.select().from(channels).where(eq(channels.id, id)).get();

export const insertChannel = (db: Db, row: typeof channels.$inferInsert) => db.insert(channels).values(row);

export const updateChannel = (db: Db, id: string, patch: Partial<typeof channels.$inferInsert>) =>
  db.update(channels).set(patch).where(eq(channels.id, id));

// ---- email rules ----
export const listEmailRules = (db: Db, channelIds: string[]) =>
  channelIds.length
    ? db
        .select()
        .from(channelEmailRules)
        .where(inArray(channelEmailRules.channelId, channelIds))
        .orderBy(desc(channelEmailRules.version))
        .all()
    : Promise.resolve([] as EmailRuleRow[]);

export const insertEmailRule = (db: Db, row: typeof channelEmailRules.$inferInsert) =>
  db.insert(channelEmailRules).values(row);

export const updateEmailRule = (db: Db, id: string, patch: Partial<typeof channelEmailRules.$inferInsert>) =>
  db.update(channelEmailRules).set(patch).where(eq(channelEmailRules.id, id));

export const archivePublishedRules = (db: Db, channelId: string) =>
  db
    .update(channelEmailRules)
    .set({ status: 'archived' })
    .where(and(eq(channelEmailRules.channelId, channelId), eq(channelEmailRules.status, 'published')));

// ---- samples ----
export const countSamples = async (db: Db, channelId: string) =>
  (
    await db
      .select({ n: count() })
      .from(channelSampleEmails)
      .where(eq(channelSampleEmails.channelId, channelId))
      .get()
  )?.n ?? 0;

// ---- room mappings ----
export const listMappings = (db: Db, channelIds?: string[]) =>
  channelIds
    ? db.select().from(channelRoomMappings).where(inArray(channelRoomMappings.channelId, channelIds)).all()
    : db.select().from(channelRoomMappings).all();

export const updateMapping = (db: Db, channelId: string, id: string, roomTypeId: string | null) =>
  db
    .update(channelRoomMappings)
    .set({ roomTypeId })
    .where(and(eq(channelRoomMappings.id, id), eq(channelRoomMappings.channelId, channelId)));

// ---- commission rules ----
export const listCommissionRules = (db: Db, channelIds: string[]) =>
  channelIds.length
    ? db
        .select()
        .from(commissionRules)
        .where(inArray(commissionRules.channelId, channelIds))
        .orderBy(asc(commissionRules.validFrom))
        .all()
    : Promise.resolve([] as CommissionRuleRow[]);

export const insertCommissionRule = (db: Db, row: typeof commissionRules.$inferInsert) =>
  db.insert(commissionRules).values(row);
