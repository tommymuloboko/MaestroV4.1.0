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
  IconSettings,
  IconLogout,
  IconUserPlus,
  IconClock,
  IconShieldCheck,
  IconSun,
  IconMoon,
  IconChevronDown,
  IconChevronRight,
  IconClipboardList,
  IconCash,
  IconUserCheck,
  IconEngine,
  IconBarrel,
  IconScale,
  IconCurrencyDollar,
  IconEditCircle,
  IconCalendarEvent,
  IconLayoutDashboard,
  IconReceipt2,
  IconBriefcase,
  IconTool,
  IconFileAnalytics,
  IconNfc,
  IconRocket,
  IconDeviceFloppy,
  IconChartBar,
  IconWifiOff,
  IconAlertTriangle,
  IconBuildingBank,
  IconCreditCard,
  IconCar,
  IconFileInvoice,
  IconShield,
  IconKey,
  IconBuildingStore,
  IconTruckDelivery,
} from "@tabler/icons-react";
import maestroFmsLogo from "@/assets/logo/maestro-fms.png";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";

type Item = { labelKey: string; to: string; icon: React.ElementType; sectionLabelKey?: string; pinProtected?: boolean };
type DropdownItem = {
  labelKey: string;
  icon: React.ElementType;
  basePath: string;
  children: Item[];
};

const topItems: Item[] = [
  { labelKey: "nav.dashboard", to: paths.dashboard, icon: IconDashboard },
  { labelKey: "nav.pos", to: paths.posTerminal, icon: IconBuildingStore },
  { labelKey: "nav.monitoring", to: paths.monitoring, icon: IconActivity },
];

const mainItems: Item[] = [
  { labelKey: "nav.manageShifts", to: paths.advancedShifts, icon: IconRocket },
  { labelKey: "nav.banking", to: paths.banking, icon: IconBuildingBank },
];

const forecourtDropdown: DropdownItem = {
  labelKey: "nav.forecourt",
  icon: IconGasStation,
  basePath: paths.forecourt,
  children: [
    { labelKey: "nav.fuelPrices", to: paths.forecourtFuelPrices, icon: IconCurrencyDollar, pinProtected: true },
    { labelKey: "nav.setFuelPrices", to: paths.forecourtSetPrices, icon: IconEditCircle, pinProtected: true },
    { labelKey: "nav.priceScheduler", to: paths.forecourtScheduler, icon: IconCalendarEvent, pinProtected: true },
    { labelKey: "nav.emergencyPumpShutdown", to: paths.forecourtUnitMaster, icon: IconLayoutDashboard, pinProtected: true },
  ],
};

const reportsDropdown: DropdownItem = {
  labelKey: "nav.reports",
  icon: IconReportAnalytics,
  basePath: paths.reports,
  children: [
    { labelKey: "nav.dayEndReport", to: paths.dayEndReport(new Date().toISOString().split('T')[0]), icon: IconFileAnalytics },
    { labelKey: "nav.shiftSummary", to: paths.reportShiftSummary, icon: IconClipboardList },
    { labelKey: "nav.dailySales", to: paths.reportDailySales, icon: IconCash },
    { labelKey: "nav.attendantPerformance", to: paths.reportAttendantPerformance, icon: IconUserCheck },
    { labelKey: "nav.pumpTotals", to: paths.reportPumpTotals, icon: IconEngine },
    { labelKey: "nav.tankInventory", to: paths.reportTankInventory, icon: IconBarrel },
    { labelKey: "nav.fuelDelivery", to: paths.reportFuelDelivery, icon: IconTruckDelivery },
    { labelKey: "nav.varianceReport", to: paths.reportVariance, icon: IconScale },
    { labelKey: "nav.debtorsTransactions", to: paths.fuelPosTransactions, icon: IconCash },
    { labelKey: "nav.tankVsPump", to: paths.reportTankVsPump, icon: IconChartBar },
    { labelKey: "nav.offlineSales", to: paths.reportExceptionOfflineSales, icon: IconWifiOff, sectionLabelKey: "nav.exceptionReports" },
    { labelKey: "nav.tankVsPumpVariance", to: paths.reportExceptionTankVsPumpVariance, icon: IconAlertTriangle },
    { labelKey: "nav.generalMaestroReports", to: paths.generalMaestroReport, icon: IconFileAnalytics },
  ],
};

const managementDropdown: DropdownItem = {
  labelKey: "nav.management",
  icon: IconBriefcase,
  basePath: paths.management,
  children: [
    { labelKey: "nav.attendants", to: paths.attendants, icon: IconUserPlus },
    { labelKey: "nav.rfidTags", to: paths.managementRfidTags, icon: IconNfc },
    { labelKey: "nav.tagEnrollment", to: paths.tagEnrollment, icon: IconDeviceFloppy },
  ],
};

const fuelPosDropdown: DropdownItem = {
  labelKey: "nav.posFunction",
  icon: IconCreditCard,
  basePath: paths.fuelPos,
  children: [
    { labelKey: "nav.accounts", to: paths.fuelPosAccounts, icon: IconUsers, pinProtected: true },
    { labelKey: "nav.fleetAndDrivers", to: paths.fuelPosFleet, icon: IconCar, pinProtected: true },
    { labelKey: "nav.transactions", to: paths.fuelPosTransactions, icon: IconGasStation },
    { labelKey: "nav.attendantsTransactions", to: paths.managementRfidTransactions, icon: IconReceipt2 },
    { labelKey: "nav.statements", to: paths.fuelPosStatements, icon: IconFileAnalytics, pinProtected: true },
    { labelKey: "nav.invoicesAndPayments", to: paths.fuelPosInvoices, icon: IconFileInvoice },
    { labelKey: "nav.fuelingRules", to: paths.fuelPosRules, icon: IconShield },
    { labelKey: "nav.reports", to: paths.fuelPosReports, icon: IconChartBar },
    { labelKey: "nav.monitorOtpOrders", to: paths.fuelPosOtpOrders, icon: IconKey },
  ],
};

const bottomItems: Item[] = [
  { labelKey: "nav.adminFunctions", to: paths.adminFunctions, icon: IconTool },
  { labelKey: "nav.securityAndCompliance", to: paths.security, icon: IconShieldCheck },
  { labelKey: "nav.settings", to: paths.settings, icon: IconSettings },
];

function SideItem({ item, active }: { item: Item; active: boolean }) {
  const { t } = useTranslation();
  const Icon = item.icon;

  return (
    <UnstyledButton
      component={RRNavLink}
      to={item.to}
      className={active ? undefined : "nav-item"}
      style={{
        width: "100%",
        borderRadius: 8,
        padding: "10px 14px",
        marginBottom: 2,
        color: active ? "var(--sidebar-text-active)" : "var(--sidebar-text)",
        background: active ? "var(--sidebar-active-bg)" : "transparent",
        borderLeft: active ? "3px solid var(--sidebar-active-border)" : "3px solid transparent",
        transition: "all 150ms ease",
        display: "flex",
        alignItems: "center",
      }}
    >
      <Group gap={12} wrap="nowrap">
        <Icon
          size={20}
          stroke={1.5}
          style={{ color: active ? "var(--sidebar-icon-active)" : "var(--sidebar-text-dim)" }}
        />
        <Text size="sm" fw={active ? 600 : 400}>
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
}: {
  dropdown: DropdownItem;
  pathname: string;
  opened: boolean;
  onToggle: () => void;
  onProtectedClick?: (to: string, labelKey: string) => void;
}) {
  const { t } = useTranslation();
  const isActive = pathname.startsWith(dropdown.basePath);
  const Icon = dropdown.icon;

  return (
    <>
      <UnstyledButton
        onClick={onToggle}
        className={isActive && !opened ? undefined : "nav-item"}
        style={{
          width: "100%",
          borderRadius: 8,
          padding: "10px 14px",
          marginBottom: 2,
          color: isActive ? "var(--sidebar-text-active)" : "var(--sidebar-text)",
          background: isActive && !opened ? "var(--sidebar-active-bg)" : "transparent",
          borderLeft: isActive ? "3px solid var(--sidebar-active-border)" : "3px solid transparent",
          transition: "all 150ms ease",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Group gap={12} wrap="nowrap">
          <Icon
            size={20}
            stroke={1.5}
            style={{ color: isActive ? "var(--sidebar-icon-active)" : "var(--sidebar-text-dim)" }}
          />
          <Text size="sm" fw={isActive ? 600 : 400}>
            {t(dropdown.labelKey)}
          </Text>
        </Group>
        {opened ? (
          <IconChevronDown size={16} stroke={1.5} style={{ color: "var(--sidebar-text-dim)" }} />
        ) : (
          <IconChevronRight size={16} stroke={1.5} style={{ color: "var(--sidebar-text-dim)" }} />
        )}
      </UnstyledButton>

      <Collapse in={opened}>
        <Box pl={20} py={2}>
          {dropdown.children.map((child) => {
            const childActive = pathname === child.to || pathname.startsWith(child.to + '/');
            const ChildIcon = child.icon;
            return (
              <React.Fragment key={child.to}>
                {child.sectionLabelKey && (
                  <Text
                    size="xs"
                    fw={600}
                    c="var(--sidebar-text-dim)"
                    tt="uppercase"
                    px={12}
                    pt={10}
                    pb={4}
                    style={{ letterSpacing: 0.6, borderTop: "1px solid var(--sidebar-border)", marginTop: 4 }}
                  >
                    {t(child.sectionLabelKey)}
                  </Text>
                )}
                <UnstyledButton
                  component={RRNavLink}
                  to={child.to}
                  onClick={child.pinProtected ? (e: React.MouseEvent) => {
                    e.preventDefault();
                    onProtectedClick?.(child.to, child.labelKey);
                  } : undefined}
                  className={childActive ? undefined : "nav-item"}
                  style={{
                    width: "100%",
                    borderRadius: 8,
                    padding: "8px 12px",
                    marginBottom: 1,
                    color: childActive ? "var(--sidebar-text-active)" : "var(--sidebar-text)",
                    background: childActive ? "var(--sidebar-active-bg)" : "transparent",
                    borderLeft: childActive ? "2px solid var(--sidebar-active-border)" : "2px solid transparent",
                    transition: "all 150ms ease",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <Group gap={10} wrap="nowrap">
                    <ChildIcon
                      size={16}
                      stroke={1.5}
                      style={{ color: childActive ? "var(--sidebar-icon-active)" : "var(--sidebar-text-dim)" }}
                    />
                    <Text size="xs" fw={childActive ? 600 : 400}>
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

const dropdownKeys = ["management", "forecourt", "reports", "fuelpos"] as const;
type DropdownKey = typeof dropdownKeys[number];

function getActiveDropdown(pathname: string): DropdownKey | null {
  if (pathname.startsWith(managementDropdown.basePath)) return "management";
  if (pathname.startsWith(forecourtDropdown.basePath)) return "forecourt";
  if (pathname.startsWith(reportsDropdown.basePath)) return "reports";
  if (pathname.startsWith(fuelPosDropdown.basePath)) return "fuelpos";
  return null;
}

export default function SideNav() {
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

  // Accordion: track which single dropdown is open
  const [openedDropdown, setOpenedDropdown] = React.useState<DropdownKey | null>(
    () => getActiveDropdown(pathname)
  );

  // Auto-expand the matching dropdown on route changes
  React.useEffect(() => {
    const active = getActiveDropdown(pathname);
    if (active) setOpenedDropdown(active);
  }, [pathname]);

  const toggleDropdown = (key: DropdownKey) =>
    setOpenedDropdown((prev) => (prev === key ? null : key));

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
      className={sidebarTheme === "dark" ? "theme-sidebar-dark" : ""}
      style={{
        height: "100%",
        background: "var(--sidebar-bg)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Brand */}
      <Box p="md" pb="sm" style={{ borderBottom: "1px solid var(--sidebar-border)" }}>
        <Group gap={10}>
          <Box
            style={{
              width: 48,
              height: 48,
              borderRadius: 10,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: '#fff',
              border: '1px solid var(--sidebar-border)',
            }}
          >
            <img src={maestroFmsLogo} alt="Maestro FMS Logo" width={44} height={44} style={{objectFit: 'contain'}} />
          </Box>
        </Group>
      </Box>

      {/* Section label */}
      <Box px="md" pt="sm" pb={4}>
        <Text size="xs" fw={600} c="var(--sidebar-text-dim)" tt="uppercase" lh={1} style={{ letterSpacing: 0.8 }}>
          {t('nav.menu')}
        </Text>
      </Box>

      {/* Navigation */}
      <ScrollArea style={{ flex: 1 }} px="xs" scrollbarSize={4}>
        <Box py={4}>
          {topItems.map((item) => (
            <SideItem
              key={item.to}
              item={item}
              active={pathname === item.to || pathname.startsWith(item.to + "/")}
            />
          ))}

          {/* Management Dropdown — below Monitoring */}
          <ReportsDropdownNav
            dropdown={managementDropdown}
            pathname={pathname}
            opened={openedDropdown === "management"}
            onToggle={() => toggleDropdown("management")}
          />

          {mainItems.map((item) => (
            <SideItem
              key={item.to}
              item={item}
              active={pathname === item.to || pathname.startsWith(item.to + "/")}
            />
          ))}

          {/* Reports Dropdown */}
          <ReportsDropdownNav
            dropdown={reportsDropdown}
            pathname={pathname}
            opened={openedDropdown === "reports"}
            onToggle={() => toggleDropdown("reports")}
          />

          {/* Forecourt Dropdown */}
          <ReportsDropdownNav
            dropdown={forecourtDropdown}
            pathname={pathname}
            opened={openedDropdown === "forecourt"}
            onToggle={() => toggleDropdown("forecourt")}
            onProtectedClick={(to, labelKey) => { setPinModalTarget({ to, labelKey }); setPinValue(''); setPinError(false); }}
          />

          {/* Fuel POS Dropdown */}
          <ReportsDropdownNav
            dropdown={fuelPosDropdown}
            pathname={pathname}
            opened={openedDropdown === "fuelpos"}
            onToggle={() => toggleDropdown("fuelpos")}
            onProtectedClick={(to, labelKey) => { setPinModalTarget({ to, labelKey }); setPinValue(''); setPinError(false); }}
          />

          {bottomItems.map((item) => (
            <SideItem
              key={item.to}
              item={item}
              active={pathname === item.to || pathname.startsWith(item.to + "/")}
            />
          ))}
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
              background: "#333",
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
                color: "orange"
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
