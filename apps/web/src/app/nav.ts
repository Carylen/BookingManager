import type { Permission } from '@bm/shared';
import type { IconName } from '../components/ui/Icon';
import type { MsgKey } from '../i18n/dict';

export interface NavItem {
  to: string;
  labelKey: MsgKey;
  titleKey: MsgKey;
  icon: IconName;
  groupKey?: MsgKey;
  perm?: Permission;
}

export const NAV: NavItem[] = [
  {
    to: '/',
    labelKey: 'nav.ringkasan',
    titleKey: 'nav.ringkasan.title',
    icon: 'summary',
    groupKey: 'nav.group.ops',
  },
  { to: '/kalender', labelKey: 'nav.kalender', titleKey: 'nav.kalender.title', icon: 'calendar' },
  { to: '/booking', labelKey: 'nav.booking', titleKey: 'nav.booking.title', icon: 'list' },
  { to: '/antrean-eazy', labelKey: 'nav.eazy', titleKey: 'nav.eazy.title', icon: 'server' },
  { to: '/tamu', labelKey: 'nav.tamu', titleKey: 'nav.tamu.title', icon: 'users' },
  {
    to: '/laporan',
    labelKey: 'nav.laporan',
    titleKey: 'nav.laporan.title',
    icon: 'chart',
    groupKey: 'nav.group.finance',
    perm: 'report.finance.view',
  },
  {
    to: '/pembayaran',
    labelKey: 'nav.pembayaran',
    titleKey: 'nav.pembayaran.title',
    icon: 'card',
    perm: 'report.finance.view',
  },
  { to: '/rekonsiliasi', labelKey: 'nav.rekonsiliasi', titleKey: 'nav.rekonsiliasi.title', icon: 'swap' },
  {
    to: '/travel-agent',
    labelKey: 'nav.travel',
    titleKey: 'nav.travel.title',
    icon: 'building',
    groupKey: 'nav.group.admin',
  },
  { to: '/notifikasi', labelKey: 'nav.notifikasi', titleKey: 'nav.notifikasi.title', icon: 'bell' },
  { to: '/pengaturan', labelKey: 'nav.pengaturan', titleKey: 'nav.pengaturan.title', icon: 'sliders' },
];
