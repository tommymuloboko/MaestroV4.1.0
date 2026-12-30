import {
  IconBuildingStore, IconCalendarCheck, IconCube, IconDatabase,
  IconDroplet, IconHome, IconSettings, IconTruck,
} from '@tabler/icons-react';

// Match the stroke and grid of the Tabler icons used for the other sections.
function symbol(path: string) {
  return function SidebarIcon({className}: {className?: string}) {
    return (
      <svg className={className} viewBox="0 0 24 24" width="24" height="24"
        fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round"
        strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d={path} />
      </svg>
    );
  };
}

export const sidebarIcons = {
  dashboard: IconHome,
  inventory: symbol(
    'M6 5.5 12 3l6 2.5-6 2.6zM6 5.5V10l6 2.6 6-2.6V5.5M12 8.1v4.5M6 9l-4 1.8v6.9L12 22l10-4.3v-6.9L18 9M2 10.8l10 4.4 10-4.4M12 15.2V22',
  ),
  cashier: symbol(
    'M6 3h12v6H6zM12 9v3M3 12h18l1 4v5H2v-5zM2 16h20M9 18.5h6M6 14h1m2 0h1m6 0h2M9 6h6',
  ),
  pumps: symbol(
    'M2 22h13M4 22V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v18M7.5 9h3M14 12h1.5a2 2 0 0 1 2 2v3a2 2 0 0 0 4 0V9l-4-4M19 6.5v3l2.5 1.5',
  ),
  monitoring: symbol('M1 13h5l3.5-8 5.5 14 3-7 2 1h3'),
  tanks: symbol(
    'M6 7h12a5 6.5 0 0 1 0 13H6A5 6.5 0 0 1 6 7ZM6 7c-2 3-2 10 0 13M18 7c2 3 2 10 0 13M9 4h6',
  ),
  shop: IconBuildingStore,
  products: IconCube,
  procurement: symbol(
    'M1.5 3H4l3 13.5h12M5 6h16.5l-2 7H6.3M10 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm10 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  ),
  fuel: IconDroplet,
  deliveries: IconTruck,
  attendants: symbol(
    'M11 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm9 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM2 20v-1a4.5 4.5 0 0 1 4.5-4.5h2A4.5 4.5 0 0 1 13 19v1ZM15 15h3a4 4 0 0 1 4 4v1h-6',
  ),
  shifts: IconCalendarCheck,
  accounts: IconDatabase,
  reports: symbol(
    'M3 20v-9a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v9m0-6h6v6m0-6V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v15H3',
  ),
  questions: symbol(
    'M2.5 6a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-9l-5 3v-3.2a3 3 0 0 1-2-2.8ZM9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5.8-1.5 1.3M12 15h.01',
  ),
  security: symbol('M12 2q4 3 9 3v6q0 7-9 11-9-4-9-11V5q5 0 9-3ZM9 11.5l2 2 4-4'),
  settings: IconSettings,
};
