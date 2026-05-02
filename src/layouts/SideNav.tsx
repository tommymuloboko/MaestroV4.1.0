import React from "react";
import { NavLink as RRNavLink, useLocation, useNavigate } from "react-router-dom";
import { Group, ScrollArea, Text, UnstyledButton, Box, Collapse } from "@mantine/core";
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
  IconFileAnalytics,
  IconNfc,
  IconRocket,
  IconDeviceFloppy,
  IconChartBar,
  IconWifiOff,
  IconAlertTriangle,
  IconBuildingBank,
} from "@tabler/icons-react";
import maestroLogo from "@/assets/logo.svg";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";

type Item = { label: string; to: string; icon: React.ElementType; sectionLabel?: string };
type DropdownItem = {
  label: string;
  icon: React.ElementType;
  basePath: string;
  children: Item[];
};

const topItems: Item[] = [
  { label: "Dashboard", to: paths.dashboard, icon: IconDashboard },
  { label: "Monitoring", to: paths.monitoring, icon: IconActivity },
];

const mainItems: Item[] = [
  { label: "Manage Shifts", to: paths.advancedShifts, icon: IconRocket },
  { label: "Banking", to: paths.banking, icon: IconBuildingBank },
  { label: "Attendants", to: paths.attendants, icon: IconUserPlus },
  { label: "Account Holders", to: paths.debtors, icon: IconUsers },
  { label: "Day End Report", to: paths.dayEndReport(new Date().toISOString().split('T')[0]), icon: IconFileAnalytics },
  { label: "General Maestro Reports", to: paths.generalMaestroReport, icon: IconFileAnalytics },
];

const forecourtDropdown: DropdownItem = {
  label: "Forecourt",
  icon: IconGasStation,
  basePath: paths.forecourt,
  children: [
    { label: "Fuel Prices", to: paths.forecourtFuelPrices, icon: IconCurrencyDollar },
    { label: "Set Fuel Prices", to: paths.forecourtSetPrices, icon: IconEditCircle },
    { label: "Price Scheduler", to: paths.forecourtScheduler, icon: IconCalendarEvent },
    { label: "Unit Master", to: paths.forecourtUnitMaster, icon: IconLayoutDashboard },
  ],
};

const reportsDropdown: DropdownItem = {
  label: "Reports",
  icon: IconReportAnalytics,
  basePath: paths.reports,
  children: [
    { label: "Shift Summary", to: paths.reportShiftSummary, icon: IconClipboardList },
    { label: "Daily Sales", to: paths.reportDailySales, icon: IconCash },
    { label: "Attendant Performance", to: paths.reportAttendantPerformance, icon: IconUserCheck },
    { label: "Pump Totals", to: paths.reportPumpTotals, icon: IconEngine },
    { label: "Tank Inventory", to: paths.reportTankInventory, icon: IconBarrel },
    { label: "Variance Report", to: paths.reportVariance, icon: IconScale },
    { label: "Debtors Transactions", to: paths.reportDebtorsTransactions, icon: IconCash },
    { label: "Tank vs Pump", to: paths.reportTankVsPump, icon: IconChartBar },
    { label: "Offline Sales", to: paths.reportExceptionOfflineSales, icon: IconWifiOff, sectionLabel: "Exception Reports" },
    { label: "Tank vs Pump Variance", to: paths.reportExceptionTankVsPumpVariance, icon: IconAlertTriangle },
  ],
};

const managementDropdown: DropdownItem = {
  label: "Management",
  icon: IconBriefcase,
  basePath: paths.management,
  children: [
    { label: "RFID Tags", to: paths.managementRfidTags, icon: IconNfc },
    { label: "RFID Transactions", to: paths.managementRfidTransactions, icon: IconReceipt2 },
    { label: "Tag Enrollment", to: paths.tagEnrollment, icon: IconDeviceFloppy },
  ],
};

const bottomItems: Item[] = [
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
}: {
  dropdown: DropdownItem;
  pathname: string;
  opened: boolean;
  onToggle: () => void;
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
                key={child.to}
                component={RRNavLink}
                to={child.to}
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

const dropdownKeys = ["management", "forecourt", "reports"] as const;
type DropdownKey = typeof dropdownKeys[number];

function getActiveDropdown(pathname: string): DropdownKey | null {
  if (pathname.startsWith(managementDropdown.basePath)) return "management";
  if (pathname.startsWith(forecourtDropdown.basePath)) return "forecourt";
  if (pathname.startsWith(reportsDropdown.basePath)) return "reports";
  return null;
}

export default function SideNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();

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

          {/* Forecourt Dropdown */}
          <ReportsDropdownNav
            dropdown={forecourtDropdown}
            pathname={pathname}
            opened={openedDropdown === "forecourt"}
            onToggle={() => toggleDropdown("forecourt")}
          />

          {/* Reports Dropdown */}
          <ReportsDropdownNav
            dropdown={reportsDropdown}
            pathname={pathname}
            opened={openedDropdown === "reports"}
            onToggle={() => toggleDropdown("reports")}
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
    </Box>
  );
}
