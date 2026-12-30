import { uiText } from '@/lib/i18n';
import { useAccess } from '@/features/access/useAccess';
import { pages } from '@/features/access/policy';
import { financeLibrary } from '@/features/reports/financeLibrary';
import { attendantPerformance, fuelMenu, reportGroups } from '@/features/reports/reportGroups';
import { reportUrl } from '@/features/reports/fuelLibrary';
import React from "react";
import { IconLanguage } from '@tabler/icons-react';
import { uiLabel } from '@/lib/i18n';
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Text, Collapse, Modal, Stack, PinInput, Center } from "@mantine/core";
import { shopPages, stockPages, buyingPages, url } from "@/features/inventory/pages";
import { pages as customerPages } from "@/features/customers/pages";
import { sidebarIcons } from "./sidebarIcons";
import "./sideNav.css";
import {
  IconAdjustmentsHorizontal, IconAlertOctagon, IconArrowsExchange, IconBarcode, IconBarrel,
  IconBuildingBank, IconBuildingFactory2, IconBuildingStore, IconBuildingWarehouse, IconCalendarCheck,
  IconCalendarClock, IconCalendarEvent, IconCalendarExclamation, IconCar, IconCash, IconCategory,
  IconChartBar, IconChartHistogram, IconChartLine, IconChevronRight,
  IconClipboardCheck, IconClipboardPlus, IconClock, IconClockPlay, IconCreditCard, IconCreditCardPay,
  IconEditCircle, IconFileAnalytics, IconFileInvoice, IconFilePencil, IconDatabaseExport, IconGasStation, IconGauge, IconHistory,
  IconIdBadge2, IconKey, IconLifebuoy, IconLogout, IconMailForward, IconMessageDollar, IconMoon, IconNfc,
  IconPackageImport, IconPackages, IconReceipt2, IconReportAnalytics, IconRulerMeasure, IconScale,
  IconSettings, IconShield, IconShieldCheck, IconShoppingCart, IconSun, IconTable, IconTag, IconTags,
  IconTool, IconTransferOut, IconTruckDelivery, IconTruckReturn, IconUserScan, IconUsers,
} from "@tabler/icons-react";
import stationLion from "@/assets/logo/station-lion.png";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";

type Item = { labelKey: string; to: string; icon: React.ElementType; pinProtected?: boolean };
type DropdownItem = {
  labelKey: string;
  icon: React.ElementType;
  to: string;
  matchPaths: string[];
  children: Item[];
};

// The full POS menu also moves Run Day End. Keep the terminal directly
// accessible when the rest of that menu is hidden.
const SHOW_POINT_OF_SALE = false;

const dashboardItem: Item = { labelKey: "nav.dashboard", to: paths.dashboard, icon: sidebarIcons.dashboard };
const supportItem: Item = { labelKey: "nav.support", to: paths.support, icon: IconLifebuoy };
const cashierItem: Item = { labelKey: "nav.posTerminal", to: paths.posTerminal, icon: sidebarIcons.cashier };

const forecourtDropdown: DropdownItem = {
  labelKey: "nav.fuelManagement",
  icon: sidebarIcons.fuel,
  to: paths.monitoringPumps,
  matchPaths: [paths.forecourt],
  children: [
    { labelKey: "nav.fuelPrices", to: paths.forecourtFuelPrices, icon: IconTag, pinProtected: true },
    { labelKey: "nav.setFuelPrices", to: paths.forecourtSetPrices, icon: IconEditCircle, pinProtected: true },
    { labelKey: "nav.priceScheduler", to: paths.forecourtScheduler, icon: IconCalendarEvent, pinProtected: true },
    { labelKey: "nav.emergencyPumpShutdown", to: paths.forecourtUnitMaster, icon: IconAlertOctagon, pinProtected: true },
  ],
};

const pointOfSaleDropdown: DropdownItem = {
  labelKey: "nav.pos",
  icon: sidebarIcons.cashier,
  to: paths.posTerminal,
  matchPaths: [
    paths.posTerminal,
    '/run-day-end',
    paths.fuelPosTransactions,
    paths.fuelPosInvoices,
    paths.fuelPosStatements,
    paths.fuelPosFleet,
    paths.fuelPosRules,
    paths.fuelPosReports,
  ],
  children: [
    { labelKey: "Run Day End", to: '/run-day-end', icon: IconCalendarCheck },
    cashierItem,
    { labelKey: "nav.transactions", to: paths.fuelPosTransactions, icon: IconReceipt2 },
    { labelKey: "nav.invoicesAndPayments", to: paths.fuelPosInvoices, icon: IconFileInvoice },
    { labelKey: "nav.statements", to: paths.fuelPosStatements, icon: IconFileAnalytics, pinProtected: true },
    { labelKey: "nav.fleetAndDrivers", to: paths.fuelPosFleet, icon: IconCar, pinProtected: true },
    { labelKey: "nav.fuelingRules", to: paths.fuelPosRules, icon: IconShield, pinProtected: true },
    { labelKey: "nav.reports", to: paths.fuelPosReports, icon: IconChartBar },
  ],
};

const monitoringItem: Item = { labelKey: "nav.monitoring", to: paths.nozzleMonitoring, icon: sidebarIcons.monitoring };
const tankPages=[
  ['Live Tank Monitoring', paths.monitoringTanks,IconBarrel],
  ['Manual Tank Dips','/tank-stock/manual',IconRulerMeasure],
  ['Tank Strapping Tables','/tank-stock/charts',IconTable],
  ['Tank Reconciliation','/tank-stock/reconciliation',IconScale],
  ['Dip History','/tank-stock/history',IconHistory],
] as const
const tanksDropdown:DropdownItem={labelKey:'nav.tankMonitoring',to:paths.monitoringTanks,icon:sidebarIcons.tanks,
  matchPaths:[paths.monitoringTanks,'/tank-stock'],children:tankPages.map(([labelKey,to,icon])=>({labelKey,to,icon}))};

const pumpsDropdown: DropdownItem = {
  labelKey: "monitoring.pumps",
  icon: sidebarIcons.pumps,
  to: paths.monitoringPumps,
  matchPaths: [
    paths.monitoringPumps,
    paths.reportPumpTransactions,
    paths.reportPumpTotalizers,
    paths.reportPumpPerformance,
    paths.reportPumpDowntime,
  ],
  children: [
    { labelKey: "Pump Status", to: paths.monitoringPumps, icon: IconGasStation },
    { labelKey: "Pump Transactions", to: paths.reportPumpTransactions, icon: IconReceipt2 },
    { labelKey: "Pump Totalizers", to: paths.reportPumpTotalizers, icon: IconGauge },
    { labelKey: "Pump Performance", to: paths.reportPumpPerformance, icon: IconChartBar },
    { labelKey: "Pump Downtime", to: paths.reportPumpDowntime, icon: IconClock },
  ],
};

const fuelDeliveriesDropdown: DropdownItem = {
  labelKey: "nav.fuelDeliveries",
  icon: sidebarIcons.deliveries,
  to: paths.fuelDeliveries,
  matchPaths: [paths.fuelDeliveries, paths.reportFuelDelivery, paths.fuelPosOtpOrders],
  children: [
    { labelKey: "nav.bySureWorkflow", to: paths.fuelDeliveries, icon: IconTruckDelivery },
    { labelKey: "nav.monitorOtpOrders", to: paths.fuelPosOtpOrders, icon: IconKey },
    { labelKey: "nav.fuelDelivery", to: paths.reportFuelDelivery, icon: IconFileAnalytics },
  ],
};

const reportsDropdown: DropdownItem = {
  labelKey: "nav.reports",
  icon: sidebarIcons.reports,
  to: paths.reports,
  matchPaths: [paths.reports, "/day-end-report"],
  children: [
    { labelKey: "Reports Overview", to: paths.reports, icon: IconReportAnalytics },
    ...fuelMenu.map(report => ({
      labelKey: report.slug === 'daily-sales-summary' ? 'nav.dailySalesSummary' :
        report.slug === 'attendant-transactions' ? 'nav.attendantsTransactions' : report.title,
      to: reportUrl(report.slug), icon: report.icon,
    })),
  ],
};

const managementDropdown: DropdownItem = {
  labelKey: "nav.attendants",
  icon: sidebarIcons.attendants,
  to: paths.attendants,
  matchPaths: [paths.attendants, paths.management, paths.tagEnrollment],
  children: [
    { labelKey: "nav.attendants", to: paths.attendants, icon: IconIdBadge2 },
    { labelKey: attendantPerformance.title, to: paths.reportAttendantPerformance, icon: IconChartHistogram },
    { labelKey: "nav.rfidTags", to: paths.managementRfidTags, icon: IconNfc },
    { labelKey: "nav.tagEnrollment", to: paths.tagEnrollment, icon: IconUserScan },
  ],
};

const shiftsDropdown: DropdownItem = {
  labelKey: "nav.shiftManagement",
  icon: sidebarIcons.shifts,
  to: paths.stationShifts,
  matchPaths: [paths.stationShifts, "/advanced-shifts", ...(SHOW_POINT_OF_SALE ? [] : ['/run-day-end'])],
  children: [
    { labelKey: "nav.stationShifts", to: paths.stationShifts, icon: IconClockPlay },
    // Run Day End lives under Point of Sale; while that menu is hidden it moves here.
    ...(SHOW_POINT_OF_SALE ? [] : [{ labelKey: "Run Day End", to: '/run-day-end', icon: IconCalendarCheck }]),
  ],
};

const accountsDropdown: DropdownItem = {
  labelKey: "nav.accounts",
  icon: sidebarIcons.accounts,
  to: paths.fuelPosAccounts,
  matchPaths: [paths.fuelPosAccounts, paths.banking, paths.debtors, paths.accountExpenses],
  children: [
    { labelKey: "Legacy Debtors", to: paths.debtors, icon: IconUsers },
    { labelKey: "debtors.title", to: paths.fuelPos, icon: IconIdBadge2 },
    { labelKey: "nav.accounts", to: paths.fuelPosAccounts, icon: IconCreditCard },
    { labelKey: "nav.expenses", to: paths.accountExpenses, icon: IconCash },
    { labelKey: "nav.banking", to: paths.banking, icon: IconBuildingBank },
  ],
};

const smartSecurityDropdown: DropdownItem = {
  labelKey: "nav.securityAndCompliance",
  icon: sidebarIcons.security,
  to: paths.security,
  matchPaths: [paths.security, paths.adminFunctions],
  children: [
    { labelKey: "nav.securityAndCompliance", to: paths.security, icon: IconShieldCheck },
    { labelKey: "nav.adminFunctions", to: paths.adminFunctions, icon: IconTool },
  ],
};

const settingsDropdown:DropdownItem={
  labelKey:'nav.settings',to:paths.settings,icon:sidebarIcons.settings,matchPaths:[paths.settings],
  children:[{labelKey:'General Settings',to:paths.settings,icon:IconSettings},
    {labelKey:'nav.documentDesign',to:paths.documentDesign,icon:IconFilePencil},
    {labelKey:'Translation Management',to:paths.translations,icon:IconLanguage},
    {labelKey:'Backup & Restore',to:paths.dataBackup,icon:IconDatabaseExport},
    ...pages.map(([label,labelKey],index)=>({labelKey,to:'/settings/'+label,icon:[IconUsers,IconShieldCheck,IconBuildingBank,IconKey,IconClock][index]}))],
};
const financeDropdown:DropdownItem={labelKey:'Financial Reports',icon:IconChartBar,to:'/reports/revenue-summary',
  matchPaths:financeLibrary.map(r=>reportUrl(r.slug)),children:financeLibrary.map(r=>({labelKey:r.title,to:reportUrl(r.slug),icon:r.icon}))};

const pageIcons: Record<keyof typeof shopPages | keyof typeof stockPages | keyof typeof buyingPages, React.ElementType> = {
  shop: IconBuildingStore,
  profit: IconChartLine,
  locations: IconBuildingWarehouse,
  product: IconBarcode,
  categories: IconCategory,
  brands: IconTags,
  units: IconRulerMeasure,
  overview: IconPackages,
  movements: IconArrowsExchange,
  transfer: IconTransferOut,
  adjust: IconAdjustmentsHorizontal,
  count: IconClipboardCheck,
  expiry: IconCalendarExclamation,
  price: IconTag,
  supplier: IconBuildingFactory2,
  request: IconClipboardPlus,
  rfq: IconMailForward,
  quote: IconMessageDollar,
  order: IconShoppingCart,
  expected: IconCalendarClock,
  receive: IconPackageImport,
  invoice: IconFileInvoice,
  return: IconTruckReturn,
  payment: IconCreditCardPay,
};

function stockMenu(labelKey:string,pages:Record<string,string>,icon:React.ElementType):DropdownItem{
  const children=Object.entries(pages).map(([key,title])=>({labelKey:title,to:url(key),icon:pageIcons[key as keyof typeof pageIcons]}))
  return {labelKey,icon,to:children[0].to,children,matchPaths:children.map(item=>item.to)}
}
const customerIcons=[IconChartHistogram,IconIdBadge2,IconUsers,IconCreditCard,IconCreditCardPay,IconTruckDelivery,IconCar,IconReceipt2,IconCash,IconFileInvoice,IconTags,IconReportAnalytics]
const customerMenu=Object.entries(customerPages).map(([page,labelKey],i)=>({labelKey,to:'/customers/'+page,icon:customerIcons[i]}))
const dropdowns = {
  customers:{labelKey:'Customers',icon:IconUsers,to:'/customers/overview',children:customerMenu,matchPaths:['/customers']},
  pumps: pumpsDropdown,
  tankMonitoring: tanksDropdown,
  shop: stockMenu('Shop Management', shopPages, sidebarIcons.shop),
  inventory: stockMenu('Products & Inventory', stockPages, sidebarIcons.products),
  procurement: stockMenu('Procurement', buyingPages, sidebarIcons.procurement),
  pos: pointOfSaleDropdown,
  forecourt: forecourtDropdown,
  fuelDeliveries: fuelDeliveriesDropdown,
  attendants: managementDropdown,
  shifts: shiftsDropdown,
  accounts: accountsDropdown,
  reports: reportsDropdown,
  security: smartSecurityDropdown,
  settings: settingsDropdown,
  finance: financeDropdown,
};

type DropdownKey = keyof typeof dropdowns;
type Section = { title?: string; entries: (Item | DropdownKey)[] };

const inventoryShortcut: Item = { labelKey: 'nav.inventory', icon: sidebarIcons.inventory, to: url('product') };
const smartQuestions: Item = { labelKey: 'Smart Questions', icon: sidebarIcons.questions, to: paths.smartQuestions };
const reconciliation: Item = { labelKey: 'Shift Reconciliation', icon: IconClock, to: paths.reportShiftSummary };

function getActiveDropdown(pathname: string): DropdownKey | null {
  if (pathname === paths.fuelPos) return 'accounts';
  return (Object.keys(dropdowns) as DropdownKey[]).find(key =>
    dropdowns[key].matchPaths.some(path => pathname === path || pathname.startsWith(path + '/'))
  ) ?? null;
}

function SideItem({item, active}: {item: Item; active: boolean}) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return (
    <Link to={item.to} title={item === monitoringItem ? uiText('ui.Nozzle_Monitoring') : undefined}
      aria-current={active ? 'page' : undefined}
      className={active ? 'station-row nav-current' : 'station-row'}>
      <Icon className="station-symbol" aria-hidden="true" />
      <span>{t(item.labelKey, uiLabel(item.labelKey))}</span>
    </Link>
  );
}

function SidebarGroup({
  groupKey, pathname, visible, allows, opened, active, onToggle, onProtectedClick, legacy,
}: {
  groupKey: DropdownKey;
  pathname: string;
  visible: Item[];
  allows: (path: string) => boolean;
  opened: boolean;
  active: boolean;
  onToggle: () => void;
  onProtectedClick: (to: string, labelKey: string) => void;
  legacy: boolean;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = React.useState<Record<string, {path:string; open:boolean}>>({});
  const dropdown = dropdowns[groupKey];
  const Icon = dropdown.icon;
  const label = t(dropdown.labelKey, uiLabel(dropdown.labelKey));
  const caption = <><Icon className="station-symbol" aria-hidden="true"/><span>{label}</span></>;
  const chevron = <IconChevronRight className="station-chevron" aria-hidden="true" size={18} stroke={2.2}/>;
  const submenuId = React.useId();

  return (
    <div className="station-group" data-nav-group={groupKey}>
      <div className="station-row" data-nav-active={active || undefined} data-open={opened || undefined}>
        {dropdown === forecourtDropdown ? (
          <button type="button" className="station-destination" onClick={onToggle}
            aria-expanded={opened} aria-controls={submenuId}>{caption}{chevron}</button>
        ) : <>
          <Link className="station-destination" to={allows(dropdown.to) ? dropdown.to : visible[0].to}>{caption}</Link>
          <button type="button" className="station-toggle" onClick={onToggle}
            aria-label={`${opened ? "Collapse" : "Expand"} ${label}`}
            aria-expanded={opened} aria-controls={submenuId}>{chevron}</button>
        </>}
      </div>

      <Collapse in={opened} id={submenuId}>
        <div className="station-submenu">
          {visible.map(child => {
            const childActive = pathname === child.to || (child.to !== paths.reports && child.to !== paths.settings && child.to !== paths.fuelPos && pathname.startsWith(child.to + '/'));
            const ChildIcon = child.icon;
            return (
              <Link key={child.to} to={child.to} aria-current={childActive ? 'page' : undefined}
                onClick={child.pinProtected && legacy ? e => {
                  e.preventDefault();
                  onProtectedClick(child.to, child.labelKey);
                } : undefined}
                data-report={dropdown === reportsDropdown ? (childActive ? 'active' : 'item') : undefined}
                data-attendant-transactions={child.to === paths.reportAttendantTransactions || undefined}>
                <ChildIcon className="station-child-icon" aria-hidden="true"/>
                <span>{t(child.labelKey, uiLabel(child.labelKey))}</span>
              </Link>
            );
          })}
          {dropdown === reportsDropdown && reportGroups.slice(1).map(({key, label, reports}) => {
            const permitted = reports.filter(r => allows(reportUrl(r.slug)));
            if (!permitted.length) return null;
            const GroupIcon = permitted[0].icon;
            const open = expanded[key]?.path === pathname ? expanded[key].open : permitted.some(r => pathname === reportUrl(r.slug));
            return <React.Fragment key={key}>
              <button type="button" aria-expanded={open}
                onClick={() => setExpanded({...expanded, [key]: {path:pathname, open:!open}})}>
                <GroupIcon className="station-child-icon" aria-hidden="true"/>
                <span>{uiLabel(label)}</span>{chevron}
              </button>
              <Collapse in={open}>
                {permitted.map(({slug, title, icon:ReportIcon}) =>
                  <Link key={slug} to={reportUrl(slug)} className="station-report"
                    aria-current={pathname === reportUrl(slug) ? 'page' : undefined}
                    data-report={pathname === reportUrl(slug) ? 'active' : 'item'}>
                    <ReportIcon className="station-child-icon" aria-hidden="true"/>
                    <span>{uiLabel(title)}</span>
                  </Link>)}
              </Collapse>
            </React.Fragment>;
          })}
        </div>
      </Collapse>
    </div>
  );
}

export default function SideNav() {
  const {can, allows, session} = useAccess();
  const { pathname } = useLocation();
  const financeOnly = !can('reports.view') && can('reports.finance');
  const shiftOnly = !can('reports.view') && can('shifts.reconcile');
  const sections: Section[] = [
    { entries: [dashboardItem, inventoryShortcut, SHOW_POINT_OF_SALE ? 'pos' : cashierItem] },
    { title: 'nav.operations', entries: ['pumps', monitoringItem, 'tankMonitoring', 'shop'] },
    { title: 'nav.stockProcurement', entries: ['inventory', 'procurement'] },
    { title: 'nav.fuelManagement', entries: ['forecourt', 'fuelDeliveries', 'attendants', 'shifts'] },
    { title: 'nav.financeReports', entries: ['customers', 'accounts', 'reports',
      ...(shiftOnly ? [reconciliation] : []), ...(financeOnly ? ['finance' as const] : [])] },
    { title: 'nav.system', entries: [smartQuestions, 'security', 'settings', supportItem] },
  ];
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { t } = useTranslation();

  // PIN gate state
  const DEFAULT_PIN = '12345678';
  const [pinModalTarget, setPinModalTarget] = React.useState<{ to: string; labelKey: string } | null>(null);
  const [pinValue, setPinValue] = React.useState('');
  const [pinError, setPinError] = React.useState(false);

  const handlePinComplete = (value: string) => {
    const stored = localStorage.getItem('maestro_pos_pin') ?? DEFAULT_PIN;
    if (value === stored) {
      const target = pinModalTarget?.to;
      setPinModalTarget(null);
      setPinValue('');
      setPinError(false);
      if (target) navigate(target);
    } else {
      setPinError(true);
      setPinValue('');
    }
  };

  const [dropdownOverride, setDropdownOverride] = React.useState<{
    pathname: string;
    key: DropdownKey | null;
  } | null>(null);
  const activeDropdown = financeOnly && financeDropdown.matchPaths.includes(pathname) ? 'finance'
    : pathname === inventoryShortcut.to || (shiftOnly && pathname === reconciliation.to) ? null
    : getActiveDropdown(pathname);
  const openedDropdown = dropdownOverride?.pathname === pathname ? dropdownOverride.key : activeDropdown;

  const viewport = React.useRef<HTMLElement>(null);
  if (dropdownOverride && dropdownOverride.pathname !== pathname) setDropdownOverride(null);
  React.useEffect(() => {
    const nav = viewport.current;
    if (!nav) return;
    // Scroll only the menu. Keep the parent and the selected item together when possible.
    const reveal = () => {
      const group = openedDropdown && nav.querySelector('[data-nav-group="' + openedDropdown + '"]');
      const first = group?.querySelector('.station-row') ?? nav.querySelector('.nav-current, [data-nav-active]');
      if (!first) return;
      const target = group?.querySelector(openedDropdown === 'reports' && (pathname === paths.reports || !pathname.startsWith(paths.reports + '/'))
        ? '[data-attendant-transactions]' : '[aria-current="page"]') ?? group?.querySelector('.station-submenu a') ?? first;
      const bounds = nav.getBoundingClientRect();
      const head = first.getBoundingClientRect();
      const menu = group?.getBoundingClientRect();
      const row = menu && menu.height < bounds.height - 16 ? menu : target.getBoundingClientRect();
      if (row.bottom > bounds.bottom) nav.scrollTop += row.bottom - bounds.bottom + 8;
      else if (head.top < bounds.top) nav.scrollTop += (row.bottom - head.top < bounds.height - 12 ? head.top : row.top) - bounds.top - 8;
    };
    // The last group can start below the fold. Follow its actual expansion,
    // including when loading a settings screen delays the animation.
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    const opening = nav.querySelector('[data-nav-group="' + openedDropdown + '"]');
    if (opening) observer.observe(opening);
    return () => observer.disconnect();
  }, [openedDropdown, pathname]);

  const renderEntry = (entry: Item | DropdownKey) => {
    if (typeof entry !== 'string') {
      const active = pathname === entry.to || (entry === inventoryShortcut && pathname === paths.inventory);
      return allows(entry.to) ? <SideItem key={entry.to} item={entry} active={active}/> : null;
    }

    const dropdown = dropdowns[entry];
    if ((entry === 'pumps' && !can('pumps.view')) ||
        (entry === 'fuelDeliveries' && !allows(paths.fuelDeliveries)) ||
        (entry === 'pos' && !can('pos.sell') && !can('pos.history')) ||
        (entry === 'reports' && !can('reports.view'))) return null;
    const visible = dropdown.children.filter(child => allows(child.to) && ((child.to !== paths.dataBackup && child.to !== paths.translations) || session.data?.administrator));
    if (!visible.length) return null;
    return <SidebarGroup key={entry} groupKey={entry} visible={visible} pathname={pathname}
      allows={allows} legacy={!!session.data?.legacy}
      active={activeDropdown === entry} opened={openedDropdown === entry}
      onToggle={() => setDropdownOverride({pathname, key: openedDropdown === entry ? null : entry})}
      onProtectedClick={(to, labelKey) => {
        setPinModalTarget({to, labelKey});
        setPinValue('');
        setPinError(false);
      }}/>;
  };

  // Theme toggle state
  const [sidebarTheme, setSidebarTheme] = React.useState<"light" | "dark">(() => {
    return (localStorage.getItem("maestro_sidebar_theme") as "light" | "dark") || "light";
  });

  const toggleSidebarTheme = () => {
    const newTheme = sidebarTheme === "light" ? "dark" : "light";
    setSidebarTheme(newTheme);
    localStorage.setItem("maestro_sidebar_theme", newTheme);
  };

  const handleLogout = () => {
    logout();
    navigate(paths.login);
  };

  return (
    <aside className={`station-sidebar ${sidebarTheme === 'dark' ? 'theme-sidebar-dark' : 'fc-nav'}`}>
      <div className="station-brand">
        <img src={stationLion} alt="" />
        <div>
          <strong dir="ltr">Maestro <span>Station</span></strong>
          <small>{uiText('ui.Fuel_Station_Management')}</small>
        </div>
        <svg className="station-wave" viewBox="0 0 160 40" preserveAspectRatio="none" aria-hidden="true">
          <path fill="#fbe1ee" d="M0 40C62 40 111 2 160 2V40Z"/>
          <path fill="#ec0061" d="M15 40C67 39 105 8 160 12V40Z"/>
          <path fill="#cd004f" d="M19 40C74 39 119 10 160 18V40Z"/>
          <path fill="#a80049" d="M21 40C69 40 122 20 160 25V40Z"/>
          <path fill="var(--nav-surface)" d="M0 40C76 39 130 26 160 40Z"/>
        </svg>
      </div>
      <nav className="station-menu" ref={viewport} aria-label={t('nav.menu')}>
        {sections.map(({title, entries}) => {
          const links = entries.map(renderEntry).filter(Boolean);
          return links.length ? (
            <div className="station-section" key={title ?? 'shortcuts'}>
              {title && <h2>{t(title, uiLabel(title))}</h2>}
              {links}
            </div>
          ) : null;
        })}
      </nav>
      <div className="station-footer">
        <button type="button" className="station-logout" onClick={handleLogout}>
          <IconLogout aria-hidden="true" stroke={2.15}/><span>{t('nav.logout')}</span>
        </button>
        <button type="button" onClick={toggleSidebarTheme}
          aria-label={uiText('ui.Toggle_Sidebar_Theme')} title={uiText('ui.Toggle_Sidebar_Theme')}
          aria-pressed={sidebarTheme === 'dark'}>
          {sidebarTheme === 'dark' ? <IconSun aria-hidden="true" /> : <IconMoon aria-hidden="true" />}
        </button>
      </div>

      {/* PIN Gate Modal */}
      <Modal
        opened={!!pinModalTarget}
        onClose={() => { setPinModalTarget(null); setPinValue(''); setPinError(false); }}
        title={
          <Stack gap={2}>
            <Text fw={700} size="sm">{t('pin.required')}</Text>
            <Text size="xs" c="dimmed">{pinModalTarget ? t(pinModalTarget.labelKey, uiLabel(pinModalTarget.labelKey)) : ''}</Text>
          </Stack>
        }
        size="xs"
        centered
        withCloseButton
      >
        <Stack gap="md" py="xs">
          <Text size="sm" ta="center" c="dimmed">{t('pin.enterPin')}</Text>
          <Center>
            <PinInput
              length={8}
              type="number"
              mask
              size="md"
              value={pinValue}
              onChange={v => { setPinValue(v); setPinError(false); }}
              onComplete={handlePinComplete}
              error={pinError}
              autoFocus
            />
          </Center>
          {pinError && (
            <Text size="xs" c="red" ta="center" fw={500}>{t('pin.incorrect')}</Text>
          )}
          <Text size="xs" c="dimmed" ta="center">{t('pin.defaultPin')}</Text>
        </Stack>
      </Modal>
    </aside>
  );
}
