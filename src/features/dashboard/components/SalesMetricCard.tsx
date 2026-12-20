import { Group, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import type { TablerIcon } from '@tabler/icons-react';

interface SalesMetricCardProps {
  label: string;
  value: string;
  icon: TablerIcon;
  color: 'teal' | 'blue' | 'orange' | 'red' | 'pink' | 'green' | 'purple';
  helper?: string;
}

const toneStyles: Record<SalesMetricCardProps['color'], { background: string; border: string; iconBg: string }> = {
  pink: {
    background: 'linear-gradient(135deg, #fff1f7 0%, #fff8fb 100%)',
    border: '#f5b5d1',
    iconBg: '#e6006d',
  },
  green: {
    background: 'linear-gradient(135deg, #effcf4 0%, #f8fff9 100%)',
    border: '#b5e8c5',
    iconBg: '#16a34a',
  },
  purple: {
    background: 'linear-gradient(135deg, #fbf3ff 0%, #fffaff 100%)',
    border: '#e7c7f5',
    iconBg: '#a21caf',
  },
  teal: {
    background: 'linear-gradient(135deg, #f0fdfa 0%, #e6fffb 100%)',
    border: '#b6efe4',
    iconBg: '#14b8a6',
  },
  blue: {
    background: 'linear-gradient(135deg, #eff6ff 0%, #eaf3ff 100%)',
    border: '#bfdcff',
    iconBg: '#3b82f6',
  },
  orange: {
    background: 'linear-gradient(135deg, #fff7ed 0%, #fff4e8 100%)',
    border: '#ffd5b0',
    iconBg: '#f97316',
  },
  red: {
    background: 'linear-gradient(135deg, #fef2f2 0%, #fff1f1 100%)',
    border: '#fecaca',
    iconBg: '#ef4444',
  },
};

export function SalesMetricCard({ label, value, icon: Icon, color, helper }: SalesMetricCardProps) {
  const tone = toneStyles[color];

  return (
    <Paper
      p="sm"
      radius="md"
      withBorder
      style={{
        background: tone.background,
        borderColor: tone.border,
        borderLeft: `4px solid ${tone.iconBg}`,
        minHeight: 88,
        height: '100%',
        display: 'flex',
        alignItems: 'center',
      }}
    >
      <Group gap="sm" wrap="nowrap" style={{ width: '100%', minWidth: 0 }}>
        <ThemeIcon
          size={48}
          radius="md"
          variant="light"
          style={{ background: `${tone.iconBg}18`, color: tone.iconBg, flexShrink: 0 }}
        >
          <Icon size={28} stroke={2.2} />
        </ThemeIcon>
        <Stack gap={1} style={{ minWidth: 0 }}>
          <Text size="xs" c="dimmed" fw={700} lineClamp={1}>
            {label}
          </Text>
          <Text size="xl" fw={800} lh={1.1} lineClamp={1}>
            {value}
          </Text>
          {helper ? (
            <Text size="xs" c="dimmed" lineClamp={1}>
              {helper}
            </Text>
          ) : null}
        </Stack>
      </Group>
    </Paper>
  );
}
