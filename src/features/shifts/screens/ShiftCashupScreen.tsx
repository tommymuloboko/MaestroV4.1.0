/**
 * ShiftCashupScreen
 *
 * Manager-facing screen that appears when "End Shift" is clicked.
 * Loads shift financial data from PTS cashups, lets manager:
 *  - Review / edit every payment-type line
 *  - Enter Tank Dip readings for Petrol and Diesel
 *  - Save as Draft (localStorage) for later reconciliation
 *  - Load a saved Draft and enter Actual Cash Counted
 *  - Submit → generates and stores an X-Read report
 *  - For the Night Shift, also produce a Z-Read / Day-End bundle
 */

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Paper, Stack, Group, Text, Button, NumberInput, Select,
  Divider, Badge, Alert, Loader, Center, Title, SegmentedControl,
  ActionIcon, Tooltip, Box,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconDeviceFloppy, IconFileReport, IconZoomCheck, IconAlertTriangle,
  IconArrowLeft, IconFileDownload, IconSun, IconMoon,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { useStationShift, useShiftCashups, useCloseShift } from '../api/stationShifts.hooks';
import { paths } from '@/routes/paths';

// ─── Local-storage helpers ────────────────────────────────────────────────────

const DRAFT_KEY = (shiftId: string) => `maestro_cashup_draft_${shiftId}`;
const XREAD_KEY = (shiftId: string) => `maestro_xread_${shiftId}`;
const DAYEND_KEY = (date: string) => `maestro_dayend_${date}`;

function saveDraft(shiftId: string, data: CashupDraft): void {
  localStorage.setItem(DRAFT_KEY(shiftId), JSON.stringify(data));
}

function loadDraft(shiftId: string): CashupDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY(shiftId));
    return raw ? (JSON.parse(raw) as CashupDraft) : null;
  } catch {
    return null;
  }
}

function saveXRead(shiftId: string, data: XReadReport): void {
  localStorage.setItem(XREAD_KEY(shiftId), JSON.stringify(data));
}

function loadXRead(shiftId: string): XReadReport | null {
  try {
    const raw = localStorage.getItem(XREAD_KEY(shiftId));
    return raw ? (JSON.parse(raw) as XReadReport) : null;
  } catch {
    return null;
  }
}

function saveDayEnd(date: string, data: DayEndReport): void {
  localStorage.setItem(DAYEND_KEY(date), JSON.stringify(data));
}

function loadDayEnd(date: string): DayEndReport | null {
  try {
    const raw = localStorage.getItem(DAYEND_KEY(date));
    return raw ? (JSON.parse(raw) as DayEndReport) : null;
  } catch {
    return null;
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TankDip {
  opening: number;
  closing: number;
}

export interface CashupDraft {
  shiftId: string;
  shiftType: 'day' | 'night';
  savedAt: string;
  status: 'draft' | 'submitted';

  openingCashFloat: number;
  cashSales: number;
  cardSales: number;
  mobileMoney: number;
  creditSales: number;
  lubricantSales: number;
  shopSales: number;
  cashPaidOuts: number;
  actualCashCounted: number;

  tankDip: {
    petrol: TankDip;
    diesel: TankDip;
  };

  notes: string;
}

export interface XReadReport {
  shiftId: string;
  shiftType: 'day' | 'night';
  generatedAt: string;
  stationName: string;
  cashup: CashupDraft;
  // computed
  totalSales: number;
  expectedCash: number;
  cashVariance: number;
  petrolUsed: number;
  dieselUsed: number;
}

export interface DayEndReport {
  date: string;
  generatedAt: string;
  dayShift: XReadReport | null;
  nightShift: XReadReport | null;
  combined: {
    totalSales: number;
    cashSales: number;
    cardSales: number;
    mobileMoney: number;
    creditSales: number;
    lubricantSales: number;
    shopSales: number;
    cashPaidOuts: number;
    expectedCash: number;
    actualCash: number;
    cashVariance: number;
    petrolUsed: number;
    dieselUsed: number;
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  return `${sign}K ${abs.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function todayKey(): string {
  return new Date().toISOString().split('T')[0];
}

function buildDefaultDraft(shiftId: string): CashupDraft {
  return {
    shiftId,
    shiftType: 'day',
    savedAt: new Date().toISOString(),
    status: 'draft',
    openingCashFloat: 2000,
    cashSales: 13380.23,
    cardSales: 0,
    mobileMoney: 0,
    creditSales: 0,
    lubricantSales: 0,
    shopSales: 0,
    cashPaidOuts: 0,
    actualCashCounted: 0,
    tankDip: {
      petrol: { opening: 0, closing: 0 },
      diesel: { opening: 0, closing: 0 },
    },
    notes: '',
  };
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export function ShiftCashupScreen() {
  const { id: shiftId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: shiftData, isLoading: loadingShift } = useStationShift(shiftId);
  const { data: cashupsData } = useShiftCashups(shiftId);
  const closeShiftMut = useCloseShift();

  const shift = shiftData?.shift;

  // ── State ──────────────────────────────────────────────────────────────────
  const [form, setForm] = useState<CashupDraft>(() => buildDefaultDraft(shiftId));
  const [hasDraft, setHasDraft] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [xreadExists, setXreadExists] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  // ── On mount: check for draft & populate from PTS cashup totals ────────────
  useEffect(() => {
    if (!shiftId) return;

    const draft = loadDraft(shiftId);
    setHasDraft(!!draft);
    setXreadExists(!!loadXRead(shiftId));

    if (cashupsData?.totals) {
      const t = cashupsData.totals;
      setForm((prev) => ({
        ...prev,
        cashSales: t.total_cash ?? prev.cashSales,
        cardSales: t.total_card ?? prev.cardSales,
        mobileMoney: t.total_mobile ?? prev.mobileMoney,
        creditSales: t.total_debtor ?? prev.creditSales,
      }));
    }
  }, [shiftId, cashupsData]);

  // ── Computed values ────────────────────────────────────────────────────────
  const totalSales =
    form.cashSales + form.cardSales + form.mobileMoney +
    form.creditSales + form.lubricantSales + form.shopSales;

  const expectedCash = form.openingCashFloat + form.cashSales - form.cashPaidOuts;
  const cashVariance = form.actualCashCounted - expectedCash;

  const petrolUsed = form.tankDip.petrol.opening - form.tankDip.petrol.closing;
  const dieselUsed = form.tankDip.diesel.opening - form.tankDip.diesel.closing;

  // ── Helpers ────────────────────────────────────────────────────────────────
  const setField = useCallback(
    <K extends keyof CashupDraft>(key: K, value: CashupDraft[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const setTankDip = useCallback(
    (fuel: 'petrol' | 'diesel', field: 'opening' | 'closing', value: number) => {
      setForm((prev) => ({
        ...prev,
        tankDip: {
          ...prev.tankDip,
          [fuel]: { ...prev.tankDip[fuel], [field]: value },
        },
      }));
    },
    [],
  );

  // ── Load draft ─────────────────────────────────────────────────────────────
  const handleLoadDraft = () => {
    const draft = loadDraft(shiftId);
    if (draft) {
      setForm(draft);
      setDraftLoaded(true);
      notifications.show({ color: 'blue', title: 'Draft Loaded', message: 'Previous cashup draft has been loaded.' });
    }
  };

  // ── Save draft ─────────────────────────────────────────────────────────────
  const handleSaveDraft = () => {
    setSavingDraft(true);
    const draft: CashupDraft = {
      ...form,
      savedAt: new Date().toISOString(),
      status: 'draft',
    };
    saveDraft(shiftId, draft);
    setHasDraft(true);
    setSavingDraft(false);
    notifications.show({ color: 'teal', title: 'Saved as Draft', message: 'Cashup saved. You can recall it after attendant reconciliation.' });
  };

  // ── Close shift via API if still open ─────────────────────────────────────
  const ensureShiftClosed = async () => {
    if (shift?.status === 'open') {
      await closeShiftMut.mutateAsync(shiftId);
    }
  };

  // ── Submit & generate X-Read ───────────────────────────────────────────────
  const handleSubmit = async () => {
    if (form.actualCashCounted === 0) {
      const yes = window.confirm('Actual Cash Counted is ZMW 0. Continue?');
      if (!yes) return;
    }

    setSubmitting(true);
    try {
      await ensureShiftClosed();

      const xread: XReadReport = {
        shiftId,
        shiftType: form.shiftType,
        generatedAt: new Date().toISOString(),
        stationName: 'Maestro Station',
        cashup: { ...form, status: 'submitted' },
        totalSales,
        expectedCash,
        cashVariance,
        petrolUsed,
        dieselUsed,
      };

      saveXRead(shiftId, xread);
      saveDraft(shiftId, { ...form, status: 'submitted' });
      setXreadExists(true);

      // If night shift → also build Day End Report
      if (form.shiftType === 'night') {
        buildDayEndReport(xread);
      }

      notifications.show({
        color: 'green',
        title: form.shiftType === 'night' ? 'Z-Read Generated' : 'X-Read Generated',
        message: form.shiftType === 'night'
          ? 'Night shift closed. Day End Report is ready.'
          : 'X-Read saved. Navigate to X-Read Report to view/print.',
      });

      navigate(paths.shiftXRead(shiftId));
    } catch (e) {
      notifications.show({ color: 'red', title: 'Submit Failed', message: e instanceof Error ? e.message : 'Unknown error' });
    } finally {
      setSubmitting(false);
    }
  };

  // ── Build Day End Report from today's X-Reads ──────────────────────────────
  const buildDayEndReport = (nightXread: XReadReport) => {
    const date = todayKey();
    // Look for today's day-shift X-Read across all localStorage entries
    let dayXread: XReadReport | null = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('maestro_xread_')) {
        try {
          const r = JSON.parse(localStorage.getItem(key) ?? '{}') as XReadReport;
          if (
            r.shiftType === 'day' &&
            r.generatedAt?.startsWith(date)
          ) {
            dayXread = r;
            break;
          }
        } catch {
          // ignore
        }
      }
    }

    const combined = {
      totalSales: (dayXread?.totalSales ?? 0) + nightXread.totalSales,
      cashSales: (dayXread?.cashup.cashSales ?? 0) + nightXread.cashup.cashSales,
      cardSales: (dayXread?.cashup.cardSales ?? 0) + nightXread.cashup.cardSales,
      mobileMoney: (dayXread?.cashup.mobileMoney ?? 0) + nightXread.cashup.mobileMoney,
      creditSales: (dayXread?.cashup.creditSales ?? 0) + nightXread.cashup.creditSales,
      lubricantSales: (dayXread?.cashup.lubricantSales ?? 0) + nightXread.cashup.lubricantSales,
      shopSales: (dayXread?.cashup.shopSales ?? 0) + nightXread.cashup.shopSales,
      cashPaidOuts: (dayXread?.cashup.cashPaidOuts ?? 0) + nightXread.cashup.cashPaidOuts,
      expectedCash: (dayXread?.expectedCash ?? 0) + nightXread.expectedCash,
      actualCash:
        (dayXread?.cashup.actualCashCounted ?? 0) + nightXread.cashup.actualCashCounted,
      cashVariance: (dayXread?.cashVariance ?? 0) + nightXread.cashVariance,
      petrolUsed: (dayXread?.petrolUsed ?? 0) + nightXread.petrolUsed,
      dieselUsed: (dayXread?.dieselUsed ?? 0) + nightXread.dieselUsed,
    };

    const dayEnd: DayEndReport = {
      date,
      generatedAt: new Date().toISOString(),
      dayShift: dayXread,
      nightShift: nightXread,
      combined,
    };
    saveDayEnd(date, dayEnd);
    notifications.show({
      color: 'violet',
      title: 'Day End Report Ready',
      message: `Day End Report for ${date} has been generated.`,
    });
  };

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loadingShift) {
    return (
      <Screen title="Shift Cashup">
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <Screen
      title="Shift End — Cashup"
      actions={
        <Group gap="sm">
          <Button
            variant="subtle"
            leftSection={<IconArrowLeft size={16} />}
            onClick={() => navigate(paths.stationShifts)}
          >
            Back
          </Button>

          {hasDraft && !draftLoaded && (
            <Button
              variant="light"
              color="blue"
              leftSection={<IconFileDownload size={16} />}
              onClick={handleLoadDraft}
            >
              Load Draft
            </Button>
          )}

          <Button
            variant="light"
            color="teal"
            leftSection={<IconDeviceFloppy size={16} />}
            onClick={handleSaveDraft}
            loading={savingDraft}
          >
            Save as Draft
          </Button>

          {xreadExists && (
            <Button
              variant="light"
              color="violet"
              leftSection={<IconFileReport size={16} />}
              onClick={() => navigate(paths.shiftXRead(shiftId))}
            >
              View X-Read
            </Button>
          )}

          <Button
            leftSection={<IconZoomCheck size={16} />}
            color={form.shiftType === 'night' ? 'violet' : 'green'}
            onClick={handleSubmit}
            loading={submitting}
          >
            {form.shiftType === 'night' ? 'Submit & Z-Read' : 'Submit & X-Read'}
          </Button>
        </Group>
      }
    >
      <Stack gap="md">

        {/* ── Shift Header ── */}
        {shift && (
          <Paper withBorder radius="md" p="md">
            <Group justify="space-between" wrap="wrap">
              <Stack gap={2}>
                <Text size="xs" c="dimmed">Shift ID</Text>
                <Text size="xs" ff="monospace">{shift.id}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed">Started</Text>
                <Text fw={600}>{new Date(shift.start_datetime).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed">Status</Text>
                <Badge
                  color={shift.status === 'open' ? 'blue' : shift.status === 'closed' ? 'orange' : 'green'}
                  variant="light"
                >
                  {shift.status.toUpperCase()}
                </Badge>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed">Shift Type</Text>
                <SegmentedControl
                  size="xs"
                  value={form.shiftType}
                  onChange={(v) => setField('shiftType', v as 'day' | 'night')}
                  data={[
                    { label: '☀️ Day Shift', value: 'day' },
                    { label: '🌙 Night Shift', value: 'night' },
                  ]}
                />
              </Stack>
            </Group>
          </Paper>
        )}

        {draftLoaded && (
          <Alert color="blue" title="Draft Loaded" icon={<IconFileDownload size={16} />}>
            Cashup draft loaded from previous save. Review the figures and enter Actual Cash Counted, then submit.
          </Alert>
        )}

        {/* ── Two-column layout ── */}
        <Group align="flex-start" grow wrap="wrap" gap="md">

          {/* ── Left: Cash Summary ── */}
          <Paper withBorder radius="md" p="md" style={{ flex: 1, minWidth: 340 }}>
            <Title order={5} mb="sm">Cash Summary</Title>

            <Stack gap="xs">
              <NumberInput
                label="Opening Cash Float"
                prefix="ZMW "
                value={form.openingCashFloat}
                onChange={(v) => setField('openingCashFloat', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider label="Sales by Payment Type" labelPosition="center" my={4} />

              <NumberInput
                label="Cash Sales"
                prefix="K "
                value={form.cashSales}
                onChange={(v) => setField('cashSales', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />
              <NumberInput
                label="Card Sales"
                prefix="ZMW "
                value={form.cardSales}
                onChange={(v) => setField('cardSales', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />
              <NumberInput
                label="Mobile Money"
                prefix="ZMW "
                value={form.mobileMoney}
                onChange={(v) => setField('mobileMoney', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />
              <NumberInput
                label="Credit Sales"
                prefix="ZMW "
                value={form.creditSales}
                onChange={(v) => setField('creditSales', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />
              <NumberInput
                label="Lubricant Sales"
                prefix="ZMW "
                value={form.lubricantSales}
                onChange={(v) => setField('lubricantSales', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />
              <NumberInput
                label="Shop Sales"
                prefix="ZMW "
                value={form.shopSales}
                onChange={(v) => setField('shopSales', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider my={4} />

              <SummaryRow label="Total Sales" value={fmt(totalSales)} highlight />

              <NumberInput
                label="Cash Paid Outs"
                prefix="ZMW "
                value={form.cashPaidOuts}
                onChange={(v) => setField('cashPaidOuts', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider my={4} />

              <SummaryRow label="Expected Cash" value={fmt(expectedCash)} highlight />

              <NumberInput
                label="Actual Cash Counted"
                prefix="ZMW "
                value={form.actualCashCounted}
                onChange={(v) => setField('actualCashCounted', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider my={4} />

              <SummaryRow
                label="Cash Variance"
                value={fmt(cashVariance)}
                highlight
                color={cashVariance < 0 ? 'red' : cashVariance > 0 ? 'orange' : 'green'}
              />
            </Stack>
          </Paper>

          {/* ── Right: Tank Dip + Notes ── */}
          <Stack gap="md" style={{ flex: 1, minWidth: 300 }}>

            {/* Tank Dip */}
            <Paper withBorder radius="md" p="md">
              <Title order={5} mb="sm">Tank Dip Readings (Litres)</Title>

              <Stack gap="md">
                <Box>
                  <Text fw={600} size="sm" mb={6} c="blue">⛽ Petrol</Text>
                  <Group grow>
                    <NumberInput
                      label="Opening Dip"
                      suffix=" L"
                      value={form.tankDip.petrol.opening}
                      onChange={(v) => setTankDip('petrol', 'opening', Number(v) || 0)}
                      min={0}
                      decimalScale={0}
                      thousandSeparator=","
                    />
                    <NumberInput
                      label="Closing Dip"
                      suffix=" L"
                      value={form.tankDip.petrol.closing}
                      onChange={(v) => setTankDip('petrol', 'closing', Number(v) || 0)}
                      min={0}
                      decimalScale={0}
                      thousandSeparator=","
                    />
                  </Group>
                  <Text size="xs" c="dimmed" mt={4}>
                    Petrol Used: <strong>{petrolUsed.toLocaleString()} L</strong>
                    {petrolUsed < 0 && <span style={{ color: 'red' }}> (closing &gt; opening — check readings)</span>}
                  </Text>
                </Box>

                <Divider />

                <Box>
                  <Text fw={600} size="sm" mb={6} c="orange">🛢 Diesel</Text>
                  <Group grow>
                    <NumberInput
                      label="Opening Dip"
                      suffix=" L"
                      value={form.tankDip.diesel.opening}
                      onChange={(v) => setTankDip('diesel', 'opening', Number(v) || 0)}
                      min={0}
                      decimalScale={0}
                      thousandSeparator=","
                    />
                    <NumberInput
                      label="Closing Dip"
                      suffix=" L"
                      value={form.tankDip.diesel.closing}
                      onChange={(v) => setTankDip('diesel', 'closing', Number(v) || 0)}
                      min={0}
                      decimalScale={0}
                      thousandSeparator=","
                    />
                  </Group>
                  <Text size="xs" c="dimmed" mt={4}>
                    Diesel Used: <strong>{dieselUsed.toLocaleString()} L</strong>
                    {dieselUsed < 0 && <span style={{ color: 'red' }}> (closing &gt; opening — check readings)</span>}
                  </Text>
                </Box>
              </Stack>
            </Paper>

            {/* Quick summary card */}
            <Paper withBorder radius="md" p="md" bg={cashVariance < -100 ? 'red.0' : cashVariance === 0 ? 'gray.0' : 'orange.0'}>
              <Title order={6} mb="xs">Quick Summary</Title>
              <Stack gap={4}>
                <SummaryRow label="Opening Float" value={fmt(form.openingCashFloat)} />
                <SummaryRow label="Total Sales" value={fmt(totalSales)} />
                <SummaryRow label="Expected Cash" value={fmt(expectedCash)} />
                <SummaryRow label="Actual Cash" value={fmt(form.actualCashCounted)} />
                <Divider />
                <SummaryRow
                  label="Variance"
                  value={fmt(cashVariance)}
                  color={cashVariance < 0 ? 'red' : cashVariance > 0 ? 'orange' : 'green'}
                  highlight
                />
              </Stack>
            </Paper>

            {form.shiftType === 'night' && (
              <Alert
                icon={<IconMoon size={16} />}
                color="violet"
                title="Night Shift — Z-Read"
              >
                Submitting this shift will generate a Z-Read and combine with today's Day Shift in the Day End Report.
              </Alert>
            )}
          </Stack>
        </Group>

      </Stack>
    </Screen>
  );
}

// ─── Helper component ─────────────────────────────────────────────────────────

function SummaryRow({
  label,
  value,
  highlight = false,
  color,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  color?: string;
}) {
  return (
    <Group justify="space-between" py={2}>
      <Text size="sm" c="dimmed">{label}</Text>
      <Text
        fw={highlight ? 700 : 500}
        size={highlight ? 'md' : 'sm'}
        c={color ?? undefined}
      >
        {value}
      </Text>
    </Group>
  );
}
