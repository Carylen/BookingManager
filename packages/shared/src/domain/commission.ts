import type { IsoDate } from '../dates';
import type { CommissionModel } from '../enums';

export interface CommissionRuleLike {
  id: string;
  roomTypeId: string | null;
  model: CommissionModel;
  /** percent: basis points; fixed/net: rupiah */
  value: number;
  stack: boolean;
  validFrom: IsoDate;
  validTo: IsoDate | null;
  label: string;
}

export interface CommissionInput {
  rules: CommissionRuleLike[];
  roomTypeId: string;
  /** Rules are matched against the check-in date */
  date: IsoDate;
  total: number;
  nights: number;
  /** Manual override (requires a reason upstream) */
  override?: number | null;
  /** Amount printed in the agent's email */
  fromEmail?: number | null;
}

export interface CommissionResult {
  amount: number;
  /** Effective percentage in bp when only percent rules applied */
  pctBp: number | null;
  source: 'override' | 'email' | 'rule' | 'none';
  base: CommissionRuleLike | null;
  stacked: CommissionRuleLike[];
}

const applies = (r: CommissionRuleLike, roomTypeId: string, date: IsoDate) =>
  r.validFrom <= date &&
  (r.validTo === null || date <= r.validTo) &&
  (r.roomTypeId === null || r.roomTypeId === roomTypeId);

const amountOf = (r: CommissionRuleLike, total: number, nights: number) => {
  switch (r.model) {
    case 'percent':
      return Math.round((total * r.value) / 10_000);
    case 'fixed_per_booking':
      return r.value;
    case 'fixed_per_night':
      return r.value * nights;
    case 'net_rate':
      // value = net rate per night the agent pays the property
      return Math.max(0, total - r.value * nights);
  }
};

/** Order: override → email → most specific rule (then newest validFrom) + stacked programs */
export function resolveCommission(input: CommissionInput): CommissionResult {
  const { rules, roomTypeId, date, total, nights } = input;
  if (input.override != null)
    return { amount: input.override, pctBp: null, source: 'override', base: null, stacked: [] };
  if (input.fromEmail != null)
    return { amount: input.fromEmail, pctBp: null, source: 'email', base: null, stacked: [] };

  const active = rules.filter((r) => applies(r, roomTypeId, date));
  const base =
    active
      .filter((r) => !r.stack)
      .sort((a, b) => {
        const spec = Number(b.roomTypeId !== null) - Number(a.roomTypeId !== null);
        return spec !== 0 ? spec : b.validFrom.localeCompare(a.validFrom);
      })[0] ?? null;
  const stacked = base ? active.filter((r) => r.stack) : [];
  if (!base) return { amount: 0, pctBp: null, source: 'none', base: null, stacked: [] };

  const parts = [base, ...stacked];
  const amount = parts.reduce((a, r) => a + amountOf(r, total, nights), 0);
  const pctBp = parts.every((r) => r.model === 'percent') ? parts.reduce((a, r) => a + r.value, 0) : null;
  return { amount, pctBp, source: 'rule', base, stacked };
}
