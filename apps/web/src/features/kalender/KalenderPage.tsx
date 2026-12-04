import {
  type CalendarBookingDto,
  type CalendarDto,
  DAYS_ID,
  addDays,
  dayOfWeek,
  diffDays,
  fmtDayMonth,
  packLanes,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { type CSSProperties, useState } from 'react';
import { useOverlays } from '../../app/overlays';
import { POLL_MS, useCan, useMeta } from '../../app/queries';
import { ErrorCard, Icon, LoadingCard } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api, qs } from '../../lib/api';
import { shortName } from '../../lib/labels';
import { SetupState } from '../pengaturan/SetupState';

const DAYS = 14;

function barStyle(b: CalendarBookingDto, eazy: boolean): CSSProperties {
  if (eazy) return { background: '#fff', color: 'var(--amber-ink)', outline: '1.5px dashed var(--amber)' };
  switch (b.display) {
    case 'in_house':
      return { background: 'var(--accent)', color: '#fff' };
    case 'new':
      return { background: 'var(--amber-bar-soft)', color: 'var(--amber-ink)' };
    case 'done':
      return { background: '#E4E6E1', color: 'var(--chip-ink)' };
    default:
      return { background: 'var(--accent-tint)', color: 'var(--accent-ink)' };
  }
}

export function KalenderPage() {
  const { data: meta } = useMeta();
  const { t } = useI18n();
  const [shift, setShift] = useState(0);
  const from = meta ? addDays(meta.today, -2 + shift) : undefined;
  const { data, error, refetch } = useQuery({
    queryKey: ['calendar', from],
    queryFn: () => api.get<CalendarDto>(`/calendar${qs({ from, to: from && addDays(from, DAYS - 1) })}`),
    enabled: !!from,
    refetchInterval: POLL_MS,
    placeholderData: (prev) => prev,
  });
  const ov = useOverlays();
  const canManage = useCan('booking.manage');

  if (error) return <ErrorCard error={error} onRetry={refetch} />;
  if (!data) return <LoadingCard what={t('nav.kalender.title')} />;
  if (data.groups.length === 0) return <SetupState />;

  const col = (d: string) => diffDays(data.from, d);
  const cols = `repeat(${data.days.length}, minmax(0, 1fr))`;

  return (
    <section className="card stack" style={{ gap: 16 }}>
      <div className="row wrap between" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            aria-label={t('cal.prevWeek')}
            className="icon-btn"
            style={{ width: 44, height: 44, background: 'var(--soft)', color: 'var(--ink)' }}
            onClick={() => setShift((s) => s - 7)}
          >
            <Icon name="left" size={16} stroke={2} />
          </button>
          <button
            type="button"
            aria-label={t('cal.nextWeek')}
            className="icon-btn"
            style={{ width: 44, height: 44, background: 'var(--soft)', color: 'var(--ink)' }}
            onClick={() => setShift((s) => s + 7)}
          >
            <Icon name="right" size={16} stroke={2} />
          </button>
          <h2 className="h2" style={{ marginLeft: 8 }}>
            {fmtDayMonth(data.from)} – {fmtDayMonth(data.to)} {data.to.slice(0, 4)}
          </h2>
          {shift !== 0 && (
            <button type="button" className="link-btn" onClick={() => setShift(0)}>
              {t('cal.today')}
            </button>
          )}
        </div>
        <div className="legend">
          <span>
            <span className="sq" style={{ background: 'var(--accent)' }} />
            {t('cal.legend.in_house')}
          </span>
          <span>
            <span className="sq" style={{ background: 'var(--accent-tint)' }} />
            {t('cal.legend.upcoming')}
          </span>
          <span>
            <span className="sq" style={{ background: 'var(--amber-bar-soft)' }} />
            {t('cal.legend.new')}
          </span>
          <span>
            <span
              className="sq"
              style={{ background: '#fff', outline: '1.5px dashed var(--amber)', outlineOffset: -1 }}
            />
            {t('cal.legend.eazy')}
          </span>
        </div>
        <div className="small" style={{ flex: '1 1 100%' }}>
          {t('cal.hint', { manual: canManage ? t('cal.hintManual') : '' })}
        </div>
      </div>

      <div className="scroll-x" style={{ margin: '0 -6px', padding: '0 6px 6px' }}>
        <div className="stack" style={{ minWidth: 900, gap: 6 }}>
          <div style={{ display: 'grid', gridTemplateColumns: `120px ${cols}` }}>
            <div />
            {data.days.map((d) => {
              const today = d === data.today;
              return (
                <div key={d} style={{ textAlign: 'center', padding: '4px 0 8px' }}>
                  <div style={{ fontSize: 11, color: today ? 'var(--accent)' : 'var(--muted)' }}>
                    {DAYS_ID[dayOfWeek(d)]}
                  </div>
                  <div
                    style={{
                      margin: '4px auto 0',
                      width: 30,
                      height: 30,
                      borderRadius: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                      fontWeight: today ? 650 : 500,
                      background: today ? 'var(--accent)' : 'transparent',
                      color: today ? '#fff' : 'var(--ink)',
                    }}
                  >
                    {Number(d.slice(8))}
                  </div>
                </div>
              );
            })}
          </div>

          {data.groups.map((g) => {
            const own = g.bookings.filter((b) => b.stockSource === 'own_quota');
            const ez = g.bookings.filter((b) => b.stockSource === 'eazy_stock');
            const lanes = [
              ...packLanes(own, Math.max(0, ...g.quota)).map((l, j) => ({
                name: t('cal.lane.quota', { n: j + 1 }),
                eazy: false,
                items: l,
              })),
              ...packLanes(ez, 0).map((l) => ({ name: t('cal.lane.eazy'), eazy: true, items: l })),
            ];
            return (
              <div key={g.roomType.id} className="stack" style={{ gap: 6, paddingTop: 10 }}>
                <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 650 }}>{g.roomType.name}</span>
                  <span className="small">
                    {g.validTo
                      ? t('cal.quotaMeta', {
                          n: g.quota[col(data.today)] ?? g.quota[0] ?? 0,
                          to: `${fmtDayMonth(g.validTo)} ${g.validTo.slice(0, 4)}`,
                        })
                      : t('cal.quotaMetaNoTo', { n: g.quota[col(data.today)] ?? g.quota[0] ?? 0 })}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: `120px ${cols}`, alignItems: 'center' }}>
                  <div className="small">{t('cal.remaining')}</div>
                  {g.free.map((f, i) => {
                    const x = g.eazyCount[i]!;
                    const full = f <= 0;
                    return (
                      <div
                        key={data.days[i]}
                        style={{
                          margin: '0 3px',
                          height: 24,
                          borderRadius: 8,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                          fontSize: 12,
                          background: full ? 'var(--amber-soft)' : 'transparent',
                          color: full ? 'var(--amber-ink-2)' : 'var(--ink-2)',
                          fontWeight: full ? 650 : 500,
                        }}
                      >
                        {Math.max(0, f)}
                        {x > 0 && <span style={{ fontSize: 10, color: 'var(--amber-text)' }}>+{x} Eazy</span>}
                      </div>
                    );
                  })}
                </div>
                {lanes.map((lane, li) => (
                  <div
                    key={li}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '120px minmax(0, 1fr)',
                      alignItems: 'center',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 550,
                        paddingLeft: 10,
                        color: lane.eazy ? 'var(--amber-text)' : 'var(--ink)',
                      }}
                    >
                      {lane.name}
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: cols,
                        height: 56,
                        borderRadius: 14,
                        background: lane.eazy ? 'var(--amber-wash)' : '#F4F5F1',
                        overflow: 'hidden',
                      }}
                    >
                      {data.days.map((d, i) => {
                        const off = lane.eazy || d < data.today || !canManage;
                        const weekend = dayOfWeek(d) === 0 || dayOfWeek(d) === 6;
                        return (
                          <button
                            key={d}
                            type="button"
                            className="cell"
                            disabled={off}
                            aria-label={
                              lane.eazy
                                ? t('cal.eazyCell', { date: fmtDayMonth(d) })
                                : t('cal.manualCell', { type: g.roomType.name, date: fmtDayMonth(d) })
                            }
                            style={{
                              gridRow: 1,
                              gridColumn: i + 1,
                              background: lane.eazy
                                ? 'transparent'
                                : d === data.today
                                  ? 'var(--accent-wash)'
                                  : weekend
                                    ? 'rgba(23,32,28,.025)'
                                    : 'transparent',
                            }}
                            onClick={() =>
                              ov.openManual({
                                roomTypeId: g.roomType.id,
                                checkIn: d,
                                checkOut: addDays(d, 1),
                              })
                            }
                          />
                        );
                      })}
                      {lane.items.map((b) => {
                        const s = Math.max(0, col(b.checkIn));
                        const e = Math.min(data.days.length, col(b.checkOut));
                        if (e <= s) return null;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            className="lift"
                            onClick={() => ov.openBooking(b.id)}
                            title={`${b.guest} · ${fmtDayMonth(b.checkIn)} – ${fmtDayMonth(b.checkOut)}`}
                            style={{
                              gridRow: 1,
                              gridColumn: `${s + 1} / span ${e - s}`,
                              margin: '6px 3px',
                              borderRadius: 11,
                              outlineOffset: -1.5,
                              fontSize: 12,
                              fontWeight: 600,
                              textAlign: 'left',
                              padding: '0 10px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              position: 'relative',
                              zIndex: 1,
                              boxShadow: '0 1px 2px rgba(23,32,28,.08)',
                              ...barStyle(b, lane.eazy),
                            }}
                          >
                            {shortName(b.guest)}
                            {b.display === 'new' ? t('cal.barNew') : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
