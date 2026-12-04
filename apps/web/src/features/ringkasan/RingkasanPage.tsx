import { fmtDayMonth, formatJt, wibShort, wibTime } from '@bm/shared';
import { useNavigate } from '@tanstack/react-router';
import { useOverlays } from '../../app/overlays';
import { useAck, useMeta, useSummary } from '../../app/queries';
import { ErrorCard, Icon, LoadingCard } from '../../components/ui';
import { useI18n } from '../../i18n';
import { activityText } from '../../lib/labels';
import { SetupState } from '../pengaturan/SetupState';

const TONE_BG: Record<string, [string, string]> = {
  green: ['var(--accent-soft)', 'var(--accent-ink)'],
  amber: ['var(--amber-soft)', 'var(--amber-ink)'],
  red: ['var(--red-soft)', 'var(--red-ink)'],
  'red-2': ['var(--red-soft-2)', 'var(--red-ink-2)'],
  neutral: ['var(--chip)', 'var(--ink-2)'],
};

export function RingkasanPage() {
  const { data, error, refetch } = useSummary();
  const { t } = useI18n();
  const ov = useOverlays();
  const nav = useNavigate();
  const ack = useAck();
  const noRoomTypes = useMeta().data?.roomTypes.length === 0;

  if (error) return <ErrorCard error={error} onRetry={refetch} />;
  if (!data) return <LoadingCard what={t('nav.ringkasan.title')} />;
  if (noRoomTypes && data.activity.length === 0) return <SetupState />;

  const tn = data.tonight;
  const maxBar = Math.max(data.occupancy.quotaTotal, ...data.occupancy.days.map((d) => d.own + d.eazy), 1);

  return (
    <section className="section">
      <div className="kpis">
        <div className="card kpi lift">
          <div className="kpi-k">{t('sum.tonight')}</div>
          <div className="row" style={{ alignItems: 'baseline', gap: 6 }}>
            <span className="kpi-v">{tn.used}</span>
            <span className="muted" style={{ fontSize: 14 }}>
              {t('sum.tonightOf', { n: tn.quotaTotal })}
            </span>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            {tn.byType.map((x) => {
              const free = x.quota - x.used;
              return (
                <div key={x.roomTypeId} className="row small" style={{ gap: 8 }}>
                  <span style={{ width: 54 }}>{x.shortName}</span>
                  <span className="row grow" style={{ gap: 4 }}>
                    {Array.from({ length: Math.max(x.quota, 1) }, (_, j) => (
                      <span
                        key={j}
                        style={{
                          flex: 1,
                          height: 6,
                          borderRadius: 99,
                          background: j < x.used ? 'var(--accent)' : 'var(--dot-empty)',
                        }}
                      />
                    ))}
                  </span>
                  <span
                    style={{
                      width: 64,
                      textAlign: 'right',
                      color: free <= 0 ? 'var(--amber-ink-2)' : undefined,
                      fontWeight: free <= 0 ? 650 : 500,
                    }}
                  >
                    {free <= 0 ? t('sum.full') : t('sum.free', { n: free })}
                    {x.eazy ? ` +${x.eazy}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card kpi lift">
          <div className="kpi-k">{t('sum.checkin')}</div>
          <div className="kpi-v">{data.checkInsToday.count}</div>
          <div className="sub" style={{ marginTop: 0 }}>
            {data.checkInsToday.names.join(' · ') || t('sum.checkinNone')}
          </div>
        </div>

        <div className="card kpi lift">
          <div className="kpi-k">{t('sum.todo')}</div>
          <div
            className="kpi-v"
            style={{ color: data.pending.count ? 'var(--amber-text)' : 'var(--accent)' }}
          >
            {data.pending.count}
          </div>
          <button
            type="button"
            className="link-btn"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => nav({ to: '/antrean-eazy' })}
          >
            {data.pending.count ? t('sum.todoSome', { n: data.pending.count }) : t('sum.todoNone')}
          </button>
        </div>

        {data.month && (
          <div className="card kpi lift">
            <div className="kpi-k">{t('sum.net', { month: data.month.label })}</div>
            <div className="row" style={{ alignItems: 'baseline', gap: 6 }}>
              <span className="muted" style={{ fontSize: 14 }}>
                Rp
              </span>
              <span className="kpi-v">{formatJt(data.month.net)}</span>
            </div>
            <div className="sub" style={{ marginTop: 0 }}>
              {t('sum.netBreak', {
                gross: formatJt(data.month.gross),
                comm: formatJt(data.month.commission),
                eazy: formatJt(data.month.eazyCost),
              })}
            </div>
          </div>
        )}
      </div>

      <div className="split split-stretch">
        <div className="card col-3 stack" style={{ gap: 16 }}>
          <div className="row between" style={{ gap: 12 }}>
            <div>
              <h2 className="h2">{t('sum.occ14')}</h2>
              <div className="sub">
                {t('sum.occ14sub', {
                  from: fmtDayMonth(data.occupancy.from),
                  to: fmtDayMonth(data.occupancy.to),
                })}
              </div>
            </div>
            <div className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
              {t('sum.avg')} <strong style={{ color: 'var(--ink)' }}>{data.occupancy.avgPct}%</strong>
            </div>
          </div>
          <div
            style={{
              height: 170,
              display: 'grid',
              gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
              gap: 6,
              alignItems: 'end',
            }}
            role="img"
            aria-label={t('sum.occChart')}
          >
            {data.occupancy.days.map((d) => {
              const past = d.date < data.today;
              const today = d.date === data.today;
              return (
                <div
                  key={d.date}
                  style={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 11 }} className="muted">
                    {d.own + d.eazy}
                  </div>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 28,
                      height: '75%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                      gap: 2,
                    }}
                  >
                    {d.eazy > 0 && (
                      <div
                        style={{
                          height: `${(d.eazy / maxBar) * 100}%`,
                          borderRadius: 6,
                          background: 'var(--amber-bar)',
                        }}
                      />
                    )}
                    <div
                      style={{
                        height: `${(d.own / maxBar) * 100}%`,
                        minHeight: 4,
                        borderRadius: 8,
                        background: today ? 'var(--accent)' : past ? 'var(--bar-past)' : 'var(--accent-tint)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
              gap: 6,
              marginTop: -6,
            }}
          >
            {data.occupancy.days.map((d) => (
              <div
                key={d.date}
                style={{
                  textAlign: 'center',
                  fontSize: 11,
                  color: d.date === data.today ? 'var(--accent)' : 'var(--muted)',
                  fontWeight: d.date === data.today ? 650 : 500,
                }}
              >
                {Number(d.date.slice(8))}
              </div>
            ))}
          </div>
        </div>

        <div className="card col-2 stack">
          <div className="row between" style={{ marginBottom: 6 }}>
            <h2 className="h2">{t('sum.activity')}</h2>
            <button
              type="button"
              className="link-btn"
              style={{ minHeight: 44 }}
              onClick={() => nav({ to: '/notifikasi' })}
            >
              {t('sum.seeAll')}
            </button>
          </div>
          {data.activity.length === 0 && <div className="empty">{t('sum.noActivity')}</div>}
          {data.activity.map((a, i) => {
            const txt = activityText(t, a);
            const [bg, fg] = TONE_BG[txt.tone] ?? TONE_BG.neutral!;
            const hot = a.needsAck;
            return (
              <div
                key={a.id}
                className="row"
                style={{
                  gap: 12,
                  alignItems: 'flex-start',
                  padding: hot ? 12 : '12px 0',
                  margin: hot ? '0 -12px' : 0,
                  borderRadius: hot ? 16 : 0,
                  background: hot ? 'rgba(200,118,43,.08)' : undefined,
                  borderTop: !hot && i > 0 ? '1px solid var(--line)' : undefined,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    background: hot ? 'var(--amber-soft)' : bg,
                    color: hot ? 'var(--amber-ink-2)' : fg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flex: 'none',
                    fontSize: 12,
                    fontWeight: 650,
                  }}
                >
                  {hot ? <Icon name="plus" size={17} stroke={1.9} /> : txt.ini}
                </div>
                <div className="grow">
                  <button
                    type="button"
                    className="text-btn"
                    style={{ fontSize: 14 }}
                    onClick={() => ov.openBooking(a.bookingId)}
                  >
                    {txt.title}
                  </button>
                  <div className="sub">{txt.sub}</div>
                  {hot && (
                    <div className="row wrap" style={{ gap: 10, marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-xs lift"
                        disabled={ack.isPending}
                        onClick={() => ack.mutate(a.bookingId)}
                      >
                        {t('shell.markSeen')}
                      </button>
                      <span style={{ fontSize: 12, color: 'var(--amber-ink-2)' }}>
                        {t('sum.reminderActive')}
                      </span>
                    </div>
                  )}
                  {a.type === 'acknowledged' && a.acknowledgedAt && (
                    <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 6 }}>
                      {t('sum.seenAt', { time: wibTime(a.acknowledgedAt) })}
                    </div>
                  )}
                </div>
                <div className="small none">{wibShort(a.at, data.today)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
