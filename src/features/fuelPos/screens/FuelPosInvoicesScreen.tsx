import { useState, useMemo } from 'react';
import {
  Stack, Group, Button, Badge, Text, Modal, Select, NumberInput,
  Grid, Divider, Table, ScrollArea, Paper, Tabs, ThemeIcon,
  Box, Alert, TextInput, PinInput, Center,
} from '@mantine/core';
import {
  IconPlus, IconReceipt2, IconCheck, IconAlertCircle,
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
  const { printById } = usePrint();
  const [invoices, setInvoices] = useState<FuelInvoice[]>(() => InvoicesStore.list());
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
        <Button size="xs" variant="light" onClick={e => { e.stopPropagation(); setSelected(i); }}>View</Button>
      ),
    },
  ], [invoices]);

  return (
    <Stack gap="md">
      {overdue > 0 && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} title={`${overdue} Overdue Invoice${overdue > 1 ? 's' : ''}`}>
          You have overdue invoices. Please follow up with the respective accounts.
        </Alert>
      )}

      <Group gap="md">
        <Paper withBorder p="sm" radius="md" style={{ flex: 1 }}>
          <Text size="xs" c="dimmed" fw={600}>TOTAL OUTSTANDING</Text>
          <Text size="xl" fw={800} c="orange">{fmtZMW(outstanding)}</Text>
        </Paper>
        <Paper withBorder p="sm" radius="md" style={{ flex: 1 }}>
          <Text size="xs" c="dimmed" fw={600}>TOTAL INVOICES</Text>
          <Text size="xl" fw={800}>{invoices.length}</Text>
        </Paper>
        <Paper withBorder p="sm" radius="md" style={{ flex: 1 }}>
          <Text size="xs" c="dimmed" fw={600}>OVERDUE</Text>
          <Text size="xl" fw={800} c="red">{overdue}</Text>
        </Paper>
      </Group>

      <DataTable data={invoices} columns={columns} isLoading={false} getRowKey={i => i.id} emptyMessage="No invoices yet." exportFilename="invoices" printTitle="Invoices" />

      {/* Invoice Detail Modal */}
      <Modal opened={!!selected} onClose={() => setSelected(null)} title={<Text fw={700}>Invoice — {selected?.invoice_number}</Text>} size="lg" centered>
        {selected && (
          <Stack gap="sm" id={PRINT_ID}>
            <Grid>
              <Grid.Col span={6}><Text size="sm"><b>Account:</b> {selected.account_name}</Text></Grid.Col>
              <Grid.Col span={6}><Text size="sm"><b>Period:</b> {selected.period_start} – {selected.period_end}</Text></Grid.Col>
              <Grid.Col span={6}><Text size="sm"><b>Issued:</b> {selected.issued_date}</Text></Grid.Col>
              <Grid.Col span={6}><Text size="sm"><b>Due:</b> {selected.due_date}</Text></Grid.Col>
            </Grid>
            <Divider />
            <Table withColumnBorders fz="xs">
              <Table.Thead><Table.Tr><Table.Th>Date</Table.Th><Table.Th>Vehicle</Table.Th><Table.Th>Product</Table.Th><Table.Th ta="right">Litres</Table.Th><Table.Th ta="right">Price</Table.Th><Table.Th ta="right">Amount</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {selected.lines.map((l, i) => (
                  <Table.Tr key={i}><Table.Td>{l.date}</Table.Td><Table.Td>{l.vehicle}</Table.Td><Table.Td>{l.product}</Table.Td><Table.Td ta="right">{l.litres.toFixed(2)}</Table.Td><Table.Td ta="right">{l.price.toFixed(2)}</Table.Td><Table.Td ta="right" fw={600}>{fmtZMW(l.amount)}</Table.Td></Table.Tr>
                ))}
              </Table.Tbody>
              <Table.Tfoot style={{ background: '#f8f9fa' }}>
                <Table.Tr><Table.Th colSpan={5} ta="right">Subtotal</Table.Th><Table.Th ta="right">{fmtZMW(selected.subtotal)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">VAT (16%)</Table.Th><Table.Th ta="right">{fmtZMW(selected.vat_amount)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">TOTAL</Table.Th><Table.Th ta="right" style={{ fontSize: 14, color: '#e85d04' }}>{fmtZMW(selected.total_amount)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">Amount Paid</Table.Th><Table.Th ta="right" style={{ color: 'green' }}>{fmtZMW(selected.amount_paid)}</Table.Th></Table.Tr>
                <Table.Tr><Table.Th colSpan={5} ta="right">BALANCE DUE</Table.Th><Table.Th ta="right" style={{ fontWeight: 800, color: 'red' }}>{fmtZMW(selected.total_amount - selected.amount_paid)}</Table.Th></Table.Tr>
              </Table.Tfoot>
            </Table>
            <Group justify="flex-end">
              <Button variant="default" leftSection={<IconReceipt2 size={14} />} onClick={() => printById(PRINT_ID)}>Print Invoice</Button>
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
  const accounts = AccountsStore.list();
  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.account_number} – ${a.account_name}` }));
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
      notifications.show({ color: 'orange', title: 'Required', message: 'Account and amount are required.' });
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
    notifications.show({ color: 'green', title: 'Payment Recorded', message: `${fmtZMW(form.amount)} recorded for ${acct?.account_name}.` });
  };

  const columns = useMemo(() => [
    { key: 'date', header: 'Date', render: (p: FuelPayment) => <Text size="sm">{p.date}</Text> },
    { key: 'account', header: 'Account', render: (p: FuelPayment) => <Text size="sm">{p.account_name}</Text> },
    { key: 'amount', header: 'Amount', render: (p: FuelPayment) => <Text size="sm" fw={700} c="green">{fmtZMW(p.amount)}</Text> },
    { key: 'method', header: 'Method', render: (p: FuelPayment) => <Group gap={4}>{METHOD_ICONS[p.method]}<Text size="sm">{p.method.replace('_', ' ')}</Text></Group> },
    { key: 'reference', header: 'Reference', render: (p: FuelPayment) => <Text size="sm" c="blue">{p.reference}</Text> },
    { key: 'notes', header: 'Notes', render: (p: FuelPayment) => <Text size="xs" c="dimmed">{p.notes ?? '—'}</Text> },
  ], []);

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Paper withBorder p="sm" radius="md">
          <Text size="xs" c="dimmed" fw={600}>TOTAL RECEIVED</Text>
          <Text size="xl" fw={800} c="green">{fmtZMW(totalReceived)}</Text>
        </Paper>
        <Button leftSection={<IconLock size={16} />} onClick={() => { setPinValue(''); setPinError(false); setPinOpen(true); }} style={{ backgroundColor: '#FB7E14', border: 'none' }}>Record Payment</Button>
      </Group>

      <DataTable data={payments} columns={columns} isLoading={false} getRowKey={p => p.id} emptyMessage="No payments recorded." exportFilename="payments" printTitle="Payments" />

      {/* PIN Gate Modal */}
      <Modal opened={pinOpen} onClose={() => { setPinOpen(false); setPinValue(''); setPinError(false); }} title={<Group gap={8}><IconLock size={18} /><Text fw={700}>Enter PIN to Record Payment</Text></Group>} size="xs" centered withCloseButton>
        <Stack gap="md" py="xs">
          <Text size="sm" ta="center" c="dimmed">Enter your 8-digit PIN to proceed</Text>
          <Center>
            <PinInput length={8} type="number" mask size="md" value={pinValue}
              onChange={v => { setPinValue(v); setPinError(false); }}
              onComplete={handlePinComplete} error={pinError} autoFocus />
          </Center>
          {pinError && <Text size="xs" c="red" ta="center" fw={500}>Incorrect PIN. Please try again.</Text>}
          <Text size="xs" c="dimmed" ta="center">Default PIN: 12345678</Text>
        </Stack>
      </Modal>

      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title={<Text fw={700}>Record Payment</Text>} size="md" centered>
        <Stack gap="sm">
          <Select label="Account" data={accountOptions} value={form.account_id} onChange={v => setForm(f => ({ ...f, account_id: v ?? '' }))} searchable required />
          <NumberInput label="Amount Received (ZMW)" value={form.amount} onChange={v => setForm(f => ({ ...f, amount: Number(v) }))} min={0} thousandSeparator="," required />
          <Select label="Payment Method" data={[{ value: 'bank_transfer', label: 'Bank Transfer' }, { value: 'mobile_money', label: 'Mobile Money' }, { value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }]} value={form.method} onChange={v => setForm(f => ({ ...f, method: (v ?? 'cash') as PaymentMethod }))} />
          <TextInput label="Reference" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} />
          <TextInput label="Notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          <Divider />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleRecord} leftSection={<IconCheck size={14} />} style={{ backgroundColor: '#FB7E14', border: 'none' }}>Save Payment</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export function FuelPosInvoicesScreen() {
  return (
    <Screen title="Fuel POS — Invoices & Payments">
      <Tabs defaultValue="invoices" variant="outline">
        <Tabs.List mb="md">
          <Tabs.Tab value="invoices" leftSection={<IconReceipt2 size={15} />}>Invoices</Tabs.Tab>
          <Tabs.Tab value="payments" leftSection={<IconCash size={15} />}>Payments</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="invoices"><InvoicesTab /></Tabs.Panel>
        <Tabs.Panel value="payments"><PaymentsTab /></Tabs.Panel>
      </Tabs>
    </Screen>
  );
}
