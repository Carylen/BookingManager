// D1 (SQLite) schema. Stay dates: TEXT 'YYYY-MM-DD' (property-local). Timestamps: TEXT ISO UTC. Money: INTEGER rupiah.
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const now = () => text().notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);
const bool = () => integer({ mode: 'boolean' }).notNull();

export const properties = sqliteTable('properties', {
  id: text().primaryKey(),
  name: text().notNull(),
  timezone: text().notNull().default('Asia/Jakarta'),
  // Fallback commission in basis points when a channel has no rule
  commissionPctBp: integer().notNull().default(1500),
  createdAt: now(),
});

export const roomTypes = sqliteTable(
  'room_types',
  {
    id: text().primaryKey(),
    propertyId: text()
      .notNull()
      .references(() => properties.id),
    name: text().notNull(),
    shortName: text().notNull(),
    agodaName: text().notNull(),
    eazyName: text().notNull().default(''),
    capacity: integer().notNull(),
    sizeM2: integer().notNull().default(0),
    basePrice: integer().notNull(),
    // Eazy "harga normal" per night, charged when booking uses Eazy stock
    eazyPrice: integer().notNull(),
    sort: integer().notNull().default(0),
    active: bool().default(true),
  },
  (t) => [uniqueIndex('room_types_agoda_name').on(t.propertyId, t.agodaName)],
);

export const quotaAllocations = sqliteTable(
  'quota_allocations',
  {
    id: text().primaryKey(),
    roomTypeId: text()
      .notNull()
      .references(() => roomTypes.id),
    n: integer().notNull(),
    validFrom: text().notNull(),
    validTo: text().notNull(),
    createdBy: text().notNull(),
    createdAt: now(),
    // Superseded rows are kept for history; overlap checks ignore them
    supersededAt: text(),
  },
  (t) => [index('quota_type_period').on(t.roomTypeId, t.validFrom)],
);

export const guests = sqliteTable(
  'guests',
  {
    id: text().primaryKey(),
    propertyId: text()
      .notNull()
      .references(() => properties.id),
    name: text().notNull(),
    // Normalized name + phone for dedupe
    dedupeKey: text().notNull(),
    phone: text(),
    emailMasked: text(),
    tag: text(),
    notes: text().notNull().default(''),
    firstSeenAt: now(),
  },
  (t) => [index('guests_dedupe').on(t.propertyId, t.dedupeKey)],
);

export const channels = sqliteTable(
  'channels',
  {
    id: text().primaryKey(),
    propertyId: text()
      .notNull()
      .references(() => properties.id),
    code: text().notNull(),
    name: text().notNull(),
    type: text({ enum: ['ota', 'travel_agent', 'direct'] }).notNull(),
    active: bool().default(true),
    collectionModel: text({ enum: ['agent_collect', 'property_collect'] }).notNull(),
    eazyMode: text({ enum: ['auto', 'confirm', 'off'] }).notNull(),
    color: text().notNull(),
    initials: text().notNull(),
    logoKey: text(),
    senderDomain: text(),
    requireDkim: bool().default(false),
    hasEmail: bool().default(false),
    sort: integer().notNull().default(0),
    createdAt: now(),
  },
  (t) => [uniqueIndex('channels_code').on(t.propertyId, t.code)],
);

export const channelEmailRules = sqliteTable(
  'channel_email_rules',
  {
    id: text().primaryKey(),
    channelId: text()
      .notNull()
      .references(() => channels.id),
    version: integer().notNull(),
    status: text({ enum: ['draft', 'published', 'archived'] }).notNull(),
    rulesJson: text().notNull(),
    testStatus: text({ enum: ['untested', 'passed', 'failed'] })
      .notNull()
      .default('untested'),
    testedAt: text(),
    createdAt: now(),
    publishedAt: text(),
  },
  (t) => [uniqueIndex('email_rules_version').on(t.channelId, t.version)],
);

export const channelSampleEmails = sqliteTable('channel_sample_emails', {
  id: text().primaryKey(),
  channelId: text()
    .notNull()
    .references(() => channels.id),
  subject: text().notNull(),
  body: text().notNull(),
  // Expected extraction result, used by rule tests
  expectedJson: text().notNull().default('{}'),
  createdAt: now(),
});

export const channelRoomMappings = sqliteTable(
  'channel_room_mappings',
  {
    id: text().primaryKey(),
    channelId: text()
      .notNull()
      .references(() => channels.id),
    externalName: text().notNull(),
    roomTypeId: text().references(() => roomTypes.id),
  },
  (t) => [uniqueIndex('room_mappings_ext').on(t.channelId, t.externalName)],
);

export const commissionRules = sqliteTable('commission_rules', {
  id: text().primaryKey(),
  channelId: text()
    .notNull()
    .references(() => channels.id),
  roomTypeId: text().references(() => roomTypes.id),
  model: text({ enum: ['percent', 'net_rate', 'fixed_per_booking', 'fixed_per_night'] }).notNull(),
  // percent: basis points; others: rupiah
  value: integer().notNull(),
  base: text({ enum: ['room', 'room_tax'] }).notNull(),
  stack: bool().default(false),
  label: text().notNull().default(''),
  validFrom: text().notNull(),
  validTo: text(),
  createdAt: now(),
});

export const bookings = sqliteTable(
  'bookings',
  {
    id: text().primaryKey(),
    propertyId: text()
      .notNull()
      .references(() => properties.id),
    roomTypeId: text()
      .notNull()
      .references(() => roomTypes.id),
    channelId: text()
      .notNull()
      .references(() => channels.id),
    // Channel code for email bookings, 'manual' for form bookings
    source: text().notNull(),
    externalId: text().notNull(),
    status: text({ enum: ['new', 'confirmed', 'in_house', 'checked_out', 'cancelled'] }).notNull(),
    guestId: text()
      .notNull()
      .references(() => guests.id),
    checkIn: text().notNull(),
    checkOut: text().notNull(),
    pax: integer().notNull(),
    totalAmount: integer().notNull(),
    commissionAmount: integer().notNull().default(0),
    commissionPctBp: integer(),
    commissionRuleIds: text().notNull().default('[]'),
    stockSource: text({ enum: ['own_quota', 'eazy_stock'] }).notNull(),
    eazyCost: integer().notNull().default(0),
    eazyOrderNo: text(),
    eazyRoomNo: text(),
    collectionModel: text({ enum: ['agent_collect', 'property_collect'] }).notNull(),
    specialRequest: text().notNull().default(''),
    paymentStatus: text({ enum: ['unpaid', 'dp', 'paid'] })
      .notNull()
      .default('unpaid'),
    notes: text().notNull().default(''),
    receivedAt: text().notNull(),
    acknowledgedAt: text(),
    acknowledgedBy: text(),
    version: integer().notNull().default(1),
    createdAt: now(),
    updatedAt: now(),
  },
  (t) => [
    uniqueIndex('bookings_source_ext').on(t.source, t.externalId),
    index('bookings_type_dates').on(t.roomTypeId, t.checkIn, t.checkOut),
    index('bookings_guest').on(t.guestId),
  ],
);

export const bookingEvents = sqliteTable(
  'booking_events',
  {
    id: text().primaryKey(),
    bookingId: text()
      .notNull()
      .references(() => bookings.id),
    type: text().notNull(),
    payloadJson: text().notNull().default('{}'),
    inboundEmailId: text(),
    actor: text().notNull(),
    at: text().notNull(),
  },
  (t) => [index('events_booking').on(t.bookingId, t.at), index('events_at').on(t.at)],
);

export const inboundEmails = sqliteTable('inbound_emails', {
  id: text().primaryKey(),
  messageId: text().notNull().unique(),
  from: text().notNull(),
  subject: text().notNull(),
  receivedAt: text().notNull(),
  // Purged after 30 days
  body: text(),
  parseStatus: text({ enum: ['pending', 'parsed', 'failed', 'ignored'] })
    .notNull()
    .default('pending'),
  parserVersion: text(),
  error: text(),
  bookingId: text(),
});

export const notifications = sqliteTable(
  'notifications',
  {
    id: text().primaryKey(),
    bookingId: text(),
    eventId: text(),
    channel: text().notNull(),
    recipient: text().notNull(),
    kind: text().notNull(),
    title: text().notNull(),
    body: text().notNull().default(''),
    status: text({ enum: ['queued', 'sent', 'failed', 'acked'] }).notNull(),
    attempts: integer().notNull().default(0),
    dedupeKey: text().notNull().unique(),
    createdAt: now(),
    sentAt: text(),
    ackedAt: text(),
  },
  (t) => [index('notifications_created').on(t.createdAt)],
);

export const eazyJobs = sqliteTable(
  'eazy_jobs',
  {
    id: text().primaryKey(),
    bookingId: text()
      .notNull()
      .references(() => bookings.id),
    kind: text({ enum: ['create', 'cancel', 'modify'] }).notNull(),
    status: text({
      enum: ['draft', 'queued', 'running', 'done', 'failed', 'needs_manual', 'skipped'],
    }).notNull(),
    attempts: integer().notNull().default(0),
    error: text(),
    orderNo: text(),
    roomNo: text(),
    nextRunAt: text(),
    startedAt: text(),
    finishedAt: text(),
    createdAt: now(),
    updatedAt: now(),
  },
  (t) => [index('eazy_jobs_booking').on(t.bookingId), index('eazy_jobs_status').on(t.status)],
);

export const payouts = sqliteTable('payouts', {
  id: text().primaryKey(),
  channelId: text()
    .notNull()
    .references(() => channels.id),
  periodFrom: text().notNull(),
  periodTo: text().notNull(),
  dueDate: text().notNull(),
  // Snapshot for closed periods; open periods are computed live
  bookingCount: integer().notNull().default(0),
  expectedAmount: integer().notNull().default(0),
  receivedAmount: integer(),
  receivedAt: text(),
});

export const payables = sqliteTable('payables', {
  id: text().primaryKey(),
  kind: text({ enum: ['eazy_stock', 'commission'] }).notNull(),
  bookingId: text().unique(),
  title: text().notNull(),
  note: text(),
  amount: integer().notNull(),
  paidAt: text(),
  createdAt: now(),
});

export const reconciliationEntries = sqliteTable(
  'reconciliation_entries',
  {
    id: text().primaryKey(),
    roomTypeId: text()
      .notNull()
      .references(() => roomTypes.id),
    night: text().notNull(),
    system: text({ enum: ['ycs', 'eazy'] }).notNull(),
    value: integer().notNull(),
    enteredBy: text().notNull(),
    enteredAt: text().notNull(),
  },
  (t) => [uniqueIndex('recon_unique').on(t.roomTypeId, t.night, t.system)],
);

export const roles = sqliteTable('roles', {
  id: text().primaryKey(),
  name: text().notNull(),
  locked: bool().default(false),
  sort: integer().notNull().default(0),
});

export const rolePermissions = sqliteTable(
  'role_permissions',
  {
    roleId: text()
      .notNull()
      .references(() => roles.id),
    permission: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permission] })],
);

export const users = sqliteTable('users', {
  id: text().primaryKey(),
  email: text().notNull().unique(),
  name: text().notNull(),
  roleId: text()
    .notNull()
    .references(() => roles.id),
  // Telegram chat for notifications
  telegramChatId: text(),
});

export const settings = sqliteTable('settings', {
  key: text().primaryKey(),
  valueJson: text().notNull(),
});

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text().primaryKey(),
    entity: text().notNull(),
    entityId: text().notNull(),
    action: text().notNull(),
    beforeJson: text(),
    afterJson: text(),
    actor: text().notNull(),
    at: text().notNull(),
  },
  (t) => [index('audit_entity').on(t.entity, t.entityId)],
);
