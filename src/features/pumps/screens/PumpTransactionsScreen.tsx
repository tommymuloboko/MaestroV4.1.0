import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Paper, Loader, Center, Stack, Group, Text, Table, Badge, Box,
  SimpleGrid,
} from '@mantine/core';
import { DatePickerInput, TimeInput } from '@mantine/dates';
import { IconGasStation, IconDroplet } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { formatMoney } from '@/lib/utils/money';
import { getPtsLiveTransactions } from '@/features/reports/api/ptsLiveReports.api';
import type { ControllerPumpTransaction } from '../api/pumps.normalizers';

// ─── Helpers ────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

function fmtDateTime(d: Date, time: string) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${time}`;
}

/** Returns true if time string matches HH:MM format */
function isValidTime(t: string): boolean {
  return /^\d{2}:\d{2}$/.test(t);
}

function fuelBadgeColor(name: string): string {
  const t = name.toLowerCase();
  if (t.includes('diesel')) return 'blue';
  if (t.includes('petrol') || t.includes('gasoline')) return 'orange';
  return 'green';
}

// ─── Component ──────────────────────────────────────────────

export function PumpTransactionsScreen() {
  useUiLanguage();
  const { id } = useParams<{ id: string }>();
  const pumpNumber = id ?? '1';

  // Date & time state
  const [dateFrom, setDateFrom] = useState<Date | null>(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0); return d;
  });
  const [dateTo, setDateTo] = useState<Date | null>(() => new Date());
  const [timeFrom, setTimeFrom] = useState('00:00');
  const [timeTo, setTimeTo] = useState(() => {
    const now = new Date();
    return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });

  const [transactions, setTransactions] = useState<ControllerPumpTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const fetchTransactions = useCallback(async () => {
    if (!dateFrom || !dateTo) return;
    if (!isValidTime(timeFrom) || !isValidTime(timeTo)) return;

    setIsLoading(true);
    setError(null);

    try {
      const startStr = fmtDateTime(dateFrom, `${timeFrom}:00`);
      const endStr = fmtDateTime(dateTo, `${timeTo}:59`);
      // The station server has no per-pump transactions route, so read the
      // station-wide report for the period and keep this pump's rows.
      const response = await getPtsLiveTransactions({ from: startStr, to: endStr });
      if (!response.success) throw new Error('Transaction report unavailable');
      const pump = Number(pumpNumber);
      setTransactions(response.transactions
        .filter((t) => Number(t.pump) === pump)
        .map((t) => ({
          DateTime: t.date_time,
          Pump: t.pump,
          FuelGradeName: t.fuel_grade ?? '',
          Transaction: String(t.transaction_no),
          Volume: Number(t.volume) || 0,
          Amount: Number(t.amount) || 0,
          Price: Number(t.price) || 0,
          TotalVolume: t.total_volume ?? undefined,
        }))
        .sort((a, b) => b.DateTime.localeCompare(a.DateTime)));
    } catch (err) {
      console.error('[PumpTransactions] Fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch transactions');
      setTransactions([]);
    } finally {
      setIsLoading(false);
    }
  }, [pumpNumber, dateFrom, dateTo, timeFrom, timeTo]);

  // Debounced fetch - waits 500ms after the last filter change before fetching
  useEffect(() => {
    if (!dateFrom || !dateTo || !isValidTime(timeFrom) || !isValidTime(timeTo)) return;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(fetchTransactions, 500);
    return () => clearTimeout(debounceRef.current);
  }, [fetchTransactions, dateFrom, dateTo, timeFrom, timeTo]);

  // ── Summary ──
  const summary = useMemo(() => {
    const totalVolume = transactions.reduce((s, t) => s + t.Volume, 0);
    const totalAmount = transactions.reduce((s, t) => s + t.Amount, 0);
    const byFuel = new Map<string, { volume: number; amount: number; count: number }>();
    for (const t of transactions) {
      const prev = byFuel.get(t.FuelGradeName) ?? { volume: 0, amount: 0, count: 0 };
      byFuel.set(t.FuelGradeName, {
        volume: prev.volume + t.Volume,
        amount: prev.amount + t.Amount,
        count: prev.count + 1,
      });
    }
    return { totalVolume, totalAmount, txCount: transactions.length, byFuel };
  }, [transactions]);

  return (
    <Screen
      title={`Pump ${pumpNumber} Transactions`}
    >
      <Stack gap="md">
        {/* ── Filters ── */}
        <Paper p="md" radius="md" withBorder>
          <Group gap="md" align="flex-end" wrap="wrap">
            <Group gap={6} align="center">
              <IconGasStation size={20} />
              <Text fw={700} size="lg">{uiText('common.pump') + ' '}{pumpNumber}</Text>
            </Group>

            <DatePickerInput
              label={uiText('pumpTransactions.dateFrom')}
              value={dateFrom}
              onChange={(d) => setDateFrom(d ? new Date(d) : null)}
              size="sm"
              w={160}
              clearable={false}
            />
            <Box>
              <Text size="xs" fw={500} mb={4}>{uiText('pumpTransactions.timeFrom')}</Text>
              <TimeInput
                value={timeFrom}
                onChange={(e) => setTimeFrom(e.currentTarget.value)}
                size="sm"
                w={100}
              />
            </Box>

            <DatePickerInput
              label={uiText('pumpTransactions.dateTo')}
              value={dateTo}
              onChange={(d) => setDateTo(d ? new Date(d) : null)}
              size="sm"
              w={160}
              clearable={false}
            />
            <Box>
              <Text size="xs" fw={500} mb={4}>{uiText('pumpTransactions.timeTo')}</Text>
              <TimeInput
                value={timeTo}
                onChange={(e) => setTimeTo(e.currentTarget.value)}
                size="sm"
                w={100}
              />
            </Box>
          </Group>
        </Paper>

        {/* ── Summary cards ── */}
        {transactions.length > 0 && (
          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md">
            <Paper p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{uiText('nav.transactions')}</Text>
              <Text size="xl" fw={800}>{summary.txCount}</Text>
            </Paper>
            <Paper p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{uiText('reports.dailySales.totalVolume')}</Text>
              <Text size="xl" fw={800}>{summary.totalVolume.toFixed(2)} L</Text>
            </Paper>
            <Paper p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{uiText('monitoring.totalSales')}</Text>
              <Text size="xl" fw={800}>{formatMoney(summary.totalAmount)}</Text>
            </Paper>
            {[...summary.byFuel.entries()].map(([fuel, totals]) => (
              <Paper key={fuel} p="sm" radius="md" withBorder>
                <Group gap={6} mb={4}>
                  <IconDroplet size={12} color={fuelBadgeColor(fuel) === 'orange' ? '#f97316' : '#3b82f6'} />
                  <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{fuel}</Text>
                </Group>
                <Text size="lg" fw={700}>{totals.volume.toFixed(2)} L</Text>
                <Text size="xs" c="dimmed">{formatMoney(totals.amount)} · {totals.count}{' ' + uiText('ui.txns')}</Text>
              </Paper>
            ))}
          </SimpleGrid>
        )}

        {/* ── Error ── */}
        {error && (
          <Paper p="sm" radius="md" withBorder style={{ borderColor: '#ef4444' }}>
            <Text size="sm" c="red">{error}</Text>
          </Paper>
        )}

        {/* ── Loading ── */}
        {isLoading && (
          <Center h={200}><Loader size="lg" /></Center>
        )}

        {/* ── Table ── */}
        {!isLoading && transactions.length > 0 && (
          <Paper p="md" radius="md" withBorder>
            <Box style={{ overflowX: 'auto' }}>
              <Table striped highlightOnHover withTableBorder withColumnBorders>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{uiText('common.time')}</Table.Th>
                    <Table.Th>{uiText('common.fuel')}</Table.Th>
                    <Table.Th>{uiText('ui.Tx')}</Table.Th>
                    <Table.Th ta="right">{uiText('reports.pumpTotals.volumeL')}</Table.Th>
                    <Table.Th ta="right">{uiText('common.price')}</Table.Th>
                    <Table.Th ta="right">{uiText('common.amount')}</Table.Th>
                    <Table.Th ta="right">{uiText('ui.Totalizer')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {transactions.map((tx) => (
                    <Table.Tr key={`${tx.Pump}-${tx.Transaction}`}>
                      <Table.Td>
                        <Text size="sm" ff="monospace">
                          {new Date(tx.DateTime).toLocaleString('en-GB', {
                            day: '2-digit', month: 'short',
                            hour: '2-digit', minute: '2-digit', second: '2-digit',
                          })}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge size="sm" variant="light" color={fuelBadgeColor(tx.FuelGradeName)}>
                          {tx.FuelGradeName}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm" c="dimmed">#{tx.Transaction}</Text>
                      </Table.Td>
                      <Table.Td ta="right">
                        <Text size="sm" fw={600} ff="monospace">{tx.Volume.toFixed(2)}</Text>
                      </Table.Td>
                      <Table.Td ta="right">
                        <Text size="sm" c="dimmed" ff="monospace">{tx.Price.toFixed(2)}</Text>
                      </Table.Td>
                      <Table.Td ta="right">
                        <Text size="sm" fw={700} ff="monospace">{formatMoney(tx.Amount)}</Text>
                      </Table.Td>
                      <Table.Td ta="right">
                        <Text size="sm" c="dimmed" ff="monospace">
                          {tx.TotalVolume?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? '-'}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Box>
          </Paper>
        )}

        {/* ── Empty state ── */}
        {!isLoading && transactions.length === 0 && !error && (
          <Text size="sm" c="dimmed" ta="center" py="xl">{uiText('pumpTransactions.noTransactions')}</Text>
        )}
      </Stack>
    </Screen>
  );
}
