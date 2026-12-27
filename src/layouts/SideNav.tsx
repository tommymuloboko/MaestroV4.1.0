import { useAccess } from '@/features/access/useAccess';
import { pages } from '@/features/access/policy';
import { financeLibrary } from '@/features/reports/financeLibrary';
import { attendantPerformance, fuelMenu, reportGroups } from '@/features/reports/reportGroups';
import { reportUrl } from '@/features/reports/fuelLibrary';
import React from "react";
import { useTranslation } from "react-i18next";
import { NavLink as RRNavLink, useLocation, useNavigate } from "react-router-dom";
import { Group, ScrollArea, Text, UnstyledButton, Box, Collapse, Modal, Stack, PinInput, Center } from "@mantine/core";
import {
  IconDashboard,
  IconActivity,
  IconGasStation,
  IconUsers,
  IconReportAnalytics,
  IconMessageQuestion,
  IconSettings,
  IconLogout,
  IconUserPlus,
  IconShieldCheck,
  IconSun,
  IconMoon,
  IconChevronDown,
  IconChevronRight,
  IconCash,
  IconBarrel,
  IconCurrencyDollar,
  IconEditCircle,
  IconCalendarEvent,
  IconLayoutDashboard,
  IconReceipt2,
  IconTool,
  IconFileAnalytics,
  IconNfc,
  IconRocket,
  IconDeviceFloppy,
  IconChartBar,
  IconBuildingBank,
  IconCreditCard,
  IconCar,
  IconFileInvoice,
  IconShield,
  IconKey,
  IconBuildingStore,
  IconTruckDelivery,
  IconClockPlay,
  IconClock,
  IconGauge,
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

// Point of Sale is not in use yet. Its screens and routes are kept; set this to
// true to show the menu again (Run Day End then moves back under it).
const SHOW_POINT_OF_SALE = false;

const dashboardItem: Item = { labelKey: "nav.dashboard", to: paths.dashboard, icon: IconDashboard };

const forecourtDropdown: DropdownItem = {
  labelKey: "nav.forecourt",
  icon: IconGasStation,
  to: paths.monitoringPumps,
  matchPaths: [paths.forecourt],
  children: [
    { labelKey: "nav.fuelPrices", to: paths.forecourtFuelPrices, icon: IconCurrencyDollar, pinProtected: true },
    { labelKey: "nav.setFuelPrices", to: paths.forecourtSetPrices, icon: IconEditCircle, pinProtected: true },
    { labelKey: "nav.priceScheduler", to: paths.forecourtScheduler, icon: IconCalendarEvent, pinProtected: true },
    { labelKey: "nav.emergencyPumpShutdown", to: paths.forecourtUnitMaster, icon: IconLayoutDashboard, pinProtected: true },
  ],
};

const pointOfSaleDropdown: DropdownItem = {
  labelKey: "nav.pos",
  icon: IconBuildingStore,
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
    { labelKey: "Run Day End", to: '/run-day-end', icon: IconReportAnalytics },
    { labelKey: "nav.posTerminal", to: paths.posTerminal, icon: IconBuildingStore },
    { labelKey: "nav.transactions", to: paths.fuelPosTransactions, icon: IconReceipt2 },
    { labelKey: "nav.invoicesAndPayments", to: paths.fuelPosInvoices, icon: IconFileInvoice },
    { labelKey: "nav.statements", to: paths.fuelPosStatements, icon: IconFileAnalytics, pinProtected: true },
    { labelKey: "nav.fleetAndDrivers", to: paths.fuelPosFleet, icon: IconCar, pinProtected: true },
    { labelKey: "nav.fuelingRules", to: paths.fuelPosRules, icon: IconShield, pinProtected: true },
    { labelKey: "nav.reports", to: paths.fuelPosReports, icon: IconChartBar },
  ],
};

const monitoringItem: Item = { labelKey: "nav.monitoring", to: paths.monitoringPumps, icon: IconActivity };
const tanksItem: Item = { labelKey: "nav.tankMonitoring", to: paths.monitoringTanks, icon: IconBarrel };

const pumpsDropdown: DropdownItem = {
  labelKey: "monitoring.pumps",
  icon: IconGasStation,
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
  icon: IconTruckDelivery,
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
  icon: IconReportAnalytics,
  to: paths.reports,
  matchPaths: [paths.reports, paths.generalMaestroReport, "/day-end-report"],
  children: [
    { labelKey: "Reports Overview", to: paths.reports, icon: IconReportAnalytics },
    ...fuelMenu.map(report => ({
      labelKey: report.slug === 'daily-sales-summary' ? 'nav.dailySalesSummary' : report.title,
      to: reportUrl(report.slug), icon: report.icon,
    })),
    { labelKey: "nav.generalMaestroReports", to: paths.generalMaestroReport, icon: IconFileAnalytics },
  ],
};

const managementDropdown: DropdownItem = {
  labelKey: "nav.attendants",
  icon: IconUsers,
  to: paths.attendants,
  matchPaths: [paths.attendants, paths.management, paths.tagEnrollment],
  children: [
    { labelKey: "nav.attendants", to: paths.attendants, icon: IconUserPlus },
    { labelKey: attendantPerformance.title, to: paths.reportAttendantPerformance, icon: attendantPerformance.icon },
    { labelKey: "nav.rfidTags", to: paths.managementRfidTags, icon: IconNfc },
    { labelKey: "nav.tagEnrollment", to: paths.tagEnrollment, icon: IconDeviceFloppy },
    { labelKey: "nav.attendantsTransactions", to: paths.managementRfidTransactions, icon: IconReceipt2 },
  ],
};

const shiftsDropdown: DropdownItem = {
  labelKey: "nav.shiftManagement",
  icon: IconRocket,
  to: paths.stationShifts,
  matchPaths: [paths.stationShifts, "/advanced-shifts", ...(SHOW_POINT_OF_SALE ? [] : ['/run-day-end'])],
  children: [
    { labelKey: "nav.stationShifts", to: paths.stationShifts, icon: IconClockPlay },
    // Run Day End lives under Point of Sale; while that menu is hidden it moves here.
    ...(SHOW_POINT_OF_SALE ? [] : [{ labelKey: "Run Day End", to: '/run-day-end', icon: IconReportAnalytics }]),
  ],
};

const accountsDropdown: DropdownItem = {
  labelKey: "nav.accounts",
  icon: IconCreditCard,
  to: paths.fuelPosAccounts,
  matchPaths: [paths.fuelPosAccounts, paths.banking, paths.debtors],
  children: [
    { labelKey: "nav.creditCustomers", to: paths.debtors, icon: IconUsers },
    { labelKey: "nav.accounts", to: paths.fuelPosAccounts, icon: IconCreditCard },
    { labelKey: "nav.expenses", to: paths.accountExpenses, icon: IconCash },
    { labelKey: "nav.banking", to: paths.banking, icon: IconBuildingBank },
  ],
};

const smartSecurityDropdown: DropdownItem = {
  labelKey: "nav.securityAndCompliance",
  icon: IconShieldCheck,
  to: paths.security,
  matchPaths: [paths.security, paths.adminFunctions],
  children: [
    { labelKey: "nav.securityAndCompliance", to: paths.security, icon: IconShieldCheck },
    { labelKey: "nav.adminFunctions", to: paths.adminFunctions, icon: IconTool },
  ],
};

const settingsDropdown:DropdownItem={
  labelKey:'nav.settings',to:paths.settings,icon:IconSettings,matchPaths:[paths.settings],
  children:[{labelKey:'General Settings',to:paths.settings,icon:IconSettings},
    ...pages.map(([label,labelKey],index)=>({labelKey,to:'/settings/'+label,icon:[IconUsers,IconShieldCheck,IconBuildingBank,IconKey,IconClock][index]}))],
};
const financeDropdown:DropdownItem={labelKey:'Financial Reports',icon:IconChartBar,to:'/reports/revenue-summary',
  matchPaths:financeLibrary.map(r=>reportUrl(r.slug)),children:financeLibrary.map(r=>({labelKey:r.title,to:reportUrl(r.slug),icon:r.icon}))};

const moduleDropdowns = [
  ...(SHOW_POINT_OF_SALE ? [{ key: "pos", dropdown: pointOfSaleDropdown }] : []),
  { key: "forecourt", dropdown: forecourtDropdown },
  { key: "fuelDeliveries", dropdown: fuelDeliveriesDropdown },
  { key: "attendants", dropdown: managementDropdown },
  { key: "shifts", dropdown: shiftsDropdown },
  { key: "accounts", dropdown: accountsDropdown },
  { key: "reports", dropdown: reportsDropdown },
  { key: "security", dropdown: smartSecurityDropdown },
];
const navigationDropdowns = [
  { key: "pumps", dropdown: pumpsDropdown },
  ...moduleDropdowns,
  {key:"settings",dropdown:settingsDropdown},
];

function SideItem({ item, active }: { item: Item; active: boolean }) {
  const { t } = useTranslation();
  const {allows}=useAccess();
  if(!allows(item.to)) return null;
  const Icon = item.icon;

  return (
    <UnstyledButton
      component={RRNavLink}
      to={item.to}
      className={active ? undefined : "nav-item"}
      style={{
        width: "100%",
        borderRadius: 8,
        padding: "10px 12px",
        marginBottom: 2,
        color: active ? "var(--sidebar-text-active)" : "var(--sidebar-text)",
        background: active ? "var(--sidebar-active-bg)" : "transparent",
        borderLeft: active ? "3px solid var(--sidebar-active-border)" : "3px solid transparent",
        transition: "all 150ms ease",
        display: "flex",
        alignItems: "center",
      }}
    >
      <Group gap={12} wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
        <Icon
          size={20}
          stroke={1.5}
          style={{ flexShrink: 0, color: active ? "var(--sidebar-icon-active)" : "var(--sidebar-text-dim)" }}
        />
        <Text size="sm" fw={active ? 600 : 400} truncate>
          {t(item.labelKey)}
        </Text>
      </Group>
    </UnstyledButton>
  );
}

function ReportsDropdownNav({
  dropdown,
  pathname,
  opened,
  onToggle,
  onProtectedClick,
  active,
}: {
  dropdown: DropdownItem;
  pathname: string;
  opened: boolean;
  onToggle: () => void;
  onProtectedClick?: (to: string, labelKey: string) => void;
  active: boolean;
}) {
  const { t } = useTranslation();
  const [expanded,setExpanded]=React.useState<Record<string,{path:string;open:boolean}>>({});
  const {allows,can,session}=useAccess();
  const visible=dropdown.children.filter(c=>allows(c.to));
  if(!visible.length || (dropdown===pumpsDropdown&&!can('pumps.view')) ||
    (dropdown===fuelDeliveriesDropdown&&!allows(paths.fuelDeliveries)) ||
    (dropdown===pointOfSaleDropdown&&!can('pos.sell')&&!can('pos.history')) ||
    (dropdown===reportsDropdown&&!can('reports.view'))) return null;
  // Only one top-level menu is highlighted at a time; SideNav decides which.
  const isActive = active;
  const isPumpsDropdown = dropdown === pumpsDropdown;
  const activeBackground = isPumpsDropdown ? "#e6006d" : "var(--sidebar-active-bg)";
  const activeText = isPumpsDropdown ? "#ffffff" : "var(--sidebar-text-active)";
  const Icon = dropdown.icon;

  return (
    <>
      <Group gap={0} wrap="nowrap" mb={2}>
        <UnstyledButton
          component={RRNavLink}
          to={allows(dropdown.to)?dropdown.to:visible[0].to}
          className={isActive ? undefined : "nav-item"}
          style={{
            flex: 1,
            minWidth: 0,
            borderRadius: "8px 0 0 8px",
            padding: "10px 12px",
            color: isActive ? activeText : "var(--sidebar-text)",
            background: isActive ? activeBackground : "transparent",
            borderLeft: isActive ? `3px solid ${isPumpsDropdown ? "#c90068" : "var(--sidebar-active-border)"}` : "3px solid transparent",
            transition: "all 150ms ease",
            display: "flex",
            alignItems: "center",
          }}
        >
          <Group gap={12} wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
            <Icon
              size={20}
              stroke={1.5}
              style={{ flexShrink: 0, color: isActive && isPumpsDropdown ? "#ffffff" : isActive ? "var(--sidebar-icon-active)" : "var(--sidebar-text-dim)" }}
            />
            <Text size="sm" fw={isActive ? 600 : 400} truncate>
              {t(dropdown.labelKey)}
            </Text>
          </Group>
        </UnstyledButton>
        <UnstyledButton
          onClick={onToggle}
          aria-label={`${opened ? "Collapse" : "Expand"} ${t(dropdown.labelKey)}`}
          aria-expanded={opened}
          style={{
            alignSelf: "stretch",
            flexShrink: 0,
            width: 32,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "0 8px 8px 0",
            color: isActive && isPumpsDropdown ? "#ffffff" : "var(--sidebar-text-dim)",
            background: isActive ? activeBackground : "transparent",
          }}
        >
          {opened ? <IconChevronDown size={16} stroke={1.5} /> : <IconChevronRight size={16} stroke={1.5} />}
        </UnstyledButton>
      </Group>

      <Collapse in={opened}>
        <Box pl={20} py={2}>
          {visible.map((child) => {
            const childActive = pathname === child.to || (child.to !== paths.reports && pathname.startsWith(child.to + '/'));
            const ChildIcon = child.icon;
            return (
              <React.Fragment key={child.to}>
                {dropdown === reportsDropdown && child.to === paths.generalMaestroReport && <>
                  {reportGroups.slice(1).map(({key,label,reports})=>{
                    const GroupIcon=reports[0].icon;
                    const open=expanded[key]?.path===pathname?expanded[key].open:reports.some(r=>pathname===reportUrl(r.slug));
                    return <React.Fragment key={key}>
                      <UnstyledButton aria-expanded={open} onClick={()=>setExpanded({...expanded,[key]:{path:pathname,open:!open}})}
                        style={{display:'flex',alignItems:'center',gap:10,width:'100%',padding:'7px 12px',fontSize:13,fontWeight:650}}>
                        <GroupIcon size={16} style={{flexShrink:0}}/><span style={{flex:1,minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{label}</span>{open?<IconChevronDown size={15} style={{flexShrink:0}}/>:<IconChevronRight size={15} style={{flexShrink:0}}/>}
                      </UnstyledButton>
                      <Collapse in={open}>
                        {reports.map(({slug,title,icon:ReportIcon})=>
                          <UnstyledButton key={slug} component={RRNavLink} to={reportUrl(slug)}
                            data-report={pathname===reportUrl(slug)?'active':'item'}
                            style={{display:'flex',alignItems:'center',gap:10,padding:'7px 12px 7px 24px',fontSize:12,borderRadius:7,width:'100%'}}>
                            <ReportIcon size={15} style={{flexShrink:0}}/><span style={{minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{title}</span>
                          </UnstyledButton>)}
                      </Collapse>
                    </React.Fragment>;
                  })}
                </>}
                <UnstyledButton
                  component={RRNavLink}
                  to={child.to}
                  onClick={child.pinProtected && session.data?.legacy ? (e: React.MouseEvent) => {
                    e.preventDefault();
                    onProtectedClick?.(child.to, child.labelKey);
                  } : undefined}
                  data-report={dropdown === reportsDropdown ? (childActive ? "active" : "item") : undefined}
                  className={childActive ? undefined : "nav-item"}
                  style={{
                    width: "100%",
                    borderRadius: 8,
                    padding: "8px 12px",
                    marginBottom: 1,
                    color: childActive && isPumpsDropdown ? "#c90068" : childActive ? "var(--sidebar-text-active)" : "var(--sidebar-text)",
                    background: childActive && isPumpsDropdown ? "#fff0f7" : childActive ? "var(--sidebar-active-bg)" : "transparent",
                    borderLeft: childActive ? `2px solid ${isPumpsDropdown ? "#e6006d" : "var(--sidebar-active-border)"}` : "2px solid transparent",
                    transition: "all 150ms ease",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <Group gap={10} wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
                    <ChildIcon
                      size={16}
                      stroke={1.5}
                      style={{ flexShrink: 0, color: childActive && isPumpsDropdown ? "#c90068" : childActive ? "var(--sidebar-icon-active)" : "var(--sidebar-text-dim)" }}
                    />
                    <Text size="xs" fw={childActive ? 600 : 400} truncate>
                      {t(child.labelKey)}
                    </Text>
                  </Group>
                </UnstyledButton>
              </React.Fragment>
            );
          })}
        </Box>
      </Collapse>
    </>
  );
}

type DropdownKey = string;

function getActiveDropdown(pathname: string): DropdownKey | null {
  return navigationDropdowns.find(({ dropdown }) =>
    dropdown.matchPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`)),
  )?.key ?? null;
}

export default function SideNav() {
  const {can}=useAccess();
  const { pathname } = useLocation();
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
  const activeDropdown = !can('reports.view')&&can('reports.finance')&&financeDropdown.matchPaths.includes(pathname)?'finance':getActiveDropdown(pathname);
  const openedDropdown = dropdownOverride?.pathname === pathname
    ? dropdownOverride.key
    : activeDropdown;

  const toggleDropdown = (key: DropdownKey) => {
    setDropdownOverride({ pathname, key: openedDropdown === key ? null : key });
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
    <Box
      className={sidebarTheme === "dark" ? "theme-sidebar-dark" : "fc-nav"}
      style={{
        height: "100%",
        background: "var(--sidebar-bg)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Brand */}
      <Box
        px="sm"
        py="md"
        style={{
          background: "linear-gradient(135deg, #bd005b 0%, #ed0a72 72%, #ff4b9b 100%)",
          borderBottom: "1px solid rgba(255,255,255,0.2)",
        }}
      >
        <Group gap={10} wrap="nowrap">
          <Box
            style={{
              width: 50,
              height: 50,
              borderRadius: 12,
              overflow: "hidden",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
              background: "#fff",
            }}
          >
            <img src={stationLion} alt="Maestro FMS" width={50} height={50} style={{ objectFit: "contain" }} />
          </Box>
          <Box style={{ minWidth: 0 }}>
            <Text c="white" fw={800} size="md" lh={1.15}>Maestro Station</Text>
            <Text c="rgba(255,255,255,0.86)" size="xs" mt={3}>Fuel Station Management</Text>
          </Box>
        </Group>
      </Box>

      {/* Section label */}
      <Box px="md" pt="sm" pb={4}>
        <Text size="xs" fw={700} c="var(--sidebar-text-dim)" tt="uppercase" lh={1} style={{ letterSpacing: 0.8 }}>
          {t('nav.menu')}
        </Text>
      </Box>

      {/* Navigation */}
      <ScrollArea style={{ flex: 1 }} px="xs" scrollbarSize={4}>
        <Box py={4}>
          <SideItem
            item={dashboardItem}
            active={pathname === dashboardItem.to || pathname.startsWith(`${dashboardItem.to}/`)}
          />

          <SideItem
            item={monitoringItem}
            active={false}
          />

          <ReportsDropdownNav
            dropdown={pumpsDropdown}
            pathname={pathname}
            active={activeDropdown === "pumps"}
            opened={openedDropdown === "pumps"}
            onToggle={() => toggleDropdown("pumps")}
          />
          <SideItem item={tanksItem} active={pathname.startsWith(paths.monitoringTanks)} />

          {moduleDropdowns.map(({ key, dropdown }) => (
            <React.Fragment key={key}>
            <ReportsDropdownNav
              dropdown={dropdown}
              pathname={pathname}
              active={activeDropdown === key}
              opened={openedDropdown === key}
              onToggle={() => toggleDropdown(key)}
              onProtectedClick={(to, labelKey) => {
                setPinModalTarget({ to, labelKey });
                setPinValue('');
                setPinError(false);
              }}
            />
            {key==='reports'&&<SideItem item={{labelKey:'Smart Questions',to:paths.smartQuestions,icon:IconMessageQuestion}} active={pathname===paths.smartQuestions}/>}
            </React.Fragment>
          ))}

          {!can('reports.view')&&can('shifts.reconcile')&&<SideItem item={{labelKey:'Shift Reconciliation',to:paths.reportShiftSummary,icon:IconClock}} active={pathname===paths.reportShiftSummary}/>}
          {!can('reports.view')&&can('reports.finance')&&<ReportsDropdownNav dropdown={financeDropdown} pathname={pathname} active={activeDropdown==='finance'} opened={openedDropdown==='finance'} onToggle={()=>toggleDropdown('finance')}/>}
          <ReportsDropdownNav dropdown={settingsDropdown} pathname={pathname} active={activeDropdown==='settings'} opened={openedDropdown==='settings'} onToggle={()=>toggleDropdown('settings')}/>
        </Box>
      </ScrollArea>

      <Box p="sm" style={{ borderTop: "1px solid var(--sidebar-border)" }}>
        <Group wrap="nowrap" gap="sm">
          <UnstyledButton
            onClick={handleLogout}
            className="logout-btn"
            style={{
              flex: 1,
              borderRadius: 8,
              padding: "10px 14px",
              color: "var(--sidebar-text-dim)",
              background: "var(--sidebar-active-bg)",
              border: "1px solid var(--sidebar-border)",
              transition: "all 150ms ease",
              display: "flex",
              alignItems: "center",
            }}
          >
            <Group gap={12} wrap="nowrap">
              <IconLogout size={18} stroke={1.5} />
              <Text size="sm" fw={400}
              style={{
                color: "var(--sidebar-text-active)"
              }}>
                {t('nav.logout')}
              </Text>
            </Group>
          </UnstyledButton>

          <UnstyledButton
            onClick={toggleSidebarTheme}
            aria-label="Toggle Sidebar Theme"
            title="Toggle Sidebar Theme"
            style={{
              width: 44,
              height: 44,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 8,
              color: "var(--sidebar-text-dim)",
              background: "transparent",
              border: "1px solid var(--sidebar-border)",
              transition: "all 150ms ease",
            }}
          >
            {sidebarTheme === "dark" ? (
              <IconSun size={20} stroke={1.5} />
            ) : (
              <IconMoon size={20} stroke={1.5} />
            )}
          </UnstyledButton>
        </Group>
      </Box>

      {/* PIN Gate Modal */}
      <Modal
        opened={!!pinModalTarget}
        onClose={() => { setPinModalTarget(null); setPinValue(''); setPinError(false); }}
        title={
          <Stack gap={2}>
            <Text fw={700} size="sm">{t('pin.required')}</Text>
            <Text size="xs" c="dimmed">{pinModalTarget ? t(pinModalTarget.labelKey) : ''}</Text>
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
    </Box>
  );
}
