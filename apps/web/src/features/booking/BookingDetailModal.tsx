import {
  type BookingDetailDto,
  type EazyVerifyDto,
  fmtRange,
  formatPct,
  formatRp,
  wibShort,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAck, useAction, useCan, useMeta } from '../../app/queries';
import { Chip, CloseButton, Modal } from '../../components/ui';
import { type TFn, useI18n } from '../../i18n';
import { api, errMsg } from '../../lib/api';
import {
  EAZY_TONE,
  STATUS_TONE,
  eazyLabel,
  eventText,
  money,
  srcLabel,
  srcLower,
  statusLabel,
} from '../../lib/labels';

const isRpaBusy = (b?: BookingDetailDto) =>
  !!b?.eazyJob && (b.eazyJob.status === 'queued' || b.eazyJob.status === 'running');

export function BookingDetailModal() {
  const ov = useOverlays();
  const { t } = useI18n();
  const id = ov.booking;
  const { data: b } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => api.get<BookingDetailDto>(`/bookings/${id}`),
    enabled: !!id,
    refetchInterval: (q) => (isRpaBusy(q.state.data) ? 1000 : 15_000),
  });

  return (
    <Modal open={!!id} onClose={ov.closeAll} label={t('bd.title')} width={980}>
      {b && b.id === id ? (
        <Detail b={b} onClose={ov.closeAll} />
      ) : (
        <div className="empty">{t('common.loading')}</div>
      )}
    </Modal>
  );
}

function Detail({ b, onClose }: { b: BookingDetailDto; onClose: () => void }) {
  const { t } = useI18n();
  const today = useMeta().data?.today ?? '';
  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div className="grow">
          <div className="mono small">
            {b.source === 'manual'
              ? t('bd.manualId', { id: b.externalId })
              : t('bd.channelId', { channel: b.channel.name, id: b.externalId })}
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 650, letterSpacing: '-0.02em', marginTop: 4 }}>
            {b.guest.name}
          </h2>
          <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
            <Chip tone={STATUS_TONE[b.display]}>{statusLabel(t, b.display)}</Chip>
            <Chip tone="neutral">{b.channel.name}</Chip>
          </div>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div className="row wrap" style={{ gap: 18, alignItems: 'flex-start' }}>
        <div className="stack" style={{ flex: '1 1 400px', minWidth: 0, gap: 14 }}>
          <StayTiles b={b} />
          <EazyCard b={b} />
          {b.total !== null && <MoneyCard b={b} />}
        </div>
        <div className="stack" style={{ flex: '1 1 320px', minWidth: 0, gap: 16 }}>
          <section>
            <h3 className="detail-h">{t('bd.special')}</h3>
            <p className="detail-p">{b.specialRequest || t('bd.specialNone')}</p>
          </section>
          <section>
            <h3 className="detail-h">{t('bd.trail')}</h3>
            {b.events.map((e) => {
              const tx = eventText(t, e, b.channel.name);
              return (
                <div
                  key={e.id}
                  className="row"
                  style={{ gap: 12, paddingBottom: 12, alignItems: 'flex-start' }}
                >
                  <span className="trail-dot" style={{ background: tx.dot }} />
                  <span className="grow" style={{ fontSize: 13, lineHeight: 1.45 }}>
                    {tx.text}
                  </span>
                  <span className="mono small">{wibShort(e.at, today)}</span>
                </div>
              );
            })}
          </section>
        </div>
      </div>

      <Actions b={b} today={today} />
    </>
  );
}

function Tile({
  label,
  wide,
  muted,
  children,
}: { label: string; wide?: boolean; muted?: boolean; children: ReactNode }) {
  return (
    <div className="tile" style={{ background: '#fff', gridColumn: wide ? '1 / -1' : undefined }}>
      <div className="tile-k">{label}</div>
      <div className="tile-v" style={muted ? { color: 'var(--faint)' } : undefined}>
        {children}
      </div>
    </div>
  );
}

function StayTiles({ b }: { b: BookingDetailDto }) {
  const { t } = useI18n();
  const roomNo = b.eazyRoomNo
    ? t('bd.roomNoVal', { no: b.eazyRoomNo })
    : b.eazyJob?.status === 'done'
      ? t('bd.roomNoPending')
      : t('bd.roomNoWaiting');
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
      <Tile label={t('bd.type')} wide>
        {b.roomType.name}
      </Tile>
      <Tile label={t('bd.dates')}>{fmtRange(b.checkIn, b.checkOut)}</Tile>
      <Tile label={t('bd.duration')}>{t('bd.durationVal', { n: b.nights, pax: b.pax })}</Tile>
      <Tile label={t('bd.roomNo')} wide muted={!b.eazyRoomNo}>
        {roomNo}
      </Tile>
      {b.guestPhone && (
        <Tile label={t('bd.phone')} wide>
          {b.guestPhone}
        </Tile>
      )}
    </div>
  );
}

function eazyLine(t: TFn, b: BookingDetailDto) {
  const job = b.eazyJob;
  if (!job) return t('bd.eazyNone');
  switch (job.status) {
    case 'done':
      return t('bd.eazyDone', {
        order: b.eazyOrderNo ?? job.orderNo ?? '—',
        src: srcLabel(t, b.stockSource),
      });
    case 'draft':
      return t('bd.eazyDraft', {
        src: srcLower(t, b.stockSource),
        cost: b.eazyCost ? t('bd.eazyDraftCost', { cost: formatRp(b.eazyCost) }) : '',
      });
    case 'needs_manual':
    case 'failed':
      return job.error ?? t('act.eazyFailSubDefault');
    case 'skipped':
      return t('bd.eazySkipped');
    default:
      return t('bd.eazyProcessing');
  }
}

function EazyCard({ b }: { b: BookingDetailDto }) {
  const { t } = useI18n();
  const flash = useFlash();
  const eazyVerify = useMeta().data?.eazyVerify;
  const canSend = useCan('eazy.order.send');
  const [verify, setVerify] = useState<{ loading: boolean; data?: EazyVerifyDto }>({ loading: false });
  const send = useAction(
    () => api.post(`/bookings/${b.id}/eazy`),
    () => flash(t('bd.flashQueue', { name: b.guest.name })),
  );

  const job = b.eazyJob;
  const retry = job?.status === 'needs_manual' || job?.status === 'failed';
  const active = canSend && b.display !== 'cancelled';

  const runVerify = async () => {
    setVerify({ loading: true });
    try {
      setVerify({ loading: false, data: await api.get<EazyVerifyDto>(`/bookings/${b.id}/eazy/verify`) });
    } catch (e) {
      setVerify({ loading: false });
      flash(errMsg(e), true);
    }
  };

  return (
    <div className="stack detail-card" style={{ gap: 10 }}>
      <div className="row between" style={{ gap: 10 }}>
        <h3 className="detail-h" style={{ margin: 0 }}>
          {t('bd.eazyTitle')}
        </h3>
        {job && (
          <Chip tone={EAZY_TONE[job.status]} dot={isRpaBusy(b)} pulse>
            {eazyLabel(t, job.status, job.kind)}
          </Chip>
        )}
      </div>
      <p className="detail-p" style={{ fontSize: 13 }}>
        {eazyLine(t, b)}
      </p>
      {active && (job?.status === 'draft' || retry) && (
        <button
          type="button"
          className="btn btn-sm lift"
          disabled={send.isPending}
          onClick={() => send.mutate(undefined)}
        >
          {retry ? t('bd.retry') : t('bd.send')}
        </button>
      )}
      {active && eazyVerify && (
        <button type="button" className="btn btn-sm btn-soft" disabled={verify.loading} onClick={runVerify}>
          {verify.loading ? t('bd.eazyChecking') : t('bd.eazyCheck')}
        </button>
      )}
      {verify.data && <VerifyResult v={verify.data} />}
    </div>
  );
}

function VerifyResult({ v }: { v: EazyVerifyDto }) {
  const { t } = useI18n();
  const summary = !v.room
    ? t('bd.eazyVerifyNoRoom')
    : v.bookable
      ? t('bd.eazyVerifyOk', {
          name: v.room.name,
          price: v.room.memberPrice != null ? formatRp(v.room.memberPrice) : '—',
          avail: v.room.available ?? '?',
        })
      : t('bd.eazyVerifyBlocked');
  return (
    <div
      className="stack"
      style={{ gap: 6, fontSize: 13, background: 'var(--soft)', borderRadius: 12, padding: 12 }}
    >
      <div style={{ color: v.bookable ? 'var(--accent-ink)' : 'var(--amber-ink)' }}>{summary}</div>
      <div className="small">{t('bd.eazyTicketsLeft', { n: v.quota.available })}</div>
      <div className="small">{t('bd.eazyManualNote')}</div>
      {v.checkoutUrl && (
        <a href={v.checkoutUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 550 }}>
          {t('bd.openEazyCheckout')} →
        </a>
      )}
    </div>
  );
}

function MoneyCard({ b }: { b: BookingDetailDto }) {
  const { t } = useI18n();
  const loss = (b.net ?? 0) < 0;
  return (
    <div className="stack detail-card" style={{ gap: 8, fontSize: 14 }}>
      <div className="row between">
        <span className="muted">{t('bd.total')}</span>
        <span style={{ fontWeight: 550 }}>{money(t, b.total)}</span>
      </div>
      <div className="row between">
        <span className="muted">
          {b.commission
            ? t('bd.commission', {
                channel: b.channel.name,
                pct: b.commissionPctBp ? ` (${formatPct(b.commissionPctBp)})` : '',
              })
            : t('bd.commissionDirect')}
        </span>
        <span>{b.commission ? formatRp(-b.commission) : 'Rp 0'}</span>
      </div>
      <div className="row between">
        <span className="muted">{t('bd.eazyCost')}</span>
        <span>{b.eazyCost ? formatRp(-b.eazyCost) : 'Rp 0'}</span>
      </div>
      <div className="row between" style={{ paddingTop: 8, borderTop: '1px solid var(--line)' }}>
        <span style={{ fontWeight: 600 }}>{t('bd.net')}</span>
        <span style={{ fontWeight: 650, color: loss ? 'var(--red-ink-2)' : 'var(--ink)' }}>
          {money(t, b.net)}
        </span>
      </div>
      {loss && (
        <p className="detail-p" style={{ fontSize: 12, color: 'var(--red-ink-2)' }}>
          {t('bd.loss', { type: b.roomType.name })}
        </p>
      )}
    </div>
  );
}

function Actions({ b, today }: { b: BookingDetailDto; today: string }) {
  const { t } = useI18n();
  const flash = useFlash();
  const ack = useAck();
  const canManage = useCan('booking.manage');
  const setStatus = useAction(
    (status: 'in_house' | 'checked_out') => api.patch(`/bookings/${b.id}`, { version: b.version, status }),
    (_r, s) => flash(s === 'in_house' ? t('bd.flashInHouse') : t('bd.flashDone')),
  );
  const canCheckIn = canManage && b.display === 'upcoming' && b.checkIn <= today;
  const canCheckOut = canManage && b.display === 'in_house';

  return (
    <div className="mfoot wrap">
      {b.source === 'agoda' && (
        <a href="https://ycs.agoda.com" target="_blank" rel="noopener noreferrer" className="btn btn-white">
          {t('bd.openYcs')}
        </a>
      )}
      {canCheckIn && (
        <button
          type="button"
          className="btn btn-white"
          disabled={setStatus.isPending}
          onClick={() => setStatus.mutate('in_house')}
        >
          {t('bd.markInHouse')}
        </button>
      )}
      {canCheckOut && (
        <button
          type="button"
          className="btn btn-white"
          disabled={setStatus.isPending}
          onClick={() => setStatus.mutate('checked_out')}
        >
          {t('bd.markDone')}
        </button>
      )}
      {b.display === 'new' && (
        <button type="button" className="btn" disabled={ack.isPending} onClick={() => ack.mutate(b.id)}>
          {t('bd.markSeen')}
        </button>
      )}
    </div>
  );
}
