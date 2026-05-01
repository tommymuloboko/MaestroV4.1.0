/**
 * XReadReportScreen — printable X-Read report for a single shift.
 *
 * Loaded from localStorage after the manager submits a cashup.
 * Shows full financial breakdown + tank dip readings.
 * Manager can print or navigate to the Day End Report.
 */

import { useParams, useNavigate } from 'react-router-dom';
import {
  Paper, Stack, Group, Text, Button, Divider, Badge, Alert,
  Title, Table, Center, Box,
} from '@mantine/core';
import {
  IconPrinter, IconArrowLeft, IconCalendarStats, IconSun, IconMoon,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { paths } from '@/routes/paths';
import type { XReadReport } from './ShiftCashupScreen';

// ─── Load helper ─────────────────────────────────────────────────────────────

function loadXRead(shiftId: string): XReadReport | null {
  try {
    const raw = localStorage.getItem(`maestro_xread_${shiftId}`);
    return raw ? (JSON.parse(raw) as XReadReport) : null;
  } catch {
    return null;
  }
}

// ─── Format helpers ───────────────────────────────────────────────────────────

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

// ─── Row helper ───────────────────────────────────────────────────────────────

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <Table.Tr>
      <Table.Td>
        <Text size="sm" c="dimmed">{label}</Text>
      </Table.Td>
      <Table.Td ta="right">
        <Text size="sm" fw={bold ? 700 : 400}>{value}</Text>
      </Table.Td>
    </Table.Tr>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export function XReadReportScreen() {
  const { id: shiftId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const report = loadXRead(shiftId);

  if (!report) {
    return (
      <Screen title="X-Read Report">
        <Alert color="orange" title="No X-Read Found">
          No X-Read report found for this shift. Please submit the cashup first.
        </Alert>
        <Button mt="md" variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
          Back to Shifts
        </Button>
      </Screen>
    );
  }

  const c = report.cashup;
  const today = report.generatedAt.split('T')[0];

  return (
    <Screen
      title="X-Read Report"
      actions={
        <Group gap="sm">
          <Button variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
            Back
          </Button>
          <Button
            variant="light"
            color="violet"
            leftSection={<IconCalendarStats size={16} />}
            onClick={() => navigate(paths.dayEndReport(today))}
          >
            Day End Report
          </Button>
          <Button
            leftSection={<IconPrinter size={16} />}
            onClick={() => window.print()}
          >
            Print X-Read
          </Button>
        </Group>
      }
    >
      <Stack gap="md" id="xread-printable">

        {/* ── Header ── */}
        <Paper withBorder radius="md" p="md" bg="dark.7">
          <Group justify="space-between" align="center">
            <Stack gap={2}>
              <Title order={3} c="white">X-READ REPORT</Title>
              <Text size="xs" c="gray.4">{report.stationName}</Text>
              <Text size="xs" c="gray.5">Shift ID: {report.shiftId}</Text>
            </Stack>
            <Stack gap={4} align="flex-end">
              <Badge
                size="xl"
                color={c.shiftType === 'day' ? 'yellow' : 'indigo'}
                leftSection={c.shiftType === 'day' ? <IconSun size={14} /> : <IconMoon size={14} />}
              >
                {c.shiftType === 'day' ? 'DAY SHIFT' : 'NIGHT SHIFT'}
              </Badge>
              <Text size="xs" c="gray.4">Generated: {fmtDate(report.generatedAt)}</Text>
            </Stack>
          </Group>
        </Paper>

        <Group align="flex-start" grow wrap="wrap" gap="md">

          {/* ── Financial Summary ── */}
          <Paper withBorder radius="md" p="md" style={{ flex: 1, minWidth: 300 }}>
            <Title order={5} mb="sm">Financial Summary</Title>
            <Table>
              <Table.Tbody>
                <Row label="Opening Cash Float" value={fmt(c.openingCashFloat)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Row label="Cash Sales" value={fmt(c.cashSales)} />
                <Row label="Card Sales" value={fmt(c.cardSales)} />
                <Row label="Mobile Money" value={fmt(c.mobileMoney)} />
                <Row label="Credit Sales" value={fmt(c.creditSales)} />
                <Row label="Lubricant Sales" value={fmt(c.lubricantSales)} />
                <Row label="Shop Sales" value={fmt(c.shopSales)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Row label="Total Sales" value={fmt(report.totalSales)} bold />
                <Row label="Cash Paid Outs" value={fmt(c.cashPaidOuts)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Row label="Expected Cash" value={fmt(report.expectedCash)} bold />
                <Row label="Actual Cash Counted" value={fmt(c.actualCashCounted)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Table.Tr>
                  <Table.Td><Text size="sm" c="dimmed">Cash Variance</Text></Table.Td>
                  <Table.Td ta="right">
                    <Text
                      fw={700}
                      c={report.cashVariance < 0 ? 'red' : report.cashVariance > 0 ? 'orange' : 'green'}
                    >
                      {fmt(report.cashVariance)}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Paper>

          {/* ── Tank Dip ── */}
          <Paper withBorder radius="md" p="md" style={{ flex: 1, minWidth: 280 }}>
            <Title order={5} mb="sm">Tank Dip Readings</Title>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Fuel</Table.Th>
                  <Table.Th ta="right">Opening (L)</Table.Th>
                  <Table.Th ta="right">Closing (L)</Table.Th>
                  <Table.Th ta="right">Used (L)</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td><Text fw={600} c="blue">⛽ Petrol</Text></Table.Td>
                  <Table.Td ta="right">{c.tankDip.petrol.opening.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">{c.tankDip.petrol.closing.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">
                    <Text fw={600}>{report.petrolUsed.toLocaleString()}</Text>
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td><Text fw={600} c="orange">🛢 Diesel</Text></Table.Td>
                  <Table.Td ta="right">{c.tankDip.diesel.opening.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">{c.tankDip.diesel.closing.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">
                    <Text fw={600}>{report.dieselUsed.toLocaleString()}</Text>
                  </Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Paper>
        </Group>

        {/* ── Variance Warning ── */}
        {Math.abs(report.cashVariance) > 0 && (
          <Alert
            color={report.cashVariance < 0 ? 'red' : 'orange'}
            title={`Cash ${report.cashVariance < 0 ? 'Shortage' : 'Surplus'}: ${fmt(report.cashVariance)}`}
          >
            {report.cashVariance < 0
              ? `Cash is SHORT by ${fmt(Math.abs(report.cashVariance))}. Investigate missing funds.`
              : `Cash is OVER by ${fmt(report.cashVariance)}. Verify with supervisor.`}
          </Alert>
        )}

        {/* ── Footer ── */}
        <Paper withBorder radius="md" p="sm" bg="gray.0">
          <Group justify="space-between">
            <Text size="xs" c="dimmed">Maestro-Lite X-Read</Text>
            <Text size="xs" c="dimmed">Shift: {report.shiftId}</Text>
            <Text size="xs" c="dimmed">Printed: {new Date().toLocaleString()}</Text>
          </Group>
        </Paper>

      </Stack>
    </Screen>
  );
}
