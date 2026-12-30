import { appendReportTotals } from '../reportLanguage';
import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals } from '../gradeTotals';
/**
 * UntaggedTransactionsReport
 *
 * Shows PTS transactions where Tag is null / empty / "0".
 * These are dispensed volumes with no RFID/tag association -
 * cash/walk-in sales that need manual reconciliation.
 *
 * Data source: same /pts/reports/pump-transactions endpoint used
 * by PumpTotalsReport, filtered client-side on Tag.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table, Text, Loader, Center, Group, Select, Badge, Paper, Stack,
  ThemeIcon, SimpleGrid, Alert, Button,
} from '@mantine/core';
import {
  IconTag, IconTagOff, IconDownload, IconRefresh, IconAlertTriangle,
} from '@tabler/icons-react';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import { ReportKpiCard } from './shared/ReportKpiCard';
import { ReportSectionTitle } from './shared/ReportSectionTitle';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { env } from '@/config/env';
import { getStoredTokens } from '@/lib/storage/secureStore';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

// ─── Types ───────────────────────────────────────────────────

interface PtsTransaction {
  DateTime: string;
  Pump: number;
  Nozzle: number;
  FuelGradeId: number;
  FuelGradeName: string;
  Transaction: number;
  UserId: number;
  Volume: number;
  Amount: number;
  Price: number;
  TotalVolume: number;
  TotalAmount: number;
  DateTimeStart: string;
  TCVolume: number;
  FlowRate: number;
  IsOffline: boolean;
  IsPaid: boolean;
  Tag: string | null;
}

// ─── Constants ───────────────────────────────────────────────

const PUMP_OPTIONS = [
  { value: '0', label: 'All Pumps' },
  ...Array.from({ length: 20 }, (_, i) => ({
    value: String(i + 1),
    label: `Pump ${i + 1}`,
  })),
];

// ─── Helpers ─────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

function fmtApiDate(d: Date, endOfDay = false) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${pad(d.getHours())+':'+pad(d.getMinutes())+(endOfDay?':59':':00')}`;
}

function fmtDisplay(iso: string | null): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('en-ZM', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

function fuelColor(name: string): string {
  const t = name?.toLowerCase() ?? '';
  if (t.includes('diesel')) return 'blue';
  if (t.includes('petrol') || t.includes('gasoline') || t.includes('unleaded')) return 'orange';
  return 'green';
}

function isUntagged(tag: string | null | undefined): boolean {
  return !tag || tag === '0' || tag.trim() === '';
}

// ─── Component ───────────────────────────────────────────────

export function UntaggedTransactionsReport() {
  useUiLanguage();
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [dateRange, setDateRange] = useState<DateRange>({ start: today, end: endOfDay });
  const [pumpFilter, setPumpFilter] = useState('0');
  const [allData, setAllData] = useState<PtsTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Fetch ─────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    if (!dateRange.start || !dateRange.end) return;
    setIsLoading(true);
    setError(null);
    try {
      const url = `${env.apiUrl}/pts/reports/pump-transactions?pump=${pumpFilter}&start=${fmtApiDate(dateRange.start)}&end=${fmtApiDate(dateRange.end, true)}`;
      const tokens = getStoredTokens();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (tokens?.accessToken) headers['Authorization'] = `Bearer ${tokens.accessToken}`;

      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const json = await res.json();
      setAllData(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
      setAllData([]);
    } finally {
      setIsLoading(false);
    }
  }, [dateRange, pumpFilter]);

  useEffect(() => {
    if (dateRange.start && dateRange.end) void fetchData();
  }, [fetchData]);

  // ── Filter to untagged only ────────────────────────────────

  const untagged = useMemo(() => allData.filter((t) => isUntagged(t.Tag)), [allData]);

  // ── KPIs ──────────────────────────────────────────────────

  const kpis = useMemo(() => {
    const totalVolume = untagged.reduce((s, t) => s + t.Volume, 0);
    const totalAmount = untagged.reduce((s, t) => s + t.Amount, 0);
    const taggedCount = allData.filter((t) => !isUntagged(t.Tag)).length;
    const untaggedPct = allData.length > 0
      ? ((untagged.length / allData.length) * 100).toFixed(1)
      : '0.0';
    return { totalVolume, totalAmount, count: untagged.length, taggedCount, untaggedPct };
  }, [untagged, allData]);

  // ── CSV export ────────────────────────────────────────────

  const gradeSummary=gradeTotals(untagged.map(t=>({fuel_grade:t.FuelGradeName,volume:t.Volume,amount:t.Amount})));
  const handleExport = () => {
    const csv = generateCsv(untagged, [
      { header: 'Date/Time', accessor: (t) => fmtDisplay(t.DateTime) },
      { header: 'Pump', accessor: (t) => String(t.Pump) },
      { header: 'Nozzle', accessor: (t) => String(t.Nozzle) },
      { header: 'Fuel Grade', accessor: (t) => t.FuelGradeName },
      { header: 'Transaction #', accessor: (t) => String(t.Transaction) },
      { header: 'Volume (L)', accessor: (t) => t.Volume.toFixed(2) },
      { header: 'Price/L', accessor: (t) => t.Price?.toFixed(4) ?? '' },
      { header: `Amount (${stationCurrency.symbol})`, accessor: (t) => t.Amount.toFixed(2) },
      { header: 'Tag', accessor: (t) => t.Tag ?? '' },
      { header: 'Offline', accessor: (t) => t.IsOffline ? 'Yes' : 'No' },
      { header: 'Paid', accessor: (t) => t.IsPaid ? 'Yes' : 'No' },
    ]);
    downloadCsv(appendReportTotals(csv,gradeSummary), `untagged-transactions-${dateRange.start?.toISOString().split('T')[0] ?? 'report'}.csv`);
  };

  // ── Render ────────────────────────────────────────────────

  return (
    <Stack gap="md">
      {/* ── Filters ── */}
      <Group wrap="wrap" gap="md">
        <DateRangePicker value={dateRange} onChange={setDateRange} />
        <Select
          label={uiText('common.pump')}
          data={PUMP_OPTIONS}
          value={pumpFilter}
          onChange={(v) => setPumpFilter(v ?? '0')}
          w={140}
        />
        <Button
          variant="light"
          leftSection={<IconRefresh size={16} />}
          onClick={fetchData}
          loading={isLoading}
          style={{ alignSelf: 'flex-end' }}
        >{uiText('common.refresh')}</Button>
        <Button
          variant="light"
          color="teal"
          leftSection={<IconDownload size={16} />}
          onClick={handleExport}
          disabled={untagged.length === 0}
          style={{ alignSelf: 'flex-end' }}
        >{uiText('reports.exportCsv')}</Button>
      </Group>

      {error && (
        <Alert color="red" title={uiText('ui.Failed_to_load')} icon={<IconAlertTriangle size={16} />}>
          {error}
        </Alert>
      )}

      {/* ── KPIs ── */}
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md">
        <ReportKpiCard
          icon={<ThemeIcon color="red" variant="light" size="lg"><IconTagOff size={20} /></ThemeIcon>}
          label={uiText('reports.picker.untaggedTransactions')}
          value={String(kpis.count)}
        />
        <ReportKpiCard
          icon={<ThemeIcon color="orange" variant="light" size="lg"><IconTag size={20} /></ThemeIcon>}
          label={uiText('reports.untaggedTransactions.untaggedPct')}
          value={`${kpis.untaggedPct}%`}
          subtext={`of ${allData.length} total`}
        />
        <ReportKpiCard
          icon={<ThemeIcon color="blue" variant="light" size="lg"><IconTag size={20} /></ThemeIcon>}
          label={uiText('ui.Total_Untagged_Volume')}
          value={formatVolume(kpis.totalVolume)}
        />
        <ReportKpiCard
          icon={<ThemeIcon color="violet" variant="light" size="lg"><IconTag size={20} /></ThemeIcon>}
          label={uiText('ui.Total_Untagged_Amount')}
          value={formatMoney(kpis.totalAmount)}
        />
      </SimpleGrid>

      {kpis.count > 0 && (
        <Alert
          color="orange"
          title={`${kpis.count} untagged transaction${kpis.count !== 1 ? 's' : ''} found (${kpis.untaggedPct}% of all transactions)`}
          icon={<IconTagOff size={16} />}
        >{uiText('ui.These_dispensed_volumes_have_no_RFID_tag_association_and_may_rep')}</Alert>
      )}

      {/* ── Table ── */}
      <ReportSectionTitle>{uiText('reports.picker.untaggedTransactions')}</ReportSectionTitle>

      {isLoading ? (
        <Center h={200}><Loader size="lg" /></Center>
      ) : untagged.length === 0 ? (
        <Paper withBorder radius="md" p="xl">
          <Center>
            <Stack align="center" gap="xs">
              <ThemeIcon color="green" variant="light" size={48} radius="xl">
                <IconTag size={28} />
              </ThemeIcon>
              <Text fw={600}>{uiText('ui.No_Untagged_Transactions')}</Text>
              <Text size="sm" c="dimmed">{uiText('ui.All_transactions_in_the_selected_period_have_RFID_tags')}</Text>
            </Stack>
          </Center>
        </Paper>
      ) : (
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          <GradeTotals summary={gradeSummary}/>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{uiText('ui.Date_Time')}</Table.Th>
                <Table.Th>{uiText('common.pump')}</Table.Th>
                <Table.Th>{uiText('reports.pumpTotals.nozzle')}</Table.Th>
                <Table.Th>{uiText('settings.fuelPrice.colGrade')}</Table.Th>
                <Table.Th>{uiText('pumpTransactions.colTxn')}</Table.Th>
                <Table.Th ta="right">{uiText('reports.pumpTotals.volumeL')}</Table.Th>
                <Table.Th ta="right">{uiText('reports.dailySales.pricePerL')}</Table.Th>
                <Table.Th ta="right">{uiText('ui.Amount')}{stationCurrency.symbol})</Table.Th>
                <Table.Th>{uiText('shifts.tag')}</Table.Th>
                <Table.Th>{uiText('pumps.status.offline')}</Table.Th>
                <Table.Th>{uiText('common.paid')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {untagged.map((t, i) => (
                <Table.Tr key={`${t.Pump}-${t.Transaction}-${i}`}>
                  <Table.Td>
                    <Text size="xs">{fmtDisplay(t.DateTime)}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" size="sm">{uiText('common.pump') + ' '}{t.Pump}</Badge>
                  </Table.Td>
                  <Table.Td>{t.Nozzle}</Table.Td>
                  <Table.Td>
                    <Badge color={fuelColor(t.FuelGradeName)} variant="light" size="sm">
                      {t.FuelGradeName}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Text size="xs" ff="monospace">{t.Transaction}</Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    <Text size="sm" fw={500}>{formatVolume(t.Volume)}</Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    <Text size="xs">{t.Price != null ? `${stationCurrency.symbol} ${t.Price.toFixed(4)}` : '-'}</Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    <Text size="sm" fw={600}>{formatMoney(t.Amount)}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge color="red" variant="dot" size="sm">{uiText('ui.No_Tag')}</Badge>
                  </Table.Td>
                  <Table.Td>
                    {t.IsOffline ? <Badge color="yellow" size="xs">{uiText('pumps.status.offline')}</Badge> : <Text size="xs" c="dimmed">-</Text>}
                  </Table.Td>
                  <Table.Td>
                    {t.IsPaid
                      ? <Badge color="green" size="xs">{uiText('common.paid')}</Badge>
                      : <Badge color="red" size="xs">{uiText('common.unpaid')}</Badge>}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
            <Table.Tfoot>
              <Table.Tr>
                <Table.Th colSpan={5} ta="right">{uiText('pos.statements.totals')}</Table.Th>
                <Table.Th ta="right">{formatVolume(kpis.totalVolume)}</Table.Th>
                <Table.Th />
                <Table.Th ta="right">{formatMoney(kpis.totalAmount)}</Table.Th>
                <Table.Th colSpan={3} />
              </Table.Tr>
            </Table.Tfoot>
          </Table>
        </Paper>
      )}
    </Stack>
  );
}
