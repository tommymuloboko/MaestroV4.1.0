/**
 * SecurityScreen - Security and Compliance management.
 * Placeholder screen for security features.
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Paper, Text, Title, Stack, Group, ThemeIcon, SimpleGrid } from '@mantine/core';
import {
  IconShieldCheck,
  IconLock,
  IconUserCheck,
  IconFileAnalytics,
  IconAlertTriangle,
  IconHistory,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';

interface SecurityCardProps {
  icon: React.ElementType;
  title: string;
  description: string;
  color: string;
}

function SecurityCard({ icon: Icon, title, description, color }: SecurityCardProps) {
  return (
    <Paper p="lg" radius="md" withBorder>
      <Group gap="md" align="flex-start">
        <ThemeIcon size={48} radius="md" variant="light" color={color}>
          <Icon size={24} stroke={1.5} />
        </ThemeIcon>
        <Stack gap={4} style={{ flex: 1 }}>
          <Text fw={600} size="sm">
            {title}
          </Text>
          <Text size="xs" c="dimmed">
            {description}
          </Text>
        </Stack>
      </Group>
    </Paper>
  );
}

export function SecurityScreen() {
  const { t } = useTranslation();
  return (
    <Screen title={t('security.title')} showBack={false}>
      <Stack gap="lg">
        <Paper p="lg" radius="md" withBorder bg="var(--brand-green-light)">
          <Group gap="md">
            <ThemeIcon size={56} radius="md" color="green" variant="filled">
              <IconShieldCheck size={28} stroke={1.5} />
            </ThemeIcon>
            <Stack gap={4}>
              <Title order={4}>{t('security.systemSecurityStatus')}</Title>
              <Text size="sm" c="dimmed">
                {t('security.allProtocolsActive')}
              </Text>
            </Stack>
          </Group>
        </Paper>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          <SecurityCard
            icon={IconLock}
            title={t('security.accessControl')}
            description={t('security.accessControlDesc')}
            color="blue"
          />
          <SecurityCard
            icon={IconUserCheck}
            title={t('security.userAudit')}
            description={t('security.userAuditDesc')}
            color="green"
          />
          <SecurityCard
            icon={IconFileAnalytics}
            title={t('security.complianceReports')}
            description={t('security.complianceReportsDesc')}
            color="orange"
          />
          <SecurityCard
            icon={IconAlertTriangle}
            title={t('security.securityAlerts')}
            description={t('security.securityAlertsDesc')}
            color="red"
          />
          <SecurityCard
            icon={IconHistory}
            title={t('security.transactionLogs')}
            description={t('security.transactionLogsDesc')}
            color="grape"
          />
          <SecurityCard
            icon={IconShieldCheck}
            title={t('security.dataProtection')}
            description={t('security.dataProtectionDesc')}
            color="teal"
          />
        </SimpleGrid>
      </Stack>
    </Screen>
  );
}
