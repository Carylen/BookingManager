// Money is integer rupiah everywhere.

const group = (n: number) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "Rp 1.180.000", "− Rp 177.000" */
export const formatRp = (n: number) => `${n < 0 ? '− ' : ''}Rp ${group(n)}`;

/** "1.180.000" without prefix */
export const formatNumber = (n: number) => `${n < 0 ? '−' : ''}${group(n)}`;

/** "4,9 jt" */
export const formatJt = (n: number) =>
  `${n < 0 ? '− ' : ''}${(Math.abs(n) / 1e6).toFixed(1).replace('.', ',')} jt`;

/** "Rp 590rb" */
export const formatRb = (n: number) => `Rp ${Math.round(n / 1000)}rb`;

/** Parse "1.180.000" / "Rp 1180000" → 1180000 */
export const parseRupiah = (s: string) => Number(s.replace(/[^0-9]/g, '') || 0);

/** basis points → "15%" / "13,5%" */
export const formatPct = (bp: number) => `${(bp / 100).toString().replace('.', ',')}%`;
