import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useState, useMemo, useEffect } from 'react';
import {
  Stack, Group, Badge, Text, Paper, SimpleGrid, ThemeIcon, Box,
  Select, TextInput, Alert, Tooltip, ActionIcon, Modal, Button,
  Divider, NumberInput,
} from '@mantine/core';
import {
  IconKey, IconClock, IconCheck, IconX, IconRefresh,
  IconAlertTriangle, IconSearch, IconDroplet, IconUser,
  IconCar, IconGasStation,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import { clearLegacyOtpSamples, isOtpTraining, OtpOrdersStore, AccountsStore } from '../storage';
import type { OtpOrder, OtpOrderStatus } from '../types';

const STATUS_COLOR: Record<OtpOrderStatus, string> = {
  pending: 'orange',
  fulfilled: 'green',
  expired: 'gray',
  cancelled: 'red',
};

function TimeRemaining({ expiresAt, status }: { expiresAt: string; status: OtpOrderStatus }) {
  useUiLanguage();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (status !== 'pending') return;
    const t = setInterval(() => setTick(n => n + 1), 10000);
    return () => clearInterval(t);
  }, [status]);

  if (status !== 'pending') return null;
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return <Badge color="red" size="sm" variant="light">{uiText('pos.otpOrders.statExpired')}</Badge>;
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  const color = mins < 5 ? 'red' : 'orange';
  return <Badge color={color} size="sm" variant="light"><IconClock size={11} style={{ marginRight: 3 }} />{mins}m {secs}s</Badge>;
}

export function MonitorOtpOrdersScreen() {
  useUiLanguage();
  useEffect(clearLegacyOtpSamples, []);
  if (isOtpTraining()) return <TrainingOtpOrders />;
  return <Screen title={uiText('nav.monitorOtpOrders')}>
    <Alert color="orange">{uiText('pos.otpOrders.unavailable')}</Alert>
  </Screen>;
}

function TrainingOtpOrders() {
  useUiLanguage();
  const accounts = AccountsStore.list();
  const accountOptions = [
    { value: '', label: 'All Accounts' },
    ...accounts.map(a => ({ value: a.id, label: a.account_name })),
  ];

  const [orders, setOrders] = useState<OtpOrder[]>(() => OtpOrdersStore.list());
  const [filterAccount, setFilterAccount] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [search, setSearch] = useState('');

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const t = setInterval(() => setOrders(OtpOrdersStore.list()), 30000);
    return () => clearInterval(t);
  }, []);

  // Fulfill modal
  const [fulfillTarget, setFulfillTarget] = useState<OtpOrder | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [pumpNumber, setPumpNumber] = useState<number | string>('');
  const [attendantName, setAttendantName] = useState('');

  const filtered = useMemo(() => {
    return orders.filter(o => {
      if (filterAccount && o.account_id !== filterAccount) return false;
      if (filterStatus && o.status !== filterStatus) return false;
      if (search) {
        const s = search.toLowerCase();
        if (!o.order_number.toLowerCase().includes(s) &&
            !o.account_name.toLowerCase().includes(s) &&
            !(o.vehicle_plate ?? '').toLowerCase().includes(s) &&
            !(o.driver_name ?? '').toLowerCase().includes(s) &&
            !o.otp_code.includes(s)) return false;
      }
      return true;
    });
  }, [orders, filterAccount, filterStatus, search]);

  const pending = orders.filter(o => o.status === 'pending').length;
  const fulfilled = orders.filter(o => o.status === 'fulfilled').length;
  const expired = orders.filter(o => o.status === 'expired').length;

  const handleFulfill = () => {
    if (!fulfillTarget) return;
    if (enteredOtp.trim() !== fulfillTarget.otp_code) {
      notifications.show({ color: 'red', title: uiText('ui.Invalid_OTP'), message: uiText('ui.The_OTP_code_you_entered_does_not_match_Please_check_and_try_aga') });
      return;
    }
    const updated: OtpOrder = {
      ...fulfillTarget,
      status: 'fulfilled',
      fulfilled_at: new Date().toISOString(),
      pump_number: pumpNumber !== '' ? Number(pumpNumber) : null,
      attendant_name: attendantName.trim() || null,
    };
    OtpOrdersStore.update(updated);
    setOrders(OtpOrdersStore.list());
    setFulfillTarget(null);
    setEnteredOtp('');
    setPumpNumber('');
    setAttendantName('');
    notifications.show({ color: 'green', title: uiText('ui.Order_Fulfilled'), message: `Order ${updated.order_number} has been fulfilled successfully.` });
  };

  const handleCancel = (o: OtpOrder) => {
    OtpOrdersStore.update({ ...o, status: 'cancelled' });
    setOrders(OtpOrdersStore.list());
    notifications.show({ color: 'gray', title: uiText('ui.Order_Cancelled'), message: `Order ${o.order_number} has been cancelled.` });
  };

  const columns = useMemo(() => [
    {
      key: 'order', header: 'Order #',
      render: (o: OtpOrder) => <Text size="sm" fw={600} ff="monospace">{o.order_number}</Text>,
    },
    {
      key: 'account', header: 'Account',
      render: (o: OtpOrder) => <Text size="sm">{o.account_name}</Text>,
    },
    {
      key: 'vehicle', header: 'Vehicle / Driver',
      render: (o: OtpOrder) => (
        <Stack gap={2}>
          {o.vehicle_plate && <Group gap={4}><IconCar size={12} /><Text size="xs">{o.vehicle_plate}</Text></Group>}
          {o.driver_name && <Group gap={4}><IconUser size={12} /><Text size="xs">{o.driver_name}</Text></Group>}
        </Stack>
      ),
    },
    {
      key: 'product', header: 'Product / Qty',
      render: (o: OtpOrder) => (
        <Stack gap={2}>
          <Badge color={o.product === 'diesel' ? 'orange' : 'blue'} variant="light" size="sm">{o.product.toUpperCase()}</Badge>
          <Text size="xs" c="dimmed">
            {o.requested_litres ? `${o.requested_litres} L` : o.requested_amount ? `${stationCurrency.symbol} ${o.requested_amount.toLocaleString()}` : '-'}
          </Text>
        </Stack>
      ),
    },
    {
      key: 'otp', header: 'OTP Code',
      render: (o: OtpOrder) => (
        <Text size="sm" fw={700} ff="monospace" c={o.status === 'pending' ? 'orange' : 'dimmed'}
          style={{ letterSpacing: 4 }}>
          {o.status === 'pending' ? o.otp_code : '••••••'}
        </Text>
      ),
    },
    {
      key: 'status', header: 'Status',
      render: (o: OtpOrder) => (
        <Stack gap={4}>
          <Badge color={STATUS_COLOR[o.status]} variant="dot" size="sm">{o.status.toUpperCase()}</Badge>
          <TimeRemaining expiresAt={o.expires_at} status={o.status} />
        </Stack>
      ),
    },
    {
      key: 'time', header: 'Created',
      render: (o: OtpOrder) => (
        <Text size="xs" c="dimmed">{new Date(o.created_at).toLocaleString('en-ZM', { dateStyle: 'short', timeStyle: 'short' })}</Text>
      ),
    },
    {
      key: 'pump', header: 'Pump / Attendant',
      render: (o: OtpOrder) => o.status === 'fulfilled' ? (
        <Stack gap={2}>
          {o.pump_number && <Text size="xs">{uiText('common.pump') + ' '}{o.pump_number}</Text>}
          {o.attendant_name && <Text size="xs" c="dimmed">{o.attendant_name}</Text>}
        </Stack>
      ) : <Text size="xs" c="dimmed">-</Text>,
    },
    {
      key: 'actions', header: '',
      render: (o: OtpOrder) => o.status === 'pending' ? (
        <Group gap={6} wrap="nowrap">
          <Tooltip label={uiText('pos.otpOrders.tooltipFulfil')}>
            <ActionIcon color="green" variant="light" size="sm" onClick={e => { e.stopPropagation(); setFulfillTarget(o); setEnteredOtp(''); }}>
              <IconCheck size={14} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label={uiText('pos.otpOrders.tooltipCancel')}>
            <ActionIcon color="red" variant="light" size="sm" onClick={e => { e.stopPropagation(); handleCancel(o); }}>
              <IconX size={14} />
            </ActionIcon>
          </Tooltip>
        </Group>
      ) : null,
    },
  ], [orders]);

  return (
    <Screen
      title={uiText('nav.monitorOtpOrders')}
      actions={
        <Tooltip label={uiText('ui.Refresh_orders')}>
          <ActionIcon variant="light" size="lg" onClick={() => setOrders(OtpOrdersStore.list())}>
            <IconRefresh size={18} />
          </ActionIcon>
        </Tooltip>
      }
    >
      <Stack gap="md">
        {pending > 0 && (
          <Alert icon={<IconAlertTriangle size={16} />} color="orange" variant="light" title={`${pending} Pending OTP Order${pending > 1 ? 's' : ''} Awaiting Fulfilment`}>{uiText('ui.Customers_are_waiting_at_the_pump_Verify_the_OTP_code_from_the_c')}</Alert>
        )}

        <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
          <Paper withBorder p="md" radius="md">
            <Group><ThemeIcon size={40} radius="xl" color="orange" variant="light"><IconKey size={20} /></ThemeIcon>
              <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('common.pending')}</Text><Text size="xl" fw={800}>{pending}</Text></Box>
            </Group>
          </Paper>
          <Paper withBorder p="md" radius="md">
            <Group><ThemeIcon size={40} radius="xl" color="green" variant="light"><IconCheck size={20} /></ThemeIcon>
              <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.otpOrders.statFulfilledToday')}</Text><Text size="xl" fw={800}>{fulfilled}</Text></Box>
            </Group>
          </Paper>
          <Paper withBorder p="md" radius="md">
            <Group><ThemeIcon size={40} radius="xl" color="gray" variant="light"><IconClock size={20} /></ThemeIcon>
              <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.otpOrders.statExpired')}</Text><Text size="xl" fw={800}>{expired}</Text></Box>
            </Group>
          </Paper>
        </SimpleGrid>

        <Group gap="sm">
          <TextInput
            placeholder={uiText('pos.otpOrders.searchPlaceholder')}
            leftSection={<IconSearch size={14} />}
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ flex: 1 }}
          />
          <Select
            placeholder={uiText('pos.posTransactions.allAccounts')}
            data={accountOptions}
            value={filterAccount}
            onChange={v => setFilterAccount(v ?? '')}
            clearable
            style={{ width: 200 }}
          />
          <Select
            placeholder={uiText('pos.otpOrders.allStatuses')}
            data={[
              { value: 'pending', label: 'Pending' },
              { value: 'fulfilled', label: 'Fulfilled' },
              { value: 'expired', label: 'Expired' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            value={filterStatus}
            onChange={v => setFilterStatus(v ?? '')}
            clearable
            style={{ width: 160 }}
          />
        </Group>

        <DataTable
          data={filtered}
          columns={columns}
          isLoading={false}
          getRowKey={o => o.id}
          emptyMessage={uiText('ui.No_OTP_orders_found')}
          exportFilename="otp-orders"
          printTitle="OTP Orders Monitor"
        />
      </Stack>

      {/* Fulfil Modal */}
      <Modal
        opened={!!fulfillTarget}
        onClose={() => setFulfillTarget(null)}
        title={<Group gap={8}><IconKey size={18} /><Text fw={700}>{uiText('pos.otpOrders.fulfilTitle')}</Text></Group>}
        size="md"
        centered
      >
        {fulfillTarget && (
          <Stack gap="sm">
            <Paper withBorder p="sm" radius="md" bg="var(--mantine-color-orange-0)">
              <Group justify="space-between">
                <div>
                  <Text size="xs" c="dimmed">{uiText('ui.Order')}</Text>
                  <Text fw={700}>{fulfillTarget.order_number}</Text>
                </div>
                <div>
                  <Text size="xs" c="dimmed">{uiText('banking.colAccount')}</Text>
                  <Text fw={600} size="sm">{fulfillTarget.account_name}</Text>
                </div>
                <div>
                  <Text size="xs" c="dimmed">{uiText('ui.Qty')}</Text>
                  <Text size="sm">{fulfillTarget.requested_litres ? `${fulfillTarget.requested_litres} L` : fulfillTarget.requested_amount ? `${stationCurrency.symbol} ${fulfillTarget.requested_amount.toLocaleString()}` : '-'}</Text>
                </div>
              </Group>
              {(fulfillTarget.vehicle_plate || fulfillTarget.driver_name) && (
                <Group gap="lg" mt="xs">
                  {fulfillTarget.vehicle_plate && <Group gap={4}><IconCar size={13} /><Text size="xs">{fulfillTarget.vehicle_plate}</Text></Group>}
                  {fulfillTarget.driver_name && <Group gap={4}><IconUser size={13} /><Text size="xs">{fulfillTarget.driver_name}</Text></Group>}
                  <Group gap={4}><IconGasStation size={13} /><Text size="xs">{fulfillTarget.product.toUpperCase()}</Text></Group>
                </Group>
              )}
            </Paper>

            <TextInput
              label={uiText('pos.otpOrders.enterOtp')}
              description={uiText('pos.otpOrders.otpHint')}
              placeholder={uiText('ui.6_digit_OTP')}
              value={enteredOtp}
              onChange={e => setEnteredOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              maxLength={6}
              required
              leftSection={<IconKey size={14} />}
              styles={{ input: { fontSize: 22, letterSpacing: 8, fontWeight: 700, textAlign: 'center' } }}
            />
            <NumberInput
              label={uiText('pos.otpOrders.pumpNumber')}
              placeholder="e.g. 2"
              value={pumpNumber}
              onChange={setPumpNumber}
              min={1}
              leftSection={<IconDroplet size={14} />}
            />
            <TextInput
              label={uiText('reports.zReadFull.attendantName')}
              placeholder={uiText('pos.otpOrders.attendantPlaceholder')}
              value={attendantName}
              onChange={e => setAttendantName(e.target.value)}
            />
            <Divider />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setFulfillTarget(null)}>{uiText('common.cancel')}</Button>
              <Button
                leftSection={<IconCheck size={16} />}
                onClick={handleFulfill}
                disabled={enteredOtp.length !== 6}
                style={{ backgroundColor: '#16a34a', border: 'none' }}
              >{uiText('pos.otpOrders.confirmFulfilment')}</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Screen>
  );
}
