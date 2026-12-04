import {
  type IntegrationStatusDto,
  type Permission,
  type RolesDto,
  type RoomTypeDto,
  type SettingsDto,
  fmtDayMonth,
  fmtRange,
  formatRp,
  wibDate,
  wibTime,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction, useCan, useMeta } from '../../app/queries';
import { ErrorCard, Icon, Skeleton } from '../../components/ui';
import { type TFn, useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { api } from '../../lib/api';

export const SETTINGS_TABS = ['types', 'roles', 'integrations', 'reminders'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

const route = getRouteApi('/pengaturan');
const NAV_ROW = 64;

export function PengaturanPage() {
  const { tab = 'types' } = route.useSearch();
  const { t } = useI18n();
  const nav = useNavigate();
  const index = SETTINGS_TABS.indexOf(tab);

  return (
    <section className="split">
      <nav
        aria-label={t('set.nav')}
        className="card"
        style={{ flex: '1 1 220px', padding: 10, position: 'relative' }}
      >
        <div
          aria-hidden="true"
          className="set-nav-ind"
          style={{ transform: `translateY(${index * NAV_ROW}px)` }}
        />
        {SETTINGS_TABS.map((key) => (
          <button
            key={key}
            type="button"
            className="set-nav-btn"
            aria-current={key === tab ? 'page' : undefined}
            onClick={() => nav({ to: '/pengaturan', search: { tab: key } })}
          >
            <span className="set-nav-label">{t(`set.nav.${key}` as MsgKey)}</span>
            <span className="small">{t(`set.nav.${key}.sub` as MsgKey)}</span>
          </button>
        ))}
      </nav>
      <div key={tab} className="in-r" style={{ flex: '999 1 480px', minWidth: 0 }}>
        {tab === 'types' && <RoomTypesSection />}
        {tab === 'roles' && <RolesSection />}
        {tab === 'integrations' && <IntegrationsSection />}
        {tab === 'reminders' && <RemindersSection />}
      </div>
    </section>
  );
}

function RoomTypesSection() {
  const { data: meta, error } = useMeta();
  const { t } = useI18n();
  const ov = useOverlays();
  const canQuota = useCan('quota.manage');

  if (error) return <ErrorCard error={error} />;
  if (!meta) return <Skeleton height={360} />;

  return (
    <div className="card stack" style={{ gap: 12 }}>
      <div className="row between" style={{ gap: 12 }}>
        <h2 className="h2">{t('set.types')}</h2>
        {canQuota && (
          <button type="button" className="btn btn-sm btn-soft" onClick={ov.openRoomType}>
            {t('set.addType')}
          </button>
        )}
      </div>
      <p className="sub" style={{ margin: 0 }}>
        {t('set.typesSub')}
      </p>
      {meta.roomTypes.length === 0 && <p className="empty">{t('empty.types.body')}</p>}
      {meta.roomTypes.map((ty) => (
        <RoomTypeCard key={ty.id} ty={ty} onEditQuota={canQuota ? () => ov.openQuota(ty.id) : undefined} />
      ))}
    </div>
  );
}

function RoomTypeCard({ ty, onEditQuota }: { ty: RoomTypeDto; onEditQuota?: () => void }) {
  const { t } = useI18n();
  const mapped = ty.mappedFrom.map((m) => `${m.channelName}: ${m.externalName}`).join(' · ');
  return (
    <div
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
        <div className="tile-2">
          <div className="small">{t('set.eazyName')}</div>
          <div className="tile-v" style={{ fontSize: 13, color: ty.eazyName ? undefined : 'var(--faint)' }}>
            {ty.eazyName || t('set.eazyNameNone')}
          </div>
        </div>
        <div className="tile-2">
          <div className="small">{t('set.mappedFrom')}</div>
          <div className="tile-v" style={{ fontSize: 13 }}>
            {mapped || '—'}
          </div>
        </div>
      </div>
      {onEditQuota && (
        <button
          type="button"
          className="btn btn-sm lift"
          style={{ alignSelf: 'flex-start' }}
          onClick={onEditQuota}
        >
          {t('set.changeQuota')}
        </button>
      )}
    </div>
  );
}

function RolesSection() {
  const { data, error } = useQuery({ queryKey: ['roles'], queryFn: () => api.get<RolesDto>('/roles') });
  const { t } = useI18n();
  const canEdit = useCan('role.manage');
  const toggle = useAction((v: { roleId: string; permission: Permission; enabled: boolean }) =>
    api.put(`/roles/${v.roleId}/permissions`, { permission: v.permission, enabled: v.enabled }),
  );

  if (error) return <ErrorCard error={error} />;
  if (!data) return <Skeleton height={360} />;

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
                  const tone = !on ? 'off' : r.locked ? 'locked' : 'on';
                  return (
                    <td key={r.id} className="c" style={{ padding: '6px 8px' }}>
                      <button
                        type="button"
                        className={`perm-toggle perm-${tone}`}
                        aria-label={`${r.name} · ${p}`}
                        aria-pressed={on}
                        disabled={!editable || toggle.isPending}
                        onClick={() => toggle.mutate({ roleId: r.id, permission: p, enabled: !on })}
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
      <p className="small" style={{ margin: 0 }}>
        {t('set.users', { list: data.users.map((u) => `${u.name} (${u.email}) · ${u.roleName}`).join(', ') })}
      </p>
    </div>
  );
}

const STATUS_DOT: Record<IntegrationStatusDto['status'], string> = {
  ok: '#2F8A6F',
  warn: 'var(--amber)',
  off: 'var(--off)',
};

function integrationDetail(t: TFn, it: IntegrationStatusDto) {
  if (it.key === 'inbox' && it.lastAt) {
    return t('integ.inbox.ok', { when: `${fmtDayMonth(wibDate(it.lastAt))} ${wibTime(it.lastAt)}` });
  }
  return t(`integ.${it.key}.${it.status}` as MsgKey);
}

const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => api.get<SettingsDto>('/settings') });

function IntegrationsSection() {
  const { data, error } = useSettings();
  const { t } = useI18n();

  if (error) return <ErrorCard error={error} />;
  if (!data) return <Skeleton height={300} />;

  return (
    <div className="card stack">
      <h2 className="h2" style={{ marginBottom: 6 }}>
        {t('set.integrations')}
      </h2>
      {data.integrations.map((it) => (
        <div key={it.key} className="row list-item" style={{ gap: 12, padding: '14px 0' }}>
          <span className="status-dot" style={{ background: STATUS_DOT[it.status] }} />
          <div className="grow">
            <div style={{ fontSize: 14, fontWeight: 600 }}>{t(`integ.${it.key}` as MsgKey)}</div>
            <div className="sub" style={{ overflowWrap: 'anywhere' }}>
              {integrationDetail(t, it)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function RemindersSection() {
  const { data, error } = useSettings();
  if (error) return <ErrorCard error={error} />;
  if (!data) return <Skeleton height={240} />;
  // Remount when the saved value changes so the form resets to it
  return <ReminderForm key={JSON.stringify(data.reminder)} settings={data} />;
}

function ReminderForm({ settings }: { settings: SettingsDto }) {
  const { t } = useI18n();
  const flash = useFlash();
  const canEdit = useCan('role.manage');
  const [r, setR] = useState(settings.reminder);
  const save = useAction(
    (reminder: SettingsDto['reminder']) => api.put('/settings', { reminder, notify: settings.notify }),
    () => flash(t('set.reminderSaved')),
  );
  const dirty = JSON.stringify(r) !== JSON.stringify(settings.reminder);
  const num = (v: string) => Math.max(1, Number(v) || 1);

  return (
    <div className="card stack" style={{ gap: 14 }}>
      <h2 className="h2">{t('set.reminderRules')}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        <label className="field">
          {t('set.repeatHours')}
          <input
            className="fld"
            type="number"
            min={1}
            disabled={!canEdit}
            value={r.repeatIfCheckInWithinHours}
            onChange={(e) => setR({ ...r, repeatIfCheckInWithinHours: num(e.target.value) })}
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
            onChange={(e) => setR({ ...r, escalateAfterMinutes: num(e.target.value) })}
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
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setR(settings.reminder)}>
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
  );
}
