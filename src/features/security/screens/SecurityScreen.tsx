/**
 * SecurityScreen - Security and Compliance management.
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Anchor, Paper, Text, Stack, Group, ThemeIcon, SimpleGrid } from '@mantine/core';
import { Link } from 'react-router-dom';
import { useAccess } from '@/features/access/useAccess';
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
  to?: string;
}

function SecurityCard({ icon: Icon, title, description, color, to }: SecurityCardProps) {
  return (
    <Paper p="lg" radius="md" withBorder>
      <Group gap="md" align="flex-start">
        <ThemeIcon size={48} radius="md" variant="light" color={color}>
          <Icon size={24} stroke={1.5} />
        </ThemeIcon>
        <Stack gap={4} style={{ flex: 1 }}>
          <Text fw={600} size="sm">
            {to ? <Anchor component={Link} to={to} inherit c="pink">{title} →</Anchor> : title}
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
  const { allows } = useAccess();
  const link = (path: string) => allows(path) ? path : undefined;
  return (
    <Screen title={t('security.title')} showBack={false}>
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          <SecurityCard
            icon={IconLock}
            to={link('/settings/roles') ?? link('/settings/users')}
            title={t('security.accessControl')}
            description={t('security.accessControlDesc')}
            color="blue"
          />
          <SecurityCard
            icon={IconUserCheck}
            to={link('/settings/audit')}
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
            to={link('/fuel-pos/transactions')}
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
    </Screen>
  );
}
