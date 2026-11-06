import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, Button, Center, Group, Loader, Menu, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconChevronDown, IconGasStation } from '@tabler/icons-react';
import { PumpCard } from '../components/PumpCard';
import { useLivePumps } from '@/hooks/useLivePumps';

const STATUS_LEGEND_KEYS = ['idle', 'fueling', 'authorized', 'offline'];
const STATUS_LEGEND_COLORS: Record<string, string> = {
  idle: '#94a3b8', fueling: '#22c55e', authorized: '#3b82f6', offline: '#ef4444',
};
const LIMIT_OPTIONS = [4, 6, 8, 10, 12, 16, 20] as const;

export function PumpsScreen() {
  const { t } = useTranslation();
  const { data: pumps, isLoading, error, refetch } = useLivePumps();
  const [pumpLimit, setPumpLimit] = useState<number | ''>(8);
  const sortedPumps = useMemo(() => [...(pumps ?? [])].sort((a, b) => a.number - b.number), [pumps]);
  const visiblePumps = pumpLimit === '' ? sortedPumps : sortedPumps.slice(0, pumpLimit);

  if (isLoading) {
    return (
      <Box style={{ background: 'transparent', borderRadius: 12, border: '1px solid rgba(203,213,225,0.6)', minHeight: 300, display: 'grid', placeItems: 'center' }}>
        <Loader size="lg" color="#3b82f6" />
      </Box>
    );
  }

  return (
    <Stack gap="sm">
      {error && (
        <Alert color="red" title={t('common.error')}>
          <Text size="sm">{error.message}</Text>
          <Button size="xs" variant="light" color="red" mt="xs" onClick={() => void refetch()}>
            {t('common.retry')}
          </Button>
        </Alert>
      )}
      <Box style={{ background: 'transparent', borderRadius: 12, border: '1px solid rgba(203,213,225,0.6)', overflow: 'hidden' }}>
        <Group justify="space-between" align="center" px="md" py="sm" style={{ borderBottom: '1px solid rgba(203,213,225,0.6)' }}>
          <Group gap="sm" wrap="nowrap">
            <Text size="xs" fw={800} tt="uppercase" c="#64748b" style={{ letterSpacing: '1.2px' }}>
              {t('pumps.pumpStatus')}
            </Text>
            <Badge leftSection={<IconGasStation size={11} />} color="blue" variant="light" size="sm" radius="sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {sortedPumps.length} configured in PTS-2
            </Badge>
          </Group>
          <Menu shadow="md" width={140} position="bottom-end">
            <Menu.Target>
              <UnstyledButton style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(241,245,249,0.9)', border: '1px solid rgba(148,163,184,0.5)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', transition: 'border-color 0.15s' }}>
                <Text size="xs" fw={700} c="#475569" style={{ letterSpacing: '0.5px' }}>
                  {pumpLimit === '' ? `${t('pumps.all')} (${sortedPumps.length})` : `${t('pumps.show')} (${Math.min(pumpLimit, sortedPumps.length)})`}
                </Text>
                <IconChevronDown size={13} color="#475569" />
              </UnstyledButton>
            </Menu.Target>
            <Menu.Dropdown style={{ background: '#ffffff', border: '1px solid rgba(203,213,225,0.8)' }}>
              <Menu.Item onClick={() => setPumpLimit('')} style={{ color: pumpLimit === '' ? '#3b82f6' : '#334155' }}>
                {t('pumps.all')} ({sortedPumps.length})
              </Menu.Item>
              {LIMIT_OPTIONS.map((limit) => (
                <Menu.Item key={limit} onClick={() => setPumpLimit(limit)} style={{ color: pumpLimit === limit ? '#3b82f6' : '#334155' }}>
                  {limit} {t('pumps.pumps')}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        </Group>
        <Box p="md">
          {sortedPumps.length === 0 ? (
            !error && <Center py="xl"><Text size="sm" c="#475569">{t('pumps.noPumps')}</Text></Center>
          ) : (
            <SimpleGrid cols={{ base: 1, xs: 2, sm: 2, md: 2, lg: 4 }} spacing="sm">
              {visiblePumps.map((pump) => <PumpCard key={pump.id} pump={pump} />)}
            </SimpleGrid>
          )}
        </Box>
        <Group gap="lg" px="md" py="sm" style={{ borderTop: '1px solid rgba(203,213,225,0.6)' }} wrap="nowrap">
          {STATUS_LEGEND_KEYS.map((key) => (
            <Group key={key} gap={6} wrap="nowrap">
              <Box style={{ width: 9, height: 9, borderRadius: '50%', background: STATUS_LEGEND_COLORS[key], boxShadow: `0 0 6px ${STATUS_LEGEND_COLORS[key]}88`, flexShrink: 0 }} />
              <Text size="10px" fw={700} c="#94a3b8" style={{ letterSpacing: '0.5px' }}>
                {t(`pumps.status.${key}`).toUpperCase()}
              </Text>
            </Group>
          ))}
          <Text size="xs" c="#94a3b8" ml="auto" style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            {visiblePumps.length} / {sortedPumps.length}
          </Text>
        </Group>
      </Box>
    </Stack>
  );
}
