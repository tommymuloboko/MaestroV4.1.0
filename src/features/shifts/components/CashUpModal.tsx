/**
 * CashUpModal — per-pump cash-up declaration form.
 *
 * Manager enters how the pump total breaks down by payment type.
 * System shows PTS total and auto-calculates variance.
 *
 * Supports multiple debtors. Each debtor entry lets you pick a PTS
 * transaction, driver name, and vehicle so the detail is stored in
 * debtor_transactions on the backend.
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal, Stack, NumberInput, Select, Text, Button, Group, Paper,
  Badge, Divider, ActionIcon, Card, TextInput, ScrollArea, Alert,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconPlus, IconTrash, IconAlertCircle } from '@tabler/icons-react';
import type { ShiftAttendantDto, ShiftPtsSaleDto } from '../api/stationShifts.api';

/* ── public types ─────────────────────────────────────────── */

interface DebtorOption {
  value: string;
  label: string;
}

/** A single debtor line inside the cashup */
export interface DebtorLineItem {
  debtor_id: string;
  pts_transaction_id: string;
  driver_name: string;
  vehicle_id?: string;
  amount: number;
  volume: number;
  fuel_grade: string;
  price_per_litre: number;
  transaction_time: string;
}

export interface CashUpValues {
  pump_id: number;
  attendant_id?: string;
  declared_cash: number;
  declared_card: number;
  declared_mobile: number;
  declared_debtor: number;
  debtor_id?: string;
  /** NEW — detailed debtor transactions array */
  debtor_transactions?: DebtorLineItem[];
}

interface CashUpModalProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (values: CashUpValues) => Promise<void>;
  pumpId: number | null;
  attendants: ShiftAttendantDto[];
  debtors: DebtorOption[];
  /** PTS transactions for the shift so we can pick per-debtor */
  ptsTransactions?: ShiftPtsSaleDto[];
  isLoading?: boolean;
}

/* ── blank debtor row ─────────────────────────────────────── */

interface DebtorRow {
  key: number; // local only
  debtor_id: string;
  pts_txn_id: string;
  driver_name: string;
  vehicle_id: string;
  // filled from PTS selection:
  amount: number;
  volume: number;
  fuel_grade: string;
  price: number;
  time: string;
}

const emptyRow = (key: number): DebtorRow => ({
  key,
  debtor_id: '',
  pts_txn_id: '',
  driver_name: '',
  vehicle_id: '',
  amount: 0,
  volume: 0,
  fuel_grade: '',
  price: 0,
  time: '',
});

/* ══════════════════════════════════════════════════════════ */

export function CashUpModal({
  opened,
  onClose,
  onSubmit,
  pumpId,
  attendants,
  debtors,
  ptsTransactions = [],
  isLoading,
}: CashUpModalProps) {
  const { t } = useTranslation();
  const [declaredCash, setDeclaredCash] = useState(0);
  const [declaredCard, setDeclaredCard] = useState(0);
  const [declaredMobile, setDeclaredMobile] = useState(0);
  const [selectedAttendant, setSelectedAttendant] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Debtor line items
  const [debtorRows, setDebtorRows] = useState<DebtorRow[]>([]);
  const [rowKey, setRowKey] = useState(1);

  // Auto-select attendant for this pump
  useEffect(() => {
    if (pumpId !== null) {
      const match = attendants.find((a) => a.pump_id === pumpId);
      if (match) setSelectedAttendant(match.attendant_id);
    }
  }, [pumpId, attendants]);

  // Reset form on open
  useEffect(() => {
    if (opened) {
      setDeclaredCash(0);
      setDeclaredCard(0);
      setDeclaredMobile(0);
      setDebtorRows([]);
      setRowKey(1);
    }
  }, [opened]);

  /* ── helpers ───────────────────────────────────────────── */

  // PTS transactions that belong to this pump
  const pumpPtsTxns = ptsTransactions.filter((t) => {
    const p = t.Pump ?? t.pump ?? 0;
    return p === pumpId;
  });

  // IDs already claimed by a debtor row
  const usedPtsIds = new Set(debtorRows.map((r) => r.pts_txn_id).filter(Boolean));

  const addDebtorRow = useCallback(() => {
    setDebtorRows((prev) => [...prev, emptyRow(rowKey)]);
    setRowKey((k) => k + 1);
  }, [rowKey]);

  const removeDebtorRow = useCallback((key: number) => {
    setDebtorRows((prev) => prev.filter((r) => r.key !== key));
  }, []);

  const updateRow = useCallback(
    (key: number, patch: Partial<DebtorRow>) => {
      setDebtorRows((prev) =>
        prev.map((r) => (r.key === key ? { ...r, ...patch } : r)),
      );
    },
    [],
  );

  const handlePtsSelect = useCallback(
    (key: number, txnId: string | null) => {
      if (!txnId) {
        updateRow(key, { pts_txn_id: '', amount: 0, volume: 0, fuel_grade: '', price: 0, time: '' });
        return;
      }
      const txn = pumpPtsTxns.find((t) => {
        const id = String(t.Transaction ?? t.transaction_no ?? t.id ?? '');
        return id === txnId;
      });
      if (txn) {
        updateRow(key, {
          pts_txn_id: txnId,
          amount: Number(txn.Amount ?? txn.amount ?? 0),
          volume: Number(txn.Volume ?? txn.volume ?? 0),
          fuel_grade: txn.FuelGradeName ?? String(txn.nozzle ?? ''),
          price: Number(txn.Price ?? txn.price ?? 0),
          time: txn.DateTime ?? txn.date_time ?? '',
        });
      } else {
        updateRow(key, { pts_txn_id: txnId });
      }
    },
    [pumpPtsTxns, updateRow],
  );

  /* ── totals ────────────────────────────────────────────── */

  const debtorTotal = debtorRows.reduce((s, r) => s + r.amount, 0);
  const declaredTotal = declaredCash + declaredCard + declaredMobile + debtorTotal;

  /* ── submit ─────────────────────────────────────────────── */

  const handleSubmit = async () => {
    if (pumpId === null) return;

    // Validate debtor rows
    const incomplete = debtorRows.filter(
      (r) => !r.debtor_id || !r.pts_txn_id || !r.driver_name,
    );
    if (incomplete.length > 0) {
      notifications.show({
        color: 'red',
        title: t('shifts.cashUpModal.incompleteRows'),
        message: t('shifts.cashUpModal.incompleteRowsMsg'),
      });
      return;
    }

    // Check for duplicate PTS transaction selections
    const seen = new Set<string>();
    for (const r of debtorRows) {
      if (seen.has(r.pts_txn_id)) {
        notifications.show({
          color: 'red',
          title: t('shifts.cashUpModal.duplicatePts'),
          message: t('shifts.cashUpModal.duplicatePtsMsg'),
        });
        return;
      }
      seen.add(r.pts_txn_id);
    }

    setSubmitting(true);
    try {
      await onSubmit({
        pump_id: pumpId,
        attendant_id: selectedAttendant ?? undefined,
        declared_cash: declaredCash,
        declared_card: declaredCard,
        declared_mobile: declaredMobile,
        declared_debtor: debtorTotal,
        debtor_transactions: debtorRows.map((r) => ({
          debtor_id: r.debtor_id,
          pts_transaction_id: r.pts_txn_id,
          driver_name: r.driver_name,
          vehicle_id: r.vehicle_id || undefined,
          amount: r.amount,
          volume: r.volume,
          fuel_grade: r.fuel_grade,
          price_per_litre: r.price,
          transaction_time: r.time || new Date().toISOString(),
        })),
      });
    } finally {
      setSubmitting(false);
    }
  };

  /* ── derived data for selects ──────────────────────────── */

  const attendantOptions = Array.from(
    new Map(
      attendants
        .filter((a) => pumpId === null || a.pump_id === pumpId)
        .map((a) => [
          a.attendant_id,
          { value: a.attendant_id, label: `${a.full_name} (Pump ${a.pump_id})` },
        ]),
    ).values(),
  );

  const uniqueDebtors = Array.from(
    new Map(debtors.map((d) => [d.value, d])).values(),
  );

  /** Pool of selectable PTS transactions for a given row */
  const ptsOptionsForRow = (currentRowId: string) =>
    pumpPtsTxns
      .map((t) => {
        const id = String(t.Transaction ?? t.transaction_no ?? t.id ?? '');
        const amount = Number(t.Amount ?? t.amount ?? 0);
        const volume = Number(t.Volume ?? t.volume ?? 0);
        const dt = t.DateTime ?? t.date_time ?? '';
        const time = dt ? new Date(dt).toLocaleTimeString() : '';
        return {
          value: id,
          label: `#${id}  K${amount.toFixed(2)}  ${volume.toFixed(1)}L  ${time}`,
          disabled: usedPtsIds.has(id) && id !== currentRowId,
        };
      })
      .filter((o) => !o.disabled || o.value === currentRowId);

  /* ── render ─────────────────────────────────────────────── */

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={`${t('shifts.cashUpModal.title')} ${pumpId ?? '?'}`}
      centered
      size="lg"
      scrollAreaComponent={ScrollArea.Autosize}
    >
      <Stack gap="md">
        <Select
          label={t('shifts.form.attendant')}
          data={attendantOptions}
          value={selectedAttendant}
          onChange={setSelectedAttendant}
          placeholder={t('shifts.form.selectAttendant')}
          clearable
        />

        <Divider label={t('shifts.cashUpModal.paymentBreakdown')} labelPosition="center" />

        <Group grow>
          <NumberInput
            label={t('common.cash')}
            value={declaredCash}
            onChange={(v) => setDeclaredCash(Number(v) || 0)}
            min={0}
            decimalScale={2}
            prefix="K "
          />
          <NumberInput
            label={t('shifts.cashUpModal.card')}
            value={declaredCard}
            onChange={(v) => setDeclaredCard(Number(v) || 0)}
            min={0}
            decimalScale={2}
            prefix="K "
          />
          <NumberInput
            label={t('common.mobileMoney')}
            value={declaredMobile}
            onChange={(v) => setDeclaredMobile(Number(v) || 0)}
            min={0}
            decimalScale={2}
            prefix="K "
          />
        </Group>

        {/* ── Debtor Transactions Section ── */}
        <Divider label={t('shifts.cashUpModal.debtorSales')} labelPosition="center" />

        <Group justify="space-between">
          <Text size="sm" fw={600}>
            {t('shifts.cashUpModal.debtorTransactions')}
            {debtorRows.length > 0 && (
              <Badge ml="xs" size="sm" variant="light">
                {debtorRows.length}
              </Badge>
            )}
          </Text>
          <Button
            size="xs"
            variant="light"
            leftSection={<IconPlus size={14} />}
            onClick={addDebtorRow}
            disabled={pumpPtsTxns.length === 0}
          >
            {t('shifts.cashUpModal.addDebtor')}
          </Button>
        </Group>

        {pumpPtsTxns.length === 0 && (
          <Alert icon={<IconAlertCircle size={16} />} color="gray" variant="light">
            {t('shifts.cashUpModal.noPtsTransactions')}
          </Alert>
        )}

        {debtorRows.map((row) => (
          <Card key={row.key} withBorder p="sm" radius="md" bg="gray.0">
            <Group justify="space-between" mb="xs">
              <Text size="xs" fw={600} c="dimmed">
              {t('shifts.cashUpModal.debtorEntry')}
              </Text>
              <ActionIcon
                size="sm"
                color="red"
                variant="light"
                onClick={() => removeDebtorRow(row.key)}
              >
                <IconTrash size={14} />
              </ActionIcon>
            </Group>

            <Stack gap="xs">
              <Group grow>
                <Select
                  label={t('shifts.cashUpModal.debtorAccount')}
                  placeholder={t('shifts.cashUpModal.selectDebtor')}
                  data={uniqueDebtors}
                  value={row.debtor_id || null}
                  onChange={(v) => updateRow(row.key, { debtor_id: v ?? '' })}
                  searchable
                  size="sm"
                />
                <Select
                  label={t('shifts.cashUpModal.ptsTransaction')}
                  placeholder={t('shifts.cashUpModal.selectTransaction')}
                  data={ptsOptionsForRow(row.pts_txn_id)}
                  value={row.pts_txn_id || null}
                  onChange={(v) => handlePtsSelect(row.key, v)}
                  searchable
                  size="sm"
                />
              </Group>

              <Group grow>
                <TextInput
                  label={t('shifts.cashUpModal.driverName')}
                  placeholder={t('shifts.cashUpModal.driverNamePlaceholder')}
                  value={row.driver_name}
                  onChange={(e) => updateRow(row.key, { driver_name: e.currentTarget.value })}
                  size="sm"
                />
                <TextInput
                  label={t('shifts.cashUpModal.vehicleReg')}
                  placeholder={t('shifts.cashUpModal.vehicleRegPlaceholder')}
                  value={row.vehicle_id}
                  onChange={(e) => updateRow(row.key, { vehicle_id: e.currentTarget.value })}
                  size="sm"
                />
              </Group>

              {row.pts_txn_id && (
                <Group gap="lg">
                  <Text size="xs" c="dimmed">
                    Amount: <Text span fw={600}>K {row.amount.toFixed(2)}</Text>
                  </Text>
                  <Text size="xs" c="dimmed">
                    Volume: <Text span fw={600}>{row.volume.toFixed(1)} L</Text>
                  </Text>
                  <Text size="xs" c="dimmed">
                    Fuel: <Text span fw={600}>{row.fuel_grade || '-'}</Text>
                  </Text>
                  <Text size="xs" c="dimmed">
                    Time: <Text span fw={600}>
                      {row.time ? new Date(row.time).toLocaleTimeString() : '-'}
                    </Text>
                  </Text>
                </Group>
              )}
            </Stack>
          </Card>
        ))}

        {debtorRows.length > 0 && (
          <Paper p="xs" withBorder radius="md">
            <Group justify="space-between">
              <Text size="sm" c="dimmed">{t('shifts.cashUpModal.totalDebtorSales')}</Text>
              <Text fw={700}>K {debtorTotal.toFixed(2)}</Text>
            </Group>
          </Paper>
        )}

        {/* ── Final totals ── */}
        <Divider />

        <Paper p="sm" withBorder radius="md">
          <Group justify="space-between">
            <Text fw={600}>{t('shifts.cashUpModal.declaredTotal')}</Text>
            <Badge size="lg" color="blue" variant="light">
              K {declaredTotal.toFixed(2)}
            </Badge>
          </Group>
        </Paper>

        <Button
          fullWidth
          onClick={handleSubmit}
          loading={submitting || isLoading}
          disabled={pumpId === null}
        >
          {t('shifts.cashUpModal.submit')}
        </Button>
      </Stack>
    </Modal>
  );
}
