/**
 * DayEndReportScreen — Z-Read / Day-End bundle combining Day + Night shifts.
 *
 * Loaded from localStorage using the date key.
 * Shows both shift summaries side-by-side and combined totals.
 * Fully printable.
 */

import type { ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Paper, Stack, Group, Text, Button, Divider, Badge, Alert,
  Title, Table, SimpleGrid, Box,
} from '@mantine/core';
import {
  IconPrinter, IconArrowLeft, IconSun, IconMoon, IconBuildingStore,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { paths } from '@/routes/paths';
import type { DayEndReport, XReadReport } from './ShiftCashupScreen';

// ─── Load helper ─────────────────────────────────────────────────────────────

function loadDayEnd(date: string): DayEndReport | null {
  try {
    const raw = localStorage.getItem(`maestro_dayend_${date}`);
    return raw ? (JSON.parse(raw) as DayEndReport) : null;
  } catch {
    return null;
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  return `${sign}K ${abs.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-ZM', { dateStyle: 'full', timeStyle: 'medium' });
  } catch {
    return iso;
  }
}

function fmtShortDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-ZM', { dateStyle: 'long' });
  } catch {
    return dateStr;
  }
}

// ─── Shift summary mini-table ─────────────────────────────────────────────────

function ShiftSummaryPanel({ xread, label, icon }: { xread: XReadReport; label: string; icon: ReactNode }) {
  const c = xread.cashup;
  return (
    <Paper withBorder radius="md" p="md">
      <Group mb="sm" gap="xs">
        {icon}
        <Title order={5}>{label}</Title>
        <Badge variant="light" size="sm">X-Read</Badge>
      </Group>
      <Table>
        <Table.Tbody>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Opening Float</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.openingCashFloat)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Cash Sales</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.cashSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Card Sales</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.cardSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Mobile Money</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.mobileMoney)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Credit Sales</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.creditSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Lubricant Sales</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.lubricantSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Shop Sales</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.shopSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><Divider my={2} /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" fw={700}>Total Sales</Text></Table.Td><Table.Td ta="right"><Text size="xs" fw={700}>{fmt(xread.totalSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Cash Paid Outs</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.cashPaidOuts)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" fw={700}>Expected Cash</Text></Table.Td><Table.Td ta="right"><Text size="xs" fw={700}>{fmt(xread.expectedCash)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">Actual Cash</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.actualCashCounted)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><Divider my={2} /></Table.Td></Table.Tr>
          <Table.Tr>
            <Table.Td><Text size="xs" fw={700}>Variance</Text></Table.Td>
            <Table.Td ta="right">
              <Text size="xs" fw={700} c={xread.cashVariance < 0 ? 'red' : xread.cashVariance > 0 ? 'orange' : 'green'}>
                {fmt(xread.cashVariance)}
              </Text>
            </Table.Td>
          </Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><Divider my={2} /></Table.Td></Table.Tr>
          <Table.Tr>
            <Table.Td><Text size="xs" c="blue">⛽ Petrol Used</Text></Table.Td>
            <Table.Td ta="right"><Text size="xs">{xread.petrolUsed.toLocaleString()} L</Text></Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td><Text size="xs" c="orange">🛢 Diesel Used</Text></Table.Td>
            <Table.Td ta="right"><Text size="xs">{xread.dieselUsed.toLocaleString()} L</Text></Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
    </Paper>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export function DayEndReportScreen() {
  const { date = '' } = useParams<{ date: string }>();
  const navigate = useNavigate();

  const report = loadDayEnd(date);

  if (!report) {
    return (
      <Screen title="Day End Report (Z-Read)">
        <Alert color="orange" title="No Day End Report">
          No Day End Report found for {date || 'today'}. It will be generated automatically after the Night Shift is submitted.
        </Alert>
        <Button mt="md" variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
          Back to Shifts
        </Button>
      </Screen>
    );
  }

  const comb = report.combined;
  const overallVariance = comb.cashVariance;

  return (
    <Screen
      title="Day End Report — Z-Read"
      actions={
        <Group gap="sm">
          <Button variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
            Back
          </Button>
          <Button leftSection={<IconPrinter size={16} />} onClick={() => window.print()}>
            Print Z-Read
          </Button>
        </Group>
      }
    >
      <Stack gap="md" id="dayend-printable">

        {/* ── Report Header ── */}
        <Paper withBorder radius="md" p="md" bg="dark.7">
          <Group justify="space-between" align="center" wrap="wrap">
            <Stack gap={2}>
              <Title order={3} c="white">Z-READ — DAY END REPORT</Title>
              <Text size="sm" c="gray.4">{fmtShortDate(report.date)}</Text>
              <Text size="xs" c="gray.5">Generated: {fmtDate(report.generatedAt)}</Text>
            </Stack>
            <Badge size="xl" color="violet" leftSection={<IconBuildingStore size={14} />}>
              Z-READ
            </Badge>
          </Group>
        </Paper>

        {/* ── Individual Shift Summaries ── */}
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          {report.dayShift ? (
            <ShiftSummaryPanel
              xread={report.dayShift}
              label="Day Shift"
              icon={<IconSun size={18} color="var(--mantine-color-yellow-6)" />}
            />
          ) : (
            <Paper withBorder radius="md" p="md">
              <Group gap="xs" mb="sm">
                <IconSun size={18} color="var(--mantine-color-yellow-6)" />
                <Title order={5}>Day Shift</Title>
              </Group>
              <Text size="sm" c="dimmed">No day shift X-Read found for today.</Text>
            </Paper>
          )}

          {report.nightShift ? (
            <ShiftSummaryPanel
              xread={report.nightShift}
              label="Night Shift"
              icon={<IconMoon size={18} color="var(--mantine-color-indigo-6)" />}
            />
          ) : (
            <Paper withBorder radius="md" p="md">
              <Group gap="xs" mb="sm">
                <IconMoon size={18} color="var(--mantine-color-indigo-6)" />
                <Title order={5}>Night Shift</Title>
              </Group>
              <Text size="sm" c="dimmed">No night shift X-Read found for today.</Text>
            </Paper>
          )}
        </SimpleGrid>

        {/* ── Combined Totals ── */}
        <Paper withBorder radius="md" p="md" style={{ borderColor: 'var(--mantine-color-violet-6)', borderWidth: 2 }}>
          <Title order={4} mb="md">Combined Day Totals</Title>
          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md" mb="md">
            <CombinedKpi label="Total Sales" value={fmt(comb.totalSales)} color="blue" />
            <CombinedKpi label="Cash Sales" value={fmt(comb.cashSales)} color="teal" />
            <CombinedKpi label="Expected Cash" value={fmt(comb.expectedCash)} color="indigo" />
            <CombinedKpi
              label="Cash Variance"
              value={fmt(overallVariance)}
              color={overallVariance < 0 ? 'red' : overallVariance > 0 ? 'orange' : 'green'}
            />
          </SimpleGrid>

          <Table>
            <Table.Tbody>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Cash Sales</Text></Table.Td><Table.Td ta="right">{fmt(comb.cashSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Card Sales</Text></Table.Td><Table.Td ta="right">{fmt(comb.cardSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Mobile Money</Text></Table.Td><Table.Td ta="right">{fmt(comb.mobileMoney)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Credit Sales</Text></Table.Td><Table.Td ta="right">{fmt(comb.creditSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Lubricant Sales</Text></Table.Td><Table.Td ta="right">{fmt(comb.lubricantSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Shop Sales</Text></Table.Td><Table.Td ta="right">{fmt(comb.shopSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" fw={700}>Total Sales</Text></Table.Td><Table.Td ta="right"><Text fw={700}>{fmt(comb.totalSales)}</Text></Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Cash Paid Outs</Text></Table.Td><Table.Td ta="right">{fmt(comb.cashPaidOuts)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" fw={700}>Expected Cash</Text></Table.Td><Table.Td ta="right"><Text fw={700}>{fmt(comb.expectedCash)}</Text></Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">Actual Cash Counted</Text></Table.Td><Table.Td ta="right">{fmt(comb.actualCash)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
              <Table.Tr>
                <Table.Td><Text size="sm" fw={700}>Overall Variance</Text></Table.Td>
                <Table.Td ta="right">
                  <Text fw={700} c={overallVariance < 0 ? 'red' : overallVariance > 0 ? 'orange' : 'green'}>
                    {fmt(overallVariance)}
                  </Text>
                </Table.Td>
              </Table.Tr>
              <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
              <Table.Tr>
                <Table.Td><Text size="sm" c="blue">⛽ Total Petrol Used</Text></Table.Td>
                <Table.Td ta="right"><Text fw={600}>{comb.petrolUsed.toLocaleString()} L</Text></Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Td><Text size="sm" c="orange">🛢 Total Diesel Used</Text></Table.Td>
                <Table.Td ta="right"><Text fw={600}>{comb.dieselUsed.toLocaleString()} L</Text></Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </Table>
        </Paper>

        {/* ── Variance Alert ── */}
        {Math.abs(overallVariance) > 0 && (
          <Alert
            color={overallVariance < 0 ? 'red' : 'orange'}
            title={`Overall Day ${overallVariance < 0 ? 'Shortage' : 'Surplus'}: ${fmt(overallVariance)}`}
          >
            {overallVariance < 0
              ? `The station is SHORT by ${fmt(Math.abs(overallVariance))} for the day. Management review required.`
              : `The station has an EXCESS of ${fmt(overallVariance)} for the day. Verify with supervisor.`}
          </Alert>
        )}

        {/* ── Footer ── */}
        <Paper withBorder radius="md" p="sm" bg="gray.0">
          <Group justify="space-between">
            <Text size="xs" c="dimmed">Maestro-Lite Z-Read / Day End Report</Text>
            <Text size="xs" c="dimmed">Date: {report.date}</Text>
            <Text size="xs" c="dimmed">Printed: {new Date().toLocaleString()}</Text>
          </Group>
        </Paper>

      </Stack>
    </Screen>
  );
}

// ─── KPI mini card ─────────────────────────────────────────────────────────────

function CombinedKpi({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <Paper withBorder radius="md" p="sm" ta="center">
      <Text size="xs" c="dimmed" mb={4}>{label}</Text>
      <Text fw={700} c={color}>{value}</Text>
    </Paper>
  );
}
