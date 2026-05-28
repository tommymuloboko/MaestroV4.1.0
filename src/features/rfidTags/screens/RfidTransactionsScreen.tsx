import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Paper,
  Stack,
  Group,
  Table,
  Badge,
  TextInput,
  Text,
  LoadingOverlay,
  SegmentedControl,
  SimpleGrid,
  ThemeIcon,
} from '@mantine/core';
import { TimeInput } from '@mantine/dates';
import { IconSearch, IconReceipt, IconDroplet, IconCurrencyDollar, IconUser, IconClock } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import { usePtsLiveTransactions } from '@/features/reports/api/ptsLiveReports.hooks';
import type { PtsLiveTransaction } from '@/features/reports/api/ptsLiveReports.api';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';

type FilterMode = 'all' | 'tagged' | 'untagged';
type SortOrder = 'newest' | 'oldest';

function fuelBadgeColor(grade: string | null) {
  if (!grade) return 'gray';
  const t = grade.toLowerCase();
  if (t.includes('diesel')) return 'blue';
  if (t.includes('petrol')) return 'orange';
  return 'green';
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-ZM', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDateTime(d: Date, time: string) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${time}:00`;
}

export function RfidTransactionsScreen() {
  const { t } = useTranslation();
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [filter, setFilter] = useState<FilterMode>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfDay });
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:59');

  const params = useMemo(() => {
    if (!dateRange.start || !dateRange.end) return null;
    return {
      from: fmtDateTime(dateRange.start, startTime),
      to: fmtDateTime(dateRange.end, endTime),
    };
  }, [dateRange, startTime, endTime]);

  const { data, isLoading } = usePtsLiveTransactions(params);
  const transactions = data?.transactions ?? [];

  const filtered = useMemo(() => {
    let list = transactions;

    if (filter === 'tagged') list = list.filter((t) => !!t.tag);
    else if (filter === 'untagged') list = list.filter((t) => !t.tag);

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          (t.tag ?? '').toLowerCase().includes(q) ||
          (t.attendant_name ?? '').toLowerCase().includes(q) ||
          (t.fuel_grade ?? '').toLowerCase().includes(q) ||
          String(t.pump).includes(q) ||
          String(t.transaction_no).includes(q)
      );
    }

    list = [...list].sort((a, b) => {
      const ta = new Date(a.date_time_start ?? a.date_time ?? 0).getTime();
      const tb = new Date(b.date_time_start ?? b.date_time ?? 0).getTime();
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });

    return list;
  }, [transactions, filter, search, sortOrder]);

  const totals = useMemo(() => {
    const totalVol = filtered.reduce((s, t) => s + t.volume, 0);
    const totalAmt = filtered.reduce((s, t) => s + t.amount, 0);
    const taggedCount = filtered.filter((t) => !!t.tag).length;
    return { count: filtered.length, totalVol, totalAmt, taggedCount };
  }, [filtered]);

  return (
    <Screen title={t('rfidTransactions.title')}>
      <Paper shadow="xs" p="md" withBorder pos="relative">
        <LoadingOverlay visible={isLoading} />
        <Stack gap="md">
          <Group justify="space-between" align="end" wrap="wrap">
            <Group align="end" gap="xs">
              <DateRangePicker value={dateRange} onChange={setDateRange} label="Period" />
              <TimeInput
                label="From Time"
                value={startTime}
                onChange={(e) => setStartTime(e.currentTarget.value)}
                leftSection={<IconClock size={16} />}
                w={120}
              />
              <TimeInput
                label="To Time"
                value={endTime}
                onChange={(e) => setEndTime(e.currentTarget.value)}
                leftSection={<IconClock size={16} />}
                w={120}
              />
            </Group>
            <TextInput
              placeholder={t('rfidTransactions.searchPlaceholder')}
              leftSection={<IconSearch size={16} />}
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              w={300}
            />
          </Group>

          {/* Summary cards */}
          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
            <Paper withBorder p="sm" radius="md">
              <Group gap="xs">
                <ThemeIcon size="lg" variant="light" color="blue">
                  <IconReceipt size={18} />
                </ThemeIcon>
                <div>
                  <Text size="xs" c="dimmed">Transactions</Text>
                  <Text fw={700}>{totals.count}</Text>
                </div>
              </Group>
            </Paper>
            <Paper withBorder p="sm" radius="md">
              <Group gap="xs">
                <ThemeIcon size="lg" variant="light" color="cyan">
                  <IconDroplet size={18} />
                </ThemeIcon>
                <div>
                  <Text size="xs" c="dimmed">Volume</Text>
                  <Text fw={700}>{formatVolume(totals.totalVol)}</Text>
                </div>
              </Group>
            </Paper>
            <Paper withBorder p="sm" radius="md">
              <Group gap="xs">
                <ThemeIcon size="lg" variant="light" color="green">
                  <IconCurrencyDollar size={18} />
                </ThemeIcon>
                <div>
                  <Text size="xs" c="dimmed">Sales</Text>
                  <Text fw={700}>{formatMoney(totals.totalAmt)}</Text>
                </div>
              </Group>
            </Paper>
            <Paper withBorder p="sm" radius="md">
              <Group gap="xs">
                <ThemeIcon size="lg" variant="light" color="violet">
                  <IconUser size={18} />
                </ThemeIcon>
                <div>
                  <Text size="xs" c="dimmed">Tagged</Text>
                  <Text fw={700}>{totals.taggedCount} / {totals.count}</Text>
                </div>
              </Group>
            </Paper>
          </SimpleGrid>

          <Group gap="md">
            <SegmentedControl
              value={filter}
              onChange={(v) => setFilter(v as FilterMode)}
              data={[
                { label: t('rfidTransactions.all'), value: 'all' },
                { label: t('rfidTransactions.tagged'), value: 'tagged' },
                { label: t('rfidTransactions.untagged'), value: 'untagged' },
              ]}
            />
            <SegmentedControl
              value={sortOrder}
              onChange={(v) => setSortOrder(v as SortOrder)}
              data={[
                { label: t('rfidTransactions.newestFirst'), value: 'newest' },
                { label: t('rfidTransactions.oldestFirst'), value: 'oldest' },
              ]}
            />
          </Group>

          {filtered.length === 0 ? (
            <Text c="dimmed" ta="center" py="xl">
              {t('rfidTransactions.noTransactions')}
            </Text>
          ) : (
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>#</Table.Th>
                  <Table.Th>Attendant</Table.Th>
                  <Table.Th>Tag</Table.Th>
                  <Table.Th>Pump</Table.Th>
                  <Table.Th>Fuel</Table.Th>
                  <Table.Th>Volume</Table.Th>
                  <Table.Th>Price/L</Table.Th>
                  <Table.Th>Amount</Table.Th>
                  <Table.Th>Start</Table.Th>
                  <Table.Th>End</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filtered.map((tx: PtsLiveTransaction, idx: number) => (
                  <Table.Tr key={`${tx.transaction_no}-${tx.pump}-${idx}`}>
                    <Table.Td>{tx.transaction_no}</Table.Td>
                    <Table.Td fw={500}>
                      {tx.attendant_name ?? <Text span c="dimmed" size="sm">—</Text>}
                    </Table.Td>
                    <Table.Td ff="monospace">
                      {tx.tag ? (
                        <Badge variant="light" color="violet" size="sm">{tx.tag}</Badge>
                      ) : '—'}
                    </Table.Td>
                    <Table.Td>Pump {tx.pump}</Table.Td>
                    <Table.Td>
                      <Badge color={fuelBadgeColor(tx.fuel_grade)} variant="light" size="sm">
                        {tx.fuel_grade}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{formatVolume(tx.volume)}</Table.Td>
                    <Table.Td>{formatMoney(tx.price)}</Table.Td>
                    <Table.Td fw={600}>{formatMoney(tx.amount)}</Table.Td>
                    <Table.Td>{formatDate(tx.date_time_start)}</Table.Td>
                    <Table.Td>{formatDate(tx.date_time)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}

          <Text size="xs" c="dimmed">
            {t('rfidTransactions.showingTransactions', { filtered: filtered.length, total: transactions.length })}
          </Text>
        </Stack>
      </Paper>
    </Screen>
  );
}
