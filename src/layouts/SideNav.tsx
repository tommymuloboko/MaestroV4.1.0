import React from "react";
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
import maestroLogo from "@/assets/logo.svg";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";

type Item = { label: string; to: string; icon: React.ElementType; sectionLabel?: string; pinProtected?: boolean };
type DropdownItem = {
  label: string;
  icon: React.ElementType;
  basePath: string;
  children: Item[];
};

const topItems: Item[] = [
  { label: "Dashboard", to: paths.dashboard, icon: IconDashboard },
  { label: "POS", to: paths.posTerminal, icon: IconBuildingStore },
  { label: "Monitoring", to: paths.monitoring, icon: IconActivity },
];

const mainItems: Item[] = [
  { label: "Manage Shifts", to: paths.advancedShifts, icon: IconRocket },
  { label: "Banking", to: paths.banking, icon: IconBuildingBank },
];

const forecourtDropdown: DropdownItem = {
  label: "Forecourt Functions",
  icon: IconGasStation,
  basePath: paths.forecourt,
  children: [
    { label: "Fuel Prices", to: paths.forecourtFuelPrices, icon: IconCurrencyDollar, pinProtected: true },
    { label: "Set Fuel Prices", to: paths.forecourtSetPrices, icon: IconEditCircle, pinProtected: true },
    { label: "Price Scheduler", to: paths.forecourtScheduler, icon: IconCalendarEvent, pinProtected: true },
    { label: "Emergency Pump Shutdown", to: paths.forecourtUnitMaster, icon: IconLayoutDashboard, pinProtected: true },
  ],
};

const reportsDropdown: DropdownItem = {
  label: "Reports",
  icon: IconReportAnalytics,
  basePath: paths.reports,
  children: [
    { label: "Day End Report", to: paths.dayEndReport(new Date().toISOString().split('T')[0]), icon: IconFileAnalytics },
    { label: "Shift Summary", to: paths.reportShiftSummary, icon: IconClipboardList },
    { label: "Daily Sales", to: paths.reportDailySales, icon: IconCash },
    { label: "Attendant Performance", to: paths.reportAttendantPerformance, icon: IconUserCheck },
    { label: "Pump Totals", to: paths.reportPumpTotals, icon: IconEngine },
    { label: "Tank Inventory", to: paths.reportTankInventory, icon: IconBarrel },
    { label: "Fuel Delivery", to: paths.reportFuelDelivery, icon: IconTruckDelivery },
    { label: "Variance Report", to: paths.reportVariance, icon: IconScale },
    { label: "Debtors Transactions", to: paths.fuelPosTransactions, icon: IconCash },
    { label: "Tank vs Pump", to: paths.reportTankVsPump, icon: IconChartBar },
    { label: "Offline Sales", to: paths.reportExceptionOfflineSales, icon: IconWifiOff, sectionLabel: "Exception Reports" },
    { label: "Tank vs Pump Variance", to: paths.reportExceptionTankVsPumpVariance, icon: IconAlertTriangle },
    { label: "General Maestro Reports", to: paths.generalMaestroReport, icon: IconFileAnalytics },
  ],
};

const managementDropdown: DropdownItem = {
  label: "Management",
  icon: IconBriefcase,
  basePath: paths.management,
  children: [
    { label: "Attendants", to: paths.attendants, icon: IconUserPlus },
    { label: "RFID Tags", to: paths.managementRfidTags, icon: IconNfc },
    { label: "Tag Enrollment", to: paths.tagEnrollment, icon: IconDeviceFloppy },
  ],
};

const fuelPosDropdown: DropdownItem = {
  label: "POS Function",
  icon: IconCreditCard,
  basePath: paths.fuelPos,
  children: [
    { label: "Accounts", to: paths.fuelPosAccounts, icon: IconUsers, pinProtected: true },
    { label: "Fleet & Drivers", to: paths.fuelPosFleet, icon: IconCar, pinProtected: true },
    { label: "Transactions", to: paths.fuelPosTransactions, icon: IconGasStation },
    { label: "Attendants Transactions", to: paths.managementRfidTransactions, icon: IconReceipt2 },
    { label: "Statements", to: paths.fuelPosStatements, icon: IconFileAnalytics, pinProtected: true },
    { label: "Invoices & Payments", to: paths.fuelPosInvoices, icon: IconFileInvoice },
    { label: "Fueling Rules", to: paths.fuelPosRules, icon: IconShield },
    { label: "Reports", to: paths.fuelPosReports, icon: IconChartBar },
    { label: "Monitor OTP Orders", to: paths.fuelPosOtpOrders, icon: IconKey },
  ],
};

const bottomItems: Item[] = [
  { label: "Admin Functions", to: paths.adminFunctions, icon: IconTool },
  { label: "Security & Compliance", to: paths.security, icon: IconShieldCheck },
  { label: "Settings", to: paths.settings, icon: IconSettings },
];

function SideItem({ item, active }: { item: Item; active: boolean }) {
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
          {item.label}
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
  onProtectedClick?: (to: string, label: string) => void;
}) {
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
            {dropdown.label}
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
                {child.sectionLabel && (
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
                    {child.sectionLabel}
                  </Text>
                )}
                <UnstyledButton
                  component={RRNavLink}
                  to={child.to}
                  onClick={child.pinProtected ? (e: React.MouseEvent) => {
                    e.preventDefault();
                    onProtectedClick?.(child.to, child.label);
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
                      {child.label}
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

  // PIN gate state
  const DEFAULT_PIN = '12345678';
  const [pinModalTarget, setPinModalTarget] = React.useState<{ to: string; label: string } | null>(null);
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
              width: 36,
              height: 36,
              borderRadius: 10,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <img src={maestroLogo} alt="Maestro" width={36} height={36} />
          </Box>
          <div>
            <Text c="var(--sidebar-text-active)" fw={700} size="sm" lh={1.2}>
              MAESTRO
            </Text>
            <Text size="xs" c="var(--sidebar-text-dim)" lh={1.2}>
              Fuel System
            </Text>
          </div>
        </Group>
      </Box>

      {/* Section label */}
      <Box px="md" pt="sm" pb={4}>
        <Text size="xs" fw={600} c="var(--sidebar-text-dim)" tt="uppercase" lh={1} style={{ letterSpacing: 0.8 }}>
          Menu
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
            onProtectedClick={(to, label) => { setPinModalTarget({ to, label }); setPinValue(''); setPinError(false); }}
          />

          {/* Fuel POS Dropdown */}
          <ReportsDropdownNav
            dropdown={fuelPosDropdown}
            pathname={pathname}
            opened={openedDropdown === "fuelpos"}
            onToggle={() => toggleDropdown("fuelpos")}
            onProtectedClick={(to, label) => { setPinModalTarget({ to, label }); setPinValue(''); setPinError(false); }}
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
                Logout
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
            <Text fw={700} size="sm">PIN Required</Text>
            <Text size="xs" c="dimmed">{pinModalTarget?.label}</Text>
          </Stack>
        }
        size="xs"
        centered
        withCloseButton
      >
        <Stack gap="md" py="xs">
          <Text size="sm" ta="center" c="dimmed">Enter your 8-digit PIN to access this section</Text>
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
            <Text size="xs" c="red" ta="center" fw={500}>Incorrect PIN. Please try again.</Text>
          )}
          <Text size="xs" c="dimmed" ta="center">Default PIN: 12345678</Text>
        </Stack>
      </Modal>
    </Box>
  );
}
