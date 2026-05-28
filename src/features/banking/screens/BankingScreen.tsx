/**
 * BankingScreen — 3-stage banking workflow:
 *  Stage 1 – Select a closed/reconciled shift from the table
 *  Stage 2 – Count denominations for that shift
 *  Stage 3 – Prepare and record the bank deposit
 */

import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Paper, Text, Group, Stack, Button, TextInput, Select, Divider,
  SimpleGrid, Badge, Table, NumberInput, Stepper, ScrollArea,
  ActionIcon, Tooltip, Alert,
} from '@mantine/core';
import {
  IconBuildingBank, IconCash, IconChevronLeft, IconCalculator,
  IconCheck, IconAlertTriangle, IconPrinter,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { formatMoney } from '@/lib/utils/money';
import { usePrint } from '@/hooks/usePrint';

// ── Denomination config ───────────────────────────────────────────────────────
const DENOMINATIONS = [
  { label: '50 Ngwee (Coin)',   value: 0.50,  type: 'coin' },
  { label: '1 Kwacha (Coin)',   value: 1.00,  type: 'coin' },
  { label: '2 Kwacha (Coin)',   value: 2.00,  type: 'coin' },
  { label: '5 Kwacha (Note)',   value: 5.00,  type: 'note' },
  { label: '10 Kwacha (Note)',  value: 10.00, type: 'note' },
  { label: '20 Kwacha (Note)',  value: 20.00, type: 'note' },
  { label: '50 Kwacha (Note)',  value: 50.00, type: 'note' },
  { label: '100 Kwacha (Note)', value: 100.00, type: 'note' },
  { label: '200 Kwacha (Note)', value: 200.00, type: 'note' },
  { label: '500 Kwacha (Note)', value: 500.00, type: 'note' },
] as const;

const BANKS = ['Zanaco', 'FNB Zambia', 'Stanbic', 'Absa', 'Atlas Mara', 'Indo Zambia Bank'];

// ── Types ─────────────────────────────────────────────────────────────────────
interface BankedShift {
  id: string;
  shift_number: string;
  start_datetime: string;
  end_datetime: string;
  manager_name: string;
  total_sales: number;
  card_sales: number;
  mobile_money: number;
  account_sales: number;
  expected_cash: number;
  cash_counted: number;
  variance: number;
  status: 'closed' | 'reconciled';
}

interface DenomCounts {
  [label: string]: number;
}

interface DepositRecord {
  id: string;
  shift_number: string;
  shift_date: string;
  reference: string;
  bank: string;
  amount: number;
  depositedBy: string;
  status: 'pending' | 'confirmed' | 'queried';
  recorded_at: string;
}

// ── Demo shifts data ──────────────────────────────────────────────────────────
const DEMO_SHIFTS: BankedShift[] = [
  {
    id: 'shft-20260502-001',
    shift_number: 'SFT-20260502-001',
    start_datetime: '2026-05-02T06:00:00',
    end_datetime: '2026-05-02T14:00:00',
    manager_name: 'Tommy Banda',
    total_sales: 28450.00,
    card_sales: 5200.00,
    mobile_money: 3100.00,
    account_sales: 2800.00,
    expected_cash: 17350.00,
    cash_counted: 17350.00,
    variance: 0.00,
    status: 'reconciled',
  },
  {
    id: 'shft-20260502-002',
    shift_number: 'SFT-20260502-002',
    start_datetime: '2026-05-02T14:00:00',
    end_datetime: '2026-05-02T22:00:00',
    manager_name: 'Jerry Mwale',
    total_sales: 22100.00,
    card_sales: 4400.00,
    mobile_money: 2600.00,
    account_sales: 1800.00,
    expected_cash: 13300.00,
    cash_counted: 13250.00,
    variance: -50.00,
    status: 'closed',
  },
  {
    id: 'shft-20260501-001',
    shift_number: 'SFT-20260501-001',
    start_datetime: '2026-05-01T06:00:00',
    end_datetime: '2026-05-01T14:00:00',
    manager_name: 'Debo Phiri',
    total_sales: 31200.00,
    card_sales: 6100.00,
    mobile_money: 3900.00,
    account_sales: 3500.00,
    expected_cash: 17700.00,
    cash_counted: 17800.00,
    variance: 100.00,
    status: 'reconciled',
  },
  {
    id: 'shft-20260501-002',
    shift_number: 'SFT-20260501-002',
    start_datetime: '2026-05-01T14:00:00',
    end_datetime: '2026-05-01T22:00:00',
    manager_name: 'Grace Tembo',
    total_sales: 19800.00,
    card_sales: 3900.00,
    mobile_money: 2200.00,
    account_sales: 1600.00,
    expected_cash: 12100.00,
    cash_counted: 12100.00,
    variance: 0.00,
    status: 'closed',
  },
];

// ── Storage helpers ───────────────────────────────────────────────────────────
const COUNT_KEY = (shiftId: string) => `maestro_banking_count_${shiftId}`;
const DEPOSITS_KEY = 'maestro_banking_deposits';

function saveCashCount(shiftId: string, counts: DenomCounts, total: number) {
  localStorage.setItem(COUNT_KEY(shiftId), JSON.stringify({ counts, total, saved_at: new Date().toISOString() }));
}

function loadCashCount(shiftId: string): { counts: DenomCounts; total: number } | null {
  try {
    const raw = localStorage.getItem(COUNT_KEY(shiftId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function loadDeposits(): DepositRecord[] {
  try {
    const raw = localStorage.getItem(DEPOSITS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveDeposits(deposits: DepositRecord[]) {
  localStorage.setItem(DEPOSITS_KEY, JSON.stringify(deposits));
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDT(iso: string) {
  return new Date(iso).toLocaleString('en-ZM', {
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-ZM', {
    year: 'numeric', month: 'short', day: '2-digit',
  });
}

function varianceColor(v: number) {
  if (v < 0) return 'red';
  if (v > 0) return 'orange';
  return 'green';
}

function depositStatusColor(s: string) {
  if (s === 'confirmed') return 'green';
  if (s === 'queried') return 'red';
  return 'orange';
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
const PRINT_ID = 'banking-cash-count-print';

export function BankingScreen() {
  const { t } = useTranslation();
  const [activeStep, setActiveStep] = useState(0);
  const [selectedShift, setSelectedShift] = useState<BankedShift | null>(null);
  const [denomCounts, setDenomCounts] = useState<DenomCounts>({});
  const [deposits, setDeposits] = useState<DepositRecord[]>(loadDeposits);

  // Banking form state
  const [bank, setBank] = useState<string | null>(null);
  const [depositor, setDepositor] = useState('');
  const [bankRef, setBankRef] = useState('');

  const { isPrinting, printById } = usePrint();

  // ── Denomination helpers ──────────────────────────────────────────────────
  const setQty = (label: string, qty: number) =>
    setDenomCounts(prev => ({ ...prev, [label]: qty }));

  const rowTotal = (label: string, value: number) =>
    (denomCounts[label] ?? 0) * value;

  const subtotalNotes = useMemo(
    () => DENOMINATIONS.filter(d => d.type === 'note')
      .reduce((sum, d) => sum + rowTotal(d.label, d.value), 0),
    [denomCounts],
  );

  const grandTotal = useMemo(
    () => DENOMINATIONS.reduce((sum, d) => sum + rowTotal(d.label, d.value), 0),
    [denomCounts],
  );

  // ── Step 1 → Step 2: select a shift ──────────────────────────────────────
  const handleSelectShift = (shift: BankedShift) => {
    setSelectedShift(shift);
    // Try to restore previously saved count for this shift
    const saved = loadCashCount(shift.id);
    if (saved) {
      setDenomCounts(saved.counts);
    } else {
      setDenomCounts({});
    }
    setActiveStep(1);
  };

  // ── Step 2 → Step 3: submit cash count ───────────────────────────────────
  const handleSaveCashCount = () => {
    if (!selectedShift) return;
    saveCashCount(selectedShift.id, denomCounts, grandTotal);
    // Auto-generate banking reference
    const dateStr = new Date(selectedShift.start_datetime)
      .toLocaleDateString('en-ZM', { year: 'numeric', month: '2-digit', day: '2-digit' })
      .replace(/\//g, '');
    setBankRef(`${selectedShift.shift_number}-${dateStr}`);
    setDepositor('');
    setBank(null);
    setActiveStep(2);
    notifications.show({
      color: 'teal',
      title: t('banking.cashCountSaved'),
      message: t('banking.cashCountSavedMsg', { amount: formatMoney(grandTotal), shift: selectedShift.shift_number }),
    });
  };

  // ── Step 3: submit banking deposit ───────────────────────────────────────
  const handleSubmitDeposit = () => {
    if (!bank || !depositor || !bankRef) {
      notifications.show({ color: 'red', title: t('banking.validationError'), message: t('banking.fillAllFields') });
      return;
    }
    if (!selectedShift) return;
    const record: DepositRecord = {
      id: `dep-${Date.now()}`,
      shift_number: selectedShift.shift_number,
      shift_date: fmtDate(selectedShift.start_datetime),
      reference: bankRef,
      bank: bank!,
      amount: parseFloat(grandTotal.toFixed(2)),
      depositedBy: depositor,
      status: 'pending',
      recorded_at: new Date().toISOString(),
    };
    const updated = [record, ...deposits];
    setDeposits(updated);
    saveDeposits(updated);
    notifications.show({
      color: 'green',
      icon: <IconCheck size={16} />,
      title: t('banking.depositPrepared'),
      message: t('banking.depositPreparedMsg', { amount: formatMoney(record.amount), shift: record.shift_number, bank }),
    });
    // Reset back to step 0
    setActiveStep(0);
    setSelectedShift(null);
    setDenomCounts({});
  };

  // ── Variance for selected shift in stage 2 ────────────────────────────────
  const cashVariance = selectedShift
    ? grandTotal - selectedShift.expected_cash
    : 0;

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <Screen title={t('banking.title')}>
      {/* Stepper */}
      <Stepper active={activeStep} mb="lg" size="sm">
        <Stepper.Step label={t('banking.stepSelectShift')} description={t('banking.stepSelectShiftDesc')} />
        <Stepper.Step label={t('banking.stepCountCash')} description={t('banking.stepCountCashDesc')} />
        <Stepper.Step label={t('banking.stepPrepareDeposit')} description={t('banking.stepPrepareDepositDesc')} />
        <Stepper.Completed>
          <Text ta="center" c="green" fw={600}>{t('banking.depositRecorded')}</Text>
        </Stepper.Completed>
      </Stepper>

      {/* ── STAGE 1: Shift Selection Table ─────────────────────────────── */}
      {activeStep === 0 && (
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            {t('banking.selectShiftIntro')}
          </Text>
          <Paper withBorder radius="md">
            <ScrollArea>
              <Table striped highlightOnHover withTableBorder withColumnBorders fz="sm" style={{ cursor: 'pointer' }}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('banking.colShift')}</Table.Th>
                    <Table.Th>{t('banking.colStart')}</Table.Th>
                    <Table.Th>{t('banking.colEnd')}</Table.Th>
                    <Table.Th>{t('banking.colManager')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colTotalSales')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colCard')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colMobileMoney')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colAccount')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colExpectedCash')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colCashCounted')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colVariance')}</Table.Th>
                    <Table.Th>{t('banking.colStatus')}</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {DEMO_SHIFTS.map(shift => (
                    <Table.Tr key={shift.id}>
                      <Table.Td fw={600} ff="monospace" fz="xs">{shift.shift_number}</Table.Td>
                      <Table.Td fz="xs">{fmtDT(shift.start_datetime)}</Table.Td>
                      <Table.Td fz="xs">{fmtDT(shift.end_datetime)}</Table.Td>
                      <Table.Td>{shift.manager_name}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>{formatMoney(shift.total_sales)}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>{formatMoney(shift.card_sales)}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>{formatMoney(shift.mobile_money)}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>{formatMoney(shift.account_sales)}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }} fw={600}>{formatMoney(shift.expected_cash)}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>{formatMoney(shift.cash_counted)}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>
                        <Text fw={700} c={varianceColor(shift.variance)} fz="sm">
                          {shift.variance >= 0 ? '+' : ''}{formatMoney(shift.variance)}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge
                          color={shift.status === 'reconciled' ? 'blue' : 'orange'}
                          variant="light"
                          tt="capitalize"
                          size="sm"
                        >
                          {shift.status}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Tooltip label={t('banking.countCashTooltip')}>
                          <Button
                            size="xs"
                            variant="light"
                            color="teal"
                            leftSection={<IconCash size={13} />}
                            onClick={() => handleSelectShift(shift)}
                          >
                            {t('banking.select')}
                          </Button>
                        </Tooltip>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </Paper>

          {/* Deposits history */}
          {deposits.length > 0 && (
            <>
              <Divider label={t('banking.recentDeposits')} labelPosition="center" mt="md" />
              <Paper withBorder radius="md">
                <Table striped fz="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{t('banking.colShift')}</Table.Th>
                      <Table.Th>{t('banking.colShiftDate')}</Table.Th>
                      <Table.Th>{t('banking.colReference')}</Table.Th>
                      <Table.Th>{t('banking.colBank')}</Table.Th>
                      <Table.Th>{t('banking.colDepositedBy')}</Table.Th>
                      <Table.Th style={{ textAlign: 'right' }}>{t('banking.colAmount')}</Table.Th>
                      <Table.Th>{t('banking.colStatus')}</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {deposits.map(d => (
                      <Table.Tr key={d.id}>
                        <Table.Td fw={600} ff="monospace" fz="xs">{d.shift_number}</Table.Td>
                        <Table.Td fz="xs">{d.shift_date}</Table.Td>
                        <Table.Td ff="monospace" fz="xs">{d.reference}</Table.Td>
                        <Table.Td>{d.bank}</Table.Td>
                        <Table.Td>{d.depositedBy}</Table.Td>
                        <Table.Td style={{ textAlign: 'right' }} fw={600}>{formatMoney(d.amount)}</Table.Td>
                        <Table.Td>
                          <Badge color={depositStatusColor(d.status)} variant="light" tt="capitalize" size="sm">
                            {d.status}
                          </Badge>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Paper>
            </>
          )}
        </Stack>
      )}

      {/* ── STAGE 2: Cash Count ─────────────────────────────────────────── */}
      {activeStep === 1 && selectedShift && (
        <Stack gap="md">
          <Group>
            <ActionIcon variant="subtle" onClick={() => setActiveStep(0)}>
              <IconChevronLeft size={18} />
            </ActionIcon>
            <Text fw={700} size="lg">{selectedShift.shift_number} — {t('banking.stepCountCash')}</Text>
          </Group>

          {/* Shift summary bar */}
          <Paper withBorder p="sm" radius="md" bg="var(--mantine-color-gray-0)">
            <SimpleGrid cols={{ base: 2, sm: 4, md: 6 }}>
              <Stack gap={2}>
                <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{t('banking.colStart')}</Text>
                <Text size="xs" fw={600}>{fmtDT(selectedShift.start_datetime)}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{t('banking.colEnd')}</Text>
                <Text size="xs" fw={600}>{fmtDT(selectedShift.end_datetime)}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{t('banking.colManager')}</Text>
                <Text size="xs" fw={600}>{selectedShift.manager_name}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{t('banking.colTotalSales')}</Text>
                <Text size="xs" fw={700}>{formatMoney(selectedShift.total_sales)}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{t('banking.colExpectedCash')}</Text>
                <Text size="xs" fw={700} c="blue">{formatMoney(selectedShift.expected_cash)}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{t('banking.colStatus')}</Text>
                <Badge color={selectedShift.status === 'reconciled' ? 'blue' : 'orange'} variant="light" size="sm" tt="capitalize">
                  {selectedShift.status}
                </Badge>
              </Stack>
            </SimpleGrid>
          </Paper>

          {/* Cash count table */}
          <Paper withBorder radius="md" p="md">
            <Group mb="sm" gap="xs">
              <IconCalculator size={18} color="var(--mantine-color-teal-6)" />
              <Text fw={700} size="sm">{t('banking.cashCountTitle')}</Text>
            </Group>
            <Divider mb="sm" />
            <ScrollArea>
              <Table striped highlightOnHover withTableBorder withColumnBorders fz="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('banking.colDenomination')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colValue')}</Table.Th>
                    <Table.Th style={{ textAlign: 'center', width: 140 }}>{t('banking.colCountedQty')}</Table.Th>
                    <Table.Th style={{ textAlign: 'right' }}>{t('banking.colTotal')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {DENOMINATIONS.map(d => (
                    <Table.Tr key={d.label}>
                      <Table.Td>{d.label}</Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>{d.value.toFixed(2)}</Table.Td>
                      <Table.Td style={{ textAlign: 'center' }}>
                        <NumberInput
                          size="xs"
                          min={0}
                          step={1}
                          value={denomCounts[d.label] ?? ''}
                          onChange={v => setQty(d.label, Number(v) || 0)}
                          placeholder="0"
                          styles={{ input: { textAlign: 'center' } }}
                          style={{ width: 110, margin: 'auto' }}
                        />
                      </Table.Td>
                      <Table.Td style={{ textAlign: 'right' }}>
                        {rowTotal(d.label, d.value).toFixed(2)}
                      </Table.Td>
                    </Table.Tr>
                  ))}

                  {/* Subtotal – Notes */}
                  <Table.Tr>
                    <Table.Td colSpan={3}>
                      <Text fw={700} size="sm">{t('banking.subtotalNotes')}</Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'right' }}>
                      <Text fw={700} size="sm">{subtotalNotes.toFixed(2)}</Text>
                    </Table.Td>
                  </Table.Tr>

                  {/* Grand Total */}
                  <Table.Tr style={{ background: 'var(--mantine-color-teal-light)' }}>
                    <Table.Td colSpan={3}>
                      <Text fw={700} size="sm" c="teal">{t('banking.grandTotal')}</Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'right' }}>
                      <Text fw={800} size="sm" c="teal">{formatMoney(grandTotal)}</Text>
                    </Table.Td>
                  </Table.Tr>
                </Table.Tbody>
              </Table>
            </ScrollArea>

            {/* Variance vs expected */}
            <Paper withBorder p="sm" radius="sm" mt="md" bg={cashVariance < 0 ? 'var(--mantine-color-red-light)' : cashVariance > 0 ? 'var(--mantine-color-orange-light)' : 'var(--mantine-color-green-light)'}>
              <Group justify="space-between">
                <Group gap="xs">
                  {cashVariance !== 0 && <IconAlertTriangle size={16} />}
                  <Text size="sm" fw={600}>{t('banking.varianceLabel')}</Text>
                </Group>
                <Text fw={800} size="sm" c={varianceColor(cashVariance)}>
                  {cashVariance >= 0 ? '+' : ''}{formatMoney(cashVariance)}
                </Text>
              </Group>
              <Group justify="space-between" mt={4}>
                <Text size="xs" c="dimmed">{t('banking.expected')}: {formatMoney(selectedShift.expected_cash)}</Text>
                <Text size="xs" c="dimmed">{t('banking.counted')}: {formatMoney(grandTotal)}</Text>
              </Group>
            </Paper>
          </Paper>

          {/* Hidden print target */}
          <div id={PRINT_ID} style={{ display: 'none' }}>
            <div style={{ fontFamily: 'Arial, sans-serif', padding: 24, maxWidth: 600 }}>

              {/* Title */}
              <h2 style={{ marginBottom: 2, fontSize: 16 }}>
                {selectedShift?.shift_number ?? '—'} — Cash Count
              </h2>
              <hr style={{ margin: '8px 0 12px' }} />

              {/* Shift summary grid */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 16 }}>
                <tbody>
                  <tr>
                    <td style={{ padding: '3px 12px 3px 0', color: '#666', fontWeight: 600, width: '16%' }}>Start</td>
                    <td style={{ padding: '3px 12px 3px 0', width: '17%' }}>{selectedShift ? fmtDT(selectedShift.start_datetime) : '—'}</td>
                    <td style={{ padding: '3px 12px 3px 0', color: '#666', fontWeight: 600, width: '16%' }}>End</td>
                    <td style={{ padding: '3px 12px 3px 0', width: '17%' }}>{selectedShift ? fmtDT(selectedShift.end_datetime) : '—'}</td>
                    <td style={{ padding: '3px 12px 3px 0', color: '#666', fontWeight: 600, width: '16%' }}>Manager</td>
                    <td style={{ padding: '3px 0', width: '18%' }}>{selectedShift?.manager_name ?? '—'}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '3px 12px 3px 0', color: '#666', fontWeight: 600 }}>Total Sales</td>
                    <td style={{ padding: '3px 12px 3px 0' }}>{selectedShift ? formatMoney(selectedShift.total_sales) : '—'}</td>
                    <td style={{ padding: '3px 12px 3px 0', color: '#666', fontWeight: 600 }}>Expected Cash</td>
                    <td style={{ padding: '3px 12px 3px 0' }}>{selectedShift ? formatMoney(selectedShift.expected_cash) : '—'}</td>
                    <td style={{ padding: '3px 12px 3px 0', color: '#666', fontWeight: 600 }}>Status</td>
                    <td style={{ padding: '3px 0', textTransform: 'capitalize' }}>{selectedShift?.status ?? '—'}</td>
                  </tr>
                </tbody>
              </table>

              {/* Cash count table */}
              <p style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>CASH COUNT TABLE (ZMW)</p>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f0f0f0' }}>
                    <th style={{ border: '1px solid #ccc', padding: '5px 8px', textAlign: 'left' }}>Denomination</th>
                    <th style={{ border: '1px solid #ccc', padding: '5px 8px', textAlign: 'right' }}>Value (ZMW)</th>
                    <th style={{ border: '1px solid #ccc', padding: '5px 8px', textAlign: 'right' }}>Counted Qty</th>
                    <th style={{ border: '1px solid #ccc', padding: '5px 8px', textAlign: 'right' }}>Total (ZMW)</th>
                  </tr>
                </thead>
                <tbody>
                  {DENOMINATIONS.map(d => (
                    <tr key={d.label}>
                      <td style={{ border: '1px solid #ccc', padding: '4px 8px' }}>{d.label}</td>
                      <td style={{ border: '1px solid #ccc', padding: '4px 8px', textAlign: 'right' }}>{d.value.toFixed(2)}</td>
                      <td style={{ border: '1px solid #ccc', padding: '4px 8px', textAlign: 'right' }}>{denomCounts[d.label] ?? 0}</td>
                      <td style={{ border: '1px solid #ccc', padding: '4px 8px', textAlign: 'right' }}>{rowTotal(d.label, d.value).toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: '#f5f5f5' }}>
                    <td colSpan={3} style={{ border: '1px solid #ccc', padding: '4px 8px', fontWeight: 700 }}>Subtotal – Notes</td>
                    <td style={{ border: '1px solid #ccc', padding: '4px 8px', textAlign: 'right', fontWeight: 700 }}>{subtotalNotes.toFixed(2)}</td>
                  </tr>
                  <tr style={{ background: '#e6f7f5' }}>
                    <td colSpan={3} style={{ border: '1px solid #ccc', padding: '5px 8px', fontWeight: 800 }}>Grand Total (Cash Counted)</td>
                    <td style={{ border: '1px solid #ccc', padding: '5px 8px', textAlign: 'right', fontWeight: 800 }}>{formatMoney(grandTotal)}</td>
                  </tr>
                </tbody>
              </table>

              {/* Variance summary */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginTop: 10 }}>
                <tbody>
                  <tr style={{ background: cashVariance < 0 ? '#ffe8e8' : cashVariance > 0 ? '#fff3e0' : '#e8f5e9' }}>
                    <td style={{ border: '1px solid #ccc', padding: '5px 8px', fontWeight: 700 }}>Variance vs Expected Cash</td>
                    <td style={{ border: '1px solid #ccc', padding: '5px 8px', textAlign: 'right', fontWeight: 800,
                      color: cashVariance < 0 ? 'red' : cashVariance > 0 ? 'orange' : 'green' }}>
                      {cashVariance >= 0 ? '+' : ''}{formatMoney(cashVariance)}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #ccc', padding: '4px 8px', color: '#555' }}>Expected</td>
                    <td style={{ border: '1px solid #ccc', padding: '4px 8px', textAlign: 'right' }}>
                      {selectedShift ? formatMoney(selectedShift.expected_cash) : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #ccc', padding: '4px 8px', color: '#555' }}>Counted</td>
                    <td style={{ border: '1px solid #ccc', padding: '4px 8px', textAlign: 'right' }}>{formatMoney(grandTotal)}</td>
                  </tr>
                </tbody>
              </table>

            </div>
          </div>

          <Group justify="flex-end" gap="sm">
            <Button variant="subtle" onClick={() => setDenomCounts({})}>{t('banking.reset')}</Button>
            <Button variant="default" onClick={() => setActiveStep(0)}>{t('common.back')}</Button>
            <Button
              variant="light"
              color="gray"
              leftSection={<IconPrinter size={16} />}
              loading={isPrinting}
              disabled={grandTotal === 0}
              onClick={() => printById(PRINT_ID)}
            >
              {t('banking.printCashCount')}
            </Button>
            <Button
              color="teal"
              leftSection={<IconCheck size={16} />}
              onClick={handleSaveCashCount}
              disabled={grandTotal === 0}
            >
              {t('banking.saveContinue')}
            </Button>
          </Group>
        </Stack>
      )}

      {/* ── STAGE 3: Prepare Bank Deposit ──────────────────────────────── */}
      {activeStep === 2 && selectedShift && (
        <Stack gap="md">
          <Group>
            <ActionIcon variant="subtle" onClick={() => setActiveStep(1)}>
              <IconChevronLeft size={18} />
            </ActionIcon>
            <Text fw={700} size="lg">{t('banking.prepareDeposit')} — {selectedShift.shift_number}</Text>
          </Group>

          {/* Summary banner */}
          <Alert
            color="teal"
            icon={<IconBuildingBank size={16} />}
            title={t('banking.cashCountComplete')}
          >
            <Group gap="xl">
              <Stack gap={0}>
                <Text size="xs" c="dimmed">{t('banking.colShift')}</Text>
                <Text fw={700} size="sm">{selectedShift.shift_number}</Text>
              </Stack>
              <Stack gap={0}>
                <Text size="xs" c="dimmed">{t('banking.colShiftDate')}</Text>
                <Text fw={700} size="sm">{fmtDate(selectedShift.start_datetime)}</Text>
              </Stack>
              <Stack gap={0}>
                <Text size="xs" c="dimmed">{t('banking.colManager')}</Text>
                <Text fw={700} size="sm">{selectedShift.manager_name}</Text>
              </Stack>
              <Stack gap={0}>
                <Text size="xs" c="dimmed">{t('banking.cashToDeposit')}</Text>
                <Text fw={800} size="md" c="teal">{formatMoney(grandTotal)}</Text>
              </Stack>
            </Group>
          </Alert>

          {/* Banking form */}
          <Paper withBorder p="md" radius="md">
            <Text fw={700} mb="sm">{t('banking.bankDepositDetails')}</Text>
            <Divider mb="md" />
            <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
              <TextInput
                label={t('banking.depositReference')}
                description={t('banking.depositReferenceDesc')}
                value={bankRef}
                onChange={e => setBankRef(e.currentTarget.value)}
                fw={600}
              />
              <NumberInput
                label={t('banking.amountToDeposit')}
                value={grandTotal}
                decimalScale={2}
                fixedDecimalScale
                readOnly
                styles={{ input: { fontWeight: 700, color: 'var(--mantine-color-teal-7)' } }}
              />
              <Select
                label={t('banking.colBank')}
                placeholder={t('banking.selectBank')}
                data={BANKS}
                value={bank}
                onChange={setBank}
              />
              <TextInput
                label={t('banking.colDepositedBy')}
                placeholder={t('banking.depositorPlaceholder')}
                value={depositor}
                onChange={e => setDepositor(e.currentTarget.value)}
              />
            </SimpleGrid>

            {/* Shift breakdown recap */}
            <Divider label={t('banking.salesBreakdown')} labelPosition="left" mb="sm" />
            <SimpleGrid cols={{ base: 2, sm: 5 }} mb="md">
              {[
                { label: t('banking.colTotalSales'),   value: selectedShift.total_sales },
                { label: t('banking.colCard'),          value: selectedShift.card_sales },
                { label: t('banking.colMobileMoney'),  value: selectedShift.mobile_money },
                { label: t('banking.colAccount'),      value: selectedShift.account_sales },
                { label: t('banking.colExpectedCash'), value: selectedShift.expected_cash },
              ].map(item => (
                <Paper key={item.label} withBorder p="xs" radius="sm">
                  <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{item.label}</Text>
                  <Text fw={700} size="sm">{formatMoney(item.value)}</Text>
                </Paper>
              ))}
            </SimpleGrid>

            <Group justify="flex-end" gap="sm">
              <Button variant="default" onClick={() => setActiveStep(1)}>{t('banking.backToCount')}</Button>
              <Button
                color="blue"
                leftSection={<IconBuildingBank size={16} />}
                onClick={handleSubmitDeposit}
              >
                {t('banking.confirmDeposit')}
              </Button>
            </Group>
          </Paper>
        </Stack>
      )}
    </Screen>
  );
}
