import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * XReadReportScreen - printable X-Read report for a single shift.
 *
 * Loaded from localStorage after the manager submits a cashup.
 * Shows full financial breakdown + tank dip readings.
 * Manager can print or navigate to the Day End Report.
 */

import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Paper, Stack, Group, Text, Button, Divider, Badge, Alert,
  Title, Table,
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
  return `${sign}${stationCurrency.symbol} ${abs.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
  const { t } = useTranslation();
  const { id: shiftId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const report = loadXRead(shiftId);

  if (!report) {
    return (
      <Screen title={t('xReadReport.title')}>
        <Alert color="orange" title={t('xReadReport.noXRead')}>
          {t('xReadReport.noXReadMsg')}
        </Alert>
        <Button mt="md" variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
          {t('xReadReport.backToShifts')}
        </Button>
      </Screen>
    );
  }

  const c = report.cashup;
  const today = report.generatedAt.split('T')[0];

  return (
    <Screen
      title={t('xReadReport.xReadTitle')}
      actions={
        <Group gap="sm">
          <Button variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
            {t('xReadReport.backToShifts')}
          </Button>
          <Button
            variant="light"
            color="violet"
            leftSection={<IconCalendarStats size={16} />}
            onClick={() => navigate(paths.dayEndReport(today))}
          >
            {t('xReadReport.dayEndReport')}
          </Button>
          <Button
            leftSection={<IconPrinter size={16} />}
            onClick={() => window.print()}
          >
            {t('xReadReport.printXRead')}
          </Button>
        </Group>
      }
    >
      <Stack gap="md" id="xread-printable">

        {/* ── Header ── */}
        <Paper withBorder radius="md" p="md" bg="dark.7">
          <Group justify="space-between" align="center">
            <Stack gap={2}>
              <Title order={3} c="white">{t('xReadReport.xReadTitle')}</Title>
              <Text size="xs" c="gray.4">{report.stationName}</Text>
              <Text size="xs" c="gray.5">{t('xReadReport.shiftId')}: {report.shiftId}</Text>
            </Stack>
            <Stack gap={4} align="flex-end">
              <Badge
                size="xl"
                color={c.shiftType === 'day' ? 'yellow' : 'indigo'}
                leftSection={c.shiftType === 'day' ? <IconSun size={14} /> : <IconMoon size={14} />}
              >
                {c.shiftType === 'day' ? t('xReadReport.dayShift') : t('xReadReport.nightShift')}
              </Badge>
              <Text size="xs" c="gray.4">{t('xReadReport.generated')}: {fmtDate(report.generatedAt)}</Text>
            </Stack>
          </Group>
        </Paper>

        <Group align="flex-start" grow wrap="wrap" gap="md">

          {/* ── Financial Summary ── */}
          <Paper withBorder radius="md" p="md" style={{ flex: 1, minWidth: 300 }}>
            <Title order={5} mb="sm">{t('xReadReport.financialSummary')}</Title>
            <Table>
              <Table.Tbody>
                <Row label={t('xReadReport.openingCashFloat')} value={fmt(c.openingCashFloat)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Row label={t('xReadReport.cashSales')} value={fmt(c.cashSales)} />
                <Row label={t('xReadReport.cardSales')} value={fmt(c.cardSales)} />
                <Row label={t('xReadReport.mobileMoney')} value={fmt(c.mobileMoney)} />
                <Row label={t('xReadReport.creditSales')} value={fmt(c.creditSales)} />
                <Row label={t('xReadReport.lubricantSales')} value={fmt(c.lubricantSales)} />
                <Row label={t('xReadReport.shopSales')} value={fmt(c.shopSales)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Row label={t('xReadReport.totalSales')} value={fmt(report.totalSales)} bold />
                <Row label={t('xReadReport.cashPaidOuts')} value={fmt(c.cashPaidOuts)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Row label={t('xReadReport.expectedCash')} value={fmt(report.expectedCash)} bold />
                <Row label={t('xReadReport.actualCashCounted')} value={fmt(c.actualCashCounted)} />
                <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
                <Table.Tr>
                  <Table.Td><Text size="sm" c="dimmed">{t('xReadReport.cashVariance')}</Text></Table.Td>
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
            <Title order={5} mb="sm">{t('xReadReport.tankDip')}</Title>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('common.fuel')}</Table.Th>
                  <Table.Th ta="right">{t('xReadReport.openingL')}</Table.Th>
                  <Table.Th ta="right">{t('xReadReport.closingL')}</Table.Th>
                  <Table.Th ta="right">{t('xReadReport.usedL')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td><Text fw={600} c="blue">⛽ {t('xReadReport.petrol')}</Text></Table.Td>
                  <Table.Td ta="right">{c.tankDip.petrol.opening.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">{c.tankDip.petrol.closing.toLocaleString()}</Table.Td>
                  <Table.Td ta="right">
                    <Text fw={600}>{report.petrolUsed.toLocaleString()}</Text>
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td><Text fw={600} c="orange">🛢 {t('xReadReport.diesel')}</Text></Table.Td>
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
            <Text size="xs" c="dimmed">{uiText('ui.Maestro_Lite_X_Read')}</Text>
            <Text size="xs" c="dimmed">{uiText('ui.Shift_3') + ' '}{report.shiftId}</Text>
            <Text size="xs" c="dimmed">{uiText('pos.statements.printed') + ' '}{new Date().toLocaleString()}</Text>
          </Group>
        </Paper>

      </Stack>
    </Screen>
  );
}
