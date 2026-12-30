import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, useMemo } from 'react';
import {
  Stack, Group, Button, Badge, Text, Modal, TextInput, Select,
  NumberInput, Grid, Tabs, ActionIcon, Tooltip, Divider, Switch,
} from '@mantine/core';
import { IconPlus, IconEdit, IconTrash, IconCar, IconUser, IconSearch } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import { VehiclesStore, DriversStore, AccountsStore, generateId } from '../storage';
import type { FuelVehicle, FuelDriver, FuelProduct, AuthMethod } from '../types';

// ─── Vehicles Tab ─────────────────────────────────────────────────────────────

function VehiclesTab() {
  useUiLanguage();
  const accounts = AccountsStore.list();
  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.account_number} - ${a.account_name}` }));

  const [vehicles, setVehicles] = useState<FuelVehicle[]>(() => VehiclesStore.list());
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FuelVehicle | null>(null);
  const [form, setForm] = useState<Omit<FuelVehicle, 'id' | 'created_at'>>({
    account_id: '', plate_number: '', make_model: '', tank_capacity_litres: 80,
    allowed_product: 'diesel', daily_limit_litres: null, weekly_limit_litres: null, active: true,
  });

  const filtered = useMemo(() =>
    vehicles.filter(v =>
      v.plate_number.toLowerCase().includes(search.toLowerCase()) ||
      v.make_model.toLowerCase().includes(search.toLowerCase()),
    ), [vehicles, search]);

  const openCreate = () => { setEditing(null); setForm({ account_id: '', plate_number: '', make_model: '', tank_capacity_litres: 80, allowed_product: 'diesel', daily_limit_litres: null, weekly_limit_litres: null, active: true }); setModalOpen(true); };
  const openEdit = (v: FuelVehicle) => { setEditing(v); setForm({ ...v }); setModalOpen(true); };

  const handleSave = () => {
    if (!form.plate_number.trim() || !form.account_id) {
      notifications.show({ color: 'orange', title: uiText('ui.Required'), message: uiText('ui.Plate_number_and_account_are_required') });
      return;
    }
    if (editing) {
      VehiclesStore.update({ ...editing, ...form });
    } else {
      VehiclesStore.add({ ...form, id: generateId('v'), created_at: new Date().toISOString() });
    }
    setVehicles(VehiclesStore.list());
    setModalOpen(false);
    notifications.show({ color: 'green', title: editing ? uiText('ui.Updated') : uiText('ui.Added'), message: `Vehicle ${form.plate_number} saved.` });
  };

  const handleDelete = (v: FuelVehicle) => {
    if (!confirm(`Delete vehicle ${v.plate_number}?`)) return;
    VehiclesStore.delete(v.id);
    setVehicles(VehiclesStore.list());
  };

  const getAccount = (id: string) => accounts.find(a => a.id === id);

  const columns = useMemo(() => [
    { key: 'plate', header: 'Plate Number', render: (v: FuelVehicle) => <Text size="sm" fw={700} c="blue">{v.plate_number}</Text> },
    { key: 'make', header: 'Make / Model', render: (v: FuelVehicle) => <Text size="sm">{v.make_model}</Text> },
    {
      key: 'account', header: 'Account',
      render: (v: FuelVehicle) => {
        const a = getAccount(v.account_id);
        return <Text size="sm">{a ? `${a.account_number} - ${a.account_name}` : '-'}</Text>;
      },
    },
    { key: 'product', header: 'Allowed Product', render: (v: FuelVehicle) => <Badge color={v.allowed_product === 'diesel' ? 'orange' : v.allowed_product === 'unleaded' ? 'blue' : 'teal'} variant="light" size="sm">{v.allowed_product.toUpperCase()}</Badge> },
    { key: 'capacity', header: 'Capacity', render: (v: FuelVehicle) => <Text size="sm">{v.tank_capacity_litres} L</Text> },
    { key: 'daily', header: 'Daily Limit', render: (v: FuelVehicle) => <Text size="sm">{v.daily_limit_litres ? `${v.daily_limit_litres} L` : '-'}</Text> },
    { key: 'status', header: 'Status', render: (v: FuelVehicle) => <Badge color={v.active ? 'green' : 'gray'} variant="dot" size="sm">{v.active ? uiText('ui.ACTIVE') : uiText('ui.INACTIVE')}</Badge> },
    {
      key: 'actions', header: '',
      render: (v: FuelVehicle) => (
        <Group gap={6} justify="flex-end">
          <Tooltip label={uiText('common.edit')}><ActionIcon variant="subtle" color="blue" onClick={e => { e.stopPropagation(); openEdit(v); }}><IconEdit size={15} /></ActionIcon></Tooltip>
          <Tooltip label={uiText('common.delete')}><ActionIcon variant="subtle" color="red" onClick={e => { e.stopPropagation(); handleDelete(v); }}><IconTrash size={15} /></ActionIcon></Tooltip>
        </Group>
      ),
    },
  ], [vehicles, accounts]);

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <TextInput placeholder={uiText('pos.fleet.searchVehicles')} leftSection={<IconSearch size={14} />} value={search} onChange={e => setSearch(e.currentTarget.value)} w={240} />
        <Button leftSection={<IconPlus size={16} />} onClick={openCreate} style={{ backgroundColor: '#FB7E14', border: 'none' }}>{uiText('debtors.vehicles.addVehicle')}</Button>
      </Group>

      <DataTable data={filtered} columns={columns} isLoading={false} getRowKey={v => v.id} emptyMessage={uiText('ui.No_vehicles_registered')} exportFilename="vehicles" printTitle="Vehicles" />

      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title={<Text fw={700}>{editing ? uiText('debtors.vehicles.editTitle') : uiText('debtors.vehicles.addVehicle')}</Text>} size="md" centered>
        <Stack gap="sm">
          <Select label={uiText('banking.colAccount')} data={accountOptions} value={form.account_id} onChange={v => setForm(f => ({ ...f, account_id: v ?? '' }))} searchable required />
          <Grid>
            <Grid.Col span={6}><TextInput label={uiText('pos.fleet.colPlate')} required value={form.plate_number} onChange={e => setForm(f => ({ ...f, plate_number: e.target.value }))} /></Grid.Col>
            <Grid.Col span={6}><TextInput label={uiText('pos.fleet.colModel')} value={form.make_model} onChange={e => setForm(f => ({ ...f, make_model: e.target.value }))} /></Grid.Col>
            <Grid.Col span={6}><NumberInput label={uiText('pos.fleet.tankCapacity')} value={form.tank_capacity_litres} onChange={v => setForm(f => ({ ...f, tank_capacity_litres: Number(v) }))} min={1} /></Grid.Col>
            <Grid.Col span={6}>
              <Select label={uiText('pos.fleet.colProduct')} data={[{ value: 'diesel', label: 'Diesel' }, { value: 'unleaded', label: 'Unleaded' }, { value: 'both', label: 'Both' }]} value={form.allowed_product} onChange={v => setForm(f => ({ ...f, allowed_product: (v ?? 'diesel') as FuelProduct }))} />
            </Grid.Col>
            <Grid.Col span={6}><NumberInput label={uiText('pos.fleet.dailyLimit')} placeholder={uiText('pos.fleet.noLimit')} value={form.daily_limit_litres ?? ''} onChange={v => setForm(f => ({ ...f, daily_limit_litres: v === '' ? null : Number(v) }))} min={0} /></Grid.Col>
            <Grid.Col span={6}><NumberInput label={uiText('pos.fleet.weeklyLimit')} placeholder={uiText('pos.fleet.noLimit')} value={form.weekly_limit_litres ?? ''} onChange={v => setForm(f => ({ ...f, weekly_limit_litres: v === '' ? null : Number(v) }))} min={0} /></Grid.Col>
          </Grid>
          <Switch label={uiText('settings.attendantsPanel.tagActive')} checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.currentTarget.checked }))} />
          <Divider />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpen(false)}>{uiText('common.cancel')}</Button>
            <Button onClick={handleSave} style={{ backgroundColor: '#FB7E14', border: 'none' }}>{editing ? uiText('common.save') : uiText('debtors.vehicles.addVehicle')}</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

// ─── Drivers Tab ──────────────────────────────────────────────────────────────

function DriversTab() {
  useUiLanguage();
  const accounts = AccountsStore.list();
  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.account_number} - ${a.account_name}` }));

  const [drivers, setDrivers] = useState<FuelDriver[]>(() => DriversStore.list());
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FuelDriver | null>(null);
  const [form, setForm] = useState<Omit<FuelDriver, 'id' | 'created_at'>>({
    account_id: '', name: '', phone: '', pin_hash: '', rfid_tag: null, auth_method: 'pin', active: true,
  });

  const filtered = useMemo(() =>
    drivers.filter(d =>
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.phone.includes(search),
    ), [drivers, search]);

  const openCreate = () => { setEditing(null); setForm({ account_id: '', name: '', phone: '', pin_hash: '', rfid_tag: null, auth_method: 'pin', active: true }); setModalOpen(true); };
  const openEdit = (d: FuelDriver) => { setEditing(d); setForm({ ...d }); setModalOpen(true); };

  const handleSave = () => {
    if (!form.name.trim() || !form.account_id) {
      notifications.show({ color: 'orange', title: uiText('ui.Required'), message: uiText('ui.Driver_name_and_account_are_required') });
      return;
    }
    if (editing) {
      DriversStore.update({ ...editing, ...form });
    } else {
      DriversStore.add({ ...form, id: generateId('d'), created_at: new Date().toISOString() });
    }
    setDrivers(DriversStore.list());
    setModalOpen(false);
    notifications.show({ color: 'green', title: editing ? uiText('ui.Updated') : uiText('ui.Added'), message: `Driver ${form.name} saved.` });
  };

  const getAccount = (id: string) => accounts.find(a => a.id === id);

  const AUTH_LABELS: Record<string, string> = { otp: 'OTP', fuel_card: 'Fuel Card', pin: 'PIN', app: 'Mobile App', fingerprint: 'Fingerprint' };

  const columns = useMemo(() => [
    { key: 'name', header: 'Driver Name', render: (d: FuelDriver) => <Text size="sm" fw={600}>{d.name}</Text> },
    { key: 'phone', header: 'Phone', render: (d: FuelDriver) => <Text size="sm">{d.phone}</Text> },
    {
      key: 'account', header: 'Account',
      render: (d: FuelDriver) => { const a = getAccount(d.account_id); return <Text size="sm">{a ? a.account_name : '-'}</Text>; },
    },
    { key: 'auth', header: 'Auth Method', render: (d: FuelDriver) => <Badge color="violet" variant="light" size="sm">{AUTH_LABELS[d.auth_method] ?? d.auth_method}</Badge> },
    { key: 'rfid', header: 'RFID Tag', render: (d: FuelDriver) => <Text size="sm">{d.rfid_tag ?? '-'}</Text> },
    { key: 'status', header: 'Status', render: (d: FuelDriver) => <Badge color={d.active ? 'green' : 'gray'} variant="dot" size="sm">{d.active ? uiText('ui.ACTIVE') : uiText('ui.INACTIVE')}</Badge> },
    {
      key: 'actions', header: '',
      render: (d: FuelDriver) => (
        <Group gap={6} justify="flex-end">
          <Tooltip label={uiText('common.edit')}><ActionIcon variant="subtle" color="blue" onClick={e => { e.stopPropagation(); openEdit(d); }}><IconEdit size={15} /></ActionIcon></Tooltip>
        </Group>
      ),
    },
  ], [drivers, accounts]);

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <TextInput placeholder={uiText('pos.fleet.searchDrivers')} leftSection={<IconSearch size={14} />} value={search} onChange={e => setSearch(e.currentTarget.value)} w={240} />
        <Button leftSection={<IconPlus size={16} />} onClick={openCreate} style={{ backgroundColor: '#FB7E14', border: 'none' }}>{uiText('debtors.drivers.addDriver')}</Button>
      </Group>

      <DataTable data={filtered} columns={columns} isLoading={false} getRowKey={d => d.id} emptyMessage={uiText('ui.No_drivers_registered')} exportFilename="drivers" printTitle="Drivers" />

      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title={<Text fw={700}>{editing ? uiText('debtors.drivers.editTitle') : uiText('debtors.drivers.addDriver')}</Text>} size="md" centered>
        <Stack gap="sm">
          <Select label={uiText('banking.colAccount')} data={accountOptions} value={form.account_id} onChange={v => setForm(f => ({ ...f, account_id: v ?? '' }))} searchable required />
          <Grid>
            <Grid.Col span={6}><TextInput label={uiText('shifts.cashUpModal.driverName')} required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></Grid.Col>
            <Grid.Col span={6}><TextInput label={uiText('settings.attendantsPanel.colPhone')} value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} /></Grid.Col>
            <Grid.Col span={6}>
              <Select label={uiText('pos.fleet.colAuthMethod')} data={[{ value: 'otp', label: 'OTP' }, { value: 'fuel_card', label: 'Fuel Card' }, { value: 'pin', label: 'PIN' }, { value: 'app', label: 'Mobile App' }, { value: 'fingerprint', label: 'Fingerprint' }]} value={form.auth_method} onChange={v => setForm(f => ({ ...f, auth_method: (v ?? 'pin') as AuthMethod }))} />
            </Grid.Col>
            <Grid.Col span={6}><TextInput label={uiText('shifts.form.rfidTag')} placeholder={uiText('ui.Optional')} value={form.rfid_tag ?? ''} onChange={e => setForm(f => ({ ...f, rfid_tag: e.target.value || null }))} /></Grid.Col>
          </Grid>
          <Switch label={uiText('settings.attendantsPanel.tagActive')} checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.currentTarget.checked }))} />
          <Divider />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpen(false)}>{uiText('common.cancel')}</Button>
            <Button onClick={handleSave} style={{ backgroundColor: '#FB7E14', border: 'none' }}>{editing ? uiText('common.save') : uiText('debtors.drivers.addDriver')}</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export function FuelPosFleetScreen() {
  useUiLanguage();
  return (
    <Screen title={uiText('pos.fleet.title')}>
      <Tabs defaultValue="vehicles" variant="outline">
        <Tabs.List mb="md">
          <Tabs.Tab value="vehicles" leftSection={<IconCar size={15} />}>{uiText('debtors.tabVehicles')}</Tabs.Tab>
          <Tabs.Tab value="drivers" leftSection={<IconUser size={15} />}>{uiText('debtors.tabDrivers')}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="vehicles"><VehiclesTab /></Tabs.Panel>
        <Tabs.Panel value="drivers"><DriversTab /></Tabs.Panel>
      </Tabs>
    </Screen>
  );
}
