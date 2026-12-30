import { uiText } from '@/lib/i18n';
import { SimpleGrid, Paper, Text, Badge, Stack, Box } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { IconGasStation } from '@tabler/icons-react';
import type { PumpStatus } from '@/types/pumps';
import { useLivePumps } from '@/hooks/useLivePumps';

const statusColors: Record<PumpStatus, string> = {
  idle: 'gray',
  calling: 'yellow',
  authorized: 'blue',
  fueling: 'green',
  offline: 'red',
  error: 'orange',
};

const statusAccent: Record<PumpStatus, { bar: string; bg: string; icon: string }> = {
  idle:       { bar: '#94a3b8', bg: 'rgba(148,163,184,0.07)', icon: '#94a3b8' },
  calling:    { bar: '#f59e0b', bg: 'rgba(245,158,11,0.08)',  icon: '#d97706' },
  authorized: { bar: '#3b82f6', bg: 'rgba(59,130,246,0.07)',  icon: '#3b82f6' },
  fueling:    { bar: '#22c55e', bg: 'rgba(34,197,94,0.08)',   icon: '#16a34a' },
  offline:    { bar: '#ef4444', bg: 'rgba(239,68,68,0.07)',   icon: '#ef4444' },
  error:      { bar: '#f97316', bg: 'rgba(249,115,22,0.08)',  icon: '#ea580c' },
};

export function PumpStatusGrid() {
  const { t } = useTranslation();
  const { data: pumps = [], isLoading, isError } = useLivePumps();
  const safePumps = Array.isArray(pumps) ? pumps : [];

  if (isLoading) {
    return <Text size="sm" c="dimmed">{t('dashboard.loadingPumps')}</Text>;
  }

  if (isError) {
    return <Text size="sm" c="red">{t('dashboard.unableToLoadPumps')}</Text>;
  }

  if (safePumps.length === 0) {
    return <Text size="sm" c="dimmed">{t('dashboard.noPumpsAvailable')}</Text>;
  }

  return (
    <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
      {safePumps.map((pump, index) => {
        const status = pump.status as PumpStatus;
        const badgeColor = statusColors[status] ?? 'gray';
        const pumpNumber = Number.isFinite(pump.number) ? pump.number : index + 1;
        const txVolume = pump.currentTransaction?.volume;

        const accent = statusAccent[status] ?? statusAccent.offline;
        return (
          <Paper
            key={pump.id ?? `pump-${index + 1}`}
            p="sm"
            radius="md"
            withBorder
            style={{
              background: accent.bg,
              borderColor: `${accent.bar}40`,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {/* Coloured top accent bar */}
            <Box style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: accent.bar, borderRadius: '6px 6px 0 0' }} />
            <Stack gap={6} align="center" pt={4}>
              <IconGasStation size={22} color={accent.icon} />
              <Text fw={700} size="xs" style={{ color: '#334155' }}>
                {t('dashboard.pump')} {pumpNumber}
              </Text>
              <Badge size="xs" color={badgeColor} variant="light" style={{ textTransform: 'capitalize' }}>
                {pump.status ?? uiText('ui.offline')}
              </Badge>
              {typeof txVolume === 'number' && Number.isFinite(txVolume) && (
                <Text size="xs" c="dimmed" fw={500}>
                  {txVolume.toFixed(1)} L
                </Text>
              )}
            </Stack>
          </Paper>
        );
      })}
    </SimpleGrid>
  );
}
