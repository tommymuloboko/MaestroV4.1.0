import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useShiftOpeners} from '../model/useShiftOpeners';
import {useShiftLabels} from '../model/useShiftLabels';
import { useClosingTanks } from '../../advancedShift/useClosingTanks';
/**
 * ShiftCashupScreen
 *
 * Manager-facing screen that appears when "End Shift" is clicked.
 * Loads shift financial data from PTS cashups, lets manager:
 *  - Review / edit every payment-type line
 *  - Enter closing dips for each tank
 *  - Save as Draft (localStorage) for later reconciliation
 *  - Load a saved Draft and enter Actual Cash Counted
 *  - Submit → generates and stores an X-Read report
 *  - For the Night Shift, also produce a Z-Read / Day-End bundle
 */

import { PaymentFields, DipFields } from '../../advancedShift/components/ClosingFields';
import { completeDips, completePayments, closingEntries, type Dips } from '../../advancedShift/closingValues';
import { useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Paper, Stack, Group, Text, Button, NumberInput,
  Divider, Badge, Alert, Loader, Center, Title, SegmentedControl,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconDeviceFloppy, IconFileReport, IconZoomCheck,
  IconArrowLeft, IconFileDownload, IconMoon,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import {useCalibration} from '../../calibration/CalibrationScreen'
import {lookup,calibrated} from '../../calibration/engine'
import {numeric} from '../../calibration/files'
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

  moneySold?: number;
  dips?: Dips;
  closingTanks?: ReturnType<typeof closingEntries>;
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
  return `${sign}${stationCurrency.symbol} ${abs.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
    openingCashFloat: 0,
    cashSales: 0,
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
  useUiLanguage();
  const { id: shiftId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: shiftData, isLoading: loadingShift } = useStationShift(shiftId);
  const { data: cashupsData } = useShiftCashups(shiftId);
  const closeShiftMut = useCloseShift();

  const source = useClosingTanks();
  const [edited, setEdited] = useState(false);
  const label=useShiftLabels();
  const shift = shiftData?.shift;
  const openedBy=useShiftOpeners(shift?[shift]:[]);

  // ── State ──────────────────────────────────────────────────────────────────
  const [draftForm, setForm] = useState<CashupDraft>(() => buildDefaultDraft(shiftId));
  const [hasDraft, setHasDraft] = useState(()=>!!loadDraft(shiftId));
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [xreadExists, setXreadExists] = useState(()=>!!loadXRead(shiftId));
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  // Keep live payment totals until the operator edits a payment or recalls a draft.
  const totals = cashupsData?.totals;
  const form = edited || !totals ? draftForm : {
    ...draftForm,
    cashSales: totals.total_cash ?? draftForm.cashSales,
    cardSales: totals.total_card ?? draftForm.cardSales,
    mobileMoney: totals.total_mobile ?? draftForm.mobileMoney,
    creditSales: totals.total_debtor ?? draftForm.creditSales,
  };

  // ── Computed values ────────────────────────────────────────────────────────
  const totalSales =
    form.cashSales + form.cardSales + form.mobileMoney +
    form.creditSales + form.lubricantSales + form.shopSales;

  const expectedCash = form.openingCashFloat + form.cashSales - form.cashPaidOuts;
  const cashVariance = form.actualCashCounted - expectedCash;

  const closingVolume = (grade: RegExp) => source.tanks
    .filter(t => grade.test(t.fuelType))
    .reduce((sum,t) => sum + (form.dips?.[t.id]?.litres ?? 0), 0);

  const setField = useCallback(
    <K extends keyof CashupDraft>(key: K, value: CashupDraft[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const charts=useCalibration()
  const [openingInput,setOpeningInput]=useState<Record<string,string>>({})
  const openingRows=charts.data?.tanks.map(t=>{
    const c=calibrated(t),input=openingInput[t.id]??String(c.initial??'')
    return {id:t.id,grade:t.grade,number:t.number,version:c.version,input,litres:lookup(c,numeric(input))?.litres}
  })??[]
  const openingVolume=(grade:RegExp)=>openingRows.filter(t=>grade.test(t.grade)).reduce((a,t)=>a+(t.litres??0),0)
  const handleLoadDraft = () => {
    const draft = loadDraft(shiftId);
    if (draft) {
      setEdited(true);
      setForm(draft);
      setDraftLoaded(true);
      notifications.show({ color: 'blue', title: uiText('ui.Draft_Loaded'), message: uiText('ui.Previous_cashup_draft_has_been_loaded') });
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
    notifications.show({ color: 'teal', title: uiText('ui.Saved_as_Draft'), message: uiText('ui.Cashup_saved_You_can_recall_it_after_attendant_reconciliation') });
  };

  // ── Close shift via API if still open ─────────────────────────────────────
  const ensureShiftClosed = async () => {
    if (shift?.status === 'open') {
      await closeShiftMut.mutateAsync(shiftId);
    }
  };

  // ── Submit & generate X-Read ───────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!openingRows.length||openingRows.some(r=>r.litres==null)||!completePayments(form) || !completeDips(source.tanks, form.dips ?? {})) {
      notifications.show({color:'orange',message:uiText('ui.Enter_Money_Sold_payments_and_all_tank_closing_dips_before_submi')});
      return;
    }
    if (form.actualCashCounted === 0) {
      const yes = window.confirm(`Actual Cash Counted is ${stationCurrency.code} 0. Continue?`);
      if (!yes) return;
    }

    setSubmitting(true);
    try {
      const captured = {
        ...form, openingRows, closingTanks: closingEntries(source.tanks, form.dips ?? {}),
        tankDip: {
          petrol: {...form.tankDip.petrol, opening:openingVolume(/petrol|unleaded|gasoline/i),closing: closingVolume(/petrol|unleaded|gasoline/i)},
          diesel: {...form.tankDip.diesel, opening:openingVolume(/diesel|gasoil/i),closing: closingVolume(/diesel|gasoil/i)},
        },
      };
      saveDraft(shiftId, {...captured, status:'draft'});
      await ensureShiftClosed();

      const xread: XReadReport = {
        shiftId,
        shiftType: form.shiftType,
        generatedAt: new Date().toISOString(),
        stationName: 'Maestro Station',
        cashup: { ...captured, status: 'submitted' },
        totalSales,
        expectedCash,
        cashVariance,
        petrolUsed: captured.tankDip.petrol.opening - captured.tankDip.petrol.closing,
        dieselUsed: captured.tankDip.diesel.opening - captured.tankDip.diesel.closing,
      };

      saveXRead(shiftId, xread);
      saveDraft(shiftId, { ...captured, status: 'submitted' });
      setXreadExists(true);

      // If night shift → also build Day End Report
      if (form.shiftType === 'night') {
        buildDayEndReport(xread);
      }

      notifications.show({
        color: 'green',
        title: form.shiftType === 'night' ? uiText('ui.Z_Read_Generated') : uiText('ui.X_Read_Generated'),
        message: form.shiftType === 'night'
          ? uiText('ui.Night_shift_closed_Day_End_Report_is_ready')
          : uiText('ui.X_Read_saved_Navigate_to_X_Read_Report_to_view_print'),
      });

      navigate(paths.shiftXRead(shiftId));
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('ui.Submit_Failed'), message: e instanceof Error ? e.message : uiText('common.unknownError') });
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
      title: uiText('ui.Day_End_Report_Ready'),
      message: `Day End Report for ${date} has been generated.`,
    });
  };

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loadingShift) {
    return (
      <Screen title={uiText('ui.Shift_Cashup')}>
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <Screen
      title={uiText('ui.Shift_End_Cashup')}
      actions={
        <Group gap="sm">
          <Button
            variant="subtle"
            leftSection={<IconArrowLeft size={16} />}
            onClick={() => navigate(paths.stationShifts)}
          >{uiText('common.back')}</Button>

          {hasDraft && !draftLoaded && (
            <Button
              variant="light"
              color="blue"
              leftSection={<IconFileDownload size={16} />}
              onClick={handleLoadDraft}
            >{uiText('ui.Load_Draft')}</Button>
          )}

          <Button
            variant="light"
            color="teal"
            leftSection={<IconDeviceFloppy size={16} />}
            onClick={handleSaveDraft}
            loading={savingDraft}
          >{uiText('ui.Save_as_Draft')}</Button>

          {xreadExists && (
            <Button
              variant="light"
              color="violet"
              leftSection={<IconFileReport size={16} />}
              onClick={() => navigate(paths.shiftXRead(shiftId))}
            >{uiText('ui.View_X_Read')}</Button>
          )}

          <Button
            leftSection={<IconZoomCheck size={16} />}
            color={form.shiftType === 'night' ? 'violet' : 'green'}
            onClick={handleSubmit}
            loading={submitting}
          >
            {form.shiftType === 'night' ? uiText('ui.Submit_Z_Read') : uiText('ui.Submit_X_Read')}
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
                <Text size="xs" c="dimmed">{uiText('ui.Shift_ID')}</Text>
                <Text size="xs" ff="monospace">{label(shift.id)}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed">{uiText('ui.Shift_opened_by')}</Text><Text fw={600}>{openedBy(shift)}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed">{uiText('manageShifts.started')}</Text>
                <Text fw={600}>{new Date(shift.start_datetime).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed">{uiText('settings.attendantsPanel.colStatus')}</Text>
                <Badge
                  color={shift.status === 'open' ? 'blue' : shift.status === 'closed' ? 'orange' : 'green'}
                  variant="light"
                >
                  {shift.status.toUpperCase()}
                </Badge>
              </Stack>
              <Stack gap={2}>
                <Text size="xs" c="dimmed">{uiText('ui.Shift_Type')}</Text>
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
          <Alert color="blue" title={uiText('ui.Draft_Loaded')} icon={<IconFileDownload size={16} />}>{uiText('ui.Cashup_draft_loaded_from_previous_save_Review_the_figures_and_en')}</Alert>
        )}

        {/* ── Two-column layout ── */}
        <Group align="flex-start" grow wrap="wrap" gap="md">

          {/* ── Left: Cash Summary ── */}
          <Paper withBorder radius="md" p="md" style={{ flex: 1, minWidth: 340 }}>
            <Title order={5} mb="sm">{uiText('ui.Cash_Summary')}</Title>

            <Stack gap="xs">
              <NumberInput
                label={uiText('xReadReport.openingCashFloat')}
                prefix={`${stationCurrency.code} `}
                value={form.openingCashFloat}
                onChange={(v) => setField('openingCashFloat', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider label={uiText('ui.Sales_by_Payment_Type')} labelPosition="center" my={4} />

              <PaymentFields values={form} onChange={(key,value)=>{
                setEdited(true);
                setForm({...form,[key]:key === 'moneySold' ? value : value ?? 0});
              }}/>
              <NumberInput
                label={uiText('dayEndReport.lubricantSales')}
                prefix={`${stationCurrency.code} `}
                value={form.lubricantSales}
                onChange={(v) => setField('lubricantSales', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />
              <NumberInput
                label={uiText('dayEndReport.shopSales')}
                prefix={`${stationCurrency.code} `}
                value={form.shopSales}
                onChange={(v) => setField('shopSales', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider my={4} />

              <SummaryRow label={uiText('monitoring.totalSales')} value={fmt(totalSales)} highlight />

              <NumberInput
                label={uiText('dayEndReport.cashPaidOuts')}
                prefix={`${stationCurrency.code} `}
                value={form.cashPaidOuts}
                onChange={(v) => setField('cashPaidOuts', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider my={4} />

              <SummaryRow label={uiText('banking.colExpectedCash')} value={fmt(expectedCash)} highlight />

              <NumberInput
                label={uiText('xReadReport.actualCashCounted')}
                prefix={`${stationCurrency.code} `}
                value={form.actualCashCounted}
                onChange={(v) => setField('actualCashCounted', Number(v) || 0)}
                min={0}
                decimalScale={2}
                thousandSeparator=","
              />

              <Divider my={4} />

              <SummaryRow
                label={uiText('xReadReport.cashVariance')}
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
              <Stack>
                {openingRows.map(t=><Group grow key={t.id}>
                  <NumberInput label={'Tank '+t.number+' opening dip (mm)'} min={0} value={t.input}
                    onChange={v=>setOpeningInput(prev=>({...prev,[t.id]:String(v)}))}/>
                  <NumberInput label={'Opening (L) · V'+(t.version??'—')} readOnly value={t.litres??''} hideControls/>
                </Group>)}
                <DipFields source={source} dips={form.dips ?? {}} onChange={value=>setField('dips',value)}/>
              </Stack>
            </Paper>

            {/* Quick summary card */}
            <Paper withBorder radius="md" p="md" bg={cashVariance < -100 ? 'red.0' : cashVariance === 0 ? 'gray.0' : 'orange.0'}>
              <Title order={6} mb="xs">{uiText('ui.Quick_Summary')}</Title>
              <Stack gap={4}>
                <SummaryRow label={uiText('dayEndReport.openingFloat')} value={fmt(form.openingCashFloat)} />
                <SummaryRow label={uiText('monitoring.totalSales')} value={fmt(totalSales)} />
                <SummaryRow label={uiText('banking.colExpectedCash')} value={fmt(expectedCash)} />
                <SummaryRow label={uiText('dayEndReport.actualCash')} value={fmt(form.actualCashCounted)} />
                <Divider />
                <SummaryRow
                  label={uiText('dashboard.variance')}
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
                title={uiText('ui.Night_Shift_Z_Read')}
              >{uiText('ui.Submitting_this_shift_will_generate_a_Z_Read_and_combine_with_to')}</Alert>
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
