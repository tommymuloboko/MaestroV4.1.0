/**
 * SecurityScreen — Security and Compliance management.
 * Placeholder screen for security features.
 */

import React from 'react';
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
  return (
    <Screen title="Security & Compliance" showBack={false}>
      <Stack gap="lg">
        <Paper p="lg" radius="md" withBorder bg="var(--brand-green-light)">
          <Group gap="md">
            <ThemeIcon size={56} radius="md" color="green" variant="filled">
              <IconShieldCheck size={28} stroke={1.5} />
            </ThemeIcon>
            <Stack gap={4}>
              <Title order={4}>System Security Status</Title>
              <Text size="sm" c="dimmed">
                All security protocols are active and up to date.
              </Text>
            </Stack>
          </Group>
        </Paper>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          <SecurityCard
            icon={IconLock}
            title="Access Control"
            description="Manage user roles, permissions, and authentication settings."
            color="blue"
          />
          <SecurityCard
            icon={IconUserCheck}
            title="User Audit"
            description="Review user activity logs and session history."
            color="green"
          />
          <SecurityCard
            icon={IconFileAnalytics}
            title="Compliance Reports"
            description="Generate compliance reports for regulatory requirements."
            color="orange"
          />
          <SecurityCard
            icon={IconAlertTriangle}
            title="Security Alerts"
            description="View and manage security incidents and alerts."
            color="red"
          />
          <SecurityCard
            icon={IconHistory}
            title="Transaction Logs"
            description="Access detailed transaction audit trails."
            color="grape"
          />
          <SecurityCard
            icon={IconShieldCheck}
            title="Data Protection"
            description="Configure data encryption and backup policies."
            color="teal"
          />
        </SimpleGrid>
      </Stack>
    </Screen>
  );
}
