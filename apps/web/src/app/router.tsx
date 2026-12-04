import type { BookingTab } from '@bm/shared';
import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { AntreanEazyPage } from '../features/antrean-eazy/AntreanEazyPage';
import { BookingPage } from '../features/booking/BookingPage';
import { KalenderPage } from '../features/kalender/KalenderPage';
import { LaporanPage } from '../features/laporan/LaporanPage';
import { NotifikasiPage } from '../features/notifikasi/NotifikasiPage';
import { PembayaranPage } from '../features/pembayaran/PembayaranPage';
import { PengaturanPage, SETTINGS_TABS, type SettingsTab } from '../features/pengaturan/PengaturanPage';
import { RekonsiliasiPage } from '../features/rekonsiliasi/RekonsiliasiPage';
import { RingkasanPage } from '../features/ringkasan/RingkasanPage';
import { TamuPage } from '../features/tamu/TamuPage';
import { TravelAgentPage } from '../features/travel-agent/TravelAgentPage';
import { Layout } from './layout';

const root = createRootRoute({ component: Layout });
// Generic keeps the literal path so links stay type-checked
const page = <P extends string>(path: P, component: () => ReactNode) =>
  createRoute({ getParentRoute: () => root, path, component });

const TABS: BookingTab[] = ['all', 'upcoming', 'in_house', 'done', 'cancelled'];

export const bookingRoute = createRoute({
  getParentRoute: () => root,
  path: '/booking',
  // Both optional so plain links to /booking type-check
  validateSearch: (s: Record<string, unknown>): { q?: string; tab?: BookingTab } => ({
    q: typeof s.q === 'string' && s.q ? s.q : undefined,
    tab: TABS.includes(s.tab as BookingTab) ? (s.tab as BookingTab) : undefined,
  }),
  component: BookingPage,
});

export const settingsRoute = createRoute({
  getParentRoute: () => root,
  path: '/pengaturan',
  validateSearch: (s: Record<string, unknown>): { tab?: SettingsTab } => ({
    tab: SETTINGS_TABS.includes(s.tab as SettingsTab) ? (s.tab as SettingsTab) : undefined,
  }),
  component: PengaturanPage,
});

const tree = root.addChildren([
  page('/', RingkasanPage),
  page('/kalender', KalenderPage),
  bookingRoute,
  page('/antrean-eazy', AntreanEazyPage),
  page('/tamu', TamuPage),
  page('/laporan', LaporanPage),
  page('/pembayaran', PembayaranPage),
  page('/rekonsiliasi', RekonsiliasiPage),
  page('/travel-agent', TravelAgentPage),
  page('/notifikasi', NotifikasiPage),
  settingsRoute,
]);

export const router = createRouter({ routeTree: tree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
