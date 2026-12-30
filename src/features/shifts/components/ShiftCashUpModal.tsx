import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * ShiftCashUpModal - Whole-shift cash-up window.
 *
 * Opens automatically after a manager closes a shift.
 * Styled in a QuickBooks-inspired layout:
 *
 *   1. Fuel Sales (from PTS-2, read-only)
 *   2. Closing Stock - ATG (manual entry)
 *   3. Payment Breakdown (Mobile, Card, Account entered; Cash auto-calculated)
 *   4. Payouts / Expenses (dynamic rows)
 *   5. Net Cash Position (auto-calculated summary)
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal, Stack, Text, Group, Paper, Table, NumberInput,
  Button, ActionIcon, Divider, Badge, ScrollArea, TextInput,
  Box, ThemeIcon,
} from '@mantine/core';
import {
  IconPlus, IconTrash, IconCash, IconCreditCard,
  IconDeviceMobile, IconBuildingStore, IconGasStation,
  IconChartBar, IconReceipt, IconCheck, IconDeviceFloppy,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import type { ShiftPtsSaleDto, PumpTotalDto, StationShiftDto } from '../api/stationShifts.api';

// ─── Types ──────────────────────────────────────────────────────

interface FuelGradeRow {
  product: string;
  litres: number;
  txCount: number;
  amount: number;
}

interface ExpenseRow {
  key: number;
  description: string;
  amount: number;
}

export interface ShiftCashUpSubmitValues {
  /** Closing ATG stock readings */
  atg_diesel_litres: number;
  atg_petrol_litres: number;
  /** Payment breakdown */
  declared_mobile: number;
  declared_card: number;
  declared_account: number;
  declared_cash: number; // auto-calculated
  /** Expenses */
  expenses: { description: string; amount: number }[];
  /** Computed totals */
  total_pts_sales: number;
  total_payouts: number;
  net_cash: number;
}

interface ShiftCashUpModalProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (values: ShiftCashUpSubmitValues) => Promise<void>;
  /** Called when manager saves a draft to proceed to attendant balancing */
  onSaveDraft?: (values: ShiftCashUpSubmitValues) => Promise<void>;
  shift: StationShiftDto | null;
  transactions: ShiftPtsSaleDto[];
  pumpTotals: PumpTotalDto[];
  isLoading?: boolean;
}

// ─── Helpers ────────────────────────────────────────────────────

function fmt(v: number) {
  return `${stationCurrency.symbol} ${v.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(iso: string | null) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short' });
}

function groupByProduct(transactions: ShiftPtsSaleDto[]): FuelGradeRow[] {
  const map = new Map<string, FuelGradeRow>();
  for (const t of transactions) {
    const product = t.FuelGradeName ?? t.fuel_grade ?? 'Unknown';
    const litres = Number(t.Volume ?? t.volume ?? 0);
    const amount = Number(t.Amount ?? t.amount ?? 0);
    const existing = map.get(product);
    if (existing) {
      existing.litres += litres;
      existing.txCount += 1;
      existing.amount += amount;
    } else {
      map.set(product, { product, litres, txCount: 1, amount });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.product.localeCompare(b.product));
}

// ─── Section Header ─────────────────────────────────────────────

function SectionHeader({ number, title, icon }: { number: number; title: string; icon: React.ReactNode }) {
  return (
    <Group gap="sm" mb="xs">
      <ThemeIcon size={28} radius="xl" variant="light" color="blue">
        <Text size="xs" fw={700}>{number}</Text>
      </ThemeIcon>
      <Group gap={6}>
        {icon}
        <Text fw={700} size="sm" tt="uppercase" c="dimmed" style={{ letterSpacing: '0.05em' }}>
          {title}
        </Text>
      </Group>
    </Group>
  );
}

// ════════════════════════════════════════════════════════════════

export function ShiftCashUpModal({
  opened,
  onClose,
  onSubmit,
  onSaveDraft,
  shift,
  transactions,
  pumpTotals,
  isLoading,
}: ShiftCashUpModalProps) {
  const { t } = useTranslation();
  // ── Closing Stock ──
  const [atgDiesel, setAtgDiesel] = useState<number>(0);
  const [atgPetrol, setAtgPetrol] = useState<number>(0);

  // ── Payment Breakdown ──
  const [mobile, setMobile] = useState<number>(0);
  const [card, setCard] = useState<number>(0);
  const [account, setAccount] = useState<number>(0);

  // ── Expenses ──
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [expKey, setExpKey] = useState(1);

  // ── Submitting / Drafting ──
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  // ── Reset on open ──
  useEffect(() => {
    if (opened) {
      setAtgDiesel(0);
      setAtgPetrol(0);
      setMobile(0);
      setCard(0);
      setAccount(0);
      setExpenses([]);
      setExpKey(1);
    }
  }, [opened]);

  // ── Derived values ──

  const fuelRows = groupByProduct(transactions);
  const totalPtsSales = fuelRows.reduce((s, r) => s + r.amount, 0);
  const totalPtsLitres = fuelRows.reduce((s, r) => s + r.litres, 0);
  const totalPtsTxCount = fuelRows.reduce((s, r) => s + r.txCount, 0);

  // Cash = Total Sales - Mobile - Card - Account (auto, read-only)
  const cashDeclared = Math.max(0, totalPtsSales - mobile - card - account);
  const declaredTotal = mobile + card + account + cashDeclared;

  const totalExpenses = expenses.reduce((s, r) => s + r.amount, 0);
  const netCash = cashDeclared - totalExpenses;

  // ── Expense helpers ──

  const addExpense = useCallback(() => {
    setExpenses((prev) => [...prev, { key: expKey, description: '', amount: 0 }]);
    setExpKey((k) => k + 1);
  }, [expKey]);

  const removeExpense = useCallback((key: number) => {
    setExpenses((prev) => prev.filter((e) => e.key !== key));
  }, []);

  const updateExpense = useCallback((key: number, patch: Partial<ExpenseRow>) => {
    setExpenses((prev) => prev.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  }, []);

  // ── Submit ──

  const buildValues = (): ShiftCashUpSubmitValues => ({
    atg_diesel_litres: atgDiesel,
    atg_petrol_litres: atgPetrol,
    declared_mobile: mobile,
    declared_card: card,
    declared_account: account,
    declared_cash: cashDeclared,
    expenses: expenses.map(({ description, amount }) => ({ description, amount })),
    total_pts_sales: totalPtsSales,
    total_payouts: totalExpenses,
    net_cash: netCash,
  });

  const handleSubmit = async () => {
    const incomplete = expenses.filter((e) => !e.description.trim());
    if (incomplete.length > 0) {
      notifications.show({ color: 'red', title: t('shifts.cashUp.incompleteExpenses'), message: t('shifts.cashUp.incompleteExpensesMsg') });
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(buildValues());
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDraft = async () => {
    const incomplete = expenses.filter((e) => !e.description.trim());
    if (incomplete.length > 0) {
      notifications.show({ color: 'red', title: t('shifts.cashUp.incompleteExpenses'), message: t('shifts.cashUp.incompleteExpensesMsg') });
      return;
    }
    setSavingDraft(true);
    try {
      await onSaveDraft?.(buildValues());
    } finally {
      setSavingDraft(false);
    }
  };

  // ── Row stripe colour helper ──
  const stripe = (i: number) => (i % 2 === 0 ? undefined : 'var(--mantine-color-gray-0)');

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Stack gap={2}>
          <Text fw={800} size="lg">{t('shifts.cashUp.title')}</Text>
          {shift && (
            <Text size="xs" c="dimmed">
              {fmtDate(shift.start_datetime)} - {shift.end_datetime ? fmtDate(shift.end_datetime) : uiText('ui.ongoing')}
            </Text>
          )}
        </Stack>
      }
      size="900px"
      radius="lg"
      scrollAreaComponent={ScrollArea.Autosize}
    >
      <Stack gap="xl" pb="md">

        {/* ══ 1. FUEL SALES ══════════════════════════════════════ */}
        <Paper withBorder radius="md" p="md">
          <SectionHeader number={1} title={t('shifts.cashUp.fuelSales')} icon={<IconGasStation size={16} color="var(--mantine-color-blue-6)" />} />
          <Table withTableBorder withColumnBorders fz="sm">
            <Table.Thead bg="var(--mantine-color-blue-0)">
              <Table.Tr>
                <Table.Th>{t('common.product')}</Table.Th>
                <Table.Th ta="right">{t('common.litres')}</Table.Th>
                <Table.Th ta="right">{t('common.txNo')}</Table.Th>
                <Table.Th ta="right">{t('common.amount')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {fuelRows.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={4} ta="center" c="dimmed" py="sm">
                    {t('shifts.cashUp.noPtsTransactions')}
                  </Table.Td>
                </Table.Tr>
              ) : (
                fuelRows.map((r, i) => (
                  <Table.Tr key={r.product} style={{ background: stripe(i) }}>
                    <Table.Td fw={600}>{r.product}</Table.Td>
                    <Table.Td ta="right">{r.litres.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L</Table.Td>
                    <Table.Td ta="right">{r.txCount}</Table.Td>
                    <Table.Td ta="right" fw={600}>{fmt(r.amount)}</Table.Td>
                  </Table.Tr>
                ))
              )}
            </Table.Tbody>
            <Table.Tfoot bg="var(--mantine-color-blue-1)">
              <Table.Tr>
                <Table.Td fw={800}>{t('common.total')}</Table.Td>
                <Table.Td ta="right" fw={700}>{totalPtsLitres.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L</Table.Td>
                <Table.Td ta="right" fw={700}>{totalPtsTxCount}</Table.Td>
                <Table.Td ta="right" fw={800} c="blue">{fmt(totalPtsSales)}</Table.Td>
              </Table.Tr>
            </Table.Tfoot>
          </Table>

          {/* Pump breakdown sub-note */}
          {pumpTotals.length > 0 && (
            <Group gap="md" mt="xs" wrap="wrap">
              {pumpTotals.map((p) => (
                <Badge key={p.pump} variant="light" color="gray" size="sm">{uiText('common.pump') + ' '}{p.pump}: {fmt(Number(p.total_amount))}
                </Badge>
              ))}
            </Group>
          )}
        </Paper>

        {/* ══ 2. CLOSING STOCK (ATG) ═════════════════════════════ */}
        <Paper withBorder radius="md" p="md">
          <SectionHeader number={2} title={t('shifts.cashUp.closingStock')} icon={<IconChartBar size={16} color="var(--mantine-color-teal-6)" />} />
          <Group grow gap="md">
            <NumberInput
              label={t('shifts.cashUp.dieselClosingStock')}
              description={t('shifts.cashUp.atgDescription')}
              placeholder="0.00"
              suffix=" L"
              decimalScale={2}
              min={0}
              value={atgDiesel}
              onChange={(v) => setAtgDiesel(Number(v) || 0)}
            />
            <NumberInput
              label={t('shifts.cashUp.petrolClosingStock')}
              description={t('shifts.cashUp.atgDescription')}
              placeholder="0.00"
              suffix=" L"
              decimalScale={2}
              min={0}
              value={atgPetrol}
              onChange={(v) => setAtgPetrol(Number(v) || 0)}
            />
          </Group>
        </Paper>

        {/* ══ 3. PAYMENT BREAKDOWN ═══════════════════════════════ */}
        <Paper withBorder radius="md" p="md">
          <SectionHeader number={3} title={t('shifts.cashUp.paymentBreakdown')} icon={<IconCreditCard size={16} color="var(--mantine-color-violet-6)" />} />
          <Table withTableBorder withColumnBorders fz="sm">
            <Table.Thead bg="var(--mantine-color-violet-0)">
              <Table.Tr>
                <Table.Th>{t('common.paymentMethod')}</Table.Th>
                <Table.Th ta="right" w={260}>{t('common.amount')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {/* Mobile Money */}
              <Table.Tr>
                <Table.Td>
                  <Group gap={8}>
                    <IconDeviceMobile size={15} color="var(--mantine-color-orange-6)" />
                    <Text size="sm">{t('common.mobileMoney')}</Text>
                  </Group>
                </Table.Td>
                <Table.Td>
                  <NumberInput
                    placeholder="0.00"
                    prefix={`${stationCurrency.symbol} `}
                    decimalScale={2}
                    min={0}
                    value={mobile}
                    onChange={(v) => setMobile(Number(v) || 0)}
                    size="xs"
                    styles={{ input: { textAlign: 'right' } }}
                  />
                </Table.Td>
              </Table.Tr>

              {/* Card */}
              <Table.Tr style={{ background: 'var(--mantine-color-gray-0)' }}>
                <Table.Td>
                  <Group gap={8}>
                    <IconCreditCard size={15} color="var(--mantine-color-blue-6)" />
                    <Text size="sm">{t('shifts.cashUp.cardPos')}</Text>
                  </Group>
                </Table.Td>
                <Table.Td>
                  <NumberInput
                    placeholder="0.00"
                    prefix={`${stationCurrency.symbol} `}
                    decimalScale={2}
                    min={0}
                    value={card}
                    onChange={(v) => setCard(Number(v) || 0)}
                    size="xs"
                    styles={{ input: { textAlign: 'right' } }}
                  />
                </Table.Td>
              </Table.Tr>

              {/* Account / Credit */}
              <Table.Tr>
                <Table.Td>
                  <Group gap={8}>
                    <IconBuildingStore size={15} color="var(--mantine-color-grape-6)" />
                    <Text size="sm">{t('shifts.cashUp.accountCredit')}</Text>
                  </Group>
                </Table.Td>
                <Table.Td>
                  <NumberInput
                    placeholder="0.00"
                    prefix={`${stationCurrency.symbol} `}
                    decimalScale={2}
                    min={0}
                    value={account}
                    onChange={(v) => setAccount(Number(v) || 0)}
                    size="xs"
                    styles={{ input: { textAlign: 'right' } }}
                  />
                </Table.Td>
              </Table.Tr>

              {/* Cash - auto-calculated */}
              <Table.Tr style={{ background: 'var(--mantine-color-green-0)' }}>
                <Table.Td>
                  <Group gap={8}>
                    <IconCash size={15} color="var(--mantine-color-green-7)" />
                    <Stack gap={0}>
                      <Text size="sm" fw={600}>{t('common.cash')}</Text>
                      <Text size="xs" c="dimmed">{t('shifts.cashUp.cashFormula')}</Text>
                    </Stack>
                  </Group>
                </Table.Td>
                <Table.Td ta="right">
                  <Text fw={700} c="green" size="sm" pr={4}>{fmt(cashDeclared)}</Text>
                </Table.Td>
              </Table.Tr>
            </Table.Tbody>

            <Table.Tfoot bg="var(--mantine-color-violet-1)">
              <Table.Tr>
                <Table.Td fw={800}>{t('shifts.cashUp.totalSales')}</Table.Td>
                <Table.Td ta="right" fw={800} c="violet">
                  <Text size="sm" fw={800}>{fmt(declaredTotal)}</Text>
                  {Math.abs(declaredTotal - totalPtsSales) > 0.005 && (
                    <Text size="xs" c="red">{uiText('ui.PTS') + ' '}{fmt(totalPtsSales)} (Δ {fmt(declaredTotal - totalPtsSales)})
                    </Text>
                  )}
                </Table.Td>
              </Table.Tr>
            </Table.Tfoot>
          </Table>
        </Paper>

        {/* ══ 4. PAYOUTS / EXPENSES ══════════════════════════════ */}
        <Paper withBorder radius="md" p="md">
          <Group justify="space-between" mb="xs">
            <SectionHeader number={4} title={t('shifts.cashUp.payoutsExpenses')} icon={<IconReceipt size={16} color="var(--mantine-color-red-6)" />} />
            <Button
              size="xs"
              variant="light"
              color="red"
              leftSection={<IconPlus size={14} />}
              onClick={addExpense}
            >
              {t('shifts.cashUp.addExpense')}
            </Button>
          </Group>

          {expenses.length === 0 ? (
            <Text size="sm" c="dimmed" ta="center" py="sm">
              {t('shifts.cashUp.noExpenses')}
            </Text>
          ) : (
            <Table withTableBorder withColumnBorders fz="sm">
              <Table.Thead bg="var(--mantine-color-red-0)">
                <Table.Tr>
                  <Table.Th>{t('common.description')}</Table.Th>
                  <Table.Th ta="right" w={200}>{t('common.amount')}</Table.Th>
                  <Table.Th w={40} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {expenses.map((exp, i) => (
                  <Table.Tr key={exp.key} style={{ background: stripe(i) }}>
                    <Table.Td>
                      <TextInput
                        placeholder={t('shifts.cashUp.expensePlaceholder')}
                        value={exp.description}
                        onChange={(e) => updateExpense(exp.key, { description: e.currentTarget.value })}
                        size="xs"
                      />
                    </Table.Td>
                    <Table.Td>
                      <NumberInput
                        placeholder="0.00"
                        prefix={`${stationCurrency.symbol} `}
                        decimalScale={2}
                        min={0}
                        value={exp.amount}
                        onChange={(v) => updateExpense(exp.key, { amount: Number(v) || 0 })}
                        size="xs"
                        styles={{ input: { textAlign: 'right' } }}
                      />
                    </Table.Td>
                    <Table.Td>
                      <ActionIcon color="red" variant="subtle" size="sm" onClick={() => removeExpense(exp.key)}>
                        <IconTrash size={14} />
                      </ActionIcon>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
              <Table.Tfoot bg="var(--mantine-color-red-1)">
                <Table.Tr>
                  <Table.Td fw={700}>{t('shifts.cashUp.totalPayouts')}</Table.Td>
                  <Table.Td ta="right" fw={700} c="red">{fmt(totalExpenses)}</Table.Td>
                  <Table.Td />
                </Table.Tr>
              </Table.Tfoot>
            </Table>
          )}
        </Paper>

        {/* ══ 5. NET CASH POSITION ═══════════════════════════════ */}
        <Paper
          withBorder
          radius="md"
          p="md"
          style={{ borderColor: 'var(--mantine-color-green-4)', background: 'var(--mantine-color-green-0)' }}
        >
          <SectionHeader number={5} title={t('shifts.cashUp.netCashPosition')} icon={<IconCash size={16} color="var(--mantine-color-green-7)" />} />
          <Box maw={380} ml="auto">
            <Table fz="sm">
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td c="dimmed">{t('shifts.cashUp.cashSales')}</Table.Td>
                  <Table.Td ta="right" fw={600}>{fmt(cashDeclared)}</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td c="dimmed">{t('shifts.cashUp.lessPayouts')}</Table.Td>
                  <Table.Td ta="right" fw={600} c="red">− {fmt(totalExpenses)}</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td colSpan={2}>
                    <Divider />
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td fw={800} fz="md">{t('shifts.cashUp.netCashToBank')}</Table.Td>
                  <Table.Td ta="right" fw={800} fz="md" c={netCash >= 0 ? 'green' : 'red'}>
                    {fmt(netCash)}
                  </Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Box>
        </Paper>

        {/* ── Actions ──────────────────────────────────────────── */}
        <Group justify="space-between" gap="sm" pt="xs">
          <Button variant="default" onClick={onClose} disabled={submitting || savingDraft || isLoading}>
            {t('common.cancel')}
          </Button>
          <Group gap="sm">
            {onSaveDraft && (
              <Button
                variant="light"
                color="blue"
                leftSection={<IconDeviceFloppy size={16} />}
                loading={savingDraft}
                disabled={submitting || isLoading}
                onClick={handleSaveDraft}
              >
                {t('shifts.cashUp.saveDraft')}
              </Button>
            )}
            <Button
              color="green"
              leftSection={<IconCheck size={16} />}
              loading={submitting || isLoading}
              disabled={savingDraft}
              onClick={handleSubmit}
            >
              {t('shifts.cashUp.submit')}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
