import {
  type BookingDetailDto,
  type EazyVerifyDto,
  fmtRange,
  formatPct,
  formatRp,
  wibShort,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAck, useAction, useCan, useMeta } from '../../app/queries';
import { Chip, CloseButton } from '../../components/ui';
import { useI18n } from '../../i18n';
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

/** Right-side panel: booking detail + automation trail */
export function BookingDetailPanel() {
  const ov = useOverlays();
  const { t } = useI18n();
  const id = ov.booking;
  const { data: b } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => api.get<BookingDetailDto>(`/bookings/${id}`),
    enabled: !!id,
    // Poll fast while the simulated RPA is working
    refetchInterval: (q) =>
      q.state.data?.eazyJob && ['queued', 'running'].includes(q.state.data.eazyJob.status) ? 1000 : 15_000,
  });
  const open = !!id;

  return (
    <aside
      className={`panel glass${open ? ' on' : ''}`}
      aria-label={t('nav.booking.title')}
      aria-hidden={!open}
    >
      {open && b && b.id === id ? (
        <Detail b={b} onClose={ov.closeAll} />
      ) : open ? (
        <div className="empty">{t('common.loading')}</div>
      ) : null}
    </aside>
  );
}

function Detail({ b, onClose }: { b: BookingDetailDto; onClose: () => void }) {
  const { t } = useI18n();
  const flash = useFlash();
  const meta = useMeta().data;
  const today = meta?.today ?? '';
  const ack = useAck();
  const canSend = useCan('eazy.order.send');
  const [verify, setVerify] = useState<{ loading: boolean; data?: EazyVerifyDto }>({ loading: false });
  const runVerify = async () => {
    setVerify({ loading: true });
    try {
      setVerify({ loading: false, data: await api.get<EazyVerifyDto>(`/bookings/${b.id}/eazy/verify`) });
    } catch (e) {
      setVerify({ loading: false });
      flash(errMsg(e), true);
    }
  };
  const canManage = useCan('booking.manage');
  const send = useAction(
    () => api.post(`/bookings/${b.id}/eazy`),
    () => flash(t('bd.flashQueue', { name: b.guest.name })),
  );
  const setStatus = useAction(
    (status: 'in_house' | 'checked_out') => api.patch(`/bookings/${b.id}`, { version: b.version, status }),
    (_r, s) => flash(s === 'in_house' ? t('bd.flashInHouse') : t('bd.flashDone')),
  );

  const job = b.eazyJob;
  const isAgoda = b.channel.name === 'Agoda';
  const needAck = b.display === 'new';
  const eazyLine =
    job?.status === 'done'
      ? t('bd.eazyDone', { order: b.eazyOrderNo ?? job.orderNo ?? '—', src: srcLabel(t, b.stockSource) })
      : job?.status === 'draft'
        ? t('bd.eazyDraft', {
            src: srcLower(t, b.stockSource),
            cost: b.eazyCost ? t('bd.eazyDraftCost', { cost: formatRp(b.eazyCost) }) : '',
          })
        : job?.status === 'needs_manual' || job?.status === 'failed'
          ? (job.error ?? t('act.eazyFailSubDefault'))
          : job?.status === 'skipped'
            ? t('bd.eazySkipped')
            : job
              ? t('bd.eazyProcessing')
              : t('bd.eazyNone');
  const retry = job?.status === 'needs_manual' || job?.status === 'failed';
  const showSend = canSend && b.display !== 'cancelled' && (job?.status === 'draft' || retry);

  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div className="grow">
          <div className="mono small">
            {b.source === 'manual'
              ? t('bd.manualId', { id: b.externalId })
              : t('bd.channelId', { channel: b.channel.name, id: b.externalId })}
          </div>
          <div style={{ fontSize: 22, fontWeight: 650, letterSpacing: '-0.02em', marginTop: 4 }}>
            {b.guest.name}
          </div>
          <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
            <Chip tone={STATUS_TONE[b.display]}>{statusLabel(t, b.display)}</Chip>
            <Chip tone="neutral">{b.channel.name}</Chip>
          </div>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <div className="tile" style={{ gridColumn: '1 / -1', background: '#fff' }}>
          <div className="tile-k">{t('bd.type')}</div>
          <div className="tile-v">{b.roomType.name}</div>
        </div>
        <div className="tile" style={{ background: '#fff' }}>
          <div className="tile-k">{t('bd.dates')}</div>
          <div className="tile-v">{fmtRange(b.checkIn, b.checkOut)}</div>
        </div>
        <div className="tile" style={{ background: '#fff' }}>
          <div className="tile-k">{t('bd.duration')}</div>
          <div className="tile-v">{t('bd.durationVal', { n: b.nights, pax: b.pax })}</div>
        </div>
        <div className="tile" style={{ gridColumn: '1 / -1', background: '#fff' }}>
          <div className="tile-k">{t('bd.roomNo')}</div>
          <div className="tile-v" style={{ color: b.eazyRoomNo ? 'var(--ink)' : 'var(--faint)' }}>
            {b.eazyRoomNo
              ? t('bd.roomNoVal', { no: b.eazyRoomNo })
              : job?.status === 'done'
                ? t('bd.roomNoPending')
                : t('bd.roomNoWaiting')}
          </div>
        </div>
        {b.guestPhone && (
          <div className="tile" style={{ gridColumn: '1 / -1', background: '#fff' }}>
            <div className="tile-k">{t('bd.phone')}</div>
            <div className="tile-v">{b.guestPhone}</div>
          </div>
        )}
      </div>

      <div className="stack" style={{ background: '#fff', borderRadius: 16, padding: 14, gap: 10 }}>
        <div className="row between" style={{ gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t('bd.eazyTitle')}</span>
          {job && (
            <Chip
              tone={EAZY_TONE[job.status]}
              dot={job.status === 'queued' || job.status === 'running'}
              pulse
            >
              {eazyLabel(t, job.status, job.kind)}
            </Chip>
          )}
        </div>
        <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.5 }}>{eazyLine}</div>
        {showSend && (
          <button
            type="button"
            className="btn btn-sm lift"
            style={{ height: 40 }}
            disabled={send.isPending}
            onClick={() => send.mutate(undefined)}
          >
            {retry ? t('bd.retry') : t('bd.send')}
          </button>
        )}
        {canSend && meta?.eazyVerify && b.display !== 'cancelled' && (
          <button
            type="button"
            className="btn btn-sm btn-soft"
            style={{ height: 40 }}
            disabled={verify.loading}
            onClick={runVerify}
          >
            {verify.loading ? t('bd.eazyChecking') : t('bd.eazyCheck')}
          </button>
        )}
        {verify.data && (
          <div
            className="stack"
            style={{
              gap: 6,
              fontSize: 13,
              color: 'var(--ink-2)',
              background: 'var(--soft)',
              borderRadius: 12,
              padding: 12,
            }}
          >
            <div style={{ color: verify.data.bookable ? 'var(--accent-ink)' : 'var(--amber-ink)' }}>
              {verify.data.room
                ? verify.data.bookable
                  ? t('bd.eazyVerifyOk', {
                      name: verify.data.room.name,
                      price:
                        verify.data.room.memberPrice != null ? formatRp(verify.data.room.memberPrice) : '—',
                      avail: verify.data.room.available ?? '?',
                    })
                  : t('bd.eazyVerifyBlocked')
                : t('bd.eazyVerifyNoRoom')}
            </div>
            <div className="small">{t('bd.eazyTicketsLeft', { n: verify.data.quota.available })}</div>
            <div className="small">{t('bd.eazyManualNote')}</div>
            {verify.data.checkoutUrl && (
              <a
                href={verify.data.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 13, fontWeight: 550 }}
              >
                {t('bd.openEazyCheckout')} →
              </a>
            )}
          </div>
        )}
      </div>

      {b.total !== null && (
        <div
          className="stack"
          style={{ background: '#fff', borderRadius: 16, padding: 14, gap: 8, fontSize: 14 }}
        >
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
            <span style={{ fontWeight: 650, color: (b.net ?? 0) < 0 ? 'var(--red-ink-2)' : 'var(--ink)' }}>
              {money(t, b.net)}
            </span>
          </div>
          {(b.net ?? 0) < 0 && (
            <div style={{ fontSize: 12, color: 'var(--red-ink-2)', lineHeight: 1.5 }}>
              {t('bd.loss', { type: b.roomType.name })}
            </div>
          )}
        </div>
      )}

      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{t('bd.special')}</div>
        <div style={{ fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.5 }}>
          {b.specialRequest || t('bd.specialNone')}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{t('bd.trail')}</div>
        {b.events.map((e) => {
          const tx = eventText(t, e, b.channel.name);
          return (
            <div key={e.id} className="row" style={{ gap: 12, paddingBottom: 12, alignItems: 'flex-start' }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: tx.dot,
                  marginTop: 4,
                  flex: 'none',
                  boxShadow: '0 0 0 4px rgba(23,32,28,.04)',
                }}
              />
              <span className="grow" style={{ fontSize: 13, lineHeight: 1.45 }}>
                {tx.text}
              </span>
              <span className="mono small">{wibShort(e.at, today)}</span>
            </div>
          );
        })}
      </div>

      <div className="grow" />
      <div className="row wrap" style={{ gap: 8 }}>
        {needAck && (
          <button
            type="button"
            className="btn"
            style={{ flex: '1 1 140px' }}
            disabled={ack.isPending}
            onClick={() => ack.mutate(b.id)}
          >
            {t('bd.markSeen')}
          </button>
        )}
        {canManage && b.display === 'upcoming' && b.checkIn <= today && (
          <button
            type="button"
            className="btn btn-white"
            style={{ flex: '1 1 140px' }}
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate('in_house')}
          >
            {t('bd.markInHouse')}
          </button>
        )}
        {canManage && b.display === 'in_house' && (
          <button
            type="button"
            className="btn btn-white"
            style={{ flex: '1 1 140px' }}
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate('checked_out')}
          >
            {t('bd.markDone')}
          </button>
        )}
        {isAgoda && (
          <a
            href="https://ycs.agoda.com"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-white"
            style={{ flex: '1 1 140px', textDecoration: 'none' }}
          >
            {t('bd.openYcs')}
          </a>
        )}
      </div>
    </>
  );
}
