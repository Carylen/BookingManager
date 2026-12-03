import { type CommissionRuleDto, MONTHS_ID, formatPct, formatRp } from '@bm/shared';
import type { TFn } from '../../i18n';

export const ruleValue = (t: TFn, r: CommissionRuleDto) =>
  r.model === 'percent'
    ? `${r.stack ? '+' : ''}${formatPct(r.value)}`
    : r.model === 'fixed_per_booking'
      ? t('cm.comm.perBooking', { amount: formatRp(r.value) })
      : r.model === 'fixed_per_night'
        ? t('cm.comm.perNight', { amount: formatRp(r.value) })
        : t('cm.comm.netPerNight', { amount: formatRp(r.value) });

/** Card fact, e.g. "15% · +2% Des" or "17% from 2027" */
export function commissionHint(t: TFn, rules: CommissionRuleDto[], today: string) {
  const live = (r: CommissionRuleDto) => r.validFrom <= today && (r.validTo === null || today <= r.validTo);
  const base = rules.filter((r) => !r.stack && !r.roomTypeId && live(r)).at(-1);
  const stack = rules.filter((r) => r.stack && live(r));
  if (base) {
    const extra = stack.map(
      (s) => `${ruleValue(t, s)}${s.validTo ? ` ${MONTHS_ID[Number(s.validTo.slice(5, 7)) - 1]}` : ''}`,
    );
    return [ruleValue(t, base), ...extra].join(' · ');
  }
  const next = rules
    .filter((r) => !r.stack && r.validFrom > today)
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom))[0];
  if (next) return t('ta.comm.mulai', { v: ruleValue(t, next), year: next.validFrom.slice(0, 4) });
  return '0%';
}
