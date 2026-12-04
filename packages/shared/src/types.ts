// API response contracts (camelCase). Money fields are null when the user lacks `report.finance.view`.
import type { IsoDate } from './dates';
import type { ReconCell, ReconIssue } from './domain/reconciliation';
import type {
  BookingStatus,
  ChannelType,
  CollectionModel,
  CommissionModel,
  DisplayStatus,
  EazyJobKind,
  EazyJobStatus,
  EazyMode,
  PaymentStatus,
  Permission,
  StockSource,
} from './enums';
import type { EmailRuleField, ReportPreset } from './schemas';

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface MeDto {
  id: string;
  email: string;
  name: string;
  roleId: string;
  roleName: string;
  permissions: Permission[];
}

export interface QuotaDto {
  id: string;
  roomTypeId: string;
  n: number;
  validFrom: IsoDate;
  validTo: IsoDate;
  createdAt: string;
  createdBy: string;
}

export interface RoomTypeDto {
  id: string;
  name: string;
  shortName: string;
  agodaName: string;
  eazyName: string;
  capacity: number;
  sizeM2: number;
  basePrice: number;
  eazyPrice: number;
  sort: number;
  /** Allocation active today (or next upcoming) */
  quota: QuotaDto | null;
  /** External names mapped to this type, e.g. "Agoda: Premium Room" */
  mappedFrom: { channelName: string; externalName: string }[];
}

export interface ChannelSummaryDto {
  id: string;
  code: string;
  name: string;
  type: ChannelType;
  active: boolean;
  collectionModel: CollectionModel;
  eazyMode: EazyMode;
  color: string;
  initials: string;
  logoUrl: string | null;
}

export interface MetaDto {
  property: { id: string; name: string; timezone: string };
  today: IsoDate;
  now: string;
  quotaTotal: number;
  roomTypes: RoomTypeDto[];
  channels: ChannelSummaryDto[];
  me: MeDto;
  health: { lastEmailAt: string | null; lastEazyReadAt: string | null };
  badges: { pendingEazy: number; unackedNew: number };
  /** Read-only Eazy verify is available (credentials configured) */
  eazyVerify: boolean;
}

export interface ActivityDto {
  id: string;
  type: string;
  at: string;
  bookingId: string;
  guest: string;
  channelName: string;
  roomTypeName: string;
  checkIn: IsoDate;
  checkOut: IsoDate;
  total: number | null;
  stockSource: StockSource;
  payload: Record<string, unknown>;
  needsAck: boolean;
  acknowledgedAt: string | null;
}

export interface SummaryDto {
  today: IsoDate;
  tonight: {
    used: number;
    quotaTotal: number;
    byType: { roomTypeId: string; shortName: string; quota: number; used: number; eazy: number }[];
  };
  checkInsToday: { count: number; names: string[] };
  pending: { count: number };
  month: { label: string; net: number; gross: number; commission: number; eazyCost: number } | null;
  occupancy: {
    from: IsoDate;
    to: IsoDate;
    avgPct: number;
    quotaTotal: number;
    days: { date: IsoDate; own: number; eazy: number }[];
  };
  activity: ActivityDto[];
  alert: ActivityDto | null;
}

export interface CalendarBookingDto {
  id: string;
  guest: string;
  display: DisplayStatus;
  checkIn: IsoDate;
  checkOut: IsoDate;
  stockSource: StockSource;
}

export interface CalendarDto {
  from: IsoDate;
  to: IsoDate;
  today: IsoDate;
  days: IsoDate[];
  groups: {
    roomType: { id: string; name: string; shortName: string };
    quota: number[];
    validTo: IsoDate | null;
    free: number[];
    eazyCount: number[];
    bookings: CalendarBookingDto[];
  }[];
}

export interface EazyJobDto {
  id: string;
  bookingId: string;
  kind: EazyJobKind;
  status: EazyJobStatus;
  attempts: number;
  error: string | null;
  orderNo: string | null;
  roomNo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookingRowDto {
  id: string;
  source: string;
  externalId: string;
  guest: { id: string; name: string };
  channel: { id: string; name: string; initials: string; color: string; logoUrl: string | null };
  roomType: { id: string; name: string };
  stockSource: StockSource;
  checkIn: IsoDate;
  checkOut: IsoDate;
  nights: number;
  total: number | null;
  eazy: { status: EazyJobStatus | null; kind: EazyJobKind | null };
  display: DisplayStatus;
}

export type BookingTab = 'all' | 'upcoming' | 'in_house' | 'done' | 'cancelled';

export interface BookingListDto {
  counts: Record<BookingTab, number>;
  items: BookingRowDto[];
  nextCursor: string | null;
}

export interface BookingEventDto {
  id: string;
  type: string;
  at: string;
  actor: string;
  payload: Record<string, unknown>;
}

export interface BookingDetailDto extends BookingRowDto {
  status: BookingStatus;
  pax: number;
  specialRequest: string;
  paymentStatus: PaymentStatus;
  collectionModel: CollectionModel;
  commission: number | null;
  commissionPctBp: number | null;
  eazyCost: number | null;
  net: number | null;
  eazyOrderNo: string | null;
  eazyRoomNo: string | null;
  eazyJob: EazyJobDto | null;
  guestPhone: string | null;
  notes: string;
  receivedAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  version: number;
  events: BookingEventDto[];
}

export interface AvailabilityDto {
  nights: number;
  minFree: number;
  stockSource: StockSource;
  eazyCostEstimate: number;
}

export interface EazyVerifyDto {
  checkedAt: string;
  quota: { owned: number; used: number; available: number };
  room: { roomId: number; name: string; memberPrice: number | null; available: number | null } | null;
  nights: number;
  ticketsNeeded: number;
  /** True when the room is available and enough tickets remain */
  bookable: boolean;
  checkoutUrl: string | null;
  /** Human note: booking is never auto-submitted; the owner finishes it in Eazy */
  note: string;
}

export interface EazyQueueItemDto {
  job: EazyJobDto;
  booking: {
    id: string;
    guest: string;
    channelName: string;
    roomTypeName: string;
    checkIn: IsoDate;
    checkOut: IsoDate;
    nights: number;
    stockSource: StockSource;
    cancelled: boolean;
  };
}

export interface EazyQueueDto {
  summary: { draft: number; needsManual: number; processing: number; done: number };
  items: EazyQueueItemDto[];
  lastQuotaReadAt: string | null;
}

export interface GuestRowDto {
  id: string;
  name: string;
  source: string;
  tag: string | null;
  stays: number;
  nights: number;
  spend: number | null;
  highlight: { display: DisplayStatus; roomTypeName: string; checkIn: IsoDate; checkOut: IsoDate } | null;
}

export interface GuestDetailDto extends GuestRowDto {
  phone: string | null;
  notes: string;
  history: {
    bookingId: string;
    roomTypeName: string;
    roomNo: string | null;
    stockSource: StockSource;
    checkIn: IsoDate;
    checkOut: IsoDate;
    total: number | null;
    display: DisplayStatus;
  }[];
}

export interface MetricPair {
  current: number;
  comparison: number;
}

export interface ReportDto {
  period: { preset: ReportPreset | 'custom'; from: IsoDate; to: IsoDate; days: number; running: boolean };
  comparison: { mode: 'prev' | 'yoy'; from: IsoDate; to: IsoDate; onTheBooksAt: string | null };
  metrics: {
    net: MetricPair;
    occupancy: MetricPair;
    adr: MetricPair;
    revpar: MetricPair;
    cancellations: MetricPair;
  };
  bookings: number;
  nightsSold: number;
  nightCapacity: number;
  gross: number;
  commission: number;
  eazyCost: number;
  net: number;
  bySource: {
    channelId: string;
    name: string;
    color: string;
    bookings: number;
    gross: number;
    commission: number;
    eazyCost: number;
    net: number;
  }[];
  byRoomType: { roomTypeId: string; name: string; nights: number; capacity: number; net: number }[];
  byMonth: { month: string; net: number }[];
}

export interface PayoutDto {
  id: string;
  channelName: string;
  periodFrom: IsoDate;
  periodTo: IsoDate;
  dueDate: IsoDate;
  bookingCount: number;
  expected: number;
  received: number | null;
  receivedAt: string | null;
  status: 'open' | 'due' | 'received';
}

export interface PayableDto {
  id: string;
  kind: 'eazy_stock' | 'commission';
  title: string;
  amount: number;
  status: 'pending' | 'unpaid' | 'paid';
  paidAt: string | null;
  booking: {
    id: string;
    guest: string;
    roomTypeName: string;
    checkIn: IsoDate;
    checkOut: IsoDate;
    eazyOrderNo: string | null;
  } | null;
  note: string | null;
}

export interface ReconDto {
  from: IsoDate;
  to: IsoDate;
  nights: IsoDate[];
  groups: { roomType: { id: string; name: string }; quota: number; cells: ReconCell[] }[];
  issues: ReconIssue[];
  lastCheckedAt: string | null;
  lastCheckedBy: string | null;
  eazyReadAt: string | null;
}

export interface CommissionRuleDto {
  id: string;
  channelId: string;
  roomTypeId: string | null;
  model: CommissionModel;
  value: number;
  base: 'room' | 'room_tax';
  stack: boolean;
  label: string;
  validFrom: IsoDate;
  validTo: IsoDate | null;
}

export interface EmailRuleDto {
  id: string;
  version: number;
  status: 'draft' | 'published' | 'archived';
  testStatus: 'untested' | 'passed' | 'failed';
  testedAt: string | null;
  fields: EmailRuleField[];
}

export interface ChannelCardDto extends ChannelSummaryDto {
  bookingCount: number;
  hasEmail: boolean;
  publishedVersion: number | null;
  draftVersion: number | null;
  commissionRules: CommissionRuleDto[];
}

export interface ChannelDetailDto extends ChannelCardDto {
  senderDomain: string | null;
  requireDkim: boolean;
  sampleCount: number;
  rules: { published: EmailRuleDto | null; draft: EmailRuleDto | null };
  mappings: { id: string; externalName: string; roomTypeId: string | null }[];
}

export interface RuleTestResultDto {
  passed: boolean;
  samples: number;
  fields: { field: string; passed: number; total: number }[];
}

export interface CommissionSimDto {
  amount: number;
  pctBp: number | null;
  source: 'override' | 'email' | 'rule' | 'none';
  base: CommissionRuleDto | null;
  stacked: CommissionRuleDto[];
  received: number;
}

export interface SettingsDto {
  reminder: {
    repeatIfCheckInWithinHours: number;
    escalateAfterMinutes: number;
    quietStart: string;
    quietEnd: string;
  };
  notify: { telegram: boolean; repeat: boolean; push: boolean; escalation: boolean; digest: boolean };
  integrations: IntegrationStatusDto[];
}

export type IntegrationKey = 'inbox' | 'parser' | 'eazy' | 'telegram' | 'alarm';

/** Derived from live config; the UI owns the wording. */
export interface IntegrationStatusDto {
  key: IntegrationKey;
  status: 'ok' | 'warn' | 'off';
  lastAt: string | null;
}

export interface RolesDto {
  permissions: Permission[];
  roles: { id: string; name: string; locked: boolean; permissions: Permission[] }[];
  users: { email: string; name: string; roleName: string }[];
}

export interface NotificationDto {
  id: string;
  channel: string;
  kind: string;
  title: string;
  body: string;
  status: 'queued' | 'sent' | 'failed' | 'acked';
  at: string;
}
