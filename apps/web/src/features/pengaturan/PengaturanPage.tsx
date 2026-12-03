import { type Permission, type RolesDto, type SettingsDto, fmtRange, formatRp } from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction, useCan, useMeta } from '../../app/queries';
import { ErrorCard, Icon, Skeleton } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';

const STATUS_DOT = { ok: '#2F8A6F', warn: 'var(--amber)', off: 'var(--off)' } as const;

export function PengaturanPage() {
  const { data: meta, error } = useMeta();
  const { t } = useI18n();
  const ov = useOverlays();
  const canQuota = useCan('quota.manage');

  if (error) return <ErrorCard error={error} />;
  if (!meta) return <Skeleton height={480} />;

  return (
    <section className="split">
      <div className="col-3 stack" style={{ gap: 20 }}>
        <div className="card stack" style={{ gap: 12 }}>
          <div className="row between" style={{ gap: 12 }}>
            <h2 className="h2">{t('set.types')}</h2>
            {canQuota && (
              <button
                type="button"
                className="btn btn-sm btn-soft"
                style={{ height: 40 }}
                onClick={ov.openRoomType}
              >
                {t('set.addType')}
              </button>
            )}
          </div>
          <div className="sub" style={{ marginTop: 0 }}>
            {t('set.typesSub')}
          </div>
          {meta.roomTypes.map((ty) => (
            <div
              key={ty.id}
              className="stack"
              style={{ border: '1px solid var(--line)', borderRadius: 16, padding: 14, gap: 12 }}
            >
              <div className="row between" style={{ alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{ty.name}</div>
                  <div className="small" style={{ marginTop: 2 }}>
                    {t('set.typeMeta', {
                      size: ty.sizeM2,
                      cap: ty.capacity,
                      base: formatRp(ty.basePrice),
                      eazy: formatRp(ty.eazyPrice),
                    })}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flex: 'none' }}>
                  <div style={{ fontSize: 22, fontWeight: 650, letterSpacing: '-0.02em' }}>
                    {ty.quota?.n ?? 0}{' '}
                    <span className="muted" style={{ fontSize: 13, fontWeight: 500 }}>
                      {t('common.rooms')}
                    </span>
                  </div>
                  <div className="small">
                    {ty.quota ? fmtRange(ty.quota.validFrom, ty.quota.validTo, true) : t('set.noQuota')}
                  </div>
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: 10,
                }}
              >
                <div className="tile-2">
                  <div className="small" style={{ fontSize: 11 }}>
                    {t('set.eazyName')}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 550,
                      marginTop: 3,
                      color: ty.eazyName ? 'var(--ink)' : 'var(--faint)',
                    }}
                  >
                    {ty.eazyName || t('set.eazyNameNone')}
                  </div>
                </div>
                <div className="tile-2">
                  <div className="small" style={{ fontSize: 11 }}>
                    {t('set.mappedFrom')}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 550, marginTop: 3 }}>
                    {ty.mappedFrom.map((m) => `${m.channelName}: ${m.externalName}`).join(' · ') || '—'}
                  </div>
                </div>
              </div>
              {canQuota && (
                <button
                  type="button"
                  className="btn btn-sm lift"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => ov.openQuota(ty.id)}
                >
                  {t('set.changeQuota')}
                </button>
              )}
            </div>
          ))}
        </div>
        <RolesCard />
      </div>
      <div className="col-2 stack" style={{ gap: 20 }}>
        <IntegrationsAndRules />
      </div>
    </section>
  );
}

function RolesCard() {
  const { data, error } = useQuery({ queryKey: ['roles'], queryFn: () => api.get<RolesDto>('/roles') });
  const { t } = useI18n();
  const canEdit = useCan('role.manage');
  const toggle = useAction((v: { roleId: string; permission: Permission; enabled: boolean }) =>
    api.put(`/roles/${v.roleId}/permissions`, { permission: v.permission, enabled: v.enabled }),
  );
  if (error) return <ErrorCard error={error} />;
  if (!data) return <Skeleton height={300} />;
  return (
    <div className="card stack" style={{ gap: 12 }}>
      <h2 className="h2">{t('set.roles')}</h2>
      <div className="scroll-x">
        <table className="tbl" style={{ minWidth: 520 }}>
          <thead>
            <tr>
              <th>{t('set.permission')}</th>
              {data.roles.map((r) => (
                <th key={r.id} className="c">
                  {r.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.permissions.map((p) => (
              <tr key={p}>
                <td className="mono" style={{ fontSize: 12 }}>
                  {p}
                </td>
                {data.roles.map((r) => {
                  const on = r.permissions.includes(p);
                  const editable = canEdit && !r.locked;
                  return (
                    <td key={r.id} className="c" style={{ padding: '6px 8px' }}>
                      <button
                        type="button"
                        aria-label={`${r.name} · ${p}`}
                        aria-pressed={on}
                        disabled={!editable || toggle.isPending}
                        onClick={() => toggle.mutate({ roleId: r.id, permission: p, enabled: !on })}
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 9,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: editable ? 'pointer' : 'default',
                          background: on ? (r.locked ? 'var(--accent-soft)' : 'var(--ink)') : 'var(--soft)',
                          color: on ? (r.locked ? 'var(--accent-ink)' : '#fff') : 'var(--off)',
                        }}
                      >
                        <Icon name={on ? 'check' : 'minus'} size={14} stroke={2.6} />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="small">
        {t('set.users', { list: data.users.map((u) => `${u.name} (${u.email}) · ${u.roleName}`).join(', ') })}
      </div>
    </div>
  );
}

function IntegrationsAndRules() {
  const { data, error } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<SettingsDto>('/settings'),
  });
  const { t } = useI18n();
  const canEdit = useCan('role.manage');
  const flash = useFlash();
  const [r, setR] = useState<SettingsDto['reminder'] | null>(null);
  useEffect(() => {
    if (data) setR(data.reminder);
  }, [data]);
  const save = useAction(
    (rem: SettingsDto['reminder']) => api.put('/settings', { reminder: rem, notify: data!.notify }),
    () => flash(t('set.reminderSaved')),
  );
  if (error) return <ErrorCard error={error} />;
  if (!data || !r) return <Skeleton height={300} />;
  const dirty = JSON.stringify(r) !== JSON.stringify(data.reminder);

  return (
    <>
      <div className="card stack">
        <h2 className="h2" style={{ marginBottom: 6 }}>
          {t('set.integrations')}
        </h2>
        {data.integrations.map((it) => (
          <div key={it.key} className="row list-item" style={{ gap: 12, padding: '14px 0' }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: STATUS_DOT[it.status],
                flex: 'none',
              }}
            />
            <div className="grow">
              <div style={{ fontSize: 14, fontWeight: 600 }}>{it.title}</div>
              <div className="sub" style={{ overflowWrap: 'anywhere' }}>
                {it.detail}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="card stack" style={{ gap: 14 }}>
        <h2 className="h2">{t('set.reminderRules')}</h2>
        <div
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}
        >
          <label className="field">
            {t('set.repeatHours')}
            <input
              className="fld"
              type="number"
              min={1}
              disabled={!canEdit}
              value={r.repeatIfCheckInWithinHours}
              onChange={(e) => setR({ ...r, repeatIfCheckInWithinHours: Number(e.target.value) || 1 })}
            />
          </label>
          <label className="field">
            {t('set.escalateMin')}
            <input
              className="fld"
              type="number"
              min={1}
              disabled={!canEdit}
              value={r.escalateAfterMinutes}
              onChange={(e) => setR({ ...r, escalateAfterMinutes: Number(e.target.value) || 1 })}
            />
          </label>
          <label className="field">
            {t('set.quietStart')}
            <input
              className="fld"
              type="time"
              disabled={!canEdit}
              value={r.quietStart}
              onChange={(e) => setR({ ...r, quietStart: e.target.value })}
            />
          </label>
          <label className="field">
            {t('set.quietEnd')}
            <input
              className="fld"
              type="time"
              disabled={!canEdit}
              value={r.quietEnd}
              onChange={(e) => setR({ ...r, quietEnd: e.target.value })}
            />
          </label>
        </div>
        {canEdit && dirty && (
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setR(data.reminder)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={save.isPending}
              onClick={() => save.mutate(r)}
            >
              {t('common.save')}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
