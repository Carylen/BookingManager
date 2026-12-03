import { type NotificationDto, type SettingsDto, wibShort } from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useFlash } from '../../app/flash';
import { useAction, useCan, useMeta } from '../../app/queries';
import { ErrorCard, Skeleton, Switch } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';

const DOT: Record<string, string> = {
  new_booking: 'var(--accent)',
  digest: 'var(--accent)',
  reminder: 'var(--amber)',
  quota_read: 'var(--amber)',
  eazy_failed: 'var(--red)',
};

export function NotifikasiPage() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<SettingsDto>('/settings') });
  const log = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<{ items: NotificationDto[] }>('/notifications'),
    refetchInterval: 15_000,
  });
  const { t } = useI18n();
  const today = useMeta().data?.today ?? '';
  const canEdit = useCan('role.manage');
  const flash = useFlash();
  const save = useAction(
    (s: SettingsDto) => api.put('/settings', { reminder: s.reminder, notify: s.notify }),
    () => flash(t('nt.saved')),
  );

  const err = settings.error ?? log.error;
  if (err) return <ErrorCard error={err} />;
  if (!settings.data || !log.data) return <Skeleton height={420} />;
  const s = settings.data;
  const toggle = (k: keyof SettingsDto['notify']) => (v: boolean) =>
    save.mutate({ ...s, notify: { ...s.notify, [k]: v } });

  const rows: { k: keyof SettingsDto['notify']; title: ReactNode; sub: string; disabled?: boolean }[] = [
    { k: 'telegram', title: t('nt.telegram'), sub: t('nt.telegramSub') },
    {
      k: 'repeat',
      title: t('nt.repeat'),
      sub: t('nt.repeatSub', { n: s.reminder.repeatIfCheckInWithinHours }),
    },
    {
      k: 'push',
      title: (
        <>
          {t('nt.push')} <span className="chip chip-sm tone-grey">{t('nt.pushBadge')}</span>
        </>
      ),
      sub: t('nt.pushSub'),
      disabled: true,
    },
    {
      k: 'escalation',
      title: t('nt.escalation'),
      sub: t('nt.escalationSub', { n: s.reminder.escalateAfterMinutes }),
    },
    { k: 'digest', title: t('nt.digest'), sub: t('nt.digestSub') },
  ];

  return (
    <section className="split">
      <div className="card col-3 stack">
        <h2 className="h2" style={{ marginBottom: 4 }}>
          {t('nt.channels')}
        </h2>
        <div className="sub" style={{ marginTop: 0, marginBottom: 10 }}>
          {t('nt.channelsSub')}
        </div>
        {rows.map((r) => (
          <label key={r.k} className="row list-item" style={{ gap: 16, padding: '16px 0' }}>
            <div className="grow">
              <div className="row" style={{ gap: 8, fontSize: 14, fontWeight: 600 }}>
                {r.title}
              </div>
              <div className="sub">{r.sub}</div>
            </div>
            <Switch
              checked={r.disabled ? false : s.notify[r.k]}
              disabled={r.disabled || !canEdit || save.isPending}
              onChange={toggle(r.k)}
            />
          </label>
        ))}
      </div>
      <div className="card col-2 stack">
        <h2 className="h2" style={{ marginBottom: 14 }}>
          {t('nt.log')}
        </h2>
        {log.data.items.length === 0 && <div className="empty">{t('nt.logEmpty')}</div>}
        {log.data.items.map((l) => (
          <div
            key={l.id}
            className="row list-item"
            style={{ gap: 12, padding: '12px 0', alignItems: 'flex-start' }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: l.status === 'failed' ? 'var(--red)' : (DOT[l.kind] ?? 'var(--faint)'),
                marginTop: 6,
                flex: 'none',
              }}
            />
            <div className="grow">
              <div style={{ fontSize: 14, fontWeight: 550 }}>{l.title}</div>
              <div className="sub">
                {l.body}
                {l.status === 'failed' ? t('nt.failed') : l.status === 'acked' ? t('nt.acked') : ''}
              </div>
            </div>
            <div className="mono small none">{wibShort(l.at, today)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
