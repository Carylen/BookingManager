import { fmtLongDate, fmtRange, wibTime } from '@bm/shared';
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, Pulse, Segmented } from '../components/ui';
import { BookingDetailModal } from '../features/booking/BookingDetailModal';
import { ManualBookingModal } from '../features/booking/ManualBookingModal';
import { QuotaModal } from '../features/pengaturan/QuotaModal';
import { RoomTypeModal } from '../features/pengaturan/RoomTypeModal';
import { ChannelModal } from '../features/travel-agent/ChannelModal';
import { NewChannelModal } from '../features/travel-agent/NewChannelModal';
import { LOCALES, useI18n } from '../i18n';
import { NAV } from './nav';
import { useOverlays } from './overlays';
import { useAck, useCan, useMeta, useSummary } from './queries';

function LangToggle() {
  const { locale, setLocale } = useI18n();
  return (
    <Segmented
      label={useI18n().t('common.lang')}
      value={locale}
      itemWidth={44}
      options={LOCALES.map((l) => ({ value: l.value, label: l.label }))}
      onChange={setLocale}
    />
  );
}

function Sidebar() {
  const { data: meta } = useMeta();
  const { t } = useI18n();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const ov = useOverlays();
  // Show everything until permissions load, so the nav does not jump
  const items = NAV.filter((n) => !meta || !n.perm || meta.me.permissions.includes(n.perm));
  const refs = useRef(new Map<string, HTMLAnchorElement>());
  const [y, setY] = useState(0);
  const active = items.find((n) => (n.to === '/' ? path === '/' : path.startsWith(n.to)))?.to ?? '/';

  // Indicator follows the active button (heights differ on the tablet rail)
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the active item or list changes
  useLayoutEffect(() => {
    const measure = () => setY(refs.current.get(active)?.offsetTop ?? 0);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [active, items.length]);

  const badge = (to: string) =>
    to === '/antrean-eazy'
      ? (meta?.badges.pendingEazy ?? 0)
      : to === '/notifikasi'
        ? (meta?.badges.unackedNew ?? 0)
        : 0;
  const lastEmail = meta?.health.lastEmailAt;
  const lastRead = meta?.health.lastEazyReadAt;

  return (
    <aside className="aside glass" aria-label={t('nav.group.ops')}>
      <div className="brand">
        <div className="brand-mark">
          <Icon name="home" size={20} stroke={2} />
        </div>
        <div className="brand-txt grow">
          <div className="brand-name">{t('app.name')}</div>
          <div className="small">
            {meta ? t('shell.quotaSuffix', { name: meta.property.name, n: meta.quotaTotal }) : '…'}
          </div>
        </div>
        <button
          type="button"
          className="only-m icon-btn"
          aria-label={t('common.closeMenu')}
          onClick={() => ov.setDrawer(false)}
        >
          <Icon name="close" stroke={2} />
        </button>
      </div>

      <nav aria-label={t('nav.ringkasan.title')} className="nav">
        <div aria-hidden="true" className="nav-ind" style={{ transform: `translateY(${y}px)` }} />
        {items.map((n) => (
          <div key={n.to} className="stack">
            {n.groupKey && (
              <div className="nav-hd">
                <span>{t(n.groupKey)}</span>
              </div>
            )}
            <Link
              to={n.to}
              ref={(el) => {
                if (el) refs.current.set(n.to, el);
              }}
              className="nav-btn"
              title={t(n.labelKey)}
              aria-current={active === n.to ? 'page' : undefined}
              onClick={() => ov.setDrawer(false)}
            >
              <Icon name={n.icon} />
              <span className="nav-lbl">{t(n.labelKey)}</span>
              {badge(n.to) > 0 && <span className="badge">{badge(n.to)}</span>}
            </Link>
          </div>
        ))}
      </nav>

      <div className="grow" />

      <div className="stat">
        <div className="row" style={{ gap: 10 }}>
          <Pulse color="#2F8A6F" />
          <span className="stat-txt" style={{ fontSize: 13, fontWeight: 600 }}>
            {t('shell.active')}
          </span>
        </div>
        <div className="stat-txt small" style={{ lineHeight: 1.5 }}>
          {lastEmail ? t('shell.lastEmail', { time: wibTime(lastEmail) }) : t('shell.lastEmailNone')}
          {lastRead ? t('shell.eazyRead', { time: wibTime(lastRead).replace(':', '.') }) : ''}
        </div>
      </div>
    </aside>
  );
}

function Header() {
  const { data: meta } = useMeta();
  const { t } = useI18n();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const nav = useNavigate();
  const ov = useOverlays();
  const canManage = useCan('booking.manage');
  const [q, setQ] = useState('');
  const item = NAV.find((n) => (n.to === '/' ? path === '/' : path.startsWith(n.to)));

  return (
    <header className="topbar glass">
      <button
        type="button"
        className="only-m glass-btn"
        aria-label={t('common.openMenu')}
        style={{ marginLeft: -10 }}
        onClick={() => ov.setDrawer(true)}
      >
        <Icon name="menu" size={20} stroke={1.9} />
      </button>
      <div className="grow">
        <div className="small" style={{ whiteSpace: 'nowrap' }}>
          {meta ? fmtLongDate(meta.today) : ' '}
        </div>
        <h1>{item ? t(item.titleKey) : t('app.name')}</h1>
      </div>
      <form
        className="search only-d"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          nav({ to: '/booking', search: { q: q || undefined, tab: 'all' } });
        }}
      >
        <Icon name="search" size={17} />
        <input
          type="search"
          aria-label={t('common.search')}
          placeholder={t('common.searchPlaceholder')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </form>
      <button
        type="button"
        className="only-m glass-btn"
        aria-label={t('common.search')}
        onClick={() => nav({ to: '/booking', search: { tab: 'all' } })}
      >
        <Icon name="search" stroke={1.9} />
      </button>
      <div className="only-d">
        <LangToggle />
      </div>
      {canManage && (
        <button
          type="button"
          className="btn btn-dark-shadow lift"
          aria-label={t('shell.manualBooking')}
          style={{ minWidth: 44, padding: '0 16px' }}
          onClick={() => ov.openManual()}
        >
          <Icon name="plus" size={16} stroke={2} />
          <span className="only-d">{t('shell.manualBooking')}</span>
        </button>
      )}
    </header>
  );
}

/** New unacknowledged booking (e.g. 00:47) — stays until seen or dismissed */
function NewBookingToast() {
  const { data } = useSummary();
  const { t } = useI18n();
  const ov = useOverlays();
  const ack = useAck();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const a = data?.alert;
  if (!a || dismissed === a.bookingId || ov.anyOpen) return null;
  return (
    <div role="status" className="alert-toast glass drop" style={{ animationDelay: '0.3s' }}>
      <span style={{ marginTop: 6 }}>
        <Pulse color="var(--amber)" />
      </span>
      <div className="grow">
        <div style={{ fontSize: 12, color: 'var(--amber-ink-2)', fontWeight: 600 }}>
          {t('shell.newBooking', { channel: a.channelName, time: wibTime(a.at) })}
        </div>
        <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>{a.guest}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 2 }}>
          {a.roomTypeName} · {fmtRange(a.checkIn, a.checkOut)}
        </div>
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={ack.isPending}
            onClick={() => ack.mutate(a.bookingId)}
          >
            {t('shell.markSeen')}
          </button>
          <button type="button" className="btn btn-sm btn-white" onClick={() => ov.openBooking(a.bookingId)}>
            {t('shell.open')}
          </button>
        </div>
      </div>
      <button
        type="button"
        className="icon-btn"
        style={{ width: 32, height: 32 }}
        aria-label={t('common.closeNotif')}
        onClick={() => setDismissed(a.bookingId)}
      >
        <Icon name="close" size={16} stroke={2} />
      </button>
    </div>
  );
}

export function Layout() {
  const ov = useOverlays();
  const { t } = useI18n();
  const path = useRouterState({ select: (s) => s.location.pathname });
  // Close overlays when the route changes
  const { closeAll } = ov;
  // biome-ignore lint/correctness/useExhaustiveDependencies: close overlays on every route change
  useEffect(() => {
    closeAll();
  }, [path, closeAll]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && ov.anyOpen && closeAll();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ov.anyOpen, closeAll]);

  return (
    <div className={`app${ov.drawer ? ' drawer-open' : ''}`}>
      <div aria-hidden="true" className="blob blob-1" />
      <div aria-hidden="true" className="blob blob-2" />
      <div className="shell">
        <Sidebar />
        <main className="main">
          <Header />
          <div key={path} className="in-r stack" style={{ gap: 20 }}>
            <Outlet />
          </div>
        </main>
      </div>

      <button
        type="button"
        aria-label={t('common.close')}
        tabIndex={-1}
        className={`scrim${ov.anyOpen ? ' on' : ''}`}
        onClick={closeAll}
      />
      <BookingDetailModal />
      <ManualBookingModal />
      <QuotaModal />
      <RoomTypeModal />
      <ChannelModal />
      <NewChannelModal />
      <NewBookingToast />
    </div>
  );
}
