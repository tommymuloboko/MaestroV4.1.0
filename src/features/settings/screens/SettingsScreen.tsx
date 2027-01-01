import { useAccess } from '@/features/access/useAccess';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { paths } from '@/routes/paths';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Paper,
  Stack,
  Group,
  Text,
  UnstyledButton,
  ThemeIcon,
  Box,
  Title,
  Divider,
} from '@mantine/core';
import {
  IconBuilding,
  IconUserPlus,
  IconCreditCard,
  IconPrinter,
  IconFilePencil,
  IconDatabaseExport,
  IconChevronRight,
  IconSettings,
  IconUserCog,
  IconBook2,
  IconLanguage,
  IconDroplet,
  IconGasStation,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { StationConfigPanel } from '../components/StationConfigPanel';
import { AttendantsTagsPanel } from '../components/AttendantsTagsPanel';
import { PaymentTypesPanel } from '../components/PaymentTypesPanel';
import { PrintersPanel } from '../components/PrintersPanel';
import { AccountPanel } from '../components/AccountPanel';
import { UserGuidePanel } from '../components/UserGuidePanel';
import { LanguagePanel } from '../components/LanguagePanel';
import { TanksConfigPanel } from '../components/TanksConfigPanel';
import { PumpsConfigPanel } from '../components/PumpsConfigPanel';

import {SiteManagement} from '@/features/sites/Sites';
type SettingsTab = 'sites' | 'station' | 'tanks-config' | 'pumps-config' | 'attendants' | 'payments' | 'printers' | 'account' | 'user-guide' | 'language';

interface SettingsNavItem {
  value: SettingsTab | 'document-design' | 'data-backup';
  label: string;
  description: string;
  icon: React.ElementType;
  color: string;
  disabled?: boolean;
}



function SettingsNavButton({
  item,
  active,
  onClick,
}: {
  item: SettingsNavItem;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;

  return (
    <UnstyledButton
      onClick={item.disabled ? undefined : onClick}
      style={{
        width: '100%',
        padding: '12px 14px',
        borderRadius: 8,
        background: active ? 'var(--brand-green-light)' : 'transparent',
        border: active ? '1px solid rgba(34, 197, 94, 0.2)' : '1px solid transparent',
        transition: 'all 150ms ease',
        opacity: item.disabled ? 0.4 : 1,
        cursor: item.disabled ? 'not-allowed' : 'pointer',
      }}
      className={active ? undefined : 'nav-item'}
    >
      <Group gap="md" wrap="nowrap">
        <ThemeIcon
          size={40}
          radius="md"
          variant={active ? 'filled' : 'light'}
          color={active ? 'brand' : item.color}
        >
          <Icon size={20} stroke={1.5} />
        </ThemeIcon>
        <Box style={{ flex: 1, minWidth: 0 }}>
          <Text
            size="sm"
            fw={active ? 600 : 500}
            c={active ? 'var(--sidebar-text-active)' : 'var(--grey-700)'}
          >
            {item.label}
          </Text>
          <Text size="xs" c="dimmed" truncate>
            {item.description}
          </Text>
        </Box>
        <IconChevronRight
          size={16}
          stroke={1.5}
          style={{
            color: active ? 'var(--brand-green)' : 'var(--grey-400)',
            opacity: active ? 1 : 0.5,
          }}
        />
      </Group>
    </UnstyledButton>
  );
}

function SettingsContent({ tab }: { tab: SettingsTab }) {
  switch (tab) {
    case 'sites':
      return <SiteManagement/>;
    case 'station':
      return <StationConfigPanel />;
    case 'tanks-config':
      return <TanksConfigPanel />;
    case 'pumps-config':
      return <PumpsConfigPanel />;
    case 'attendants':
      return <AttendantsTagsPanel />;
    case 'payments':
      return <PaymentTypesPanel />;
    case 'printers':
      return <PrintersPanel />;
    case 'account':
      return <AccountPanel />;
    case 'user-guide':
      return <UserGuidePanel />;
    case 'language':
      return <LanguagePanel />;
    default:
      return null;
  }
}

export function SettingsScreen() {
  const {can,session}=useAccess();
  const { t } = useTranslation();
  const [params]=useSearchParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<SettingsTab>(can('pumps.configure')&&params.get('tab')==='pumps-config'?'pumps-config':'station');

  const navItems: SettingsNavItem[] = [
    ...(window.electronAPI?.listSites ? [{value:'sites' as const,label:'Site Management',description:'Server connections and default site',icon:IconBuilding,color:'teal',disabled:!session.data?.administrator||!can('settings.stations')}] : []),
    { value: 'station', label: t('settings.stationConfig'), description: t('settings.stationConfigDesc'), icon: IconBuilding, color: 'blue' },
    { value: 'document-design', label: t('nav.documentDesign'), description: 'Procurement documents, POS receipts and statements', icon: IconFilePencil, color: 'pink' },
    { value: 'data-backup', label: 'Backup & Restore', description: 'Device backups and data migration', icon: IconDatabaseExport, color: 'pink', disabled: !session.data?.administrator || !can('settings.stations') },
    { value: 'tanks-config', label: t('settings.tanksConfig', 'Tanks Configuration'), description: t('settings.tanksConfigDesc', 'View and manage tank setup'), icon: IconDroplet, color: 'cyan' },
    { value: 'pumps-config', disabled: !can('pumps.configure'), label: t('settings.pumpsConfig', 'Pumps Configuration'), description: t('settings.pumpsConfigDesc', 'View and manage pump setup'), icon: IconGasStation, color: 'teal' },
    { value: 'attendants', label: t('settings.attendantsTags'), description: t('settings.attendantsTagsDesc'), icon: IconUserPlus, color: 'green', disabled: true },
    { value: 'payments', label: t('settings.paymentTypes'), description: t('settings.paymentTypesDesc'), icon: IconCreditCard, color: 'grape' },
    { value: 'printers', label: t('settings.printers'), description: t('settings.printersDesc'), icon: IconPrinter, color: 'teal' },
    { value: 'account', label: t('settings.myAccount'), description: t('settings.myAccountDesc'), icon: IconUserCog, color: 'gray' },
    { value: 'user-guide', label: t('settings.userGuide'), description: t('settings.userGuideDesc'), icon: IconBook2, color: 'orange' },
    { value: 'language', label: t('settings.language'), description: t('settings.languageDesc'), icon: IconLanguage, color: 'violet' },
  ];

  const activeItem = navItems.find((item) => item.value === activeTab);

  return (
    <Screen title={t('settings.title')} showBack={false}>
      <Box
        style={{
          display: 'grid',
          gridTemplateColumns: '280px 1fr',
          gap: 24,
          minHeight: 'calc(100vh - 180px)',
        }}
      >
        {/* Left Navigation */}
        <Paper p="md" radius="md" withBorder>
          <Group gap="sm" mb="md">
            <ThemeIcon size={32} radius="md" color="gray" variant="light">
              <IconSettings size={18} stroke={1.5} />
            </ThemeIcon>
            <Text fw={600} size="sm" c="var(--grey-700)">
              {t('settings.configuration')}
            </Text>
          </Group>

          <Divider mb="md" />

          <Stack gap={4}>
            {navItems.map((item) => (
              <SettingsNavButton
                key={item.value}
                item={item}
                active={activeTab === item.value}
                onClick={() => item.value === 'document-design' ? navigate(paths.documentDesign) : item.value === 'data-backup' ? navigate(paths.dataBackup) : setActiveTab(item.value)}
              />
            ))}
          </Stack>
        </Paper>

        {/* Right Content */}
        <Paper p="lg" radius="md" withBorder>
          {activeItem && (
            <Stack gap="lg">
              <Group gap="md">
                <ThemeIcon size={48} radius="md" color={activeItem.color} variant="light">
                  <activeItem.icon size={24} stroke={1.5} />
                </ThemeIcon>
                <Box>
                  <Title order={4}>{activeItem.label}</Title>
                  <Text size="sm" c="dimmed">
                    {activeItem.description}
                  </Text>
                </Box>
              </Group>

              <Divider />

              <SettingsContent tab={activeTab==='pumps-config'&&!can('pumps.configure')?'station':activeTab} />
            </Stack>
          )}
        </Paper>
      </Box>
    </Screen>
  );
}

