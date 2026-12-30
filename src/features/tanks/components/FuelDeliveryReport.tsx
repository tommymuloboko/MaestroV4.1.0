import { uiText, useUiLanguage } from '@/lib/i18n';
import { GradeTotals } from '../../reports/components/GradeTotals';
import { gradeTotals,appendTotals } from '../../reports/gradeTotals';
import { useAccess } from '@/features/access/useAccess';
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Paper, Group, Text, Button, Table, Badge, Stack, Loader,
  Center, Select, ThemeIcon, Box, Modal, ScrollArea, Divider,
} from '@mantine/core';
import { IconSearch, IconDatabase, IconTruck, IconDownload, IconPrinter, IconFileTypePdf, IconMail, IconEye } from '@tabler/icons-react';
import { DeliveryInsights } from './DeliveryInsights';
import { productColor } from '../productColor';
import { printHtml } from '@/lib/utils/print';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import type { Tank } from '@/types/tanks';
import type { DateRange } from '@/types/common';
import { getApiService } from '@/lib/api/apiAdapter';
import { formatDateTime } from '@/lib/utils/dates';

// ─── Types ──────────────────────────────────────────────────

import { detectDeliveries, deliveriesForTank, DELIVERY_THRESHOLD_L, type DetectedDelivery } from '../deliveryData';
export type { DetectedDelivery } from '../deliveryData';
// ─── Helpers ────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDate(d: Date, endOfDay = false) {
  const y = d.getFullYear(), m = pad(d.getMonth() + 1), day = pad(d.getDate());
  return `${y}-${m}-${day}T${pad(d.getHours())+':'+pad(d.getMinutes())+(endOfDay?':59':':00')}`;
}

function fmtDuration(minutes: number | null) {
  if (minutes == null) return '—';
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function deliveryTotals(deliveries:DetectedDelivery[]) {
  return gradeTotals(deliveries.map(d=>({fuel_grade:d.fuelGrade,volume:d.volumeDelivered})),'Delivered litres by grade');
}

function buildReportHtml(deliveries: DetectedDelivery[], dateRange: DateRange, tankLabel: string, simulated: boolean) {
  const total = deliveries.reduce((s, d) => s + d.volumeDelivered, 0);
  const rows = deliveries.map((d, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>Tank ${d.tank}</td>
      <td>${d.fuelGrade}</td>
      <td>${new Date(d.startTime).toLocaleString()}</td>
      <td>${new Date(d.endTime).toLocaleString()}</td>
      <td class="num">${d.volumeBefore?.toLocaleString() ?? '—'}</td>
      <td class="num">${d.volumeAfter?.toLocaleString() ?? '—'}</td>
      <td class="num green">+${d.volumeDelivered.toLocaleString()}</td>
      <td class="num">${fmtDuration(d.durationMinutes)}</td>
      <td>${simulated ? 'Sim' : d.source === 'pts-delivery' ? 'PTS-2' : 'Scan'}</td>
    </tr>
  `).join('');

  const period = `${dateRange.start ? new Date(dateRange.start).toLocaleString() : ''} - ${dateRange.end ? new Date(dateRange.end).toLocaleString() : ''}`;

  return `
    <div class="report-print-header">
      <div class="report-print-header-left">
        <h1>Fuel Delivery Report</h1>
        <p>${tankLabel}</p>
      </div>
      <div class="report-print-header-right">
        <div><strong>Period:</strong> ${period}</div>
        <div><strong>Printed:</strong> ${new Date().toLocaleString()}</div>
      </div>
    </div>
    <div class="report-print-kpis" style="grid-template-columns: repeat(2,1fr)">
      <div class="report-print-kpi">
        <div class="report-print-kpi-label">Total Deliveries</div>
        <div class="report-print-kpi-value">${deliveries.length}</div>
      </div>
      <div class="report-print-kpi">
        <div class="report-print-kpi-label">Total Received</div>
        <div class="report-print-kpi-value">${total.toLocaleString()} L</div>
      </div>
    </div>
    <table>
      <thead><tr>
        <th>#</th><th>Tank</th><th>Fuel Grade</th>
        <th>Start Time</th><th>End Time</th>
        <th class="num">Before (L)</th><th class="num">After (L)</th>
        <th class="num">Delivered (L)</th><th class="num">Duration</th><th>Source</th>
      </tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr>
        <td colspan="7" class="bold" style="text-align:right">Total Delivered</td>
        <td class="num green bold">${total.toLocaleString()} L</td>
        <td></td>
      </tr></tfoot>
    </table>
    <table><thead><tr><th>Fuel grade</th><th>Total litres (L)</th></tr></thead><tbody>
      ${deliveryTotals(deliveries)?.grades.map(g=>'<tr><td>'+g.grade.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</td><td>'+g.litres?.toFixed(3)+'</td></tr>').join('')??''}
    </tbody></table>
    <div class="report-print-footer">
      <span>Maestro-Lite - Confidential</span>
      <span>Auto-detected from PTS tank measurements</span>
    </div>
  `;
}

function exportCsv(deliveries: DetectedDelivery[], simulated: boolean) {
  const header = 'Tank,Fuel Grade,Start Time,End Time,Vol Before (L),Vol After (L),Delivered (L),Duration (min),Source\n';
  const rows = deliveries.map((d) =>
    [
      d.tank,
      d.fuelGrade,
      d.startTime,
      d.endTime,
      d.volumeBefore,
      d.volumeAfter,
      d.volumeDelivered,
      d.durationMinutes,
      simulated ? 'Simulator' : d.source === 'pts-delivery' ? 'PTS-2 Report' : 'Measurement Scan',
    ].join(',')
  );
  const blob = new Blob([appendTotals(header + rows.join('\n'),deliveryTotals(deliveries))], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fuel-deliveries-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Component ──────────────────────────────────────────────

interface FuelDeliveryReportProps {
  tanks: Tank[];
  dashboard?: boolean;
  simulated?: boolean;
}

export function FuelDeliveryReport({ tanks, dashboard = false, simulated = false }: FuelDeliveryReportProps) {
  useUiLanguage();
  const {can}=useAccess();
  const startOfDay = useMemo(() => { const d = new Date(); if (dashboard) d.setDate(d.getDate() - 8); d.setHours(0, 0, 0, 0); return d; }, [dashboard]);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [dateRange, setDateRange] = useState<DateRange>({ start: startOfDay, end: endOfDay });
  const [selectedTankId, setSelectedTankId] = useState<string | null>(null);
  const [applied, setApplied] = useState({ dateRange, selectedTankId });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<DetectedDelivery[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [printing, setPrinting] = useState(false);

  const tankOptions = useMemo(
    () =>
      tanks.map((t) => ({
        value: String(t.number),
        label: `${t.name} - ${t.fuelType}`,
      })),
    [tanks]
  );

  const fetchDeliveries = useCallback(async () => {
    if (!dateRange.start || !dateRange.end) return;

    const tanksToQuery = selectedTankId
      ? tanks.filter((t) => String(t.number) === selectedTankId)
      : tanks;

    if (tanksToQuery.length === 0) return;

    setApplied({ dateRange, selectedTankId });
    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const api = simulated ? null : await getApiService();
      const start = fmtDate(dateRange.start!);
      const end = fmtDate(dateRange.end!, true);

      const allDeliveries: DetectedDelivery[] = [];

      await Promise.all(
        tanksToQuery.map(async (tank) => {
          // ── Stage 1: try the dedicated PTS-2 delivery report endpoint ──
          if (!api) {
            for (const event of tank.deliveries ?? []) {
              const time = new Date(event.startTime);
              if (time >= new Date(start) && time <= new Date(end)) {
                allDeliveries.push({ ...event, tank: tank.number, fuelGrade: tank.fuelType,
                  durationMinutes: Math.round((Date.parse(event.endTime) - time.getTime()) / 60000),
                  source: 'pts-delivery' });
              }
            }
            return;
          }
          const ptsDeliveries = deliveriesForTank(await api.getTankDeliveries(tank.number, start, end),tank);

          if (ptsDeliveries.length > 0) {
            allDeliveries.push(...ptsDeliveries);
            return;
          }

          // ── Stage 2: fall back to scanning measurement readings ──
          const measurements = await api.getTankMeasurements(tank.number, start, end);
          // Ensure FuelGradeName is populated
          const enriched = measurements.filter(m => m && Number(m.Tank) === tank.number).map((m) => ({
            ...m,
            FuelGradeName: m.FuelGradeName || tank.fuelType,
          }));
          allDeliveries.push(...detectDeliveries(enriched));
        })
      );

      // Sort newest first
      allDeliveries.sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
      setDeliveries(allDeliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch delivery data');
      setDeliveries([]);
    } finally {
      setLoading(false);
    }
  }, [tanks, selectedTankId, dateRange, simulated]);

  // Auto-fetch when tanks become available
  useEffect(() => {
    if (tanks.length > 0 && !hasSearched) {
      const timer=window.setTimeout(fetchDeliveries, 100);
      return ()=>window.clearTimeout(timer);
    }
  }, [tanks, hasSearched, fetchDeliveries]);

  const totalDelivered = deliveries.reduce((s, d) => s + d.volumeDelivered, 0);

  const tankLabel = applied.selectedTankId
    ? (tankOptions.find((o) => o.value === applied.selectedTankId)?.label ?? `Tank ${applied.selectedTankId}`)
    : 'All Tanks';

  const reportHtml = useMemo(
    () => deliveries.length > 0 ? buildReportHtml(deliveries, applied.dateRange, tankLabel, simulated) : '',
    [deliveries, applied.dateRange, tankLabel, simulated]
  );

  async function handlePrint() {
    setPrinting(true);
    try { await printHtml(reportHtml); } finally { setPrinting(false); }
  }

  function handleEmail() {
    const subject = encodeURIComponent('Fuel Delivery Report');
    const body = encodeURIComponent(
      `Fuel Delivery Report\nPeriod: ${applied.dateRange.start?.toLocaleString()} - ${applied.dateRange.end?.toLocaleString()}\nTank: ${tankLabel}\nDeliveries: ${deliveries.length}\nTotal Received: ${totalDelivered.toLocaleString()} L\n\nPlease see attached CSV for full details.`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`);
  }

  return (
    <>
    <Paper className={dashboard ? "tm-panel delivery-report" : undefined} p="md" radius="md" withBorder>
      {/* Header */}
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <ThemeIcon size={32} radius="md" variant="light" color="orange">
            <IconTruck size={dashboard ? 30 : 16} />
          </ThemeIcon>
          <Stack gap={0}>
            <Text fw={700} size={dashboard ? "lg" : "sm"}>{uiText('reports.fuelDelivery.title')}</Text>
            <Text size="xs" c="dimmed">{uiText('ui.Auto_detected_from_tank_level_readings')}</Text>
          </Stack>
        </Group>
        {(dashboard || deliveries.length > 0) && (
          <Group gap="xs">
            <Button
              size={dashboard ? "sm" : "xs"}
              disabled={loading || !deliveries.length}
              variant={dashboard ? "light" : "light"}
              color={dashboard ? "pink" : "orange"}
              leftSection={<IconEye size={13} />}
              onClick={() => setReportOpen(true)}
            >{uiText('ui.View_Report')}</Button>
            <Button
              size={dashboard ? "sm" : "xs"}
              disabled={loading || !deliveries.length}
              variant={dashboard ? "default" : "subtle"}
              color={dashboard ? "pink" : "gray"}
              hidden={!can('reports.export')} leftSection={<IconDownload size={13} />}
              onClick={() => exportCsv(deliveries, simulated)}
            >
              CSV
            </Button>
          </Group>
        )}
      </Group>

      {/* Filters */}
      <Group className="delivery-filters" align="flex-end" gap="sm" mb="md" wrap="wrap">
        <Select
          label={uiText('common.tank')}
          placeholder={uiText('ui.All_tanks')}
          data={tankOptions}
          value={selectedTankId}
          onChange={setSelectedTankId}
          clearable
          size="sm"
          w={220}
        />
        <DateRangePicker value={dateRange} onChange={setDateRange} label={uiText('common.period')} />
        <Button
          size="sm"
          variant={dashboard ? "filled" : "light"}
          color={dashboard ? "pink" : "orange"}
          disabled={!dateRange.start || !dateRange.end || !tanks.length}
          leftSection={<IconSearch size={14} />}
          onClick={fetchDeliveries}
          loading={loading}
        >{uiText('common.search')}</Button>
      </Group>

      {dashboard && <div className="delivery-totals">
        <IconTruck/><div>{uiText('ui.Deliveries')}<strong>{loading || error ? '-' : deliveries.length}</strong></div>
        <IconDatabase/><div>{uiText('ui.Total_Received')}<strong>{loading || error ? '-' : totalDelivered.toLocaleString('en-US') + ' L'}</strong></div>
      </div>}
      {/* Results */}
      {loading && (
        <Center h={120}>
          <Loader size="md" />
        </Center>
      )}

      {!loading && error && (
        <Text c="red" size="sm">{error}</Text>
      )}

      {!loading && !error && hasSearched && deliveries.length === 0 && (
        <Center py="xl">
          <Stack align="center" gap="xs">
            <IconTruck size={32} color="#cbd5e1" />
            <Text c="dimmed" size="sm">{uiText('ui.No_deliveries_detected_in_this_period')}</Text>
            <Text size="xs" c="dimmed">{uiText('ui.Deliveries_are_detected_when_tank_volume_rises_by')}{DELIVERY_THRESHOLD_L} L</Text>
          </Stack>
        </Center>
      )}

      {!loading && deliveries.length > 0 && (
        <>
          {/* Summary row */}
          {!dashboard && <Group gap="xl" mb="sm" px="xs">
            <Box>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600} style={{ letterSpacing: '0.5px' }}>{uiText('ui.Deliveries')}</Text>
              <Text fw={700} size="lg">{deliveries.length}</Text>
            </Box>
            <Box>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600} style={{ letterSpacing: '0.5px' }}>{uiText('ui.Total_Received')}</Text>
              <Text fw={700} size="lg" c="green">{totalDelivered.toLocaleString()} L</Text>
            </Box>
          </Group>}
          <GradeTotals summary={deliveryTotals(deliveries)}/>
          <div className={dashboard ? "delivery-rows" : undefined}>
          <Table striped={!dashboard} highlightOnHover fz="xs" withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{uiText('common.tank')}</Table.Th>
                <Table.Th>{uiText('settings.fuelPrice.colGrade')}</Table.Th>
                <Table.Th>{uiText('pumpTransactions.colStartTime')}</Table.Th>
                <Table.Th>{uiText('pumpTransactions.colEndTime')}</Table.Th>
                <Table.Th ta="right">{uiText('ui.Before_L')}</Table.Th>
                <Table.Th ta="right">{uiText('ui.After_L')}</Table.Th>
                <Table.Th ta="right">{uiText('tankTrend.colDelivered')}</Table.Th>
                <Table.Th ta="right">{uiText('reports.shiftSummary.duration')}</Table.Th>
                <Table.Th>{uiText('ui.Source')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {deliveries.map((d, i) => (
                <Table.Tr key={i}>
                  <Table.Td>
                    <Badge size="xs" variant="dot" color={dashboard ? productColor(d.fuelGrade) : "blue"}>{uiText('common.tank') + ' '}{d.tank}</Badge>
                  </Table.Td>
                  <Table.Td>{d.fuelGrade}</Table.Td>
                  <Table.Td>{formatDateTime(d.startTime)}</Table.Td>
                  <Table.Td>{formatDateTime(d.endTime)}</Table.Td>
                  <Table.Td ta="right">{d.volumeBefore?.toLocaleString() ?? '—'}</Table.Td>
                  <Table.Td ta="right">{d.volumeAfter?.toLocaleString() ?? '—'}</Table.Td>
                  <Table.Td ta="right">
                    <Text fw={700} c="green">+{d.volumeDelivered.toLocaleString()}</Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    {fmtDuration(d.durationMinutes)}
                  </Table.Td>
                  <Table.Td>
                    <Badge size="xs" variant="light" color={d.source === 'pts-delivery' ? 'teal' : dashboard ? 'violet' : 'gray'}>
                      {simulated ? uiText('ui.Sim') : d.source === 'pts-delivery' ? 'PTS-2' : uiText('ui.Scan')}
                    </Badge>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table></div>
        </>
      )}
    </Paper>
    {dashboard && !loading && !error && hasSearched && <DeliveryInsights
      tanks={tanks.filter(t => !applied.selectedTankId || String(t.number) === applied.selectedTankId)}
      range={applied.dateRange} deliveries={deliveries} />}

      {/* ── Report Viewer Modal ── */}
      <Modal
        opened={reportOpen}
        onClose={() => setReportOpen(false)}
        title={<Text fw={700}>{uiText('reports.fuelDelivery.title')}</Text>}
        size="xl"
        scrollAreaComponent={ScrollArea.Autosize}
      >
        {/* Action bar */}
        <Group mb="md" gap="xs">
          <Button
            size="sm"
            variant="filled"
            color="blue"
            hidden={!can('reports.print')} leftSection={<IconPrinter size={15} />}
            onClick={handlePrint}
            loading={printing}
          >{uiText('common.print')}</Button>
          <Button
            size="sm"
            variant="light"
            color="red"
            hidden={!can('reports.print')} leftSection={<IconFileTypePdf size={15} />}
            onClick={handlePrint}
            loading={printing}
          >{uiText('ui.Save_as_PDF')}</Button>
          <Button
            size="sm"
            variant="light"
            color="teal"
            hidden={!can('reports.export')} leftSection={<IconMail size={15} />}
            onClick={handleEmail}
          >{uiText('attendants.email')}</Button>
          <Button
            size="sm"
            variant="subtle"
            color="gray"
            hidden={!can('reports.export')} leftSection={<IconDownload size={15} />}
            onClick={() => exportCsv(deliveries, simulated)}
          >{uiText('reports.exportCsv')}</Button>
        </Group>

        <Divider mb="md" />

        {/* Preview */}
        <Box
          style={{
            background: '#fff',
            border: '1px solid #e5e7eb',
            borderRadius: 8,
            padding: '24px',
            fontFamily: 'system-ui, sans-serif',
            fontSize: 13,
            color: '#111',
          }}
          dangerouslySetInnerHTML={{ __html: reportHtml }}
        />
      </Modal>
    </>
  );
}
