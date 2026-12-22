import { useState, useMemo } from 'react';
import {
  Stack, Group, Button, Badge, Text, Modal, TextInput, Select,
  NumberInput, Grid, Paper, ThemeIcon, SimpleGrid, Divider,
  ActionIcon, Tooltip, Box,
} from '@mantine/core';
import {
  IconPlus, IconEdit, IconTrash, IconUsers, IconCreditCard,
  IconCash, IconAlertTriangle, IconCheck, IconSearch,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import { AccountsStore, fmtZMW, generateId } from '../storage';
import type { FuelAccount, AccountType, AccountStatus, BillingCycle } from '../types';

// ─── Stat card ────────────────────────────────────────────────────────────────

function Stat({ label, value, color, icon }: { label: string; value: string; color: string; icon: React.ReactNode }) {
  return (
    <Paper withBorder p="md" radius="md">
      <Group>
        <ThemeIcon size={44} radius="xl" color={color} variant="light">{icon}</ThemeIcon>
        <Box>
          <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{label}</Text>
          <Text size="xl" fw={800}>{value}</Text>
        </Box>
      </Group>
    </Paper>
  );
}

// ─── Empty form ───────────────────────────────────────────────────────────────

const empty = (): Omit<FuelAccount, 'id' | 'created_at' | 'updated_at'> => ({
  account_number: '', account_name: '', account_type: 'prepaid', status: 'active',
  contact_person: '', phone: '', email: '', tpin: '', billing_address: '',
  credit_limit: 0, current_balance: 0, payment_terms_days: 30, billing_cycle: 'monthly',
});

// ─── Main screen ─────────────────────────────────────────────────────────────

export function FuelPosAccountsScreen() {
  const [accounts, setAccounts] = useState<FuelAccount[]>(() => AccountsStore.list());
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FuelAccount | null>(null);
  const [form, setForm] = useState(empty());

  const filtered = useMemo(() =>
    accounts.filter(a =>
      a.account_name.toLowerCase().includes(search.toLowerCase()) ||
      a.account_number.toLowerCase().includes(search.toLowerCase()) ||
      a.contact_person.toLowerCase().includes(search.toLowerCase()),
    ), [accounts, search]);

  // Stats
  const totalAccounts = accounts.length;
  const prepaidCount = accounts.filter(a => a.account_type === 'prepaid').length;
  const postpaidCount = accounts.filter(a => a.account_type === 'postpaid').length;
  const totalOutstanding = accounts.filter(a => a.account_type === 'postpaid').reduce((s, a) => s + a.current_balance, 0);
  const creditWarnings = accounts.filter(a => a.account_type === 'postpaid' && a.credit_limit > 0 && (a.current_balance / a.credit_limit) >= 0.8).length;

  const openCreate = () => { setEditing(null); setForm(empty()); setModalOpen(true); };
  const openEdit = (a: FuelAccount) => { setEditing(a); setForm({ ...a }); setModalOpen(true); };

  const handleSave = () => {
    if (!form.account_name.trim() || !form.account_number.trim()) {
      notifications.show({ color: 'orange', title: 'Required', message: 'Account name and number are required.' });
      return;
    }
    if (editing) {
      const updated = { ...editing, ...form, updated_at: new Date().toISOString() };
      AccountsStore.update(updated);
      setAccounts(AccountsStore.list());
      notifications.show({ color: 'green', title: 'Updated', message: `${form.account_name} updated.` });
    } else {
      const newAcc: FuelAccount = {
        ...form,
        id: generateId('acc'),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      AccountsStore.add(newAcc);
      setAccounts(AccountsStore.list());
      notifications.show({ color: 'green', title: 'Created', message: `${form.account_name} added.` });
    }
    setModalOpen(false);
  };

  const handleDelete = (a: FuelAccount) => {
    if (!confirm(`Delete account "${a.account_name}"?`)) return;
    AccountsStore.delete(a.id);
    setAccounts(AccountsStore.list());
    notifications.show({ color: 'red', title: 'Deleted', message: `${a.account_name} removed.` });
  };

  const columns = useMemo(() => [
    {
      key: 'account_number', header: 'Account #',
      render: (a: FuelAccount) => <Text size="sm" fw={600} c="blue">{a.account_number}</Text>,
    },
    { key: 'account_name', header: 'Account Name', render: (a: FuelAccount) => <Text size="sm" fw={500}>{a.account_name}</Text> },
    {
      key: 'type', header: 'Type',
      render: (a: FuelAccount) => (
        <Badge color={a.account_type === 'prepaid' ? 'teal' : 'grape'} variant="light" size="sm">
          {a.account_type.toUpperCase()}
        </Badge>
      ),
    },
    {
      key: 'status', header: 'Status',
      render: (a: FuelAccount) => (
        <Badge color={a.status === 'active' ? 'green' : a.status === 'suspended' ? 'orange' : 'gray'} variant="dot" size="sm">
          {a.status.toUpperCase()}
        </Badge>
      ),
    },
    {
      key: 'balance', header: 'Balance / Outstanding',
      render: (a: FuelAccount) => {
        const pct = a.account_type === 'postpaid' && a.credit_limit > 0 ? (a.current_balance / a.credit_limit) * 100 : null;
        return (
          <Group gap={6}>
            <Text size="sm" fw={600} c={a.account_type === 'postpaid' ? (pct && pct >= 80 ? 'red' : 'orange') : 'teal'}>
              {fmtZMW(a.current_balance)}
            </Text>
            {pct !== null && pct >= 80 && <IconAlertTriangle size={14} color="red" />}
          </Group>
        );
      },
    },
    {
      key: 'credit', header: 'Credit Limit',
      render: (a: FuelAccount) => a.account_type === 'postpaid' ? <Text size="sm">{fmtZMW(a.credit_limit)}</Text> : <Text size="sm" c="dimmed">-</Text>,
    },
    { key: 'contact', header: 'Contact', render: (a: FuelAccount) => <Text size="sm">{a.contact_person}</Text> },
    {
      key: 'actions', header: '',
      render: (a: FuelAccount) => (
        <Group gap={6} justify="flex-end">
          <Tooltip label="Edit"><ActionIcon variant="subtle" color="blue" onClick={e => { e.stopPropagation(); openEdit(a); }}><IconEdit size={15} /></ActionIcon></Tooltip>
          <Tooltip label="Delete"><ActionIcon variant="subtle" color="red" onClick={e => { e.stopPropagation(); handleDelete(a); }}><IconTrash size={15} /></ActionIcon></Tooltip>
        </Group>
      ),
    },
  ], [accounts]);

  return (
    <Screen
      title="Fuel POS - Accounts"
      actions={
        <Group gap="sm">
          <TextInput placeholder="Search accounts…" leftSection={<IconSearch size={14} />} value={search} onChange={e => setSearch(e.currentTarget.value)} w={240} />
          <Button leftSection={<IconPlus size={16} />} onClick={openCreate} style={{ backgroundColor: '#FB7E14', border: 'none' }}>
            New Account
          </Button>
        </Group>
      }
    >
      <Stack gap="md">
        {/* Stats */}
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
          <Stat label="Total Accounts" value={String(totalAccounts)} color="blue" icon={<IconUsers size={22} />} />
          <Stat label="Prepaid" value={String(prepaidCount)} color="teal" icon={<IconCash size={22} />} />
          <Stat label="Postpaid" value={String(postpaidCount)} color="grape" icon={<IconCreditCard size={22} />} />
          <Stat label="Total Outstanding" value={fmtZMW(totalOutstanding)} color={creditWarnings > 0 ? 'red' : 'orange'} icon={creditWarnings > 0 ? <IconAlertTriangle size={22} /> : <IconCheck size={22} />} />
        </SimpleGrid>

        <DataTable
          data={filtered}
          columns={columns}
          isLoading={false}
          getRowKey={a => a.id}
          emptyMessage="No accounts found."
          printTitle="Fuel POS Accounts"
          exportFilename="fuel-pos-accounts"
        />
      </Stack>

      {/* Create / Edit Modal */}
      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={<Text fw={700}>{editing ? 'Edit Account' : 'New Account'}</Text>}
        size="lg"
        centered
      >
        <Stack gap="sm">
          <Grid>
            <Grid.Col span={6}>
              <TextInput label="Account Number" placeholder="FP-005" required value={form.account_number} onChange={e => setForm(f => ({ ...f, account_number: e.target.value }))} />
            </Grid.Col>
            <Grid.Col span={6}>
              <Select label="Account Type" data={[{ value: 'prepaid', label: 'Prepaid' }, { value: 'postpaid', label: 'Postpaid' }]} value={form.account_type} onChange={v => setForm(f => ({ ...f, account_type: (v ?? 'prepaid') as AccountType }))} />
            </Grid.Col>
            <Grid.Col span={12}>
              <TextInput label="Account / Company Name" placeholder="Zambia Breweries PLC" required value={form.account_name} onChange={e => setForm(f => ({ ...f, account_name: e.target.value }))} />
            </Grid.Col>
            <Grid.Col span={6}>
              <TextInput label="Contact Person" value={form.contact_person} onChange={e => setForm(f => ({ ...f, contact_person: e.target.value }))} />
            </Grid.Col>
            <Grid.Col span={6}>
              <TextInput label="Phone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
            </Grid.Col>
            <Grid.Col span={6}>
              <TextInput label="Email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </Grid.Col>
            <Grid.Col span={6}>
              <TextInput label="TPIN" value={form.tpin} onChange={e => setForm(f => ({ ...f, tpin: e.target.value }))} />
            </Grid.Col>
            <Grid.Col span={12}>
              <TextInput label="Billing Address" value={form.billing_address} onChange={e => setForm(f => ({ ...f, billing_address: e.target.value }))} />
            </Grid.Col>
            {form.account_type === 'postpaid' && (
              <>
                <Grid.Col span={6}>
                  <NumberInput label="Credit Limit (ZMW)" value={form.credit_limit} onChange={v => setForm(f => ({ ...f, credit_limit: Number(v) }))} min={0} thousandSeparator="," />
                </Grid.Col>
                <Grid.Col span={6}>
                  <NumberInput label="Payment Terms (days)" value={form.payment_terms_days} onChange={v => setForm(f => ({ ...f, payment_terms_days: Number(v) }))} min={0} />
                </Grid.Col>
              </>
            )}
            {form.account_type === 'prepaid' && (
              <Grid.Col span={6}>
                <NumberInput label="Opening Balance (ZMW)" value={form.current_balance} onChange={v => setForm(f => ({ ...f, current_balance: Number(v) }))} min={0} thousandSeparator="," />
              </Grid.Col>
            )}
            <Grid.Col span={6}>
              <Select label="Billing Cycle" data={[{ value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} value={form.billing_cycle} onChange={v => setForm(f => ({ ...f, billing_cycle: (v ?? 'monthly') as BillingCycle }))} />
            </Grid.Col>
            <Grid.Col span={6}>
              <Select label="Status" data={[{ value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }, { value: 'closed', label: 'Closed' }]} value={form.status} onChange={v => setForm(f => ({ ...f, status: (v ?? 'active') as AccountStatus }))} />
            </Grid.Col>
          </Grid>
          <Divider />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} style={{ backgroundColor: '#FB7E14', border: 'none' }}>
              {editing ? 'Save Changes' : 'Create Account'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Screen>
  );
}
