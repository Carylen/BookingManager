import { type IsoDate, diffDays } from './dates';

export const BOOKING_STATUSES = ['new', 'confirmed', 'in_house', 'checked_out', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const STOCK_SOURCES = ['own_quota', 'eazy_stock'] as const;
export type StockSource = (typeof STOCK_SOURCES)[number];

export const EAZY_JOB_STATUSES = [
  'draft',
  'queued',
  'running',
  'done',
  'failed',
  'needs_manual',
  'skipped',
] as const;
export type EazyJobStatus = (typeof EAZY_JOB_STATUSES)[number];

export const EAZY_JOB_KINDS = ['create', 'cancel', 'modify'] as const;
export type EazyJobKind = (typeof EAZY_JOB_KINDS)[number];

export const CHANNEL_TYPES = ['ota', 'travel_agent', 'direct'] as const;
export type ChannelType = (typeof CHANNEL_TYPES)[number];

export const COLLECTION_MODELS = ['agent_collect', 'property_collect'] as const;
export type CollectionModel = (typeof COLLECTION_MODELS)[number];

export const EAZY_MODES = ['auto', 'confirm', 'off'] as const;
export type EazyMode = (typeof EAZY_MODES)[number];

export const PAYMENT_STATUSES = ['unpaid', 'dp', 'paid'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const COMMISSION_MODELS = ['percent', 'net_rate', 'fixed_per_booking', 'fixed_per_night'] as const;
export type CommissionModel = (typeof COMMISSION_MODELS)[number];

export const RECON_SYSTEMS = ['ycs', 'eazy'] as const;
export type ReconSystem = (typeof RECON_SYSTEMS)[number];

export const PERMISSIONS = [
  'booking.view',
  'booking.manage',
  'eazy.order.send',
  'channel.manage',
  'commission.manage',
  'quota.manage',
  'report.finance.view',
  'role.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** UI status derived from stored status + dates */
export const DISPLAY_STATUSES = ['new', 'upcoming', 'in_house', 'done', 'cancelled'] as const;
export type DisplayStatus = (typeof DISPLAY_STATUSES)[number];

export const DISPLAY_STATUS_LABEL: Record<DisplayStatus, string> = {
  new: 'Baru',
  upcoming: 'Akan datang',
  in_house: 'Menginap',
  done: 'Selesai',
  cancelled: 'Batal',
};

export const EAZY_STATUS_LABEL: Record<EazyJobStatus, string> = {
  draft: 'Perlu konfirmasi',
  queued: 'Antre',
  running: 'Berjalan',
  done: 'Selesai',
  failed: 'Gagal',
  needs_manual: 'Perlu manual',
  skipped: 'Tidak dikirim',
};

export const EAZY_MODE_LABEL: Record<EazyMode, string> = {
  auto: 'Otomatis',
  confirm: 'Perlu konfirmasi',
  off: 'Mati',
};

export const CHANNEL_TYPE_LABEL: Record<ChannelType, string> = {
  ota: 'OTA',
  travel_agent: 'Travel agent',
  direct: 'Langsung',
};

export const STOCK_SOURCE_LABEL: Record<StockSource, string> = {
  own_quota: 'Kuota sendiri',
  eazy_stock: 'Stok Eazy',
};

/**
 * Check-in day stays "upcoming" until staff marks in_house (Alur 4).
 * `new` stays separate from dates until acknowledged.
 */
export function displayStatus(
  b: { status: BookingStatus; checkIn: IsoDate; checkOut: IsoDate; acknowledgedAt: string | null },
  today: IsoDate,
): DisplayStatus {
  if (b.status === 'cancelled') return 'cancelled';
  if (b.status === 'checked_out') return 'done';
  if (b.status === 'in_house') return 'in_house';
  if (b.status === 'new' && !b.acknowledgedAt) return 'new';
  if (diffDays(b.checkOut, today) >= 0) return 'done';
  if (diffDays(b.checkIn, today) > 0) return 'in_house';
  return 'upcoming';
}
