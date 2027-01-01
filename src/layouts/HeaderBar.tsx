import { notifications } from '@mantine/notifications';
import { uiText } from '@/lib/i18n';
import './headerBar.css';
import { useAccess } from '@/features/access/useAccess';
import { StationSelector } from '@/features/access/StationSelector';
import { SiteMenu } from '@/features/sites/Sites';
import { StationNotifications, ShiftReminderButton } from '@/features/notifications/StationBell';
import { useLocation, useNavigate } from "react-router-dom";
import { paths } from "@/routes/paths";
import { IconSearch, IconClockStop, IconHelpCircle, IconSettings, IconFilePencil } from "@tabler/icons-react";
import { Autocomplete, Button, Modal } from "@mantine/core";

import React from "react";
import {
  Group,
  Text,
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
import { LANGUAGE_OPTIONS, setProfileLanguage } from "@/lib/i18n";

const operations = [
  { label: "Cashier POS", path: paths.posTerminal },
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
  onToggleNavbar: () => void;
  onEndShift?: () => void;
  accountActions?: React.ReactNode;
  navigationLocked?: boolean;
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
  onToggleNavbar,
  onEndShift,
  accountActions,
  navigationLocked = false,
}: BackofficeHeaderProps) {
  const [ending,setEnding]=React.useState(false);
  const {allows,session,can}=useAccess();
  const navigate = useNavigate();
  const {pathname} = useLocation();
  const dashboard = pathname === paths.dashboard;
  const canNavigate = (path: string) => !navigationLocked && allows(path);
  const { user: authUser } = useAuth();
  const { stationName: configStationName } = useStationConfig();
  const { t, i18n } = useTranslation();

  const timeText = useClock();

  const [userPopoverOpened, setUserPopoverOpened] = React.useState<boolean>(false);
  const [langPopoverOpened, setLangPopoverOpened] = React.useState<boolean>(false);

  const currentLang = i18n.language;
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

  const [tools,setTools]=React.useState(false);
  const language=<Popover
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
              aria-label={uiText('ui.Switch_language')}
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

          <Popover.Dropdown p="xs" style={{maxHeight:"65dvh",overflowY:"auto"}}>
            <Text size="xs" fw={600} c="dimmed" px={4} pb={6} tt="uppercase" style={{ letterSpacing: 0.5 }}>
              {t('header.language', 'Language')}
            </Text>
            <Stack gap={2}>
              {LANGUAGE_OPTIONS.map((option) => {
                const isActive = currentLang === option.value;
                return (
                  <UnstyledButton
                    key={option.value} data-lang={option.value} aria-pressed={isActive}
                    onClick={() => {
                      if(!setProfileLanguage(option.value)) notifications.show({color:'orange',message:uiText('ui.Unable_to_save_language_on_this_device')});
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
                        <Text size="xs" fw={700} c="dimmed" w={30}>{option.value.toUpperCase()}</Text>
                        <Text size="sm" fw={isActive ? 600 : 400} c={isActive ? "var(--brand-green)" : "var(--grey-700)"}>
                          <bdi lang={option.value}>{option.nativeLabel}</bdi>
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
        </Popover>;
  const endShift = onEndShift ?? (()=>setEnding(true));

  return (
    <header className="station-topbar no-print">
    <Group className="station-header" h="100%" w="100%" justify="space-between" wrap="nowrap">
      <Group className="station-header-left" wrap="nowrap">
        <ActionIcon variant="subtle" aria-label={uiText('ui.Toggle_navigation')} onClick={onToggleNavbar}>
          <IconMenu2/>
        </ActionIcon>
        {!navigationLocked&&<SiteMenu/>}
        {!navigationLocked && (session.data?.stations.length??0)>1 ? <StationSelector/> :
          <Popover position="bottom-start" shadow="md" width={270}>
            <Popover.Target>
              <button type="button" className="bo-station" title={stationName}>
                <IconMapPin/><span>{stationName}</span><IconChevronDown/>
              </button>
            </Popover.Target>
            <Popover.Dropdown>
              <Stack gap="xs">
                <Text fw={700}>{stationName}</Text>
                <Text size="sm">{new Date().toLocaleDateString('en-GB',{dateStyle:'long'})} · {timeText}</Text>
                <BackendStatusIndicator dashboard/>
              </Stack>
            </Popover.Dropdown>
          </Popover>}
      </Group>
      <Group className="station-header-actions" wrap="nowrap">
        {can('shifts.close') && <Button color="#c90049" className="end-shift-button" radius="xl"
          leftSection={<IconClockStop size={18}/>} onClick={endShift}>{uiText('shifts.endShift')}</Button>}
        {ending && can('shifts.close') && <React.Suspense fallback={null}><EndShift onClose={()=>setEnding(false)}/></React.Suspense>}
        {(can('security.view') || can('shifts.view')) && <StationNotifications
          showBell={can('security.view')} navigationLocked={navigationLocked}/>}
        <Popover position="bottom-end" shadow="md" width={300}>
          <Popover.Target>
            <ActionIcon variant="subtle" aria-label={dashboard?uiText('ui.Dashboard_help'):uiText('ui.Help')} title={uiText('ui.Help')}><IconHelpCircle/></ActionIcon>
          </Popover.Target>
          <Popover.Dropdown>
            <Stack gap="xs">
              {dashboard ? <>
                <Text fw={700}>{uiText('ui.Business_overview')}</Text>
                <Text size="sm">{uiText('ui.Choose_a_sales_period_to_update_revenue_volume_and_activity_Pump')}</Text>
                <Text size="sm">{uiText('ui.Use_Customize_to_choose_your_panels_Use_the_arrows_in_the_sideba')}</Text>
              </> : <>
                <Text fw={700}>{onEndShift ? uiText('nav.posTerminal') : uiText('ui.Station_help')}</Text>
                <Text size="sm">{onEndShift
                  ? uiText('ui.Open_the_menu_for_cashier_details_and_register_actions_Hold_or_f')
                  : uiText('ui.Open_the_menu_to_browse_pages_Select_the_station_name_for_statio')}</Text>
                <Text size="sm">{uiText('ui.Use_the_gear_to_check_the_connection_change_language_or_find_sta')}</Text>
              </>}
              {canNavigate(paths.support)&&<Button color="#c70049" onClick={()=>navigate(paths.support)}>{uiText('ui.Support_User_Manual')}</Button>}
              {canNavigate(paths.smartQuestions)&&<Button variant="light" color="#c70049" onClick={()=>navigate(paths.smartQuestions)}>{uiText('ui.Smart_Questions')}</Button>}
            </Stack>
          </Popover.Dropdown>
        </Popover>
        {language}
        <ActionIcon variant="subtle" aria-label={uiText('ui.Station_settings_and_tools')} title={uiText('ui.Station_settings_and_tools')} onClick={()=>setTools(true)}><IconSettings/></ActionIcon>
        <Modal centered opened={tools} onClose={()=>setTools(false)} title={<b>{uiText('ui.Station_settings_and_tools')}</b>}>
          <Stack>
            {navigationLocked ? <Text size="sm">{uiText('ui.Hold_or_finish_the_current_sale_before_switching_stations_or_ope')}</Text> :
              <Autocomplete aria-label={uiText('ui.Search_sales_operations')}
                leftSection={<IconSearch size={18}/>} placeholder={uiText('ui.Search_sales_operations')} radius="xl" size="md"
                variant="filled" data={operations.filter(item=>allows(item.path)).map(item => item.label)} onOptionSubmit={label => {
                  const item = operations.find(entry => entry.label === label);
                  if (item && canNavigate(item.path)){setTools(false);navigate(item.path)}
                }} />}
            <Group justify="space-between"><Text>{new Date().toLocaleDateString('en-GB',{dateStyle:'long'})}</Text><Text>{timeText}</Text></Group>
            <BackendStatusIndicator dashboard/>
            {can('shifts.view')&&<ShiftReminderButton/>}
            {canNavigate(paths.documentDesign)&&<Button variant="light" color="pink" leftSection={<IconFilePencil size={18}/>}
              onClick={()=>{setTools(false);navigate(paths.documentDesign)}}>{t('nav.documentDesign')}</Button>}
            {canNavigate(paths.settings)&&<Button color="#c70049" onClick={()=>{setTools(false);navigate(paths.settings)}}>{uiText('ui.Open_settings')}</Button>}
          </Stack>
        </Modal>
        <Popover
          opened={userPopoverOpened}
          onChange={setUserPopoverOpened}
          position="bottom-end"
          withArrow
          shadow="md"
        >
          <Popover.Target>
            <UnstyledButton
              aria-label={uiText('ui.User_menu')}
              onClick={() => setUserPopoverOpened((o) => !o)}
              className="station-profile"
            >
              <Avatar radius="xl" color="pink" size={32}>{avatarInitial}</Avatar>
              <span className="station-user-label">{displayName}</span>
              <IconChevronDown size={14} />
            </UnstyledButton>
          </Popover.Target>

          <Popover.Dropdown>
            <Text fw={800} size="sm">
              {displayName}
            </Text>
            <Text c="dimmed" size="xs">
              {roleLabel}
            </Text>
            {accountActions && <Stack gap="xs" mt="sm" onClick={()=>setUserPopoverOpened(false)}>{accountActions}</Stack>}
          </Popover.Dropdown>
        </Popover>
      </Group>
    </Group>
    </header>
  );
}
