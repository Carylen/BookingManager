// Dev seed mirroring the dashboard mockup. Dates are relative to an anchor day ("today", WIB).
// Usage: tsx scripts/seed.ts [--today=YYYY-MM-DD] [--owner=email]  → writes .wrangler/seed.sql
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  type CommissionRuleLike,
  NightUsage,
  type StockSource,
  addDays,
  decideStockSource,
  diffDays,
  eachDate,
  endOfMonth,
  quotaForNight,
  resolveCommission,
  startOfMonth,
  wibDate,
} from '@bm/shared';
import { ulid } from '../src/lib/ids';

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const T = arg('today') ?? process.env.DEMO_TODAY ?? wibDate(Date.now());
const OWNER = (arg('owner') ?? process.env.SEED_OWNER_EMAIL ?? 'owner@example.com').toLowerCase();
const YEAR = T.slice(0, 4);

const d = (off: number) => addDays(T, off);
/** WIB wall time on day T+off → UTC ISO */
const at = (off: number, hm: string, plusSec = 0) =>
  new Date(Date.parse(`${d(off)}T${hm}:00+07:00`) + plusSec * 1000).toISOString();

// ---------- SQL helpers ----------
const out: string[] = [];
// Same split as Drizzle's snake_case casing (sizeM2 → size_m_2)
const snake = (k: string) =>
  (k.match(/[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+/g) ?? [k]).map((w) => w.toLowerCase()).join('_');
const val = (v: unknown) =>
  v === null || v === undefined
    ? 'NULL'
    : typeof v === 'number'
      ? String(v)
      : typeof v === 'boolean'
        ? v
          ? '1'
          : '0'
        : `'${String(v).replace(/'/g, "''")}'`;
const ins = (table: string, row: Record<string, unknown>) => {
  const keys = Object.keys(row);
  out.push(
    `INSERT INTO ${table} (${keys.map(snake).join(', ')}) VALUES (${keys.map((k) => val(row[k])).join(', ')});`,
  );
};
const id = (p: string) => `${p}_${ulid()}`;

for (const t of [
  'audit_log',
  'notifications',
  'booking_events',
  'eazy_jobs',
  'payables',
  'payouts',
  'reconciliation_entries',
  'bookings',
  'guests',
  'commission_rules',
  'channel_room_mappings',
  'channel_sample_emails',
  'channel_email_rules',
  'channels',
  'quota_allocations',
  'room_types',
  'users',
  'role_permissions',
  'roles',
  'settings',
  'inbound_emails',
  'properties',
])
  out.push(`DELETE FROM ${t};`);

// ---------- property, roles, users ----------
const P = 'pr_anagata';
ins('properties', { id: P, name: 'Anagata Tanjung Benoa', timezone: 'Asia/Jakarta', commissionPctBp: 1500 });

const ALL = [
  'booking.view',
  'booking.manage',
  'eazy.order.send',
  'channel.manage',
  'commission.manage',
  'quota.manage',
  'report.finance.view',
  'role.manage',
];
const ROLES: [string, string, boolean, string[]][] = [
  ['ro_owner', 'Pemilik', true, ALL],
  ['ro_admin', 'Admin', false, ALL.filter((p) => p !== 'role.manage')],
  ['ro_ops', 'Operasional', false, ['booking.view', 'booking.manage', 'eazy.order.send']],
  ['ro_report', 'Laporan', false, ['booking.view', 'report.finance.view']],
];
ROLES.forEach(([rid, name, locked, perms], i) => {
  ins('roles', { id: rid, name, locked, sort: i });
  for (const p of perms) ins('role_permissions', { roleId: rid, permission: p });
});
ins('users', { id: id('us'), email: OWNER, name: 'Pemilik', roleId: 'ro_owner' });

// ---------- room types & quota ----------
const RT = {
  premium: {
    id: 'rt_premium',
    name: 'Premium Room',
    shortName: 'Premium',
    sizeM2: 40,
    basePrice: 550000,
    eazyPrice: 600000,
  },
  family: {
    id: 'rt_family',
    name: 'Family Room',
    shortName: 'Family',
    sizeM2: 49,
    basePrice: 690000,
    eazyPrice: 750000,
  },
  suite: {
    id: 'rt_suite',
    name: 'Suite Room',
    shortName: 'Suite',
    sizeM2: 47,
    basePrice: 640000,
    eazyPrice: 700000,
  },
};
const QUOTA = { premium: 2, family: 1, suite: 2 };
const qFrom = `${YEAR}-01-01`;
const qTo = `${YEAR}-12-31`;
Object.values(RT).forEach((t, i) => {
  ins('room_types', {
    ...t,
    propertyId: P,
    agodaName: t.name,
    eazyName: '',
    capacity: 3,
    sort: i,
    active: true,
  });
});
const allocs = new Map<string, { n: number; validFrom: string; validTo: string }[]>();
for (const [k, n] of Object.entries(QUOTA)) {
  const rt = RT[k as keyof typeof RT];
  const a = { n, validFrom: qFrom, validTo: qTo };
  allocs.set(rt.id, [a]);
  ins('quota_allocations', {
    id: id('qa'),
    roomTypeId: rt.id,
    ...a,
    createdBy: OWNER,
    createdAt: `${YEAR}-01-01T02:00:00.000Z`,
  });
}

// ---------- channels ----------
const CH = {
  agoda: {
    id: 'ch_agoda',
    code: 'agoda',
    name: 'Agoda',
    type: 'ota',
    collectionModel: 'agent_collect',
    eazyMode: 'auto',
    color: '#2D5B8C',
    initials: 'AG',
    senderDomain: 'agoda.com',
    requireDkim: true,
    hasEmail: true,
    active: true,
  },
  walkin: {
    id: 'ch_walkin',
    code: 'walk-in',
    name: 'Walk-in',
    type: 'direct',
    collectionModel: 'property_collect',
    eazyMode: 'confirm',
    color: '#6E7A73',
    initials: 'WI',
    senderDomain: null,
    requireDkim: false,
    hasEmail: false,
    active: true,
  },
  wa: {
    id: 'ch_whatsapp',
    code: 'whatsapp',
    name: 'WhatsApp',
    type: 'direct',
    collectionModel: 'property_collect',
    eazyMode: 'confirm',
    color: '#2F8A6F',
    initials: 'WA',
    senderDomain: null,
    requireDkim: false,
    hasEmail: false,
    active: true,
  },
  tvl: {
    id: 'ch_traveloka',
    code: 'traveloka',
    name: 'Traveloka',
    type: 'ota',
    collectionModel: 'agent_collect',
    eazyMode: 'auto',
    color: '#3F6FB0',
    initials: 'TV',
    senderDomain: 'traveloka.com',
    requireDkim: true,
    hasEmail: true,
    active: false,
  },
};
Object.values(CH).forEach((c, i) =>
  ins('channels', { ...c, propertyId: P, sort: i, createdAt: `${YEAR}-01-01T02:00:00.000Z` }),
);

const agodaRules = [
  { field: 'Booking ID', method: 'template', rule: 'td:has-text("Booking ID") + td' },
  { field: 'Nama tamu', method: 'template', rule: 'td:has-text("Guest name") + td' },
  { field: 'Tipe kamar', method: 'template', rule: '.room-type-name' },
  { field: 'Check-in / out', method: 'pattern', rule: 'Check-in:\\s*(\\d{1,2} \\w+ \\d{4})' },
  { field: 'Total', method: 'template', rule: 'td:has-text("Total") + td' },
  { field: 'Permintaan khusus', method: 'llm', rule: 'ambil catatan tamu, kosongkan bila tidak ada' },
];
ins('channel_email_rules', {
  id: id('er'),
  channelId: CH.agoda.id,
  version: 3,
  status: 'published',
  rulesJson: JSON.stringify(agodaRules),
  testStatus: 'passed',
  testedAt: at(-30, '10:00'),
  publishedAt: at(-30, '10:05'),
});
ins('channel_email_rules', {
  id: id('er'),
  channelId: CH.agoda.id,
  version: 4,
  status: 'draft',
  rulesJson: JSON.stringify(agodaRules),
  testStatus: 'untested',
});
ins('channel_email_rules', {
  id: id('er'),
  channelId: CH.tvl.id,
  version: 1,
  status: 'draft',
  testStatus: 'untested',
  rulesJson: JSON.stringify([
    { field: 'Semua field', method: 'llm', rule: 'instruksi + 3 contoh email Traveloka' },
    { field: 'Tipe kamar', method: 'llm', rule: 'pakai nama persis seperti di email' },
  ]),
});
for (let i = 0; i < 12; i++)
  ins('channel_sample_emails', {
    id: id('se'),
    channelId: CH.agoda.id,
    subject: `Agoda booking confirmation #${i + 1}`,
    body: '(contoh email Agoda yang sudah disamarkan)',
  });
for (let i = 0; i < 3; i++)
  ins('channel_sample_emails', {
    id: id('se'),
    channelId: CH.tvl.id,
    subject: `Traveloka e-voucher #${i + 1}`,
    body: '(contoh email Traveloka yang sudah disamarkan)',
  });

for (const t of Object.values(RT))
  ins('channel_room_mappings', {
    id: id('rm'),
    channelId: CH.agoda.id,
    externalName: t.name,
    roomTypeId: t.id,
  });
ins('channel_room_mappings', {
  id: id('rm'),
  channelId: CH.tvl.id,
  externalName: 'Premium Double',
  roomTypeId: RT.premium.id,
});
ins('channel_room_mappings', {
  id: id('rm'),
  channelId: CH.tvl.id,
  externalName: 'Family Suite 2BR',
  roomTypeId: RT.family.id,
});
ins('channel_room_mappings', {
  id: id('rm'),
  channelId: CH.tvl.id,
  externalName: 'Deluxe Suite Ocean View',
  roomTypeId: null,
});

const agodaComm: CommissionRuleLike[] = [
  {
    id: id('cr'),
    roomTypeId: null,
    model: 'percent',
    value: 1500,
    stack: false,
    validFrom: `${YEAR}-01-01`,
    validTo: null,
    label: 'Komisi dasar',
  },
  {
    id: id('cr'),
    roomTypeId: RT.suite.id,
    model: 'percent',
    value: 1300,
    stack: false,
    validFrom: `${YEAR}-06-01`,
    validTo: null,
    label: 'Suite Room',
  },
  {
    id: id('cr'),
    roomTypeId: null,
    model: 'percent',
    value: 200,
    stack: true,
    validFrom: startOfMonth(T),
    validTo: endOfMonth(T),
    label: 'Program Preferred',
  },
];
for (const r of agodaComm) ins('commission_rules', { ...r, channelId: CH.agoda.id, base: 'room' });
ins('commission_rules', {
  id: id('cr'),
  channelId: CH.tvl.id,
  roomTypeId: null,
  model: 'percent',
  value: 1700,
  base: 'room_tax',
  stack: false,
  label: 'Kontrak 2027',
  validFrom: `${Number(YEAR) + 1}-01-01`,
  validTo: null,
});

// ---------- guests ----------
type GuestKey =
  | 'rizky'
  | 'tan'
  | 'dimas'
  | 'andini'
  | 'kevin'
  | 'hartono'
  | 'laura'
  | 'budi'
  | 'sarah'
  | 'mei'
  | 'yusuf';
const G: Record<GuestKey, { name: string; tag: string | null; notes: string; phone: string | null }> = {
  rizky: {
    name: 'Rizky Pratama',
    tag: 'Baru',
    notes: 'Check-in malam, kirim info akses pintu.',
    phone: null,
  },
  tan: { name: 'Tan Wei Ming', tag: null, notes: '', phone: null },
  dimas: {
    name: 'Dimas Aditya',
    tag: 'Langsung',
    notes: 'Kenalan dari tamu sebelumnya.',
    phone: '0812-0000-0012',
  },
  andini: {
    name: 'Andini Saraswati',
    tag: 'Tamu kembali',
    notes: 'Suka lantai atas. Biasanya minta check-in lebih awal.',
    phone: null,
  },
  kevin: { name: 'Kevin Tanoto', tag: 'Baru', notes: '', phone: null },
  hartono: {
    name: 'Keluarga Hartono',
    tag: 'Keluarga',
    notes: 'Membawa bayi, siapkan baby cot.',
    phone: null,
  },
  laura: {
    name: 'Laura Meyer',
    tag: 'Tamu kembali',
    notes: 'Komunikasi lewat chat Agoda, bahasa Inggris.',
    phone: null,
  },
  budi: { name: 'Budi Hartawan', tag: null, notes: '', phone: null },
  sarah: { name: 'Sarah Wijaya', tag: null, notes: '', phone: null },
  mei: { name: 'Mei Lestari', tag: null, notes: '', phone: null },
  yusuf: { name: 'Yusuf Ramadhan', tag: null, notes: '', phone: null },
};
const gid = Object.fromEntries(Object.keys(G).map((k) => [k, id('gs')])) as Record<GuestKey, string>;
for (const [k, g] of Object.entries(G)) {
  ins('guests', {
    id: gid[k as GuestKey],
    propertyId: P,
    name: g.name,
    phone: g.phone,
    tag: g.tag,
    notes: g.notes,
    dedupeKey: `${g.name.toLowerCase()}|${(g.phone ?? '').replace(/\D/g, '')}`,
    firstSeenAt: at(-250, '10:00'),
  });
}

// ---------- bookings ----------
interface Seed {
  g: GuestKey;
  ext: string;
  ch: keyof typeof CH;
  rt: keyof typeof RT;
  in: number;
  n: number;
  total: number;
  pax: number;
  recv: string;
  req?: string;
  status?: 'new' | 'confirmed' | 'cancelled' | 'checked_out';
  eazy: 'done' | 'draft' | 'needs_manual';
  order?: string;
  room?: string;
  /** Historic stays keep a fixed source */
  src?: StockSource;
}
// Arrival order matters: stock source is decided first-come
const SEEDS: Seed[] = [
  {
    g: 'andini',
    ext: '1435 1102',
    ch: 'agoda',
    rt: 'family',
    in: -244,
    n: 3,
    total: 1700000,
    pax: 1,
    recv: at(-260, '11:20'),
    eazy: 'done',
    order: 'EZ-81102',
    src: 'own_quota',
    status: 'checked_out',
  },
  {
    g: 'laura',
    ext: '1435 8840',
    ch: 'agoda',
    rt: 'suite',
    in: -175,
    n: 4,
    total: 3850000,
    pax: 3,
    recv: at(-190, '14:02'),
    eazy: 'done',
    order: 'EZ-83311',
    src: 'own_quota',
    status: 'checked_out',
  },
  {
    g: 'hartono',
    ext: '1436 0217',
    ch: 'agoda',
    rt: 'suite',
    in: -154,
    n: 3,
    total: 2970000,
    pax: 3,
    recv: at(-170, '09:45'),
    eazy: 'done',
    order: 'EZ-83902',
    src: 'own_quota',
    status: 'checked_out',
  },
  {
    g: 'andini',
    ext: '1436 5530',
    ch: 'agoda',
    rt: 'premium',
    in: -110,
    n: 2,
    total: 1100000,
    pax: 1,
    recv: at(-125, '20:11'),
    eazy: 'done',
    order: 'EZ-85120',
    src: 'own_quota',
    status: 'checked_out',
  },
  {
    g: 'yusuf',
    ext: '1437 0012',
    ch: 'agoda',
    rt: 'suite',
    in: -11,
    n: 1,
    total: 650000,
    pax: 2,
    recv: at(-12, '22:40'),
    eazy: 'done',
    order: 'EZ-87120',
    src: 'eazy_stock',
    status: 'checked_out',
  },
  {
    g: 'hartono',
    ext: '1437 0331',
    ch: 'agoda',
    rt: 'suite',
    in: -2,
    n: 2,
    total: 1980000,
    pax: 3,
    recv: at(-20, '08:14'),
    req: 'Membawa bayi, perlu baby cot.',
    eazy: 'done',
    order: 'EZ-87411',
    room: '510',
  },
  {
    g: 'andini',
    ext: '1437 5520',
    ch: 'agoda',
    rt: 'premium',
    in: -2,
    n: 3,
    total: 1650000,
    pax: 1,
    recv: at(-12, '19:30'),
    req: 'Lantai atas jika memungkinkan.',
    eazy: 'done',
    order: 'EZ-87655',
    room: '305',
  },
  {
    g: 'sarah',
    ext: '1437 2286',
    ch: 'agoda',
    rt: 'family',
    in: 4,
    n: 4,
    total: 2520000,
    pax: 2,
    recv: at(-14, '16:05'),
    eazy: 'done',
    order: 'EZ-88022',
    status: 'cancelled',
  },
  {
    g: 'kevin',
    ext: '1437 4098',
    ch: 'agoda',
    rt: 'family',
    in: -1,
    n: 3,
    total: 1890000,
    pax: 2,
    recv: at(-8, '13:12'),
    eazy: 'done',
    order: 'EZ-87790',
    room: '412',
  },
  {
    g: 'budi',
    ext: '1437 6019',
    ch: 'agoda',
    rt: 'premium',
    in: 3,
    n: 3,
    total: 1650000,
    pax: 1,
    recv: at(-5, '10:41'),
    eazy: 'done',
    order: 'EZ-88140',
  },
  {
    g: 'tan',
    ext: '1437 9154',
    ch: 'agoda',
    rt: 'suite',
    in: 0,
    n: 4,
    total: 3960000,
    pax: 3,
    recv: at(-3, '21:18'),
    req: 'Butuh 1 extra bed jika tersedia.',
    eazy: 'done',
    order: 'EZ-88102',
    room: '508',
  },
  {
    g: 'mei',
    ext: '1438 0475',
    ch: 'agoda',
    rt: 'premium',
    in: 8,
    n: 3,
    total: 1770000,
    pax: 2,
    recv: at(-2, '08:55'),
    eazy: 'needs_manual',
  },
  {
    g: 'dimas',
    ext: 'MAN-0012',
    ch: 'wa',
    rt: 'family',
    in: 0,
    n: 1,
    total: 640000,
    pax: 2,
    recv: at(-1, '15:20'),
    eazy: 'draft',
  },
  {
    g: 'laura',
    ext: '1437 7643',
    ch: 'agoda',
    rt: 'suite',
    in: 2,
    n: 5,
    total: 4850000,
    pax: 3,
    recv: at(-1, '11:03'),
    req: 'Late check-out jika bisa.',
    eazy: 'done',
    order: 'EZ-88190',
  },
  {
    g: 'rizky',
    ext: '1438 2207',
    ch: 'agoda',
    rt: 'premium',
    in: 1,
    n: 2,
    total: 1180000,
    pax: 2,
    recv: at(0, '00:47', 3),
    req: 'Check-in malam sekitar 22:00, mohon info akses pintu.',
    status: 'new',
    eazy: 'done',
    order: 'EZ-88213',
  },
];

const usage = new NightUsage();
const ev = (
  bookingId: string,
  type: string,
  when: string,
  actor: string,
  payload: Record<string, unknown> = {},
) =>
  ins('booking_events', {
    id: id('ev'),
    bookingId,
    type,
    payloadJson: JSON.stringify(payload),
    actor,
    at: when,
  });
const plus = (iso: string, sec: number) => new Date(Date.parse(iso) + sec * 1000).toISOString();
const bookingIds = new Map<Seed, string>();

for (const s of SEEDS) {
  const rt = RT[s.rt];
  const ch = CH[s.ch];
  const checkIn = d(s.in);
  const checkOut = d(s.in + s.n);
  const bid = id('bk');
  bookingIds.set(s, bid);
  const live = s.status !== 'cancelled';
  const src: StockSource =
    s.src ?? decideStockSource(allocs.get(rt.id) ?? [], usage, rt.id, checkIn, checkOut);
  if (live) usage.add({ roomTypeId: rt.id, checkIn, checkOut, stockSource: src });
  const comm =
    ch.collectionModel === 'agent_collect'
      ? resolveCommission({ rules: agodaComm, roomTypeId: rt.id, date: checkIn, total: s.total, nights: s.n })
      : { amount: 0, pctBp: 0, base: null, stacked: [] as CommissionRuleLike[] };
  const eazyCost = src === 'eazy_stock' ? rt.eazyPrice * s.n : 0;
  const manual = s.ch === 'wa' || s.ch === 'walkin';
  const status = s.status ?? 'confirmed';
  ins('bookings', {
    id: bid,
    propertyId: P,
    roomTypeId: rt.id,
    channelId: ch.id,
    source: manual ? 'manual' : ch.code,
    externalId: s.ext,
    status,
    guestId: gid[s.g],
    checkIn,
    checkOut,
    pax: s.pax,
    totalAmount: s.total,
    commissionAmount: comm.amount,
    commissionPctBp: comm.pctBp,
    commissionRuleIds: JSON.stringify([comm.base?.id, ...comm.stacked.map((x) => x.id)].filter(Boolean)),
    stockSource: src,
    eazyCost,
    eazyOrderNo: s.eazy === 'done' ? s.order : null,
    eazyRoomNo: s.room ?? null,
    collectionModel: ch.collectionModel,
    specialRequest: s.req ?? '',
    paymentStatus: manual ? 'unpaid' : 'paid',
    receivedAt: s.recv,
    acknowledgedAt: s.status === 'new' ? null : plus(s.recv, 600),
    acknowledgedBy: s.status === 'new' ? null : OWNER,
    createdAt: s.recv,
    updatedAt: s.recv,
  });

  // automation trail
  if (manual) ev(bid, 'created', s.recv, OWNER, { via: 'manual', channel: ch.name, ycsClosed: true });
  else {
    ev(bid, 'email_received', plus(s.recv, -2), 'system', { subject: `Agoda booking ${s.ext}` });
    ev(bid, 'created', s.recv, 'system', { via: 'email', ruleVersion: 3 });
  }
  ev(bid, 'priced', plus(s.recv, 2), 'system', {
    commission: comm.amount,
    pctBp: comm.pctBp,
    stockSource: src,
    eazyCost,
  });
  if (!manual) ev(bid, 'notified', plus(s.recv, 3), 'system', { channel: 'telegram' });

  const jobId = id('ej');
  if (s.eazy === 'done') {
    ev(bid, 'eazy_queued', plus(s.recv, 4), 'system');
    ev(bid, 'eazy_done', plus(s.recv, 40), 'rpa', { orderNo: s.order, stockSource: src });
    ins('eazy_jobs', {
      id: jobId,
      bookingId: bid,
      kind: 'create',
      status: 'done',
      attempts: 1,
      orderNo: s.order,
      roomNo: s.room ?? null,
      createdAt: plus(s.recv, 4),
      updatedAt: plus(s.recv, 40),
      startedAt: plus(s.recv, 6),
      finishedAt: plus(s.recv, 40),
    });
  } else if (s.eazy === 'draft') {
    ev(bid, 'eazy_draft', plus(s.recv, 3), 'system');
    ins('eazy_jobs', {
      id: jobId,
      bookingId: bid,
      kind: 'create',
      status: 'draft',
      createdAt: plus(s.recv, 3),
      updatedAt: plus(s.recv, 3),
    });
  } else {
    const failAt = at(-1, '09:12');
    ev(bid, 'eazy_queued', plus(s.recv, 4), 'system');
    ev(bid, 'eazy_needs_manual', failAt, 'rpa', { error: 'Login Eazy timeout setelah 3 percobaan' });
    ins('eazy_jobs', {
      id: jobId,
      bookingId: bid,
      kind: 'create',
      status: 'needs_manual',
      attempts: 3,
      error: 'Login Eazy timeout setelah 3 percobaan · 09.12',
      createdAt: plus(s.recv, 4),
      updatedAt: failAt,
    });
  }
  if (s.status === 'cancelled') {
    const cAt = at(-3, '18:20');
    ev(bid, 'status_changed', cAt, 'system', { from: 'confirmed', to: 'cancelled', via: 'email' });
    ev(bid, 'eazy_cancelled', plus(cAt, 45), 'rpa', { orderNo: s.order });
    ins('eazy_jobs', {
      id: id('ej'),
      bookingId: bid,
      kind: 'cancel',
      status: 'done',
      attempts: 1,
      orderNo: s.order,
      createdAt: plus(cAt, 5),
      updatedAt: plus(cAt, 45),
    });
  }
  if (s.status === 'new')
    ev(bid, 'reminder_sent', at(0, '00:52'), 'system', { channel: 'telegram', repeat: 1 });

  if (src === 'eazy_stock' && live) {
    ins('payables', {
      id: id('pa'),
      kind: 'eazy_stock',
      bookingId: bid,
      title: 'Stok Eazy',
      amount: eazyCost,
      paidAt: s.status === 'checked_out' ? at(-5, '10:00') : null,
      createdAt: s.recv,
    });
  }
}
ins('payables', {
  id: id('pa'),
  kind: 'commission',
  bookingId: null,
  title: 'Komisi ke agent',
  note: 'Tidak ada booking agent yang dibayar di properti periode ini',
  amount: 0,
  paidAt: null,
  createdAt: at(-1, '08:00'),
});

// ---------- payouts (Agoda, half-monthly) ----------
const prevM = startOfMonth(addDays(startOfMonth(T), -1));
ins('payouts', {
  id: id('po'),
  channelId: CH.agoda.id,
  periodFrom: prevM,
  periodTo: addDays(prevM, 14),
  dueDate: addDays(prevM, 19),
  bookingCount: 8,
  expectedAmount: 8420000,
  receivedAmount: 8300000,
  receivedAt: at(diffDays(T, addDays(prevM, 19)), '10:30'),
});
ins('payouts', {
  id: id('po'),
  channelId: CH.agoda.id,
  periodFrom: addDays(prevM, 15),
  periodTo: endOfMonth(prevM),
  dueDate: addDays(startOfMonth(T), 4),
  bookingCount: 7,
  expectedAmount: 9180000,
  receivedAmount: null,
  receivedAt: null,
});
ins('payouts', {
  id: id('po'),
  channelId: CH.agoda.id,
  periodFrom: startOfMonth(T),
  periodTo: addDays(startOfMonth(T), 14),
  dueDate: addDays(startOfMonth(T), 19),
  bookingCount: 0,
  expectedAmount: 0,
  receivedAmount: null,
  receivedAt: null,
});

// ---------- reconciliation: last saved YCS values + Eazy values read by RPA ----------
const YCS_DIFF: Record<string, number> = { [`${RT.premium.id}|${d(4)}`]: 1, [`${RT.family.id}|${d(1)}`]: 1 };
const EAZY_DIFF: Record<string, number> = { [`${RT.suite.id}|${d(8)}`]: -1 };
for (const night of eachDate(T, d(11))) {
  for (const rt of Object.values(RT)) {
    const free = Math.max(0, quotaForNight(allocs.get(rt.id) ?? [], night) - usage.ownUsed(rt.id, night));
    const k = `${rt.id}|${night}`;
    ins('reconciliation_entries', {
      id: id('re'),
      roomTypeId: rt.id,
      night,
      system: 'ycs',
      value: Math.max(0, free + (YCS_DIFF[k] ?? 0)),
      enteredBy: OWNER,
      enteredAt: at(-6, '09:12'),
    });
    ins('reconciliation_entries', {
      id: id('re'),
      roomTypeId: rt.id,
      night,
      system: 'eazy',
      value: Math.max(0, free + (EAZY_DIFF[k] ?? 0)),
      enteredBy: 'rpa',
      enteredAt: at(0, '06:00'),
    });
  }
}

// ---------- notifications log ----------
const rizky = SEEDS.find((s) => s.g === 'rizky')!;
const mei = SEEDS.find((s) => s.g === 'mei')!;
const nt = (
  kind: string,
  title: string,
  body: string,
  when: string,
  bookingId: string | null,
  status = 'sent',
) =>
  ins('notifications', {
    id: id('nt'),
    bookingId,
    channel: 'telegram',
    recipient: 'grup',
    kind,
    title,
    body,
    status,
    attempts: 1,
    dedupeKey: `${bookingId ?? 'sys'}:${kind}:${when}`,
    createdAt: when,
    sentAt: when,
  });
nt('quota_read', 'Baca kuota Eazy', '1 selisih Suite Room', at(-1, '06:00'), null);
nt('digest', 'Ringkasan pagi', 'Terkirim ke grup Telegram', at(-1, '07:00'), null);
nt(
  'eazy_failed',
  'Telegram · order Eazy gagal',
  'Mei L. · login timeout · perlu manual',
  at(-1, '09:12'),
  bookingIds.get(mei)!,
);
nt(
  'new_booking',
  'Telegram · booking baru',
  'Rizky P. · Agoda · order EZ-88213 dibuat',
  at(0, '00:47', 6),
  bookingIds.get(rizky)!,
);
nt(
  'reminder',
  'Pengingat Telegram diulang',
  'Rizky P. · check-in besok · belum dilihat',
  at(0, '00:52'),
  bookingIds.get(rizky)!,
);

// ---------- settings ----------
const setting = (key: string, v: unknown) => ins('settings', { key, valueJson: JSON.stringify(v) });
setting('reminder', {
  repeatIfCheckInWithinHours: 24,
  escalateAfterMinutes: 15,
  quietStart: '23:00',
  quietEnd: '06:00',
});
setting('notify', { telegram: true, repeat: true, push: false, escalation: true, digest: true });
setting('eazy.last_quota_read_at', at(0, '06:00'));
setting('reconciliation.last_checked_at', at(-6, '09:12'));
setting('reconciliation.last_checked_by', OWNER);
setting('integrations', [
  {
    key: 'inbox',
    title: 'Inbox booking',
    detail: 'booking@[domainmu].com · forward dari Gmail',
    status: 'ok',
  },
  {
    key: 'parser',
    title: 'Parser email',
    detail: 'Aturan per channel · Agoda v3 · Traveloka draf',
    status: 'ok',
  },
  {
    key: 'rpa',
    title: 'RPA Eazy Hospitality',
    detail: 'Kredensial tersimpan · cara login (CAPTCHA/OTP) belum dipastikan',
    status: 'warn',
  },
  { key: 'telegram', title: 'Bot Telegram', detail: '@[nama_bot] · 2 penerima', status: 'ok' },
  { key: 'alarm', title: 'Alarm push', detail: 'Belum dipilih · ntfy atau Pushover', status: 'off' },
]);

mkdirSync('.wrangler', { recursive: true });
writeFileSync('.wrangler/seed.sql', `${out.join('\n')}\n`);
console.log(`Seed for ${T} (owner ${OWNER}): ${out.length} statements → .wrangler/seed.sql`);
