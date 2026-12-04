import type { ChannelCardDto } from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useOverlays } from '../../app/overlays';
import { useCan, useMeta } from '../../app/queries';
import { ChannelAvatar, Chip, ErrorCard, Icon, LoadingCard, StateCard } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { api } from '../../lib/api';
import { commissionHint } from './commission';

export const useChannels = () =>
  useQuery({ queryKey: ['channels'], queryFn: () => api.get<{ items: ChannelCardDto[] }>('/channels') });

export function TravelAgentPage() {
  const { data, error, refetch } = useChannels();
  const { t } = useI18n();
  const today = useMeta().data?.today ?? '';
  const ov = useOverlays();
  const canManage = useCan('channel.manage');

  if (error) return <ErrorCard error={error} onRetry={refetch} />;
  if (!data) return <LoadingCard what={t('nav.travel.title')} />;
  if (data.items.length === 0) {
    return (
      <StateCard
        kind="empty"
        title={t('empty.channels.title')}
        body={t('empty.channels.body')}
        action={canManage ? { label: t('ta.add'), onClick: ov.openNewChannel } : undefined}
      />
    );
  }
  const active = data.items.filter((c) => c.active).length;

  return (
    <section className="stack" style={{ gap: 16 }}>
      <div className="row wrap between" style={{ gap: 12 }}>
        <div className="muted" style={{ fontSize: 13 }}>
          {t('ta.summary', { n: data.items.length, active })}
        </div>
        {canManage && (
          <button type="button" className="btn lift" onClick={ov.openNewChannel}>
            <Icon name="plus" size={16} stroke={2} />
            {t('ta.add')}
          </button>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 14 }}>
        {data.items.map((c) => {
          const facts = [
            { k: t('ta.fact.eazy'), v: t(`eazyMode.${c.eazyMode}` as MsgKey) },
            { k: t('ta.fact.comm'), v: commissionHint(t, c.commissionRules, today) },
            {
              k: t('ta.fact.email'),
              v: !c.hasEmail
                ? t('ta.email.manual')
                : c.publishedVersion
                  ? t('ta.email.published', { v: c.publishedVersion })
                  : c.draftVersion
                    ? t('ta.email.draft', { v: c.draftVersion })
                    : t('ta.email.none'),
            },
            { k: t('ta.fact.booking'), v: String(c.bookingCount) },
          ];
          return (
            <button
              key={c.id}
              type="button"
              aria-label={t('ta.setup', { name: c.name })}
              className="card lift stack"
              style={{ padding: 18, gap: 14, textAlign: 'left', opacity: c.active ? 1 : 0.72 }}
              onClick={() => ov.openChannel(c.id)}
            >
              <span className="row" style={{ gap: 12, width: '100%' }}>
                <ChannelAvatar
                  name={c.name}
                  initials={c.initials}
                  color={c.color}
                  logoUrl={c.logoUrl}
                  size={48}
                  radius={14}
                  fontSize={14}
                />
                <span className="grow">
                  <span style={{ display: 'block', fontSize: 16, fontWeight: 650 }}>{c.name}</span>
                  <span className="small" style={{ display: 'block', marginTop: 2 }}>
                    {t(`chType.${c.type}` as MsgKey)}
                  </span>
                </span>
                <Chip tone={c.active ? 'green' : 'grey'} small>
                  {c.active ? t('ta.active') : t('ta.inactive')}
                </Chip>
              </span>
              <span
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 8,
                  width: '100%',
                }}
              >
                {facts.map((f) => (
                  <span
                    key={f.k}
                    style={{ background: 'var(--soft-2)', borderRadius: 12, padding: '8px 10px' }}
                  >
                    <span className="small" style={{ display: 'block', fontSize: 11 }}>
                      {f.k}
                    </span>
                    <span
                      style={{
                        display: 'block',
                        fontSize: 13,
                        fontWeight: 600,
                        marginTop: 2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {f.v}
                    </span>
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
