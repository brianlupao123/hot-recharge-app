import { MORE_ITEMS } from '../copy/plainWords';
import type { IconName } from '../components/ui/Icon';

export const SIDEBAR_WIDTH = 248;
export const SIDEBAR_BREAKPOINT = 1024;

/** The four everyday tabs. Order is the order on the phone bar and at the top of the sidebar. */
export const PRIMARY_TABS: Array<{ name: string; label: string; icon: IconName }> = [
  { name: 'Dashboard', label: 'Home', icon: 'home' },
  { name: 'ZESA', label: 'ZESA', icon: 'zap' },
  { name: 'Airtime', label: 'Airtime', icon: 'phone' },
  { name: 'Vault', label: 'Vault', icon: 'lock' }
];

/** Screens reached from "More" on phones and listed directly in the web sidebar. */
export const MORE_ROUTES: Array<{ name: string; label: string; icon: IconName }> =
  MORE_ITEMS.map(item => ({ name: item.route, label: item.title, icon: item.icon as IconName }));

export const MORE_ROUTE_NAMES: string[] = MORE_ROUTES.map(route => route.name);
