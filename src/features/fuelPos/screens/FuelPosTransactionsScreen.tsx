import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, useMemo } from 'react';
import {
  Stack, Group, Badge, Text, TextInput, Select,
  SimpleGrid, Paper, ThemeIcon, Box,
} from '@mantine/core';
import {
  IconSearch, IconGasStation, IconDroplet, IconReceipt,
  IconFilter,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import { TransactionsStore, AccountsStore, fmtZMW } from '../storage';
import type { FuelPosTransaction } from '../types';

const AUTH_LABELS: Record<string, string> = {
  otp: 'OTP', fuel_card: 'Fuel Card', pin: 'PIN', app: 'Mobile App', fingerprint: 'Fingerprint',
};

const TYPE_COLORS: Record<string, string> = {
  fuel: 'orange', lubricant: 'grape', top_up: 'teal', payment: 'green',
};

function Stat({ label, value, color, icon }: { label: string; value: string; color: string; icon: React.ReactNode }) {
  return (
    <Paper withBorder p="md" radius="md">
      <Group>
        <ThemeIcon size={40} radius="xl" color={color} variant="light">{icon}</ThemeIcon>
        <Box>
          <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{label}</Text>
          <Text size="lg" fw={800}>{value}</Text>
        </Box>
      </Group>
    </Paper>
  );
}

export function FuelPosTransactionsScreen() {
  useUiLanguage();
  const accounts = AccountsStore.list();
  const [transactions] = useState<FuelPosTransaction[]>(() => TransactionsStore.list());
  const [search, setSearch] = useState('');
  const [filterAccount, setFilterAccount] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string | null>(null);

  const accountOptions = [
    { value: '', label: 'All Accounts' },
    ...accounts.map(a => ({ value: a.id, label: `${a.account_number} - ${a.account_name}` })),
  ];

  const filtered = useMemo(() =>
    transactions.filter(t => {
      if (filterAccount && t.account_id !== filterAccount) return false;
      if (filterType && t.type !== filterType) return false;
      const q = search.toLowerCase();
      return !q || t.account_name.toLowerCase().includes(q) || (t.vehicle_plate ?? '').toLowerCase().includes(q) || (t.driver_name ?? '').toLowerCase().includes(q) || t.reference.toLowerCase().includes(q);
    }), [transactions, search, filterAccount, filterType]);

  // Stats
  const totalLitres = filtered.filter(t => t.type === 'fuel').reduce((s, t) => s + t.litres, 0);
  const totalAmount = filtered.filter(t => t.type === 'fuel').reduce((s, t) => s + t.total_amount, 0);
  const todayCount = filtered.filter(t => t.date_time.startsWith(new Date().toISOString().slice(0, 10))).length;

  const columns = useMemo(() => [
    {
      key: 'date', header: 'Date & Time',
      render: (t: FuelPosTransaction) => (
        <Text size="xs">{new Date(t.date_time).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
      ),
    },
    { key: 'reference', header: 'Reference', render: (t: FuelPosTransaction) => <Text size="xs" fw={600} c="blue">{t.reference}</Text> },
    { key: 'account', header: 'Account', render: (t: FuelPosTransaction) => <Text size="xs">{t.account_name}</Text> },
    { key: 'vehicle', header: 'Vehicle', render: (t: FuelPosTransaction) => <Text size="xs">{t.vehicle_plate ?? '-'}</Text> },
    { key: 'driver', header: 'Driver', render: (t: FuelPosTransaction) => <Text size="xs">{t.driver_name ?? '-'}</Text> },
    {
      key: 'type', header: 'Type',
      render: (t: FuelPosTransaction) => (
        <Badge color={TYPE_COLORS[t.type] ?? 'gray'} variant="light" size="xs">{t.type.replace('_', ' ').toUpperCase()}</Badge>
      ),
    },
    { key: 'product', header: 'Product', render: (t: FuelPosTransaction) => <Text size="xs">{t.product}</Text> },
    {
      key: 'litres', header: 'Litres',
      render: (t: FuelPosTransaction) => <Text size="xs" ta="right" fw={500}>{t.litres > 0 ? `${t.litres.toFixed(2)} L` : '-'}</Text>,
    },
    {
      key: 'amount', header: 'Amount',
      render: (t: FuelPosTransaction) => <Text size="xs" ta="right" fw={600}>{fmtZMW(t.total_amount)}</Text>,
    },
    {
      key: 'balance', header: 'Balance After',
      render: (t: FuelPosTransaction) => <Text size="xs" ta="right" c={t.balance_after < 0 ? 'red' : 'teal'}>{fmtZMW(t.balance_after)}</Text>,
    },
    {
      key: 'auth', header: 'Auth',
      render: (t: FuelPosTransaction) => (
        <Badge color="violet" variant="outline" size="xs">{AUTH_LABELS[t.auth_method] ?? t.auth_method}</Badge>
      ),
    },
    { key: 'attendant', header: 'Attendant', render: (t: FuelPosTransaction) => <Text size="xs">{t.attendant_name}</Text> },
  ], []);

  return (
    <Screen
      title={uiText('pos.posTransactions.title')}
      actions={
        <Group gap="sm">
          <TextInput placeholder={uiText('pos.posTransactions.searchPlaceholder')} leftSection={<IconSearch size={14} />} value={search} onChange={e => setSearch(e.currentTarget.value)} w={200} />
          <Select data={accountOptions} value={filterAccount ?? ''} onChange={v => setFilterAccount(v || null)} w={220} leftSection={<IconFilter size={14} />} />
          <Select data={[{ value: '', label: 'All Types' }, { value: 'fuel', label: 'Fuel' }, { value: 'lubricant', label: 'Lubricant' }, { value: 'top_up', label: 'Top-Up' }, { value: 'payment', label: 'Payment' }]} value={filterType ?? ''} onChange={v => setFilterType(v || null)} w={140} />
        </Group>
      }
    >
      <Stack gap="md">
        <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
          <Stat label={uiText('pos.posTransactions.totalLitres')} value={`${totalLitres.toLocaleString('en-ZM', { maximumFractionDigits: 1 })} L`} color="orange" icon={<IconGasStation size={20} />} />
          <Stat label={uiText('reports.debtorsTransactions.totalAmount')} value={fmtZMW(totalAmount)} color="green" icon={<IconReceipt size={20} />} />
          <Stat label={uiText('pos.posTransactions.todayTransactions')} value={String(todayCount)} color="blue" icon={<IconDroplet size={20} />} />
        </SimpleGrid>

        <DataTable
          data={filtered}
          columns={columns}
          isLoading={false}
          getRowKey={t => t.id}
          emptyMessage={uiText('rfidTransactions.noTransactions')}
          exportFilename="fuelpos-transactions"
          printTitle="Fuel POS Transactions"
        />
      </Stack>
    </Screen>
  );
}
