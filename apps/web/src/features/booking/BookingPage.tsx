import { type BookingListDto, type BookingTab, fmtRange } from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useOverlays } from '../../app/overlays';
import { POLL_MS, useCan } from '../../app/queries';
import { ChannelAvatar, Chip, ErrorCard, Icon, LoadingCard, Segmented, StateCard } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { api, qs } from '../../lib/api';
import { EAZY_TONE, STATUS_TONE, eazyLabel, money, srcLabel, statusLabel } from '../../lib/labels';

const route = getRouteApi('/booking');
const TABS: BookingTab[] = ['all', 'upcoming', 'in_house', 'done', 'cancelled'];

export function BookingPage() {
  const { q, tab = 'all' } = route.useSearch();
  const { t } = useI18n();
  const nav = useNavigate();
  const ov = useOverlays();
  const canManage = useCan('booking.manage');
  const { data, error, refetch } = useQuery({
    queryKey: ['bookings', tab, q],
    queryFn: () => api.get<BookingListDto>(`/bookings${qs({ status: tab, q })}`),
    refetchInterval: POLL_MS,
    placeholderData: (prev) => prev,
  });

  if (error) return <ErrorCard error={error} onRetry={refetch} />;
  if (!data) return <LoadingCard what={t('nav.booking.title')} />;
  if (data.counts.all === 0 && !q) {
    return (
      <StateCard
        kind="empty"
        title={t('empty.bookings.title')}
        body={t('empty.bookings.body')}
        action={canManage ? { label: t('empty.bookings.action'), onClick: () => ov.openManual() } : undefined}
      />
    );
  }
  const tabLabel = t(`bk.tab.${tab}` as MsgKey);

  return (
    <section className="card stack" style={{ gap: 18 }}>
      <div className="row wrap between" style={{ gap: 12 }}>
        <div className="scroll-x" style={{ margin: -4, padding: 4 }}>
          <Segmented
            label={t('bk.col.status')}
            itemWidth={116}
            value={tab}
            onChange={(v) => nav({ to: '/booking', search: { q, tab: v } })}
            options={TABS.map((v) => ({
              value: v,
              label: (
                <>
                  {t(`bk.tab.${v}` as MsgKey)}{' '}
                  <span style={{ color: 'var(--muted)', fontWeight: 400 }}>{data?.counts[v] ?? ''}</span>
                </>
              ),
            }))}
          />
        </div>
        {q && (
          <div className="row" style={{ gap: 8, fontSize: 13 }}>
            <span className="muted">{t('bk.searchLabel')}</span> <strong>{q}</strong>
            <button
              type="button"
              className="link-btn"
              onClick={() => nav({ to: '/booking', search: { tab } })}
            >
              {t('bk.searchClear')}
            </button>
          </div>
        )}
      </div>

      <div className="scroll-x">
        <table className="tbl" style={{ minWidth: 1040, fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ paddingLeft: 12 }}>{t('bk.col.id')}</th>
              <th>{t('bk.col.guest')}</th>
              <th>{t('bk.col.channel')}</th>
              <th>{t('bk.col.type')}</th>
              <th>{t('bk.col.dates')}</th>
              <th className="r">{t('bk.col.total')}</th>
              <th>{t('bk.col.eazy')}</th>
              <th>{t('bk.col.status')}</th>
              <th>
                <span className="sr-only">{t('bk.col.action')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.items.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: '28px 12px' }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{t('empty.filtered.title')}</div>
                  <div className="sub">
                    {q
                      ? t('empty.filtered.search', { q, tab: tabLabel })
                      : t('empty.filtered.tab', { tab: tabLabel })}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    style={{ marginTop: 12 }}
                    onClick={() => nav({ to: '/booking', search: {} })}
                  >
                    {t('empty.filtered.action')}
                  </button>
                </td>
              </tr>
            )}
            {data.items.map((b) => (
              <tr key={b.id} className="hover-row">
                <td className="mono" style={{ padding: 12, fontSize: 13, color: 'var(--muted)' }}>
                  {b.externalId}
                </td>
                <td style={{ padding: 12 }}>
                  <button
                    type="button"
                    className="text-btn"
                    style={{ fontWeight: 550 }}
                    onClick={() => ov.openBooking(b.id)}
                  >
                    {b.guest.name}
                  </button>
                </td>
                <td style={{ padding: 12, color: 'var(--ink-2)' }}>
                  <span className="row" style={{ gap: 8, display: 'inline-flex' }}>
                    <ChannelAvatar {...b.channel} />
                    {b.channel.name}
                  </span>
                </td>
                <td style={{ padding: 12, color: 'var(--ink-2)' }}>
                  {b.roomType.name}
                  {b.display !== 'cancelled' && (
                    <span
                      style={{
                        display: 'block',
                        fontSize: 12,
                        color: b.stockSource === 'eazy_stock' ? 'var(--amber-text)' : 'var(--muted)',
                      }}
                    >
                      {srcLabel(t, b.stockSource)}
                    </span>
                  )}
                </td>
                <td style={{ padding: 12, color: 'var(--ink-2)' }}>
                  {fmtRange(b.checkIn, b.checkOut)}
                  <span className="small" style={{ display: 'block' }}>
                    {t('common.nights', { n: b.nights })}
                  </span>
                </td>
                <td className="r" style={{ padding: 12, fontWeight: 550 }}>
                  {money(t, b.total)}
                </td>
                <td style={{ padding: 12 }}>
                  {b.eazy.status ? (
                    <Chip tone={EAZY_TONE[b.eazy.status]}>{eazyLabel(t, b.eazy.status, b.eazy.kind)}</Chip>
                  ) : (
                    <span className="small">—</span>
                  )}
                </td>
                <td style={{ padding: 12 }}>
                  <Chip tone={STATUS_TONE[b.display]}>{statusLabel(t, b.display)}</Chip>
                </td>
                <td style={{ padding: '6px 0', textAlign: 'right' }}>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t('bk.detailOf', { name: b.guest.name })}
                    onClick={() => ov.openBooking(b.id)}
                  >
                    <Icon name="right" size={16} stroke={2} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
