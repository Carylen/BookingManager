// Date helpers. Stay dates are property-local `YYYY-MM-DD`; timestamps are UTC ISO strings.

export type IsoDate = string;

export const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const MONTHS_ID_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
// Indexed by getUTCDay() (0 = Sunday)
export const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const DAYS_ID_LONG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const WIB_OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 86_400_000;

const toMs = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`);

export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toMs(s));

export const addDays = (d: IsoDate, n: number): IsoDate =>
  new Date(toMs(d) + n * DAY_MS).toISOString().slice(0, 10);

/** b − a in days */
export const diffDays = (a: IsoDate, b: IsoDate) => Math.round((toMs(b) - toMs(a)) / DAY_MS);

/** Nights of a stay: [checkIn, checkOut) */
export const eachNight = (checkIn: IsoDate, checkOut: IsoDate): IsoDate[] => {
  const n = diffDays(checkIn, checkOut);
  return Array.from({ length: Math.max(0, n) }, (_, i) => addDays(checkIn, i));
};

/** Inclusive list of dates */
export const eachDate = (from: IsoDate, to: IsoDate): IsoDate[] => eachNight(from, addDays(to, 1));

export const dayOfWeek = (d: IsoDate) => new Date(toMs(d)).getUTCDay();

export const monthIndex = (d: IsoDate) => Number(d.slice(5, 7)) - 1;

export const fmtDayMonth = (d: IsoDate) => `${Number(d.slice(8))} ${MONTHS_ID[monthIndex(d)]}`;

export const fmtDayMonthYear = (d: IsoDate) => `${fmtDayMonth(d)} ${d.slice(0, 4)}`;

/** "3 – 5 Des" or "30 Nov – 3 Des" */
export const fmtRange = (a: IsoDate, b: IsoDate, withYear = false) => {
  const sameMonth = a.slice(0, 7) === b.slice(0, 7);
  const left = sameMonth ? String(Number(a.slice(8))) : fmtDayMonth(a);
  return `${left} – ${fmtDayMonth(b)}${withYear ? ` ${b.slice(0, 4)}` : ''}`;
};

/** "Rabu, 2 Desember 2026" */
export const fmtLongDate = (d: IsoDate) =>
  `${DAYS_ID_LONG[dayOfWeek(d)]}, ${Number(d.slice(8))} ${MONTHS_ID_LONG[monthIndex(d)]} ${d.slice(0, 4)}`;

/** UTC timestamp → WIB date */
export const wibDate = (ts: string | number | Date): IsoDate =>
  new Date(new Date(ts).getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);

/** UTC timestamp → WIB "HH:MM" */
export const wibTime = (ts: string | number | Date) =>
  new Date(new Date(ts).getTime() + WIB_OFFSET_MS).toISOString().slice(11, 16);

/** Short relative label used in feeds: "00:47", "Kemarin", "29 Nov" */
export const wibShort = (ts: string, today: IsoDate) => {
  const d = wibDate(ts);
  if (d === today) return wibTime(ts);
  if (d === addDays(today, -1)) return 'Kemarin';
  return fmtDayMonth(d);
};

/** Inclusive range overlap; null `to` means open-ended */
export const rangesOverlap = (aFrom: IsoDate, aTo: IsoDate | null, bFrom: IsoDate, bTo: IsoDate | null) =>
  (bTo === null || aFrom <= bTo) && (aTo === null || bFrom <= aTo);

export const startOfMonth = (d: IsoDate) => `${d.slice(0, 7)}-01`;

export const endOfMonth = (d: IsoDate) => {
  const [y, m] = [Number(d.slice(0, 4)), Number(d.slice(5, 7))];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

export const addMonths = (d: IsoDate, n: number) => {
  const [y, m] = [Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1];
  const t = new Date(Date.UTC(y, m + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(Number(d.slice(8)), last));
  return t.toISOString().slice(0, 10);
};
