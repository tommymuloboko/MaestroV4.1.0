import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * DayEndReportScreen - Z-Read / Day-End bundle combining Day + Night shifts.
 *
 * Loaded from localStorage using the date key.
 * Shows both shift summaries side-by-side and combined totals.
 * Fully printable.
 */

import type { ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Paper, Stack, Group, Text, Button, Divider, Badge, Alert,
  Title, Table, SimpleGrid,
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
  return `${sign}${stationCurrency.symbol} ${abs.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

function ShiftSummaryPanel({ xread, label, icon, t }: { xread: XReadReport; label: string; icon: ReactNode; t: (key: string) => string }) {
  useUiLanguage();
  const c = xread.cashup;
  return (
    <Paper withBorder radius="md" p="md">
      <Group mb="sm" gap="xs">
        {icon}
        <Title order={5}>{label}</Title>
        <Badge variant="light" size="sm">{uiText('stationShifts.xRead')}</Badge>
      </Group>
      <Table>
        <Table.Tbody>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.openingFloat')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.openingCashFloat)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.cashSales')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.cashSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.cardSales')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.cardSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.mobileMoney')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.mobileMoney)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.creditSales')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.creditSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.lubricantSales')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.lubricantSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.shopSales')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.shopSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><Divider my={2} /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" fw={700}>{t('dayEndReport.totalSales')}</Text></Table.Td><Table.Td ta="right"><Text size="xs" fw={700}>{fmt(xread.totalSales)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.cashPaidOuts')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.cashPaidOuts)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" fw={700}>{t('dayEndReport.expectedCash')}</Text></Table.Td><Table.Td ta="right"><Text size="xs" fw={700}>{fmt(xread.expectedCash)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><Text size="xs" c="dimmed">{t('dayEndReport.actualCash')}</Text></Table.Td><Table.Td ta="right"><Text size="xs">{fmt(c.actualCashCounted)}</Text></Table.Td></Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><Divider my={2} /></Table.Td></Table.Tr>
          <Table.Tr>
            <Table.Td><Text size="xs" fw={700}>{t('dayEndReport.variance')}</Text></Table.Td>
            <Table.Td ta="right">
              <Text size="xs" fw={700} c={xread.cashVariance < 0 ? 'red' : xread.cashVariance > 0 ? 'orange' : 'green'}>
                {fmt(xread.cashVariance)}
              </Text>
            </Table.Td>
          </Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><Divider my={2} /></Table.Td></Table.Tr>
          <Table.Tr>
            <Table.Td><Text size="xs" c="blue">⛽ {t('dayEndReport.petrolUsed')}</Text></Table.Td>
            <Table.Td ta="right"><Text size="xs">{xread.petrolUsed.toLocaleString()} L</Text></Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td><Text size="xs" c="orange">🛢 {t('dayEndReport.dieselUsed')}</Text></Table.Td>
            <Table.Td ta="right"><Text size="xs">{xread.dieselUsed.toLocaleString()} L</Text></Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
    </Paper>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export function DayEndReportScreen() {
  const { t } = useTranslation();
  const { date = '' } = useParams<{ date: string }>();
  const navigate = useNavigate();

  const report = loadDayEnd(date);

  if (!report) {
    return (
      <Screen title={t('dayEndReport.title')}>
        <Alert color="orange" title={t('dayEndReport.noDayEnd')}>
          {t('dayEndReport.noDayEndMsg', { date: date || 'today' })}
        </Alert>
        <Button mt="md" variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
          {t('dayEndReport.backToShifts')}
        </Button>
      </Screen>
    );
  }

  const comb = report.combined;
  const overallVariance = comb.cashVariance;

  return (
    <Screen
      title={t('dayEndReport.zReadTitle')}
      actions={
        <Group gap="sm">
          <Button variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate(paths.stationShifts)}>
            {t('dayEndReport.backToShifts')}
          </Button>
          <Button leftSection={<IconPrinter size={16} />} onClick={() => window.print()}>
            {t('dayEndReport.printZRead')}
          </Button>
        </Group>
      }
    >
      <Stack gap="md" id="dayend-printable">

        {/* ── Report Header ── */}
        <Paper withBorder radius="md" p="md" bg="dark.7">
          <Group justify="space-between" align="center" wrap="wrap">
            <Stack gap={2}>
              <Title order={3} c="white">{t('dayEndReport.zReadTitle')}</Title>
              <Text size="sm" c="gray.4">{fmtShortDate(report.date)}</Text>
              <Text size="xs" c="gray.5">{t('dayEndReport.generated')}: {fmtDate(report.generatedAt)}</Text>
            </Stack>
            <Badge size="xl" color="violet" leftSection={<IconBuildingStore size={14} />}>{uiText('ui.Z_READ')}</Badge>
          </Group>
        </Paper>

        {/* ── Individual Shift Summaries ── */}
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          {report.dayShift ? (
            <ShiftSummaryPanel
              xread={report.dayShift}
              label={t('dayEndReport.dayShift')}
              icon={<IconSun size={18} color="var(--mantine-color-yellow-6)" />}
              t={t}
            />
          ) : (
            <Paper withBorder radius="md" p="md">
              <Group gap="xs" mb="sm">
                <IconSun size={18} color="var(--mantine-color-yellow-6)" />
                <Title order={5}>{t('dayEndReport.dayShift')}</Title>
              </Group>
              <Text size="sm" c="dimmed">{t('dayEndReport.noDayShift')}</Text>
            </Paper>
          )}

          {report.nightShift ? (
            <ShiftSummaryPanel
              xread={report.nightShift}
              label={t('dayEndReport.nightShift')}
              icon={<IconMoon size={18} color="var(--mantine-color-indigo-6)" />}
              t={t}
            />
          ) : (
            <Paper withBorder radius="md" p="md">
              <Group gap="xs" mb="sm">
                <IconMoon size={18} color="var(--mantine-color-indigo-6)" />
                <Title order={5}>{t('dayEndReport.nightShift')}</Title>
              </Group>
              <Text size="sm" c="dimmed">{t('dayEndReport.noNightShift')}</Text>
            </Paper>
          )}
        </SimpleGrid>

        {/* ── Combined Totals ── */}
        <Paper withBorder radius="md" p="md" style={{ borderColor: 'var(--mantine-color-violet-6)', borderWidth: 2 }}>
          <Title order={4} mb="md">{t('dayEndReport.combinedTotals')}</Title>
          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md" mb="md">
            <CombinedKpi label={uiText('monitoring.totalSales')} value={fmt(comb.totalSales)} color="blue" />
            <CombinedKpi label={uiText('shifts.cashUp.cashSales')} value={fmt(comb.cashSales)} color="teal" />
            <CombinedKpi label={uiText('banking.colExpectedCash')} value={fmt(comb.expectedCash)} color="indigo" />
            <CombinedKpi
              label={uiText('xReadReport.cashVariance')}
              value={fmt(overallVariance)}
              color={overallVariance < 0 ? 'red' : overallVariance > 0 ? 'orange' : 'green'}
            />
          </SimpleGrid>

          <Table>
            <Table.Tbody>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.cashSales')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.cashSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.cardSales')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.cardSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.mobileMoney')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.mobileMoney)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.creditSales')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.creditSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.lubricantSales')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.lubricantSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.shopSales')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.shopSales)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" fw={700}>{t('dayEndReport.totalSales')}</Text></Table.Td><Table.Td ta="right"><Text fw={700}>{fmt(comb.totalSales)}</Text></Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.cashPaidOuts')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.cashPaidOuts)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" fw={700}>{t('dayEndReport.expectedCash')}</Text></Table.Td><Table.Td ta="right"><Text fw={700}>{fmt(comb.expectedCash)}</Text></Table.Td></Table.Tr>
              <Table.Tr><Table.Td><Text size="sm" c="dimmed">{t('dayEndReport.actualCash')}</Text></Table.Td><Table.Td ta="right">{fmt(comb.actualCash)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
              <Table.Tr>
                <Table.Td><Text size="sm" fw={700}>{t('dayEndReport.variance')}</Text></Table.Td>
                <Table.Td ta="right">
                  <Text fw={700} c={overallVariance < 0 ? 'red' : overallVariance > 0 ? 'orange' : 'green'}>
                    {fmt(overallVariance)}
                  </Text>
                </Table.Td>
              </Table.Tr>
              <Table.Tr><Table.Td colSpan={2}><Divider my={4} /></Table.Td></Table.Tr>
              <Table.Tr>
                <Table.Td><Text size="sm" c="blue">⛽ {t('dayEndReport.petrolUsed')}</Text></Table.Td>
                <Table.Td ta="right"><Text fw={600}>{comb.petrolUsed.toLocaleString()} L</Text></Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Td><Text size="sm" c="orange">🛢 {t('dayEndReport.dieselUsed')}</Text></Table.Td>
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
            <Text size="xs" c="dimmed">{uiText('ui.Maestro_Lite_Z_Read_Day_End_Report')}</Text>
            <Text size="xs" c="dimmed">{uiText('ui.Date') + ' '}{report.date}</Text>
            <Text size="xs" c="dimmed">{uiText('pos.statements.printed') + ' '}{new Date().toLocaleString()}</Text>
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
