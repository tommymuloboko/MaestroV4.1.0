import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Paper, Group, Text, Button, Table, Badge, Stack, Loader,
  Center, Select, ThemeIcon, Box, Modal, ScrollArea, Divider,
} from '@mantine/core';
import { IconRefresh, IconTruck, IconDownload, IconPrinter, IconFileTypePdf, IconMail, IconEye } from '@tabler/icons-react';
import { printHtml } from '@/lib/utils/print';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import type { Tank, PtsTankMeasurement, PtsTankDelivery } from '@/types/tanks';
import type { DateRange } from '@/types/common';
import { getApiService } from '@/lib/api/apiAdapter';
import { formatDateTime } from '@/lib/utils/dates';

// ─── Types ──────────────────────────────────────────────────

export interface DetectedDelivery {
  tank: number;
  fuelGrade: string;
  startTime: string;
  endTime: string;
  volumeBefore: number;
  volumeAfter: number;
  volumeDelivered: number;
  durationMinutes: number;
  source: 'pts-delivery' | 'pts-scan';
}

// ─── Helpers ────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDate(d: Date, endOfDay = false) {
  const y = d.getFullYear(), m = pad(d.getMonth() + 1), day = pad(d.getDate());
  return `${y}-${m}-${day}T${endOfDay ? '23:59:59' : '00:00:00'}`;
}

const DELIVERY_THRESHOLD_L = 200; // min volume rise to count as a delivery

/** Map a PtsTankDelivery row (direct PTS-2 report) to DetectedDelivery */
function mapPtsDelivery(d: PtsTankDelivery, fuelGradeFallback: string): DetectedDelivery {
  const startMs = new Date(d.StartDateTime).getTime();
  const endMs = new Date(d.EndDateTime).getTime();
  return {
    tank: d.Tank,
    fuelGrade: d.FuelGradeName || fuelGradeFallback,
    startTime: d.StartDateTime,
    endTime: d.EndDateTime,
    volumeBefore: d.VolumeStart,
    volumeAfter: d.VolumeEnd,
    volumeDelivered: Math.round(d.VolumeDelivered),
    durationMinutes: Math.round((endMs - startMs) / 60_000),
    source: 'pts-delivery',
  };
}

function detectDeliveries(measurements: PtsTankMeasurement[]): DetectedDelivery[] {
  if (measurements.length < 2) return [];

  const sorted = [...measurements].sort((a, b) => a.DateTime.localeCompare(b.DateTime));
  const deliveries: DetectedDelivery[] = [];

  let i = 0;
  while (i < sorted.length - 1) {
    // Only start a delivery when volume is strictly increasing
    if (sorted[i + 1].ProductVolume > sorted[i].ProductVolume) {
      const delivStart = sorted[i];
      let j = i + 1;
      // Extend the delivery window only while volume keeps increasing
      while (j < sorted.length - 1 && sorted[j + 1].ProductVolume >= sorted[j].ProductVolume) {
        j++;
      }
      const delivEnd = sorted[j];
      const volumeDelivered = delivEnd.ProductVolume - delivStart.ProductVolume;

      if (volumeDelivered >= DELIVERY_THRESHOLD_L) {
        const startMs = new Date(delivStart.DateTime).getTime();
        const endMs = new Date(delivEnd.DateTime).getTime();
        deliveries.push({
          tank: delivStart.Tank,
          fuelGrade: delivStart.FuelGradeName,
          startTime: delivStart.DateTime,
          endTime: delivEnd.DateTime,
          volumeBefore: delivStart.ProductVolume,
          volumeAfter: delivEnd.ProductVolume,
          volumeDelivered: Math.round(volumeDelivered),
          durationMinutes: Math.round((endMs - startMs) / 60_000),
          source: 'pts-scan' as const,
        });
        i = j + 1;
        continue;
      }
    }
    i++;
  }

  return deliveries;
}

function fmtDuration(minutes: number) {
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function buildReportHtml(deliveries: DetectedDelivery[], dateRange: DateRange, tankLabel: string) {
  const total = deliveries.reduce((s, d) => s + d.volumeDelivered, 0);
  const rows = deliveries.map((d, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>Tank ${d.tank}</td>
      <td>${d.fuelGrade}</td>
      <td>${new Date(d.startTime).toLocaleString()}</td>
      <td>${new Date(d.endTime).toLocaleString()}</td>
      <td class="num">${d.volumeBefore.toLocaleString()}</td>
      <td class="num">${d.volumeAfter.toLocaleString()}</td>
      <td class="num green">+${d.volumeDelivered.toLocaleString()}</td>
      <td class="num">${fmtDuration(d.durationMinutes)}</td>
      <td>${d.source === 'pts-delivery' ? 'PTS-2' : 'Scan'}</td>
    </tr>
  `).join('');

  const period = `${dateRange.start ? new Date(dateRange.start).toLocaleDateString() : ''} – ${dateRange.end ? new Date(dateRange.end).toLocaleDateString() : ''}`;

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
    <div class="report-print-footer">
      <span>Maestro-Lite &mdash; Confidential</span>
      <span>Auto-detected from PTS tank measurements</span>
    </div>
  `;
}

function exportCsv(deliveries: DetectedDelivery[]) {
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
      d.source === 'pts-delivery' ? 'PTS-2 Report' : 'Measurement Scan',
    ].join(',')
  );
  const blob = new Blob([header + rows.join('\n')], { type: 'text/csv' });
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
}

export function FuelDeliveryReport({ tanks }: FuelDeliveryReportProps) {
  const startOfDay = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const endOfDay = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; }, []);

  const [dateRange, setDateRange] = useState<DateRange>({ start: startOfDay, end: endOfDay });
  const [selectedTankId, setSelectedTankId] = useState<string | null>(null);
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
        label: `${t.name} — ${t.fuelType}`,
      })),
    [tanks]
  );

  const fetchDeliveries = useCallback(async () => {
    if (!dateRange.start || !dateRange.end) return;

    const tanksToQuery = selectedTankId
      ? tanks.filter((t) => String(t.number) === selectedTankId)
      : tanks;

    if (tanksToQuery.length === 0) return;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const api = await getApiService();
      const start = fmtDate(dateRange.start!);
      const end = fmtDate(dateRange.end!, true);

      const allDeliveries: DetectedDelivery[] = [];

      await Promise.all(
        tanksToQuery.map(async (tank) => {
          // ── Stage 1: try the dedicated PTS-2 delivery report endpoint ──
          const ptsDeliveries = await api.getTankDeliveries(tank.number, start, end);

          if (ptsDeliveries.length > 0) {
            allDeliveries.push(
              ...ptsDeliveries.map((d) => mapPtsDelivery(d, tank.fuelType))
            );
            return;
          }

          // ── Stage 2: fall back to scanning measurement readings ──
          const measurements = await api.getTankMeasurements(tank.number, start, end);
          // Ensure FuelGradeName is populated
          const enriched = measurements.map((m) => ({
            ...m,
            FuelGradeName: m.FuelGradeName || tank.fuelType,
          }));
          allDeliveries.push(...detectDeliveries(enriched));
        })
      );

      // Sort newest first
      allDeliveries.sort((a, b) => b.startTime.localeCompare(a.startTime));
      setDeliveries(allDeliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch delivery data');
      setDeliveries([]);
    } finally {
      setLoading(false);
    }
  }, [tanks, selectedTankId, dateRange]);

  // Auto-fetch when tanks become available
  useEffect(() => {
    if (tanks.length > 0 && !hasSearched) {
      fetchDeliveries();
    }
  }, [tanks, hasSearched, fetchDeliveries]);

  const totalDelivered = deliveries.reduce((s, d) => s + d.volumeDelivered, 0);

  const tankLabel = selectedTankId
    ? (tankOptions.find((o) => o.value === selectedTankId)?.label ?? `Tank ${selectedTankId}`)
    : 'All Tanks';

  const reportHtml = useMemo(
    () => deliveries.length > 0 ? buildReportHtml(deliveries, dateRange, tankLabel) : '',
    [deliveries, dateRange, tankLabel]
  );

  async function handlePrint() {
    setPrinting(true);
    try { await printHtml(reportHtml); } finally { setPrinting(false); }
  }

  function handleEmail() {
    const subject = encodeURIComponent('Fuel Delivery Report');
    const body = encodeURIComponent(
      `Fuel Delivery Report\nPeriod: ${dateRange.start?.toLocaleDateString()} – ${dateRange.end?.toLocaleDateString()}\nTank: ${tankLabel}\nDeliveries: ${deliveries.length}\nTotal Received: ${totalDelivered.toLocaleString()} L\n\nPlease see attached CSV for full details.`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`);
  }

  return (
    <>
    <Paper p="md" radius="md" withBorder>
      {/* Header */}
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <ThemeIcon size={32} radius="md" variant="light" color="orange">
            <IconTruck size={16} />
          </ThemeIcon>
          <Stack gap={0}>
            <Text fw={700} size="sm">Fuel Delivery Report</Text>
            <Text size="xs" c="dimmed">Auto-detected from tank level readings</Text>
          </Stack>
        </Group>
        {deliveries.length > 0 && (
          <Group gap="xs">
            <Button
              size="xs"
              variant="light"
              color="orange"
              leftSection={<IconEye size={13} />}
              onClick={() => setReportOpen(true)}
            >
              View Report
            </Button>
            <Button
              size="xs"
              variant="subtle"
              color="gray"
              leftSection={<IconDownload size={13} />}
              onClick={() => exportCsv(deliveries)}
            >
              CSV
            </Button>
          </Group>
        )}
      </Group>

      {/* Filters */}
      <Group align="flex-end" gap="sm" mb="md" wrap="wrap">
        <Select
          label="Tank"
          placeholder="All tanks"
          data={tankOptions}
          value={selectedTankId}
          onChange={setSelectedTankId}
          clearable
          size="sm"
          w={220}
        />
        <DateRangePicker value={dateRange} onChange={setDateRange} label="Period" />
        <Button
          size="sm"
          variant="light"
          color="orange"
          leftSection={<IconRefresh size={14} />}
          onClick={fetchDeliveries}
          loading={loading}
        >
          Search
        </Button>
      </Group>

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
            <Text c="dimmed" size="sm">No deliveries detected in this period</Text>
            <Text size="xs" c="dimmed">Deliveries are detected when tank volume rises by ≥{DELIVERY_THRESHOLD_L} L</Text>
          </Stack>
        </Center>
      )}

      {!loading && deliveries.length > 0 && (
        <>
          {/* Summary row */}
          <Group gap="xl" mb="sm" px="xs">
            <Box>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600} style={{ letterSpacing: '0.5px' }}>Deliveries</Text>
              <Text fw={700} size="lg">{deliveries.length}</Text>
            </Box>
            <Box>
              <Text size="xs" c="dimmed" tt="uppercase" fw={600} style={{ letterSpacing: '0.5px' }}>Total Received</Text>
              <Text fw={700} size="lg" c="green">{totalDelivered.toLocaleString()} L</Text>
            </Box>
          </Group>

          <Table striped highlightOnHover fz="xs" withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Tank</Table.Th>
                <Table.Th>Fuel Grade</Table.Th>
                <Table.Th>Start Time</Table.Th>
                <Table.Th>End Time</Table.Th>
                <Table.Th ta="right">Before (L)</Table.Th>
                <Table.Th ta="right">After (L)</Table.Th>
                <Table.Th ta="right">Delivered (L)</Table.Th>
                <Table.Th ta="right">Duration</Table.Th>
                <Table.Th>Source</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {deliveries.map((d, i) => (
                <Table.Tr key={i}>
                  <Table.Td>
                    <Badge size="xs" variant="dot" color="blue">Tank {d.tank}</Badge>
                  </Table.Td>
                  <Table.Td>{d.fuelGrade}</Table.Td>
                  <Table.Td>{formatDateTime(d.startTime)}</Table.Td>
                  <Table.Td>{formatDateTime(d.endTime)}</Table.Td>
                  <Table.Td ta="right">{d.volumeBefore.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">{d.volumeAfter.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">
                    <Text fw={700} c="green">+{d.volumeDelivered.toLocaleString()}</Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    {d.durationMinutes < 60
                      ? `${d.durationMinutes} min`
                      : `${Math.floor(d.durationMinutes / 60)}h ${d.durationMinutes % 60}m`}
                  </Table.Td>
                  <Table.Td>
                    <Badge size="xs" variant="light" color={d.source === 'pts-delivery' ? 'teal' : 'gray'}>
                      {d.source === 'pts-delivery' ? 'PTS-2' : 'Scan'}
                    </Badge>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </>
      )}
    </Paper>

      {/* ── Report Viewer Modal ── */}
      <Modal
        opened={reportOpen}
        onClose={() => setReportOpen(false)}
        title={<Text fw={700}>Fuel Delivery Report</Text>}
        size="xl"
        scrollAreaComponent={ScrollArea.Autosize}
      >
        {/* Action bar */}
        <Group mb="md" gap="xs">
          <Button
            size="sm"
            variant="filled"
            color="blue"
            leftSection={<IconPrinter size={15} />}
            onClick={handlePrint}
            loading={printing}
          >
            Print
          </Button>
          <Button
            size="sm"
            variant="light"
            color="red"
            leftSection={<IconFileTypePdf size={15} />}
            onClick={handlePrint}
            loading={printing}
          >
            Save as PDF
          </Button>
          <Button
            size="sm"
            variant="light"
            color="teal"
            leftSection={<IconMail size={15} />}
            onClick={handleEmail}
          >
            Email
          </Button>
          <Button
            size="sm"
            variant="subtle"
            color="gray"
            leftSection={<IconDownload size={15} />}
            onClick={() => exportCsv(deliveries)}
          >
            Export CSV
          </Button>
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
