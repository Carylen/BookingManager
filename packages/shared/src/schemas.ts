// Zod request schemas shared by API (validation) and web (forms).
import { z } from 'zod';
import { isIsoDate } from './dates';
import {
  CHANNEL_TYPES,
  COLLECTION_MODELS,
  COMMISSION_MODELS,
  EAZY_MODES,
  PAYMENT_STATUSES,
  PERMISSIONS,
  RECON_SYSTEMS,
} from './enums';

export const isoDate = z.string().refine(isIsoDate, 'Tanggal tidak valid');
const money = z.number().int().min(0);

export const manualBookingInput = z
  .object({
    channelId: z.string().min(1),
    guestName: z.string().trim().min(1, 'Nama tamu wajib diisi').max(120),
    phone: z.string().trim().max(32).optional(),
    roomTypeId: z.string().min(1),
    pax: z.number().int().min(1).max(10),
    checkIn: isoDate,
    checkOut: isoDate,
    total: money,
    paymentStatus: z.enum(PAYMENT_STATUSES),
    ycsClosed: z.literal(true, { errorMap: () => ({ message: 'Centang "Sudah ditutup di YCS"' }) }),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: 'Check-out harus setelah check-in', path: ['checkOut'] });
export type ManualBookingInput = z.infer<typeof manualBookingInput>;

export const patchBookingInput = z.object({
  version: z.number().int(),
  status: z.enum(['confirmed', 'in_house', 'checked_out', 'cancelled']).optional(),
  notes: z.string().max(2000).optional(),
});
export type PatchBookingInput = z.infer<typeof patchBookingInput>;

export const availabilityQuery = z.object({ roomTypeId: z.string(), checkIn: isoDate, checkOut: isoDate });

export const quotaInput = z
  .object({
    roomTypeId: z.string().min(1),
    n: z.number().int().min(0).max(500),
    validFrom: isoDate,
    validTo: isoDate,
    supersedesId: z.string().optional(),
  })
  .refine((v) => v.validTo >= v.validFrom, {
    message: 'Tanggal berakhir harus setelah tanggal mulai',
    path: ['validTo'],
  });
export type QuotaInput = z.infer<typeof quotaInput>;

export const roomTypeInput = z.object({
  name: z.string().trim().min(1).max(80),
  shortName: z.string().trim().min(1).max(20),
  agodaName: z.string().trim().min(1).max(120),
  eazyName: z.string().trim().max(120).default(''),
  capacity: z.number().int().min(1).max(20),
  sizeM2: z.number().int().min(0).max(1000),
  basePrice: money,
  eazyPrice: money,
});
export const roomTypePatch = roomTypeInput.partial();

export const reconEntriesInput = z
  .array(
    z.object({
      roomTypeId: z.string(),
      night: isoDate,
      system: z.enum(RECON_SYSTEMS),
      value: z.number().int().min(0),
    }),
  )
  .max(500);

export const channelInput = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(CHANNEL_TYPES),
  collectionModel: z.enum(COLLECTION_MODELS),
  eazyMode: z.enum(EAZY_MODES),
  senderDomain: z.string().trim().max(120).nullable().default(null),
  requireDkim: z.boolean().default(false),
});
export const channelPatch = channelInput.partial().extend({ active: z.boolean().optional() });

export const emailRuleField = z.object({
  field: z.string().min(1).max(60),
  method: z.enum(['template', 'pattern', 'llm']),
  // Bounded length so a pattern cannot hang the Worker
  rule: z.string().max(300),
});
export const emailRuleDraftInput = z.object({ fields: z.array(emailRuleField).min(1).max(30) });
export type EmailRuleField = z.infer<typeof emailRuleField>;

export const mappingsInput = z
  .array(z.object({ id: z.string(), roomTypeId: z.string().nullable() }))
  .max(200);

export const commissionRuleInput = z.object({
  roomTypeId: z.string().nullable(),
  model: z.enum(COMMISSION_MODELS),
  value: z.number().int().min(0),
  base: z.enum(['room', 'room_tax']),
  stack: z.boolean(),
  label: z.string().trim().max(80),
  validFrom: isoDate,
  validTo: isoDate.nullable(),
});
export const commissionSimInput = z.object({
  roomTypeId: z.string(),
  checkIn: isoDate,
  total: money,
  nights: z.number().int().min(1).default(1),
});

export const settingsInput = z.object({
  reminder: z.object({
    repeatIfCheckInWithinHours: z.number().int().min(1).max(168),
    escalateAfterMinutes: z.number().int().min(1).max(240),
    quietStart: z.string().regex(/^\d{2}:\d{2}$/),
    quietEnd: z.string().regex(/^\d{2}:\d{2}$/),
  }),
  notify: z.object({
    telegram: z.boolean(),
    repeat: z.boolean(),
    push: z.boolean(),
    escalation: z.boolean(),
    digest: z.boolean(),
  }),
});
export type SettingsInput = z.infer<typeof settingsInput>;

export const rolePermissionInput = z.object({ permission: z.enum(PERMISSIONS), enabled: z.boolean() });
export const guestPatch = z.object({ notes: z.string().max(4000) });
export const payoutReceiveInput = z.object({ amount: money });
export const manualDoneInput = z.object({ orderNo: z.string().trim().max(40).optional() });

export const REPORT_PRESETS = ['this_month', 'last_month', 'last_30d', 'last_3m', 'this_year'] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number];
export const reportQuery = z.object({
  preset: z.enum(REPORT_PRESETS).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  compare: z.enum(['prev', 'yoy']).default('prev'),
});
export const MAX_CUSTOM_REPORT_DAYS = 31;

export const LOGO_MAX_BYTES = 512 * 1024;
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
