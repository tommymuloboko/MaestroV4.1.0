import type { ReactNode } from 'react';
import { Paper, Group, ThemeIcon, Text, Stack } from '@mantine/core';

interface ReportKpiCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  color?: string;
  subtext?: string;
}

export function ReportKpiCard({
  label,
  value,
  icon,
  color = 'green',
  subtext,
}: ReportKpiCardProps) {
  return (
    <Paper withBorder p="md" radius="md">
      <Group gap="md" align="flex-start">
        <ThemeIcon size={44} radius="md" variant="light" color={color}>
          {icon}
        </ThemeIcon>
        <Stack gap={2} style={{ flex: '1 1 96px', minWidth: 'min-content' }}>
          <Text size="xs" c="dimmed" tt="uppercase" fw={600} lh={1} style={{ letterSpacing: '0.5px' }}>
            {label}
          </Text>
          <Text fw={700} size="xl" lh={1.2}>
            {value}
          </Text>
          {subtext && (
            <Text size="xs" c="dimmed" lh={1.2}>
              {subtext}
            </Text>
          )}
        </Stack>
      </Group>
    </Paper>
  );
}
