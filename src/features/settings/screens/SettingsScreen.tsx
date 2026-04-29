import React, { useState } from 'react';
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
  IconChevronRight,
  IconSettings,
  IconUserCog,
  IconBook2,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { StationConfigPanel } from '../components/StationConfigPanel';
import { AttendantsTagsPanel } from '../components/AttendantsTagsPanel';
import { PaymentTypesPanel } from '../components/PaymentTypesPanel';
import { PrintersPanel } from '../components/PrintersPanel';
import { AccountPanel } from '../components/AccountPanel';
import { UserGuidePanel } from '../components/UserGuidePanel';

type SettingsTab = 'station' | 'attendants' | 'payments' | 'printers' | 'account' | 'user-guide';

interface SettingsNavItem {
  value: SettingsTab;
  label: string;
  description: string;
  icon: React.ElementType;
  color: string;
  disabled?: boolean;
}

const navItems: SettingsNavItem[] = [
  {
    value: 'station',
    label: 'Station Config',
    description: 'Station ID and name',
    icon: IconBuilding,
    color: 'blue',
  },
  {
    value: 'attendants',
    label: 'Attendants & Tags',
    description: 'Staff tags and assignments',
    icon: IconUserPlus,
    color: 'green',
    disabled: true,
  },
  {
    value: 'payments',
    label: 'Payment Types',
    description: 'Configure payment methods',
    icon: IconCreditCard,
    color: 'grape',
  },
  {
    value: 'printers',
    label: 'Printers',
    description: 'Receipt and report printing',
    icon: IconPrinter,
    color: 'teal',
  },
  {
    value: 'account',
    label: 'My Account',
    description: 'Change username and password',
    icon: IconUserCog,
    color: 'gray',
  },
  {
    value: 'user-guide',
    label: 'User Guide',
    description: 'How to use Maestro-Lite',
    icon: IconBook2,
    color: 'orange',
  },
];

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
    case 'station':
      return <StationConfigPanel />;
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
    default:
      return null;
  }
}

export function SettingsScreen() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('station');

  const activeItem = navItems.find((item) => item.value === activeTab);

  return (
    <Screen title="Settings" showBack={false}>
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
              Configuration
            </Text>
          </Group>

          <Divider mb="md" />

          <Stack gap={4}>
            {navItems.map((item) => (
              <SettingsNavButton
                key={item.value}
                item={item}
                active={activeTab === item.value}
                onClick={() => setActiveTab(item.value)}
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

              <SettingsContent tab={activeTab} />
            </Stack>
          )}
        </Paper>
      </Box>
    </Screen>
  );
}

