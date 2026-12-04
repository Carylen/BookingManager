import {
  DAYS_ID,
  type ReconDto,
  type ReconIssue,
  type ReconSystem,
  dayOfWeek,
  fmtDayMonth,
  fmtLongDate,
  wibTime,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useFlash } from '../../app/flash';
import { POLL_MS, useAction, useCan } from '../../app/queries';
import { Chip, ErrorCard, LoadingCard, type Tone } from '../../components/ui';
import { type TFn, useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { api } from '../../lib/api';
import { SetupState } from '../pengaturan/SetupState';

type Entry = { roomTypeId: string; night: string; system: ReconSystem; value: number };
const ISSUE_TONE: Record<ReconIssue['kind'], Tone> = {
  overbooking: 'red',
  eazy_diff: 'red',
  unsold: 'amber',
};
const ISSUE_BTN: Record<ReconIssue['kind'], MsgKey> = {
  overbooking: 'rk.btn.adjusted',
  eazy_diff: 'rk.btn.handled',
  unsold: 'rk.btn.adjusted',
};

export function RekonsiliasiPage() {
  const { data, error, refetch } = useQuery({
    queryKey: ['recon'],
    queryFn: () => api.get<ReconDto>('/reconciliation'),
    refetchInterval: POLL_MS,
  });
  const { t } = useI18n();
  const canEdit = useCan('booking.manage');
  const flash = useFlash();
  const save = useAction((entries: Entry[]) => api.put('/reconciliation/entries', entries));
  const checked = useAction(
    () => api.post('/reconciliation/checked'),
    () => flash(data?.issues.length ? t('rk.flashSome', { n: data.issues.length }) : t('rk.flashDone')),
  );

  if (error) return <ErrorCard error={error} onRetry={refetch} />;
  if (!data) return <LoadingCard what={t('nav.rekonsiliasi.title')} />;
  if (data.groups.length === 0) return <SetupState title="empty.recon.title" body="empty.recon.body" />;

  const typeName = new Map(data.groups.map((g) => [g.roomType.id, g.roomType.name]));
  const crit = data.issues.filter((i) => i.kind !== 'unsold').length;
  const n = data.issues.length;
  const headColor = crit ? 'var(--red-ink)' : n ? 'var(--amber-ink)' : 'var(--accent)';
  const cols = `150px repeat(${data.nights.length}, minmax(0, 1fr))`;

  const action = (x: ReconIssue) => {
    const where = x.system === 'ycs' ? t('rk.ycs') : t('rk.eazyName');
    const ty = typeName.get(x.roomTypeId) ?? '';
    if (x.kind === 'eazy_diff')
      return {
        act: t('rk.checkEazy', { type: ty, date: fmtDayMonth(x.night) }),
        msg: t('rk.eazyRecords', { v: x.value, bm: x.bookingManager }),
      };
    return {
      act:
        x.diff > 0
          ? t('rk.reduce', { n: x.diff, type: ty, where, date: fmtDayMonth(x.night) })
          : t('rk.add', { n: -x.diff, type: ty, where, date: fmtDayMonth(x.night) }),
      msg: t('rk.ycsOpens', { v: x.value, bm: x.bookingManager }),
    };
  };
  const lastChecked = (tt: TFn) =>
    data.lastCheckedAt
      ? tt('rk.lastChecked', {
          when: `${fmtLongDate(data.lastCheckedAt.slice(0, 10)).split(', ')[1]} · ${wibTime(data.lastCheckedAt).replace(':', '.')}`,
        })
      : tt('rk.lastCheckedNever');

  return (
    <section className="section">
      <div className="split split-stretch">
        <div className="card col-2 stack" style={{ gap: 14 }}>
          <div className="kpi-k">
            {t('rk.statusRange', { from: fmtDayMonth(data.from), to: fmtDayMonth(data.to) })}
          </div>
          <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
            <span className="kpi-v" style={{ color: headColor }}>
              {n === 0 ? t('rk.match') : n}
            </span>
            <span className="muted" style={{ fontSize: 14 }}>
              {n === 0 ? t('rk.allSame') : crit ? t('rk.diffCrit', { n: crit }) : t('rk.diff')}
            </span>
          </div>
          <div className="sub" style={{ marginTop: 0 }}>
            {t('rk.intro')}
          </div>
          <div className="grow" />
          <div className="row wrap" style={{ gap: 10 }}>
            {canEdit && (
              <button
                type="button"
                className="btn lift"
                disabled={checked.isPending}
                onClick={() => checked.mutate(undefined)}
              >
                {t('rk.markChecked')}
              </button>
            )}
            <span className="small">{lastChecked(t)}</span>
          </div>
        </div>
        <div className="card col-3 stack">
          <h2 className="h2" style={{ marginBottom: 6 }}>
            {t('rk.needAdjust')}
          </h2>
          {n === 0 && (
            <div className="empty" style={{ color: 'var(--accent)' }}>
              {t('rk.allMatch')}
            </div>
          )}
          {data.issues.map((x) => {
            const a = action(x);
            return (
              <div
                key={`${x.system}|${x.roomTypeId}|${x.night}`}
                className="row wrap list-item"
                style={{ gap: 12, padding: '14px 0' }}
              >
                <Chip tone={ISSUE_TONE[x.kind]} small>
                  {t(`rk.issue.${x.kind}` as MsgKey)}
                </Chip>
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{a.act}</div>
                  <div className="sub">{a.msg}</div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    disabled={save.isPending}
                    onClick={() =>
                      save.mutate([
                        {
                          roomTypeId: x.roomTypeId,
                          night: x.night,
                          system: x.system,
                          value: x.bookingManager,
                        },
                      ])
                    }
                  >
                    {t(ISSUE_BTN[x.kind])}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card stack" style={{ gap: 14 }}>
        <div className="row wrap between" style={{ gap: 12 }}>
          <h2 className="h2">{t('rk.perNight')}</h2>
          <div className="legend">
            <span>
              <span className="sq" style={{ background: 'var(--red-soft)' }} />
              {t('rk.legend.more')}
            </span>
            <span>
              <span className="sq" style={{ background: 'var(--amber-soft)' }} />
              {t('rk.legend.less')}
            </span>
          </div>
        </div>
        <div className="scroll-x" style={{ margin: '0 -6px', padding: '0 6px 6px' }}>
          <div className="stack" style={{ minWidth: 860, gap: 4 }}>
            <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4 }}>
              <div />
              {data.nights.map((d, i) => (
                <div key={d} style={{ textAlign: 'center', paddingBottom: 6 }}>
                  <div className="small" style={{ fontSize: 11 }}>
                    {DAYS_ID[dayOfWeek(d)]}
                  </div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: i === 0 ? 650 : 500,
                      color: i === 0 ? 'var(--accent)' : 'var(--ink)',
                    }}
                  >
                    {Number(d.slice(8))}
                  </div>
                </div>
              ))}
            </div>
            {data.groups.map((g) => (
              <div key={g.roomType.id} className="stack list-item" style={{ gap: 4, padding: '10px 0' }}>
                <div style={{ fontSize: 14, fontWeight: 650, paddingBottom: 2 }}>
                  {g.roomType.name}{' '}
                  <span className="small" style={{ fontWeight: 400 }}>
                    · {t('common.quota')} {g.quota}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, alignItems: 'center' }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{t('rk.row.bm')}</div>
                  {g.cells.map((c) => (
                    <div
                      key={c.night}
                      style={{
                        height: 36,
                        borderRadius: 10,
                        background: '#EEF4F1',
                        color: 'var(--accent-ink)',
                        fontSize: 14,
                        fontWeight: 650,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {c.bookingManager}
                    </div>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, alignItems: 'center' }}>
                  <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{t('rk.row.ycs')}</div>
                  {g.cells.map((c) => {
                    const v = c.ycs ?? c.bookingManager;
                    const over = v > c.bookingManager;
                    const under = v < c.bookingManager;
                    return (
                      <input
                        // Re-mount when server value changes so the field shows saved data
                        key={`${c.night}-${c.ycs}`}
                        type="number"
                        min={0}
                        inputMode="numeric"
                        aria-label={t('rk.ycsInput', { type: g.roomType.name, date: fmtDayMonth(c.night) })}
                        defaultValue={v}
                        disabled={!canEdit}
                        onBlur={(e) => {
                          const next = Math.max(0, Number.parseInt(e.target.value, 10) || 0);
                          if (next !== c.ycs)
                            save.mutate([
                              { roomTypeId: g.roomType.id, night: c.night, system: 'ycs', value: next },
                            ]);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                        style={{
                          width: '100%',
                          height: 36,
                          borderRadius: 10,
                          border: `1px solid ${over || under ? 'transparent' : 'rgba(23,32,28,.1)'}`,
                          background: over ? 'var(--red-soft)' : under ? 'var(--amber-soft)' : '#fff',
                          color: over ? 'var(--red-ink)' : under ? 'var(--amber-ink)' : 'var(--ink)',
                          font: 'inherit',
                          fontSize: 14,
                          fontWeight: over || under ? 700 : 500,
                          textAlign: 'center',
                          padding: 0,
                        }}
                      />
                    );
                  })}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, alignItems: 'center' }}>
                  <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{t('rk.row.eazy')}</div>
                  {g.cells.map((c) => {
                    const diff = c.eazy !== null && c.eazy !== c.bookingManager;
                    return (
                      <div
                        key={c.night}
                        aria-label={t('rk.eazyCell', { type: g.roomType.name, date: fmtDayMonth(c.night) })}
                        style={{
                          height: 36,
                          borderRadius: 10,
                          border: `1px dashed ${diff ? 'var(--red)' : 'rgba(23,32,28,.15)'}`,
                          background: diff ? 'var(--red-soft)' : 'transparent',
                          color: diff ? 'var(--red-ink)' : 'var(--ink-2)',
                          fontSize: 14,
                          fontWeight: diff ? 700 : 500,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {c.eazy ?? '—'}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
