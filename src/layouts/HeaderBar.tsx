import { useAccess } from '@/features/access/useAccess';
import { StationSelector } from '@/features/access/StationSelector';
import { StationBell, ShiftReminderButton } from '@/features/notifications/StationBell';
import { useLocation, useNavigate } from "react-router-dom";
import { paths } from "@/routes/paths";
import { IconSearch, IconClockStop } from "@tabler/icons-react";
import { Autocomplete, Button } from "@mantine/core";

import React from "react";
import {
  Group,
  Box,
  Text,
  Badge,
  Avatar,
  ActionIcon,
  Popover,
  UnstyledButton,
  Stack,
  ThemeIcon,
} from "@mantine/core";
import {

  IconMenu2,
  IconLanguage,
  IconCheck,
  IconMapPin,
  IconChevronDown,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { useStationConfig } from "@/hooks/useStationConfig";
import BackendStatusIndicator from "@/components/BackendStatusIndicator";
import { LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/i18n";

const operations = [
  { label: "Daily Sales Summary", path: paths.reportDailySalesSummary },
  { label: "Daily sales report", path: paths.reportDailySales },
  { label: "Pump totals", path: paths.reportPumpTotals },
  { label: "Tank inventory", path: paths.reportTankInventory },
  { label: "Fuel deliveries", path: paths.fuelDeliveries },
  { label: "Fuel prices", path: paths.forecourtFuelPrices },
  { label: "Live pumps", path: paths.monitoringPumps },
  { label: "Tank monitoring", path: paths.monitoringTanks },
  { label: "Shifts", path: paths.stationShifts },
  { label: "Expenses", path: paths.accountExpenses },
  { label: "Reports", path: paths.reports },
];

type BackofficeHeaderProps = {
  dashboard?: boolean;
  forecourt?: boolean;
  showClock?: boolean;
  bannerText?: React.ReactNode;
  onToggleNavbar?: () => void;
};

const EndShift = React.lazy(() => import('@/features/shifts/components/Handover').then(m=>({default:m.EndShift})));

function useClock(): string {
  const [now, setNow] = React.useState<Date>(new Date());

  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return now.toLocaleTimeString('en-US', {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true,
  });
}

export default function BackofficeHeader({
  dashboard,
  forecourt,
  showClock,
  bannerText,
  onToggleNavbar,
}: BackofficeHeaderProps) {
  const [ending,setEnding]=React.useState(false);
  const {allows,session,can}=useAccess();
  const navigate = useNavigate();
  const {pathname} = useLocation();
  const managingRfid = pathname.startsWith(paths.advancedShifts) || pathname.startsWith('/advanced-shifts');
  const { user: authUser } = useAuth();
  const { stationName: configStationName } = useStationConfig();
  const { t, i18n } = useTranslation();

  const timeText = useClock();
  const showBanner = Boolean(bannerText);

  const [userPopoverOpened, setUserPopoverOpened] = React.useState<boolean>(false);
  const [langPopoverOpened, setLangPopoverOpened] = React.useState<boolean>(false);

  const currentLang = (i18n.language?.slice(0, 2) || "en") as SupportedLanguage;
  const currentLangOption = LANGUAGE_OPTIONS.find(l => l.value === currentLang) ?? LANGUAGE_OPTIONS[0];

  const displayName = React.useMemo<string>(() => {
    return authUser?.name || authUser?.username || t('header.user', 'User');
  }, [authUser?.name, authUser?.username, t]);

  const roleLabel = React.useMemo<string>(() => {
    const raw = session.data?.role || authUser?.role || "";
    const t = String(raw).replace(/_/g, " ").trim();
    if (!t) return "User";
    return t.replace(/\b\w/g, (m: string) => m.toUpperCase());
  }, [session.data?.role,authUser?.role]);

  const stationName: string = configStationName || "Station";
  const avatarInitial: string = (displayName || "A").slice(0, 1).toUpperCase();

  return (
    <Group
      h="100%"
      w="100%"
      justify="space-between"
      wrap="nowrap"
      align="center"
    >
      {/* Left side */}
      <Group gap="sm" wrap="nowrap" align="center" style={{ minWidth: 0 }}>
        {dashboard && <>
          <ActionIcon variant="light" color="orange" onClick={onToggleNavbar} aria-label="Toggle navigation"><IconMenu2 size={18}/></ActionIcon>
          <div className="pos-title">Dashboard Overview<small>{new Date().toLocaleDateString('en-GB',{ day:'numeric',month:'long',year:'numeric' })}</small></div>
        </>}
        {onToggleNavbar && !dashboard && (
          <ActionIcon
            variant="subtle"
            radius="md"
            size={36}
            onClick={onToggleNavbar}
            aria-label="Toggle navigation"
            styles={{
              root: {
                border: "1px solid var(--grey-200)",
                background: "var(--grey-50)",
                color: "var(--grey-600)",
                "&:hover": { background: "var(--grey-100)" },
              },
            }}
          >
            <IconMenu2 size={18} />
          </ActionIcon>
        )}

        {(session.data?.stations.length??0)>1 ? <StationSelector/> : !dashboard && <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
          <IconMapPin size={forecourt ? 34 : 22} color="var(--brand-magenta, #e6006d)" />
          <Box style={{ minWidth: 0 }}>
            <Text size={forecourt ? "lg" : "sm"} fw={700} truncate>{stationName}</Text>
            <Text size="xs" c="dimmed" visibleFrom="sm">Station operations</Text>
          </Box>
          <IconChevronDown size={14} color="#7b8498" />
        </Group>}

        {/* Banner (optional) */}
        {showBanner && (
          <Box
            px="md"
            py={10}
            visibleFrom="sm"
            style={{
              background: "var(--fuel-orange-light)",
              border: "1px solid rgba(249, 115, 22, 0.2)",
              borderRadius: 10,
              minWidth: 0,
            }}
          >
            <Text fw={800} c="var(--fuel-orange-deep)" truncate>
              {bannerText}
            </Text>
          </Box>
        )}
      </Group>

      {dashboard && <Autocomplete className="pos-search" aria-label="Search sales operations"
        leftSection={<IconSearch size={18}/>} placeholder="Search sales operations" radius="xl" size="md"
        variant="filled" data={operations.filter(item=>allows(item.path)).map(item => item.label)} onOptionSubmit={label => {
          const item = operations.find(entry => entry.label === label);
          if (item && allows(item.path)) navigate(item.path);
        }} />}
      {/* Right side */}
      <Group gap="xs" wrap="nowrap" align="center">
        {!managingRfid && can('shifts.close') && <Button color="#087873" className="end-shift-button" radius="xl"
          leftSection={<IconClockStop size={18}/>} onClick={()=>setEnding(true)}>End Shift</Button>}
        {can('shifts.view') && <ShiftReminderButton hasBell={can('security.view')}/>}
        {ending && can('shifts.close') && <React.Suspense fallback={null}><EndShift onClose={()=>setEnding(false)}/></React.Suspense>}
        {!dashboard && (!forecourt || showClock) && (
        <Badge
          size="lg"
          radius="md"
          visibleFrom="xs"
          styles={{
            root: {
              height: 36,
              fontWeight: 600,
              letterSpacing: 0.3,
              paddingInline: showClock ? 6 : 14,
              display: "flex",
              alignItems: "center",
              background: showClock ? "transparent" : "var(--grey-50)",
              color: showClock ? "#111429" : "var(--grey-700)",
              border: showClock ? "1px solid transparent" : "1px solid var(--grey-200)",
            },
          }}
        >
          {timeText}
        </Badge>)}

        {/* Backend status indicator */}
        <Box visibleFrom="sm">
          <BackendStatusIndicator dashboard={dashboard || forecourt} />
        </Box>

        {/* Language switcher */}
        <Popover
          opened={langPopoverOpened}
          onChange={setLangPopoverOpened}
          position="bottom-end"
          withArrow
          shadow="md"
          width={200}
        >
          <Popover.Target>
            <ActionIcon
              variant="subtle"
              radius="md"
              size={36}
              onClick={() => setLangPopoverOpened((o) => !o)}
              aria-label="Switch language"
              title={currentLangOption.nativeLabel}
              styles={{
                root: {
                  border: "1px solid var(--grey-200)",
                  background: "var(--grey-50)",
                  color: "var(--grey-600)",
                  "&:hover": { background: "var(--grey-100)" },
                },
              }}
            >
              <IconLanguage size={18} />
            </ActionIcon>
          </Popover.Target>

          <Popover.Dropdown p="xs">
            <Text size="xs" fw={600} c="dimmed" px={4} pb={6} tt="uppercase" style={{ letterSpacing: 0.5 }}>
              {t('header.language', 'Language')}
            </Text>
            <Stack gap={2}>
              {LANGUAGE_OPTIONS.map((option) => {
                const isActive = currentLang === option.value;
                return (
                  <UnstyledButton
                    key={option.value}
                    onClick={() => {
                      i18n.changeLanguage(option.value);
                      setLangPopoverOpened(false);
                    }}
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      borderRadius: 6,
                      background: isActive ? "var(--brand-green-light)" : "transparent",
                      cursor: "pointer",
                    }}
                    className={isActive ? undefined : "nav-item"}
                  >
                    <Group gap="sm" justify="space-between" wrap="nowrap">
                      <Group gap="xs" wrap="nowrap">
                        <Text size="md" lh={1}>
                          {option.value === "en" && "🇬🇧"}
                          {option.value === "fr" && "🇫🇷"}
                          {option.value === "pt" && "🇧🇷"}
                          {option.value === "es" && "🇪🇸"}
                          {option.value === "sw" && "🇰🇪"}
                        </Text>
                        <Text size="sm" fw={isActive ? 600 : 400} c={isActive ? "var(--brand-green)" : "var(--grey-700)"}>
                          {option.nativeLabel}
                        </Text>
                      </Group>
                      {isActive && (
                        <ThemeIcon size={18} radius="xl" color="green" variant="light">
                          <IconCheck size={11} />
                        </ThemeIcon>
                      )}
                    </Group>
                  </UnstyledButton>
                );
              })}
            </Stack>
          </Popover.Dropdown>
        </Popover>

        {can('security.view')&&<StationBell dashboard={dashboard} />}

        <Popover
          opened={userPopoverOpened}
          onChange={setUserPopoverOpened}
          position="bottom-end"
          withArrow
          shadow="md"
        >
          <Popover.Target>
            <UnstyledButton
              aria-label="User menu"
              onClick={() => setUserPopoverOpened((o) => !o)}
              style={{
                width: "auto",
                minWidth: 40,
                height: 36,
                padding: "0 6px",
                borderRadius: 18,
                display: "flex",
                alignItems: "center",
                border: "1px solid var(--grey-200)",
                background: "var(--grey-50)",
              }}
            >
              <Group gap={8} wrap="nowrap" visibleFrom="sm">
                <Avatar radius="xl" color="pink" size={30}>{avatarInitial}</Avatar>
                <Box ta="left">
                  <Text size={dashboard || forecourt ? "md" : "xs"} fw={700} lh={1.2}>{displayName}</Text>
                  <Text size="xs" c="dimmed" lh={1.2}>{roleLabel}</Text>
                </Box>
                <IconChevronDown size={14} color="#7b8498" />
              </Group>
              <Avatar radius="xl" color="pink" size={30} hiddenFrom="sm">{avatarInitial}</Avatar>
            </UnstyledButton>
          </Popover.Target>

          <Popover.Dropdown>
            <Text fw={800} size="sm">
              {displayName}
            </Text>
            <Text c="dimmed" size="xs">
              {roleLabel}
            </Text>
          </Popover.Dropdown>
        </Popover>
      </Group>
    </Group>
  );
}
