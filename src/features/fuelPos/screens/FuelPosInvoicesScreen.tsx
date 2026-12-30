import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useState, useMemo } from 'react';
import {
  Stack, Group, Button, Badge, Text, Modal, Select, NumberInput,
  Grid, Divider, Table, Paper, Tabs,
  Alert, TextInput, PinInput, Center,
} from '@mantine/core';
import {
  IconReceipt2, IconCheck, IconAlertCircle,
  IconCash, IconBuildingBank, IconPhone, IconCreditCard, IconLock,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import { InvoicesStore, PaymentsStore, AccountsStore, fmtZMW, generateId } from '../storage';
import type { FuelInvoice, FuelPayment, InvoiceStatus, PaymentMethod } from '../types';
import { usePrint } from '@/hooks/usePrint';

const STATUS_COLORS: Record<InvoiceStatus, string> = {
  draft: 'gray', sent: 'blue', paid: 'green', overdue: 'red', partial: 'orange',
};

// ── Invoices Tab ──────────────────────────────────────────────────────────────

function InvoicesTab() {
  useUiLanguage();
  const { printById } = usePrint();
  const [invoices] = useState<FuelInvoice[]>(() => InvoicesStore.list());
  const [selected, setSelected] = useState<FuelInvoice | null>(null);
  const PRINT_ID = 'invoice-print-area';

  const outstanding = invoices.filter(i => i.status !== 'paid').reduce((s, i) => s + (i.total_amount - i.amount_paid), 0);
  const overdue = invoices.filter(i => i.status === 'overdue').length;

  const columns = useMemo(() => [
    { key: 'invoice_number', header: 'Invoice #', render: (i: FuelInvoice) => <Text size="sm" fw={700} c="blue">{i.invoice_number}</Text> },
    { key: 'account', header: 'Account', render: (i: FuelInvoice) => <Text size="sm">{i.account_name}</Text> },
    { key: 'period', header: 'Period', render: (i: FuelInvoice) => <Text size="xs">{i.period_start} → {i.period_end}</Text> },
    { key: 'issued', header: 'Issued', render: (i: FuelInvoice) => <Text size="xs">{i.issued_date}</Text> },
    { key: 'due', header: 'Due', render: (i: FuelInvoice) => <Text size="xs">{i.due_date}</Text> },
    { key: 'total', header: 'Total (incl VAT)', render: (i: FuelInvoice) => <Text size="sm" fw={600}>{fmtZMW(i.total_amount)}</Text> },
    { key: 'paid', header: 'Paid', render: (i: FuelInvoice) => <Text size="sm" c="green">{fmtZMW(i.amount_paid)}</Text> },
    { key: 'balance', header: 'Balance', render: (i: FuelInvoice) => <Text size="sm" fw={700} c={i.total_amount - i.amount_paid > 0 ? 'red' : 'green'}>{fmtZMW(i.total_amount - i.amount_paid)}</Text> },
    { key: 'status', header: 'Status', render: (i: FuelInvoice) => <Badge color={STATUS_COLORS[i.status]} variant="light" size="sm">{i.status.toUpperCase()}</Badge> },
    {
      key: 'actions', header: '',
      render: (i: FuelInvoice) => (
        <Button size="xs" variant="light" onClick={e => { e.stopPropagation(); setSelected(i); }}>{uiText('ui.View')}</Button>
      ),
    },
  ], [invoices]);

  return (
    <Stack gap="md">
      {overdue > 0 && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} title={`${overdue} Overdue Invoice${overdue > 1 ? 's' : ''}`}>{uiText('ui.You_have_overdue_invoices_Please_follow_up_with_the_respective_a')}</Alert>
      )}

      <Group gap="md">
        <Paper withBorder p="sm" radius="md" style={{ flex: 1 }}>
          <Text size="xs" c="dimmed" fw={600}>{uiText('pos.statements.totalOutstanding')}</Text>
          <Text size="xl" fw={800} c="orange">{fmtZMW(outstanding)}</Text>
        </Paper>
        <Paper withBorder p="sm" radius="md" style={{ flex: 1 }}>
          <Text size="xs" c="dimmed" fw={600}>{uiText('pos.statements.totalInvoices')}</Text>
          <Text size="xl" fw={800}>{invoices.length}</Text>
        </Paper>
        <Paper withBorder p="sm" radius="md" style={{ flex: 1 }}>
          <Text size="xs" c="dimmed" fw={600}>{uiText('pos.statements.overdue')}</Text>
          <Text size="xl" fw={800} c="red">{overdue}</Text>
        </Paper>
      </Group>

      <DataTable data={invoices} columns={columns} isLoading={false} getRowKey={i => i.id} emptyMessage={uiText('ui.No_invoices_yet')} exportFilename="invoices" printTitle="Invoices" />

      {/* Invoice Detail Modal */}
      <Modal opened={!!selected} onClose={() => setSelected(null)} title={<Text fw={700}>{uiText('ui.Invoice') + ' '}{selected?.invoice_number}</Text>} size="lg" centered>
        {selected && (
          <Stack gap="sm" id={PRINT_ID}>
            <Grid>
              <Grid.Col span={6}><Text size="sm"><b>{uiText('ui.Account')}</b> {selected.account_name}</Text></Grid.Col>
              <Grid.Col span={6}><Text size="sm"><b>{uiText('ui.Period')}</b> {selected.period_start} - {selected.period_end}</Text></Grid.Col>
              <Grid.Col span={6}><Text size="sm"><b>{uiText('ui.Issued')}</b> {selected.issued_date}</Text></Grid.Col>
              <Grid.Col span={6}><Text size="sm"><b>{uiText('ui.Due')}</b> {selected.due_date}</Text></Grid.Col>
            </Grid>
            <Divider />
            <Table withColumnBorders fz="xs">
              <Table.Thead><Table.Tr><Table.Th>{uiText('common.date')}</Table.Th><Table.Th>{uiText('debtors.drivers.colVehicle')}</Table.Th><Table.Th>{uiText('common.product')}</Table.Th><Table.Th ta="right">{uiText('common.litres')}</Table.Th><Table.Th ta="right">{uiText('common.price')}</Table.Th><Table.Th ta="right">{uiText('common.amount')}</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {selected.lines.map((l, i) => (
                  <Table.Tr key={i}><Table.Td>{l.date}</Table.Td><Table.Td>{l.vehicle}</Table.Td><Table.Td>{l.product}</Table.Td><Table.Td ta="right">{l.litres.toFixed(2)}</Table.Td><Table.Td ta="right">{l.price.toFixed(2)}</Table.Td><Table.Td ta="right" fw={600}>{fmtZMW(l.amount)}</Table.Td></Table.Tr>
                ))}
              </Table.Tbody>
              <Table.Tfoot style={{ background: '#f8f9fa' }}>
                <Table.Tr><Table.Th colSpan={5} ta="right">{uiText('pos.cart.subtotal')}</Table.Th><Table.Th ta="right">{fmtZMW(selected.subtotal)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">{uiText('ui.VAT_recorded')}</Table.Th><Table.Th ta="right">{fmtZMW(selected.vat_amount)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">{uiText('pos.invoices.invoiceTotal')}</Table.Th><Table.Th ta="right" style={{ fontSize: 14, color: '#e85d04' }}>{fmtZMW(selected.total_amount)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">{uiText('pos.invoices.amountPaid')}</Table.Th><Table.Th ta="right" style={{ color: 'green' }}>{fmtZMW(selected.amount_paid)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">{uiText('pos.invoices.balanceDue')}</Table.Th><Table.Th ta="right" style={{ fontWeight: 800, color: 'red' }}>{fmtZMW(selected.total_amount - selected.amount_paid)}</Table.Th></Table.Tr>
              </Table.Tfoot>
            </Table>
            <Group justify="flex-end">
              <Button variant="default" leftSection={<IconReceipt2 size={14} />} onClick={() => printById(PRINT_ID)}>{uiText('pos.invoices.printInvoice')}</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}

// ── Payments Tab ──────────────────────────────────────────────────────────────

const METHOD_ICONS: Record<string, React.ReactNode> = {
  bank_transfer: <IconBuildingBank size={14} />,
  mobile_money:  <IconPhone size={14} />,
  cash:          <IconCash size={14} />,
  card:          <IconCreditCard size={14} />,
};

function PaymentsTab() {
  useUiLanguage();
  const accounts = AccountsStore.list();
  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.account_number} - ${a.account_name}` }));
  const [payments, setPayments] = useState<FuelPayment[]>(() => PaymentsStore.list());
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ account_id: '', amount: 0, method: 'bank_transfer' as PaymentMethod, reference: '', notes: '' });
  const [pinOpen, setPinOpen] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState(false);

  const DEFAULT_PIN = '12345678';
  const handlePinComplete = (value: string) => {
    const stored = localStorage.getItem('maestro_pos_pin') ?? DEFAULT_PIN;
    if (value === stored) {
      setPinOpen(false); setPinValue(''); setPinError(false);
      setModalOpen(true);
    } else {
      setPinError(true); setPinValue('');
    }
  };

  const totalReceived = payments.reduce((s, p) => s + p.amount, 0);

  const handleRecord = () => {
    if (!form.account_id || form.amount <= 0) {
      notifications.show({ color: 'orange', title: uiText('ui.Required'), message: uiText('ui.Account_and_amount_are_required') });
      return;
    }
    const acct = accounts.find(a => a.id === form.account_id);
    const payment: FuelPayment = {
      id: generateId('pay'),
      account_id: form.account_id,
      account_name: acct?.account_name ?? '',
      date: new Date().toISOString().slice(0, 10),
      amount: form.amount,
      method: form.method,
      reference: form.reference || `PAY-${Date.now()}`,
      allocated_to_invoice: null,
      recorded_by: 'Admin',
      notes: form.notes || null,
    };
    PaymentsStore.add(payment);
    setPayments(PaymentsStore.list());
    setModalOpen(false);
    notifications.show({ color: 'green', title: uiText('ui.Payment_Recorded'), message: `${fmtZMW(form.amount)} recorded for ${acct?.account_name}.` });
  };

  const columns = useMemo(() => [
    { key: 'date', header: 'Date', render: (p: FuelPayment) => <Text size="sm">{p.date}</Text> },
    { key: 'account', header: 'Account', render: (p: FuelPayment) => <Text size="sm">{p.account_name}</Text> },
    { key: 'amount', header: 'Amount', render: (p: FuelPayment) => <Text size="sm" fw={700} c="green">{fmtZMW(p.amount)}</Text> },
    { key: 'method', header: 'Method', render: (p: FuelPayment) => <Group gap={4}>{METHOD_ICONS[p.method]}<Text size="sm">{p.method.replace('_', ' ')}</Text></Group> },
    { key: 'reference', header: 'Reference', render: (p: FuelPayment) => <Text size="sm" c="blue">{p.reference}</Text> },
    { key: 'notes', header: 'Notes', render: (p: FuelPayment) => <Text size="xs" c="dimmed">{p.notes ?? '-'}</Text> },
  ], []);

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Paper withBorder p="sm" radius="md">
          <Text size="xs" c="dimmed" fw={600}>{uiText('pos.invoices.totalReceived')}</Text>
          <Text size="xl" fw={800} c="green">{fmtZMW(totalReceived)}</Text>
        </Paper>
        <Button leftSection={<IconLock size={16} />} onClick={() => { setPinValue(''); setPinError(false); setPinOpen(true); }} style={{ backgroundColor: '#FB7E14', border: 'none' }}>{uiText('pos.invoices.recordPayment')}</Button>
      </Group>

      <DataTable data={payments} columns={columns} isLoading={false} getRowKey={p => p.id} emptyMessage={uiText('ui.No_payments_recorded')} exportFilename="payments" printTitle="Payments" />

      {/* PIN Gate Modal */}
      <Modal opened={pinOpen} onClose={() => { setPinOpen(false); setPinValue(''); setPinError(false); }} title={<Group gap={8}><IconLock size={18} /><Text fw={700}>{uiText('pos.invoices.enterPin')}</Text></Group>} size="xs" centered withCloseButton>
        <Stack gap="md" py="xs">
          <Text size="sm" ta="center" c="dimmed">{uiText('pos.invoices.enterPinMsg')}</Text>
          <Center>
            <PinInput length={8} type="number" mask size="md" value={pinValue}
              onChange={v => { setPinValue(v); setPinError(false); }}
              onComplete={handlePinComplete} error={pinError} autoFocus />
          </Center>
          {pinError && <Text size="xs" c="red" ta="center" fw={500}>{uiText('pin.incorrect')}</Text>}
          <Text size="xs" c="dimmed" ta="center">{uiText('pin.defaultPin')}</Text>
        </Stack>
      </Modal>

      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title={<Text fw={700}>{uiText('pos.invoices.recordPayment')}</Text>} size="md" centered>
        <Stack gap="sm">
          <Select label={uiText('banking.colAccount')} data={accountOptions} value={form.account_id} onChange={v => setForm(f => ({ ...f, account_id: v ?? '' }))} searchable required />
          <NumberInput label={`Amount Received (${stationCurrency.code})`} value={form.amount} onChange={v => setForm(f => ({ ...f, amount: Number(v) }))} min={0} thousandSeparator="," required />
          <Select label={uiText('common.paymentMethod')} data={[{ value: 'bank_transfer', label: 'Bank Transfer' }, { value: 'mobile_money', label: 'Mobile Money' }, { value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }]} value={form.method} onChange={v => setForm(f => ({ ...f, method: (v ?? 'cash') as PaymentMethod }))} />
          <TextInput label={uiText('debtors.enquiry.colReference')} value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} />
          <TextInput label={uiText('common.notes')} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          <Divider />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpen(false)}>{uiText('common.cancel')}</Button>
            <Button onClick={handleRecord} leftSection={<IconCheck size={14} />} style={{ backgroundColor: '#FB7E14', border: 'none' }}>{uiText('pos.invoices.savePayment')}</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export function FuelPosInvoicesScreen() {
  useUiLanguage();
  return (
    <Screen title={uiText('pos.invoices.title')}>
      <Tabs defaultValue="invoices" variant="outline">
        <Tabs.List mb="md">
          <Tabs.Tab value="invoices" leftSection={<IconReceipt2 size={15} />}>{uiText('pos.invoices.tabInvoices')}</Tabs.Tab>
          <Tabs.Tab value="payments" leftSection={<IconCash size={15} />}>{uiText('pos.invoices.tabPayments')}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="invoices"><InvoicesTab /></Tabs.Panel>
        <Tabs.Panel value="payments"><PaymentsTab /></Tabs.Panel>
      </Tabs>
    </Screen>
  );
}
