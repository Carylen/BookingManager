import {
  type PayableDto,
  type PayoutDto,
  fmtDayMonth,
  fmtRange,
  formatNumber,
  formatRp,
  parseRupiah,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useAction } from '../../app/queries';
import { Chip, ErrorCard, LoadingCard, StateCard, type Tone } from '../../components/ui';
import { type TFn, useI18n } from '../../i18n';
import { api } from '../../lib/api';

function payoutChip(t: TFn, p: PayoutDto): [Tone, string] {
  if (p.status === 'received') {
    const d = (p.received ?? 0) - p.expected;
    return d === 0 ? ['green', t('pay.recv.cocok')] : ['amber', t('pay.recv.diff', { amount: formatRp(d) })];
  }
  return p.status === 'due' ? ['neutral', t('pay.recv.due')] : ['neutral', t('pay.recv.open')];
}

export function PembayaranPage() {
  const payouts = useQuery({
    queryKey: ['payouts'],
    queryFn: () => api.get<{ items: PayoutDto[] }>('/payouts'),
  });
  const payables = useQuery({
    queryKey: ['payables'],
    queryFn: () => api.get<{ items: PayableDto[] }>('/payables'),
  });
  const { t } = useI18n();
  const flash = useFlash();
  const nav = useNavigate();
  const [receiving, setReceiving] = useState<{ id: string; amount: string } | null>(null);
  const receive = useAction(
    (v: { id: string; amount: number }) => api.post(`/payouts/${v.id}/receive`, { amount: v.amount }),
    () => {
      setReceiving(null);
      flash(t('pay.flashReceived'));
    },
  );
  const pay = useAction(
    (p: PayableDto) => api.post(`/payables/${p.id}/pay`),
    (_r, p) => flash(t('pay.flashPaid', { title: p.title, guest: p.booking ? ` ${p.booking.guest}` : '' })),
  );

  const err = payouts.error ?? payables.error;
  if (err)
    return (
      <ErrorCard
        error={err}
        onRetry={() => {
          payouts.refetch();
          payables.refetch();
        }}
      />
    );
  if (!payouts.data || !payables.data) return <LoadingCard what={t('nav.pembayaran.title')} />;
  if (payouts.data.items.length === 0 && payables.data.items.length === 0) {
    return (
      <StateCard
        kind="empty"
        title={t('empty.payments.title')}
        body={t('empty.payments.body')}
        action={{ label: t('empty.report.action'), onClick: () => nav({ to: '/booking' }) }}
      />
    );
  }

  const due = payouts.data.items.filter((p) => p.status === 'due');
  const diffs = payouts.data.items.filter((p) => p.status === 'received' && p.received !== p.expected);
  const eazyDebt = payables.data.items
    .filter((p) => p.kind === 'eazy_stock' && p.status !== 'paid')
    .reduce((a, p) => a + p.amount, 0);
  const diffSum = diffs.reduce((a, p) => a + (p.received ?? 0) - p.expected, 0);
  const sum = [
    {
      label: t('pay.sum.receivable'),
      value: formatRp(due.reduce((a, p) => a + p.expected, 0)),
      hint: due.length
        ? due
            .map(
              (p) =>
                `${p.channelName} ${fmtRange(p.periodFrom, p.periodTo)} · ${t('pay.dueOn', { date: fmtDayMonth(p.dueDate) })}`,
            )
            .join(' · ')
        : t('pay.sum.receivableHintNone'),
      color: 'var(--ink)',
    },
    {
      label: t('pay.sum.diff'),
      value: formatRp(diffSum),
      hint:
        diffs.map((p) => `${p.channelName} ${fmtRange(p.periodFrom, p.periodTo)}`).join(' · ') ||
        t('pay.sum.diffNone'),
      color: diffSum ? 'var(--red-ink)' : 'var(--ink)',
    },
    { label: t('pay.sum.debt'), value: formatRp(eazyDebt), hint: t('pay.sum.debtHint'), color: 'var(--ink)' },
  ];

  return (
    <section className="section">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
        {sum.map((k) => (
          <div key={k.label} className="card stack" style={{ padding: 18, gap: 8 }}>
            <div className="kpi-k">{k.label}</div>
            <div style={{ fontSize: 26, fontWeight: 650, letterSpacing: '-0.02em', color: k.color }}>
              {k.value}
            </div>
            <div className="small">{k.hint}</div>
          </div>
        ))}
      </div>

      <div className="card stack">
        <h2 className="h2" style={{ marginBottom: 4 }}>
          {t('pay.payouts')}
        </h2>
        <div className="sub" style={{ marginBottom: 8, marginTop: 0 }}>
          {t('pay.payoutsSub')}
        </div>
        {payouts.data.items.map((p) => {
          const [tone, label] = payoutChip(t, p);
          const open = receiving?.id === p.id;
          return (
            <div key={p.id} className="row wrap list-item" style={{ gap: '10px 16px', padding: '14px 0' }}>
              <div style={{ flex: '2 1 220px', minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  {p.channelName} · {fmtRange(p.periodFrom, p.periodTo, true)}
                </div>
                <div className="sub">
                  {t('pay.bookingCount', { n: p.bookingCount })} ·{' '}
                  {p.status === 'received'
                    ? t('pay.transferredOn', { date: fmtDayMonth(p.receivedAt!.slice(0, 10)) })
                    : p.status === 'due'
                      ? t('pay.dueOn', { date: fmtDayMonth(p.dueDate) })
                      : t('pay.running')}
                </div>
              </div>
              <div style={{ flex: '1 1 140px', fontSize: 13 }}>
                <div className="muted">{t('pay.expected')}</div>
                <div style={{ fontWeight: 600, marginTop: 2 }}>{formatRp(p.expected)}</div>
              </div>
              <div style={{ flex: '1 1 140px', fontSize: 13 }}>
                <div className="muted">{t('pay.received')}</div>
                <div
                  style={{
                    fontWeight: 600,
                    marginTop: 2,
                    color:
                      p.received == null
                        ? 'var(--faint)'
                        : p.received !== p.expected
                          ? 'var(--red-ink)'
                          : 'var(--ink)',
                  }}
                >
                  {p.received == null ? (p.status === 'open' ? '—' : t('pay.notYet')) : formatRp(p.received)}
                </div>
              </div>
              <Chip tone={tone}>{label}</Chip>
              {p.status === 'due' && !open && (
                <button
                  type="button"
                  className="btn btn-sm lift"
                  onClick={() => setReceiving({ id: p.id, amount: String(p.expected) })}
                >
                  {t('pay.markReceived')}
                </button>
              )}
              {open && (
                <div className="row wrap" style={{ gap: 8, flex: '1 1 100%' }}>
                  <label className="field" style={{ flex: '1 1 200px' }}>
                    {t('pay.receivedAmount')}
                    <input
                      className="fld"
                      inputMode="numeric"
                      value={formatNumber(parseRupiah(receiving.amount))}
                      onChange={(e) => setReceiving({ id: p.id, amount: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{ alignSelf: 'flex-end', height: 44 }}
                    onClick={() => setReceiving(null)}
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ alignSelf: 'flex-end', height: 44 }}
                    disabled={receive.isPending}
                    onClick={() => receive.mutate({ id: p.id, amount: parseRupiah(receiving.amount) })}
                  >
                    {t('common.save')}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="card stack">
        <h2 className="h2" style={{ marginBottom: 4 }}>
          {t('pay.debts')}
        </h2>
        <div className="sub" style={{ marginBottom: 8, marginTop: 0 }}>
          {t('pay.debtsSub')}
        </div>
        {payables.data.items.map((p) => {
          const b = p.booking;
          const zero = p.kind === 'commission' && p.amount === 0;
          const [tone, label]: [Tone, string] = zero
            ? ['grey', '—']
            : p.status === 'paid'
              ? ['green', t('pay.st.paid')]
              : p.status === 'pending'
                ? ['neutral', t('pay.st.pending')]
                : ['amber', t('pay.st.unpaid')];
          return (
            <div key={p.id} className="row wrap list-item" style={{ gap: '10px 16px', padding: '14px 0' }}>
              <div style={{ flex: '2 1 220px', minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  {p.title}
                  {b ? ` · ${b.guest}` : ''}
                </div>
                <div className="sub">
                  {b
                    ? `${b.roomTypeName} · ${fmtRange(b.checkIn, b.checkOut)} · ${b.eazyOrderNo ?? t('pay.waitOrder')}`
                    : (p.note ?? '')}
                </div>
              </div>
              <div style={{ flex: '1 1 140px', fontSize: 14, fontWeight: 600 }}>{formatRp(p.amount)}</div>
              <Chip tone={tone}>{label}</Chip>
              {p.status === 'unpaid' && !zero && (
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  disabled={pay.isPending}
                  onClick={() => pay.mutate(p)}
                >
                  {t('pay.markPaid')}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
