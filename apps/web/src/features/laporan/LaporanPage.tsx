import {
  MAX_CUSTOM_REPORT_DAYS,
  MONTHS_ID,
  type MetricPair,
  type ReportDto,
  type ReportPreset,
  addDays,
  addMonths,
  diffDays,
  fmtRange,
  formatJt,
  formatRb,
  startOfMonth,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useFlash } from '../../app/flash';
import { useMeta } from '../../app/queries';
import { ErrorCard, Icon, LoadingCard, Segmented, StateCard } from '../../components/ui';
import { type TFn, useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { api, qs } from '../../lib/api';

type Period = ReportPreset | 'custom';
const PERIODS: Period[] = ['this_month', 'last_month', 'last_30d', 'last_3m', 'this_year', 'custom'];

const sign = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '');

function Delta({ diff, text, goodUp = true }: { diff: number; text: string; goodUp?: boolean }) {
  const flat = diff === 0;
  const good = goodUp ? diff > 0 : diff < 0;
  const [bg, fg] = flat
    ? ['var(--chip)', 'var(--chip-ink)']
    : good
      ? ['#E1EEE8', 'var(--accent-ink)']
      : ['#F6E1DD', 'var(--red-ink)'];
  return (
    <span
      className="chip"
      style={{ height: 24, padding: '0 8px', background: bg, color: fg, gap: 4, fontWeight: 650 }}
    >
      <Icon name={flat ? 'flat' : diff > 0 ? 'up' : 'downArrow'} size={12} stroke={2.4} />
      {text}
    </span>
  );
}

const pct = (t: TFn, m: MetricPair) => {
  const x = m.comparison ? Math.round((m.current / m.comparison - 1) * 100) : m.current ? 100 : 0;
  return { diff: x, text: m.comparison || !m.current ? `${sign(x)}${Math.abs(x)}%` : t('rep.new') };
};

export function LaporanPage() {
  const { data: meta } = useMeta();
  const { t } = useI18n();
  const today = meta?.today ?? '';
  const flash = useFlash();
  const [period, setPeriod] = useState<Period>('this_month');
  const [compare, setCompare] = useState<'prev' | 'yoy'>('prev');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ from: '', to: '' });
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (today && !draft.from) setDraft({ from: addDays(today, -12), to: today });
  }, [today, draft.from]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const params =
    period === 'custom'
      ? custom
        ? { from: custom.from, to: custom.to, compare }
        : null
      : { preset: period, compare };
  const { data, error, refetch } = useQuery({
    queryKey: ['reports', params],
    queryFn: () => api.get<ReportDto>(`/reports${qs(params ?? {})}`),
    enabled: !!params,
    placeholderData: (prev) => prev,
  });

  const draftDays = draft.from && draft.to ? diffDays(draft.from, draft.to) + 1 : 0;
  const draftErr = !draft.from || !draft.to || draftDays < 1 || draftDays > MAX_CUSTOM_REPORT_DAYS;

  const presetRange = (p: Period) => {
    if (!today) return '';
    const m = startOfMonth(today);
    switch (p) {
      case 'this_month':
        return fmtRange(m, addDays(addMonths(m, 1), -1), true);
      case 'last_month': {
        const l = addMonths(m, -1);
        return fmtRange(l, addDays(m, -1), true);
      }
      case 'last_30d':
        return fmtRange(addDays(today, -29), today, true);
      case 'last_3m':
        return `${MONTHS_ID[Number(addMonths(m, -2).slice(5, 7)) - 1]} – ${MONTHS_ID[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
      case 'this_year':
        return `Jan – Des ${today.slice(0, 4)}`;
      default:
        return t('rep.customHint', { n: MAX_CUSTOM_REPORT_DAYS });
    }
  };
  const label = t(`rep.preset.${period}` as MsgKey);
  const shownRange = data
    ? `${fmtRange(data.period.from, data.period.to, true)}${period === 'custom' ? ` · ${t('common.days', { n: data.period.days })}` : ''}`
    : presetRange(period);
  const cmpLabel = data
    ? `${t('rep.vs', { range: fmtRange(data.comparison.from, data.comparison.to, true) })}${data.comparison.onTheBooksAt ? t('rep.vsBooks') : ''}`
    : '';

  return (
    <section className="section">
      <div className="row wrap between" style={{ gap: 12 }}>
        <div ref={menuRef} style={{ position: 'relative', zIndex: open ? 15 : 1 }}>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="glass row"
            style={{
              height: 52,
              minWidth: 'min(320px, 100%)',
              padding: '0 14px 0 16px',
              borderRadius: 16,
              gap: 12,
            }}
          >
            <Icon name="calendar" />
            <span className="grow" style={{ textAlign: 'left' }}>
              <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>
                {t('rep.periodLabel', { label })}
              </span>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 600, marginTop: 1 }}>
                {shownRange}
              </span>
            </span>
            <span
              style={{
                transition: 'transform .55s var(--ease)',
                transform: `rotate(${open ? 180 : 0}deg)`,
                display: 'inline-flex',
              }}
            >
              <Icon name="down" size={16} stroke={2} />
            </span>
          </button>
          {open && (
            <div
              role="group"
              tabIndex={-1}
              aria-label={t('rep.periodLabel', { label })}
              className="glass drop"
              style={{
                position: 'absolute',
                top: 60,
                left: 0,
                width: 'min(340px, calc(100vw - 40px))',
                borderRadius: 20,
                padding: 8,
                background: 'rgba(251,251,249,.94)',
                animationDuration: '.4s',
                animationDelay: '0s',
              }}
            >
              {PERIODS.map((p) => {
                const seld = p === period;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={seld}
                    className="row hover-row"
                    style={{
                      width: '100%',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 12,
                      textAlign: 'left',
                      background: seld ? 'var(--accent-wash)' : 'transparent',
                    }}
                    onClick={() => {
                      setPeriod(p);
                      setOpen(false);
                    }}
                  >
                    <span className="grow">
                      <span style={{ display: 'block', fontSize: 14, fontWeight: seld ? 600 : 500 }}>
                        {t(`rep.preset.${p}` as MsgKey)}
                      </span>
                      <span className="small" style={{ display: 'block', marginTop: 2 }}>
                        {presetRange(p)}
                      </span>
                    </span>
                    {seld && <Icon name="check" size={16} stroke={2.2} color="var(--accent)" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div style={{ flex: '0 1 320px' }}>
          <Segmented
            full
            label={t('rep.compare.prev')}
            value={compare}
            onChange={setCompare}
            options={[
              { value: 'prev', label: t('rep.compare.prev') },
              { value: 'yoy', label: t('rep.compare.yoy') },
            ]}
          />
        </div>
        {params && (
          <a
            className="btn btn-white lift"
            style={{ textDecoration: 'none', background: 'var(--surface)' }}
            href={`/api/reports/export.csv${qs(params)}`}
            download
          >
            {t('rep.export')}
          </a>
        )}
      </div>

      {period === 'custom' && (
        <div
          className="card row wrap drop"
          style={{ padding: 16, alignItems: 'flex-end', gap: 12, animationDelay: '0s' }}
        >
          <label className="field" style={{ flex: '1 1 150px' }}>
            {t('rep.from')}
            <input
              className="fld"
              type="date"
              value={draft.from}
              onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
            />
          </label>
          <label className="field" style={{ flex: '1 1 150px' }}>
            {t('rep.to')}
            <input
              className="fld"
              type="date"
              value={draft.to}
              onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
            />
          </label>
          <div
            role="status"
            className="row"
            style={{
              flex: '2 1 200px',
              minHeight: 44,
              fontSize: 13,
              color: draftErr ? 'var(--red-ink-2)' : 'var(--muted)',
            }}
          >
            {t('rep.daysChosen', { n: draftDays, max: MAX_CUSTOM_REPORT_DAYS })}
          </div>
          <button
            type="button"
            className="btn lift"
            disabled={draftErr}
            onClick={() => {
              setCustom({ ...draft });
              flash(t('rep.customApplied', { n: draftDays }));
            }}
          >
            {t('common.apply')}
          </button>
        </div>
      )}

      {error && <ErrorCard error={error} onRetry={refetch} />}
      {!data && !error && params && <LoadingCard what={t('nav.laporan.title')} />}
      {!params && <div className="card empty">{t('rep.pickApply')}</div>}
      {data && params && isEmptyReport(data) && <EmptyReport />}
      {data && params && !isEmptyReport(data) && (
        <ReportBody r={data} cmpLabel={cmpLabel} isMtd={period === 'this_month'} />
      )}
    </section>
  );
}

const isEmptyReport = (r: ReportDto) =>
  r.gross === 0 && r.bookings === 0 && r.metrics.cancellations.current === 0;

function EmptyReport() {
  const { t } = useI18n();
  const nav = useNavigate();
  return (
    <StateCard
      kind="empty"
      title={t('empty.report.title')}
      body={t('empty.report.body')}
      action={{ label: t('empty.report.action'), onClick: () => nav({ to: '/booking' }) }}
    />
  );
}

function ReportBody({ r, cmpLabel, isMtd }: { r: ReportDto; cmpLabel: string; isMtd: boolean }) {
  const { t } = useI18n();
  const m = r.metrics;
  const occPts = Math.round((m.occupancy.current - m.occupancy.comparison) * 100);
  const canc = m.cancellations.current - m.cancellations.comparison;
  const kpis = [
    {
      label: t('rep.kpi.net'),
      value: `Rp ${formatJt(m.net.current)}`,
      hint: t('rep.kpi.netHint'),
      d: pct(t, m.net),
      goodUp: true,
    },
    {
      label: t('rep.kpi.occ'),
      value: `${Math.round(m.occupancy.current * 100)}%`,
      hint: t('rep.kpi.occHint', { sold: r.nightsSold, cap: r.nightCapacity }),
      d: { diff: occPts, text: t('rep.kpi.occPts', { sign: sign(occPts), n: Math.abs(occPts) }) },
      goodUp: true,
    },
    {
      label: t('rep.kpi.adr'),
      value: formatRb(m.adr.current),
      hint: t('rep.kpi.adrHint'),
      d: pct(t, m.adr),
      goodUp: true,
    },
    {
      label: t('rep.kpi.revpar'),
      value: formatRb(m.revpar.current),
      hint: t('rep.kpi.revparHint'),
      d: pct(t, m.revpar),
      goodUp: true,
    },
    {
      label: t('rep.kpi.canc'),
      value: String(m.cancellations.current),
      hint: t('rep.kpi.cancHint', {
        n: m.cancellations.current,
        total: r.bookings + m.cancellations.current,
      }),
      d: { diff: canc, text: `${sign(canc)}${Math.abs(canc)}` },
      goodUp: false,
    },
  ];
  const totalNet = r.bySource.reduce((a, s) => a + Math.max(0, s.net), 0) || 1;
  const maxMonth = Math.max(...r.byMonth.map((x) => x.net), 1);
  const hiFrom = r.period.from.slice(0, 7);
  const hiTo = r.period.to.slice(0, 7);

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14 }}>
        {kpis.map((k) => (
          <div key={k.label} className="card stack" style={{ padding: 18, gap: 10 }}>
            <div className="kpi-k">{k.label}</div>
            <div style={{ fontSize: 28, fontWeight: 650, letterSpacing: '-0.03em' }}>{k.value}</div>
            <div className="row wrap" style={{ gap: 6 }}>
              <Delta diff={k.d.diff} text={k.d.text} goodUp={k.goodUp} />
              <span className="small">{cmpLabel}</span>
            </div>
            <div className="small">{k.hint}</div>
          </div>
        ))}
      </div>
      {isMtd && (
        <div className="small" style={{ marginTop: -8, lineHeight: 1.5 }}>
          {t('rep.mtdNote')}
        </div>
      )}

      <div className="card stack" style={{ gap: 14 }}>
        <div className="row wrap between" style={{ alignItems: 'baseline', gap: 8 }}>
          <h2 className="h2">{t('rep.sources')}</h2>
          <div className="muted" style={{ fontSize: 13 }}>
            {t('rep.sourcesBreak', {
              gross: formatJt(r.gross),
              comm: formatJt(-r.commission),
              eazy: formatJt(-r.eazyCost),
            })}
            <strong style={{ color: 'var(--ink)' }}>{formatJt(r.net)}</strong>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="row"
          style={{ height: 12, borderRadius: 99, overflow: 'hidden', gap: 3 }}
        >
          {r.bySource.map((s) => (
            <div
              key={s.channelId}
              style={{
                flex: `${Math.max(0, s.net) / totalNet} 1 0`,
                background: s.color,
                borderRadius: 99,
                height: '100%',
                transition: 'flex .55s var(--ease)',
              }}
            />
          ))}
        </div>
        <div className="scroll-x">
          <table className="tbl" style={{ minWidth: 520 }}>
            <thead>
              <tr>
                <th>{t('rep.src.channel')}</th>
                <th className="r">{t('rep.src.booking')}</th>
                <th className="r">{t('rep.src.gross')}</th>
                <th className="r">{t('rep.src.comm')}</th>
                <th className="r">{t('rep.src.eazy')}</th>
                <th className="r">{t('rep.src.net')}</th>
              </tr>
            </thead>
            <tbody>
              {r.bySource.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty">
                    {t('rep.src.empty')}
                  </td>
                </tr>
              )}
              {r.bySource.map((s) => (
                <tr key={s.channelId}>
                  <td style={{ fontWeight: 550 }}>
                    <span className="row" style={{ gap: 8 }}>
                      <span className="sq" style={{ background: s.color }} />
                      {s.name}
                    </span>
                  </td>
                  <td className="r">{s.bookings}</td>
                  <td className="r">{formatJt(s.gross)}</td>
                  <td className="r muted">{s.commission ? formatJt(-s.commission) : 'Rp 0'}</td>
                  <td className="r muted">{s.eazyCost ? formatJt(-s.eazyCost) : 'Rp 0'}</td>
                  <td className="r" style={{ fontWeight: 600 }}>
                    {formatJt(s.net)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="split split-stretch">
        <div className="card stack" style={{ flex: '3 1 420px', minWidth: 0, gap: 16 }}>
          <div>
            <h2 className="h2">{t('rep.byMonth', { year: r.period.to.slice(0, 4) })}</h2>
            <div className="sub">{t('rep.byMonthSub')}</div>
          </div>
          <div
            style={{
              height: 190,
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
              gap: 6,
              alignItems: 'end',
            }}
            role="img"
            aria-label={t('rep.byMonthChart')}
          >
            {r.byMonth.map((x, i) => {
              const hi = x.month >= hiFrom && x.month <= hiTo;
              return (
                <div
                  key={x.month}
                  style={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 10 }} className="muted">
                    {(Math.round(x.net / 1e5) / 10).toString().replace('.', ',')}
                  </div>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 30,
                      height: `${Math.max(2, (x.net / maxMonth) * 70)}%`,
                      borderRadius: 8,
                      background: hi ? 'var(--accent)' : 'var(--bar-grey)',
                      transition: 'background .4s',
                    }}
                  />
                  <div style={{ fontSize: 11 }} className="muted">
                    {MONTHS_ID[i]}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="card" style={{ flex: '2 1 320px', minWidth: 0 }}>
          <h2 className="h2" style={{ marginBottom: 12 }}>
            {t('rep.byType')}
          </h2>
          <div className="scroll-x">
            <table className="tbl" style={{ minWidth: 300 }}>
              <thead>
                <tr>
                  <th>{t('rep.byType.type')}</th>
                  <th className="r">{t('rep.byType.nights')}</th>
                  <th className="r">{t('rep.byType.occ')}</th>
                  <th className="r">{t('rep.byType.net')}</th>
                </tr>
              </thead>
              <tbody>
                {r.byRoomType.map((ty) => (
                  <tr key={ty.roomTypeId}>
                    <td style={{ fontWeight: 600 }}>{ty.name}</td>
                    <td className="r">{ty.nights}</td>
                    <td className="r">{ty.capacity ? Math.round((ty.nights / ty.capacity) * 100) : 0}%</td>
                    <td className="r" style={{ fontWeight: 600 }}>
                      {formatJt(ty.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
