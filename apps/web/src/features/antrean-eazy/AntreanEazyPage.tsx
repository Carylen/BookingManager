import { type EazyQueueDto, fmtRange, wibShort, wibTime } from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction, useCan, useMeta } from '../../app/queries';
import { Chip, ErrorCard, LoadingCard, StateCard, type Tone } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';
import { EAZY_TONE, eazyLabel, srcLabel, srcLower } from '../../lib/labels';

export function AntreanEazyPage() {
  const { data, error, refetch } = useQuery({
    queryKey: ['eazy'],
    queryFn: () => api.get<EazyQueueDto>('/eazy-jobs'),
    // Fast polling while RPA (simulated) is processing
    refetchInterval: (q) => (q.state.data?.summary.processing ? 1000 : 15_000),
  });
  const { t } = useI18n();
  const today = useMeta().data?.today ?? '';
  const ov = useOverlays();
  const nav = useNavigate();
  const flash = useFlash();
  const canSend = useCan('eazy.order.send');
  const send = useAction(
    (v: { bookingId: string; guest: string }) => api.post(`/bookings/${v.bookingId}/eazy`),
    (_r, v) => flash(t('eq.flashQueue', { name: v.guest })),
  );
  const manual = useAction(
    (jobId: string) => api.post(`/eazy-jobs/${jobId}/manual-done`, {}),
    () => flash(t('eq.flashManual')),
  );

  if (error) return <ErrorCard error={error} onRetry={refetch} />;
  if (!data) return <LoadingCard what={t('nav.eazy.title')} />;
  if (data.items.length === 0) {
    return (
      <StateCard
        kind="empty"
        title={t('empty.eazy.title')}
        body={t('empty.eazy.body')}
        action={{ label: t('empty.eazy.action'), onClick: () => nav({ to: '/travel-agent' }) }}
      />
    );
  }

  const sum: { label: string; n: number; tone: Tone }[] = [
    { label: t('eq.sum.draft'), n: data.summary.draft, tone: 'amber' },
    { label: t('eq.sum.manual'), n: data.summary.needsManual, tone: 'red' },
    { label: t('eq.sum.processing'), n: data.summary.processing, tone: 'blue' },
    { label: t('eq.sum.done'), n: data.summary.done, tone: 'green' },
  ];
  const lastRead = data.lastQuotaReadAt;

  return (
    <section className="section">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14 }}>
        {sum.map((s) => (
          <div key={s.label} className="card row between" style={{ padding: '16px 18px', gap: 10 }}>
            <Chip tone={s.tone}>{s.label}</Chip>
            <span style={{ fontSize: 26, fontWeight: 650, letterSpacing: '-0.02em' }}>{s.n}</span>
          </div>
        ))}
      </div>

      <div className="card row wrap" style={{ padding: '18px 22px', gap: 12 }}>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#2F8A6F', flex: 'none' }} />
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{t('eq.read')}</div>
          <div className="sub">
            {lastRead
              ? t('eq.readLast', {
                  when: `${wibShort(lastRead, today)} ${wibTime(lastRead).replace(':', '.')}`,
                })
              : t('eq.readNever')}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-soft"
          style={{ height: 40 }}
          onClick={() => nav({ to: '/rekonsiliasi' })}
        >
          {t('eq.seeRecon')}
        </button>
      </div>

      <div className="card stack">
        <h2 className="h2" style={{ marginBottom: 6 }}>
          {t('eq.title')}
        </h2>
        {data.items.length === 0 && <div className="empty">{t('eq.empty')}</div>}
        {data.items.map(({ job, booking: b }) => {
          const retry = job.status === 'needs_manual' || job.status === 'failed';
          const result =
            job.status === 'done'
              ? `${job.orderNo ?? t('eq.manualDone')}${job.kind === 'cancel' ? '' : ` · ${srcLabel(t, b.stockSource)}${job.roomNo ? ` · ${t('bd.roomNoVal', { no: job.roomNo })}` : ''}`}`
              : job.status === 'draft'
                ? t('eq.willUse', { src: srcLower(t, b.stockSource) })
                : '';
          const busy = job.status === 'queued' || job.status === 'running';
          return (
            <div key={job.id} className="row wrap list-item" style={{ gap: '12px 16px', padding: '16px 0' }}>
              <div style={{ flex: '2 1 240px', minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="text-btn"
                    style={{ fontSize: 14 }}
                    onClick={() => ov.openBooking(b.id)}
                  >
                    {b.guest} · {job.kind === 'cancel' ? t('eq.cancelOrder') : t('eq.makeOrder')}
                  </button>
                  <Chip tone="neutral" small>
                    {b.channelName}
                  </Chip>
                </div>
                <div className="sub" style={{ marginTop: 3 }}>
                  {b.roomTypeName} · {fmtRange(b.checkIn, b.checkOut)} · {t('common.nights', { n: b.nights })}
                </div>
                {retry && job.error && (
                  <div style={{ fontSize: 12, color: 'var(--red-ink-2)', marginTop: 4 }}>{job.error}</div>
                )}
              </div>
              <div style={{ flex: '1 1 160px', minWidth: 0, fontSize: 13, color: 'var(--ink-2)' }}>
                {result}
              </div>
              <Chip tone={EAZY_TONE[job.status]} dot pulse={busy}>
                {eazyLabel(t, job.status, job.kind)}
              </Chip>
              {canSend && (
                <div className="row none" style={{ gap: 8 }}>
                  {(job.status === 'draft' || retry) && (
                    <button
                      type="button"
                      className="btn btn-sm lift"
                      disabled={send.isPending}
                      onClick={() => send.mutate({ bookingId: b.id, guest: b.guest })}
                    >
                      {retry ? t('eq.retry') : t('eq.send')}
                    </button>
                  )}
                  {retry && (
                    <button
                      type="button"
                      className="btn btn-sm btn-soft"
                      disabled={manual.isPending}
                      onClick={() => manual.mutate(job.id)}
                    >
                      {t('eq.manualDone')}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
