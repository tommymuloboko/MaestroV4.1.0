import { useState, useMemo } from 'react';
import {
  Stack, Group, Button, Badge, Text, Modal, Select, NumberInput,
  Grid, Divider, Switch, TextInput, Paper, SimpleGrid, ThemeIcon, Box, Alert, ActionIcon, Tooltip,
} from '@mantine/core';
import { IconPlus, IconEdit, IconShield, IconClock, IconDroplet, IconAlertTriangle, IconLock, IconTrash } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import { RulesStore, AccountsStore, generateId } from '../storage';
import type { FuelingRule, FuelProduct } from '../types';
import { useAuth } from '@/hooks/useAuth';

const empty = (): Omit<FuelingRule, 'id'> => ({
  account_id: '', label: '', max_litres_per_transaction: null, max_amount_per_transaction: null,
  allowed_start_hour: null, allowed_end_hour: null, allowed_products: 'diesel',
  frequency_per_day: null, active: true,
});

export function FuelPosRulesScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase() === 'admin';

  const accounts = AccountsStore.list();
  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.account_number} – ${a.account_name}` }));

  const [rules, setRules] = useState<FuelingRule[]>(() => RulesStore.list());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FuelingRule | null>(null);
  const [form, setForm] = useState<Omit<FuelingRule, 'id'>>(empty());
  const [deleteTarget, setDeleteTarget] = useState<FuelingRule | null>(null);

  const openCreate = () => { setEditing(null); setForm(empty()); setModalOpen(true); };
  const openEdit = (r: FuelingRule) => { setEditing(r); setForm({ ...r }); setModalOpen(true); };
  const openDelete = (r: FuelingRule) => setDeleteTarget(r);

  const handleSave = () => {
    if (!form.account_id || !form.label.trim()) {
      notifications.show({ color: 'orange', title: 'Required', message: 'Account and rule label are required.' });
      return;
    }
    if (editing) {
      RulesStore.update({ ...editing, ...form });
    } else {
      RulesStore.add({ ...form, id: generateId('rule') });
    }
    setRules(RulesStore.list());
    setModalOpen(false);
    notifications.show({ color: 'green', title: editing ? 'Updated' : 'Created', message: `Rule "${form.label}" saved.` });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    RulesStore.delete(deleteTarget.id);
    setRules(RulesStore.list());
    setDeleteTarget(null);
    notifications.show({ color: 'red', title: 'Deleted', message: `Rule "${deleteTarget.label}" has been deleted.` });
  };

  const getAccount = (id: string) => accounts.find(a => a.id === id);

  const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => ({ value: String(i), label: `${String(i).padStart(2, '0')}:00` }));

  const columns = useMemo(() => [
    { key: 'label', header: 'Rule Name', render: (r: FuelingRule) => <Text size="sm" fw={600}>{r.label}</Text> },
    {
      key: 'account', header: 'Account',
      render: (r: FuelingRule) => { const a = getAccount(r.account_id); return <Text size="sm">{a ? a.account_name : '—'}</Text>; },
    },
    {
      key: 'product', header: 'Product',
      render: (r: FuelingRule) => <Badge color={r.allowed_products === 'diesel' ? 'orange' : r.allowed_products === 'unleaded' ? 'blue' : 'teal'} variant="light" size="sm">{r.allowed_products.toUpperCase()}</Badge>,
    },
    { key: 'litres', header: 'Max Litres/Txn', render: (r: FuelingRule) => <Text size="sm">{r.max_litres_per_transaction ? `${r.max_litres_per_transaction} L` : '—'}</Text> },
    { key: 'amount', header: 'Max Amount/Txn', render: (r: FuelingRule) => <Text size="sm">{r.max_amount_per_transaction ? `K ${r.max_amount_per_transaction.toLocaleString()}` : '—'}</Text> },
    {
      key: 'hours', header: 'Allowed Hours',
      render: (r: FuelingRule) => r.allowed_start_hour !== null
        ? <Badge color="gray" variant="outline" size="sm">{String(r.allowed_start_hour).padStart(2,'0')}:00 – {String(r.allowed_end_hour).padStart(2,'0')}:00</Badge>
        : <Text size="sm" c="dimmed">Any time</Text>,
    },
    { key: 'freq', header: 'Freq/Day', render: (r: FuelingRule) => <Text size="sm">{r.frequency_per_day ? `${r.frequency_per_day}x` : '—'}</Text> },
    {
      key: 'status', header: 'Status',
      render: (r: FuelingRule) => <Badge color={r.active ? 'green' : 'gray'} variant="dot" size="sm">{r.active ? 'ACTIVE' : 'OFF'}</Badge>,
    },
    {
      key: 'actions', header: '',
      render: (r: FuelingRule) => isAdmin ? (
        <Group gap={4} wrap="nowrap">
          <Tooltip label="Edit rule">
            <ActionIcon size="sm" variant="subtle" color="blue" onClick={e => { e.stopPropagation(); openEdit(r); }}><IconEdit size={14} /></ActionIcon>
          </Tooltip>
          <Tooltip label="Delete rule">
            <ActionIcon size="sm" variant="subtle" color="red" onClick={e => { e.stopPropagation(); openDelete(r); }}><IconTrash size={14} /></ActionIcon>
          </Tooltip>
        </Group>
      ) : null,
    },
  ], [rules, accounts]);

  const activeRules = rules.filter(r => r.active).length;

  return (
    <Screen
      title="Fuel POS — Fueling Rules"
      actions={isAdmin ? <Button leftSection={<IconPlus size={16} />} onClick={openCreate} style={{ backgroundColor: '#FB7E14', border: 'none' }}>New Rule</Button> : undefined}
    >
      <Stack gap="md">
        {!isAdmin && (
          <Alert icon={<IconLock size={16} />} color="orange" variant="light" title="View Only">
            Fueling rules are managed by administrators. Contact your admin to create or modify rules.
          </Alert>
        )}
        <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
          <Paper withBorder p="md" radius="md">
            <Group><ThemeIcon size={40} radius="xl" color="blue" variant="light"><IconShield size={20} /></ThemeIcon><Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">Total Rules</Text><Text size="xl" fw={800}>{rules.length}</Text></Box></Group>
          </Paper>
          <Paper withBorder p="md" radius="md">
            <Group><ThemeIcon size={40} radius="xl" color="green" variant="light"><IconShield size={20} /></ThemeIcon><Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">Active Rules</Text><Text size="xl" fw={800}>{activeRules}</Text></Box></Group>
          </Paper>
          <Paper withBorder p="md" radius="md">
            <Group><ThemeIcon size={40} radius="xl" color="orange" variant="light"><IconAlertTriangle size={20} /></ThemeIcon><Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">Accounts Covered</Text><Text size="xl" fw={800}>{new Set(rules.map(r => r.account_id)).size}</Text></Box></Group>
          </Paper>
        </SimpleGrid>

        <DataTable data={rules} columns={columns} isLoading={false} getRowKey={r => r.id} emptyMessage="No fueling rules defined." exportFilename="fueling-rules" printTitle="Fueling Rules" />
      </Stack>

      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title={<Text fw={700}>{editing ? 'Edit Rule' : 'New Fueling Rule'}</Text>} size="lg" centered>
        <Stack gap="sm">
          <Select label="Account" data={accountOptions} value={form.account_id} onChange={v => setForm(f => ({ ...f, account_id: v ?? '' }))} searchable required />
          <TextInput label="Rule Name / Label" required value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))} />
          <Grid>
            <Grid.Col span={6}>
              <Select label="Allowed Product" data={[{ value: 'diesel', label: 'Diesel' }, { value: 'unleaded', label: 'Unleaded' }, { value: 'both', label: 'Both' }]} value={form.allowed_products} onChange={v => setForm(f => ({ ...f, allowed_products: (v ?? 'diesel') as FuelProduct }))} />
            </Grid.Col>
            <Grid.Col span={6}>
              <NumberInput label="Max Litres per Transaction" placeholder="No limit" value={form.max_litres_per_transaction ?? ''} onChange={v => setForm(f => ({ ...f, max_litres_per_transaction: v === '' ? null : Number(v) }))} min={0} leftSection={<IconDroplet size={14} />} />
            </Grid.Col>
            <Grid.Col span={6}>
              <NumberInput label="Max Amount per Transaction (ZMW)" placeholder="No limit" value={form.max_amount_per_transaction ?? ''} onChange={v => setForm(f => ({ ...f, max_amount_per_transaction: v === '' ? null : Number(v) }))} min={0} thousandSeparator="," />
            </Grid.Col>
            <Grid.Col span={6}>
              <NumberInput label="Max Transactions per Day" placeholder="Unlimited" value={form.frequency_per_day ?? ''} onChange={v => setForm(f => ({ ...f, frequency_per_day: v === '' ? null : Number(v) }))} min={1} />
            </Grid.Col>
            <Grid.Col span={6}>
              <Select label="Allowed From (hour)" placeholder="Any time" data={HOUR_OPTIONS} value={form.allowed_start_hour !== null ? String(form.allowed_start_hour) : null} onChange={v => setForm(f => ({ ...f, allowed_start_hour: v !== null ? Number(v) : null }))} clearable leftSection={<IconClock size={14} />} />
            </Grid.Col>
            <Grid.Col span={6}>
              <Select label="Allowed Until (hour)" placeholder="Any time" data={HOUR_OPTIONS} value={form.allowed_end_hour !== null ? String(form.allowed_end_hour) : null} onChange={v => setForm(f => ({ ...f, allowed_end_hour: v !== null ? Number(v) : null }))} clearable leftSection={<IconClock size={14} />} />
            </Grid.Col>
          </Grid>
          <Switch label="Rule Active" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.currentTarget.checked }))} />
          <Divider />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} style={{ backgroundColor: '#FB7E14', border: 'none' }}>{editing ? 'Save Changes' : 'Create Rule'}</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Delete Confirm */}
      <Modal opened={!!deleteTarget} onClose={() => setDeleteTarget(null)} title={<Text fw={700} c="red">Delete Fueling Rule</Text>} size="sm" centered>
        <Stack gap="sm">
          <Text size="sm">Are you sure you want to delete the rule <strong>"{deleteTarget?.label}"</strong>? This action cannot be undone.</Text>
          <Divider />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button color="red" leftSection={<IconTrash size={14} />} onClick={handleDelete}>Delete Rule</Button>
          </Group>
        </Stack>
      </Modal>
    </Screen>
  );
}
