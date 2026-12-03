// Tone maps + text builders. Human text goes through t(); call sites pass the t from useT().
import {
  type ActivityDto,
  type BookingEventDto,
  type DisplayStatus,
  type EazyJobKind,
  type EazyJobStatus,
  type StockSource,
  fmtRange,
  formatPct,
  formatRp,
} from '@bm/shared';
import type { Tone } from '../components/ui';
import type { TFn } from '../i18n';
import type { MsgKey } from '../i18n/dict';

export const STATUS_TONE: Record<DisplayStatus, Tone> = {
  new: 'amber',
  upcoming: 'green',
  in_house: 'accent',
  done: 'done',
  cancelled: 'red-2',
};
export const statusLabel = (t: TFn, d: DisplayStatus) => t(`status.${d}` as MsgKey);

export const EAZY_TONE: Record<EazyJobStatus, Tone> = {
  done: 'green',
  draft: 'amber',
  queued: 'neutral',
  running: 'blue',
  needs_manual: 'red',
  failed: 'red',
  skipped: 'grey',
};
export const eazyLabel = (t: TFn, s: EazyJobStatus | null, kind: EazyJobKind | null) =>
  s === null
    ? t('eazy.none')
    : kind === 'cancel' && s === 'done'
      ? t('eazy.cancelled')
      : t(`eazy.${s}` as MsgKey);

export const srcLabel = (t: TFn, s: StockSource) => t(`src.${s}` as MsgKey);
export const srcLower = (t: TFn, s: StockSource) => t(`src.${s}.low` as MsgKey);

/** "Rizky P." — locale-independent */
export const shortName = (name: string) => {
  const [a, b] = name.split(' ');
  return a + (b ? ` ${b[0]}.` : '');
};
export const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export const money = (t: TFn, n: number | null | undefined) => (n == null ? t('common.none') : formatRp(n));

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' ? v : 0);

/** Automation trail line + dot color for the booking detail */
export function eventText(t: TFn, e: BookingEventDto, channelName: string): { text: string; dot: string } {
  const p = e.payload;
  const grey = '#C3CCC6';
  switch (e.type) {
    case 'email_received':
      return { text: t('ev.email_received', { channel: channelName }), dot: grey };
    case 'created':
      return p.via === 'manual'
        ? { text: t('ev.created.manual', { channel: str(p.channel) || channelName }), dot: grey }
        : {
            text: t('ev.created.email', {
              ver: p.ruleVersion ? t('ev.created.ver', { v: num(p.ruleVersion) }) : '',
            }),
            dot: grey,
          };
    case 'priced': {
      const pct = num(p.pctBp)
        ? t('ev.priced.pct', { pct: formatPct(num(p.pctBp)) })
        : t('ev.priced.pctZero');
      const src = srcLabel(t, (str(p.stockSource) || 'own_quota') as StockSource);
      return {
        text: t('ev.priced', {
          pct,
          src,
          cost: num(p.eazyCost) ? t('ev.priced.cost', { cost: formatRp(num(p.eazyCost)) }) : '',
        }),
        dot: grey,
      };
    }
    case 'notified':
      return { text: t('ev.notified'), dot: grey };
    case 'reminder_sent':
      return { text: t('ev.reminder_sent'), dot: 'var(--amber)' };
    case 'acknowledged':
      return { text: t('ev.acknowledged'), dot: 'var(--accent)' };
    case 'eazy_draft':
      return { text: t('ev.eazy_draft'), dot: 'var(--amber)' };
    case 'eazy_queued':
      return { text: p.retry ? t('ev.eazy_queued.retry') : t('ev.eazy_queued'), dot: '#8C968F' };
    case 'eazy_done':
      return { text: t('ev.eazy_done', { order: str(p.orderNo) }), dot: 'var(--accent)' };
    case 'eazy_needs_manual':
      return { text: t('ev.eazy_needs_manual', { error: str(p.error) }), dot: 'var(--red)' };
    case 'eazy_manual_done':
      return {
        text: t('ev.eazy_manual_done', {
          order: str(p.orderNo) ? t('ev.eazy_manual_done.order', { order: str(p.orderNo) }) : '',
        }),
        dot: 'var(--accent)',
      };
    case 'eazy_cancelled':
      return { text: t('ev.eazy_cancelled', { order: str(p.orderNo) }), dot: grey };
    case 'eazy_skipped':
      return { text: t('ev.eazy_skipped'), dot: grey };
    case 'stock_source_changed':
      return {
        text: t('ev.stock_source_changed', { src: srcLower(t, str(p.to) as StockSource) }),
        dot: 'var(--amber)',
      };
    case 'status_changed':
      return {
        text: t('ev.status_changed', { from: str(p.from), to: str(p.to) }),
        dot: str(p.to) === 'cancelled' ? 'var(--red)' : grey,
      };
    case 'notes_updated':
      return { text: t('ev.notes_updated'), dot: grey };
    default:
      return { text: e.type, dot: grey };
  }
}

/** Activity feed row text */
export function activityText(
  t: TFn,
  a: ActivityDto,
): { title: string; sub: string; ini: string; tone: Tone } {
  const range = fmtRange(a.checkIn, a.checkOut);
  const who = shortName(a.guest);
  if (a.needsAck || a.type === 'created') {
    const order = str(a.payload.orderNo);
    return {
      title: t('act.newBooking', { who, channel: a.channelName }),
      sub: t('act.newBookingSub', {
        type: a.roomTypeName,
        range,
        total: a.total != null ? ` · ${formatRp(a.total)}` : '',
        order: order ? t('act.newBookingOrder', { order }) : '',
      }),
      ini: initials(a.guest),
      tone: 'green',
    };
  }
  switch (a.type) {
    case 'eazy_done':
      return {
        title: t('act.eazyDone', { who }),
        sub: t('act.eazyDoneSub', {
          channel: a.channelName,
          type: a.roomTypeName,
          range,
          src: srcLower(t, a.stockSource),
        }),
        ini: 'EZ',
        tone: 'green',
      };
    case 'eazy_needs_manual':
      return {
        title: t('act.eazyFail', { who }),
        sub: t('act.eazyFailSub', { error: str(a.payload.error) || t('act.eazyFailSubDefault') }),
        ini: 'EZ',
        tone: 'red',
      };
    case 'eazy_draft':
      return {
        title: t('act.eazyDraft', { who }),
        sub: t('act.eazyDraftSub', {
          channel: a.channelName,
          type: a.roomTypeName,
          range,
          eazy: a.stockSource === 'eazy_stock' ? t('act.eazyDraftEazy') : '',
        }),
        ini: 'EZ',
        tone: 'amber',
      };
    case 'status_changed':
      return {
        title: str(a.payload.to) === 'cancelled' ? t('act.cancelled', { who }) : t('act.changed', { who }),
        sub: t('act.sub', { channel: a.channelName, type: a.roomTypeName, range }),
        ini: initials(a.guest),
        tone: 'red-2',
      };
    case 'acknowledged':
      return {
        title: t('act.seen', { who }),
        sub: t('act.sub', { channel: a.channelName, type: a.roomTypeName, range }),
        ini: initials(a.guest),
        tone: 'neutral',
      };
    default:
      return {
        title: `${who} · ${a.channelName}`,
        sub: t('act.sub', { channel: a.channelName, type: a.roomTypeName, range }),
        ini: initials(a.guest),
        tone: 'neutral',
      };
  }
}
