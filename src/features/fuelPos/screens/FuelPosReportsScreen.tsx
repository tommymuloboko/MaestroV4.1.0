import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { GradeTotals } from '../../reports/components/GradeTotals';
import { gradeTotals } from '../../reports/gradeTotals';
import { DateRangePicker } from '@/features/reports/components/ReportPeriod';
import type { DateRange } from '@/types/common';
import { useMemo, useState } from 'react';
import {
  Stack, Group, Text, SimpleGrid, Paper, ThemeIcon, Table,
  Badge, ScrollArea, Progress, Box, Divider,
} from '@mantine/core';
import {
  IconGasStation, IconUsers, IconTrendingUp, IconReceipt,
  IconCar, IconDroplet, IconAlertTriangle,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { AccountsStore, TransactionsStore, InvoicesStore, fmtZMW } from '../storage';

export function FuelPosReportsScreen() {
  useUiLanguage();
  const accounts = AccountsStore.list();
  const [period,setPeriod]=useState<DateRange>({start:null,end:null});
  const transactions = TransactionsStore.list().filter(t=>{
    const time = Date.parse(t.date_time);
    return (!period.start || time>=period.start.getTime()) && (!period.end || time<=period.end.getTime());
  });
  const invoices = InvoicesStore.list();

  // ── By Account ────────────────────────────────────────────────────────────
  const gradeSummary=gradeTotals(transactions.filter(t=>t.type==='fuel').map(t=>({
    fuel_grade:t.product,volume:t.litres,amount:t.total_amount
  })));
  const byAccount = useMemo(() => {
    return accounts.map(a => {
      const txns = transactions.filter(t => t.account_id === a.id && t.type === 'fuel');
      const totalLitres = txns.reduce((s, t) => s + t.litres, 0);
      const totalAmount = txns.reduce((s, t) => s + t.total_amount, 0);
      const outstanding = a.account_type === 'postpaid' ? a.current_balance : 0;
      const creditPct = a.credit_limit > 0 ? (a.current_balance / a.credit_limit) * 100 : 0;
      return { ...a, totalLitres, totalAmount, outstanding, creditPct };
    }).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [accounts, transactions]);

  // ── By Vehicle ────────────────────────────────────────────────────────────
  const byVehicle = useMemo(() => {
    const map: Record<string, { plate: string; litres: number; amount: number; txns: number }> = {};
    transactions.filter(t => t.type === 'fuel' && t.vehicle_plate).forEach(t => {
      const key = t.vehicle_plate!;
      if (!map[key]) map[key] = { plate: key, litres: 0, amount: 0, txns: 0 };
      map[key].litres += t.litres;
      map[key].amount += t.total_amount;
      map[key].txns++;
    });
    return Object.values(map).sort((a, b) => b.litres - a.litres);
  }, [transactions]);

  // ── Aging ─────────────────────────────────────────────────────────────────
  const aging = useMemo(() => {
    return accounts
      .filter(a => a.account_type === 'postpaid' && a.current_balance > 0)
      .map(a => {
        const inv = invoices.filter(i => i.account_id === a.id && i.status !== 'paid');
        const overdue30 = inv.filter(i => { const d = new Date(i.due_date); return (Date.now() - d.getTime()) / 86400000 <= 30 && (Date.now() - d.getTime()) / 86400000 >= 0; }).reduce((s, i) => s + (i.total_amount - i.amount_paid), 0);
        const overdue60 = inv.filter(i => { const d = new Date(i.due_date); return (Date.now() - d.getTime()) / 86400000 > 30 && (Date.now() - d.getTime()) / 86400000 <= 60; }).reduce((s, i) => s + (i.total_amount - i.amount_paid), 0);
        const overdue90 = inv.filter(i => { const d = new Date(i.due_date); return (Date.now() - d.getTime()) / 86400000 > 60; }).reduce((s, i) => s + (i.total_amount - i.amount_paid), 0);
        return { id: a.id, name: a.account_name, current: a.current_balance, overdue30, overdue60, overdue90 };
      });
  }, [accounts, invoices]);

  // ── Summary stats ─────────────────────────────────────────────────────────
  const totalLitres = transactions.filter(t => t.type === 'fuel').reduce((s, t) => s + t.litres, 0);
  const totalRevenue = transactions.filter(t => t.type === 'fuel').reduce((s, t) => s + t.total_amount, 0);
  const creditAlerts = accounts.filter(a => a.account_type === 'postpaid' && a.credit_limit > 0 && (a.current_balance / a.credit_limit) >= 0.8).length;

  return (
    <Screen title={uiText('pos.posReports.title')}>
      <Stack gap="lg">
        <Group><DateRangePicker clearable label={uiText('ui.Fuel_sales')} value={period} onChange={setPeriod}/><Text size="xs" c="dimmed">{uiText('ui.Balances_and_invoice_aging_remain_current')}</Text></Group>
        {/* Summary Stats */}
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
          <Paper withBorder p="md" radius="md"><Group><ThemeIcon size={44} radius="xl" color="orange" variant="light"><IconGasStation size={22} /></ThemeIcon><Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.quickClearPopup.totalLitres')}</Text><Text size="xl" fw={800}>{totalLitres.toLocaleString('en-ZM', { maximumFractionDigits: 0 })} L</Text></Box></Group></Paper>
          <Paper withBorder p="md" radius="md"><Group><ThemeIcon size={44} radius="xl" color="green" variant="light"><IconReceipt size={22} /></ThemeIcon><Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.posReports.totalRevenue')}</Text><Text size="xl" fw={800}>{fmtZMW(totalRevenue)}</Text></Box></Group></Paper>
          <Paper withBorder p="md" radius="md"><Group><ThemeIcon size={44} radius="xl" color="grape" variant="light"><IconUsers size={22} /></ThemeIcon><Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.posReports.activeAccounts')}</Text><Text size="xl" fw={800}>{accounts.filter(a => a.status === 'active').length}</Text></Box></Group></Paper>
          <Paper withBorder p="md" radius="md"><Group><ThemeIcon size={44} radius="xl" color={creditAlerts > 0 ? 'red' : 'blue'} variant="light">{creditAlerts > 0 ? <IconAlertTriangle size={22} /> : <IconTrendingUp size={22} />}</ThemeIcon><Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.posReports.creditAlerts')}</Text><Text size="xl" fw={800} c={creditAlerts > 0 ? 'red' : undefined}>{creditAlerts}</Text></Box></Group></Paper>
        </SimpleGrid>
        <GradeTotals summary={gradeSummary}/>

        {/* Fuel Consumption by Account */}
        <Paper withBorder p="md" radius="md">
          <Text fw={700} mb="sm">{uiText('pos.posReports.consumptionByAccount')}</Text>
          <Divider mb="sm" />
          <ScrollArea>
            <Table withColumnBorders highlightOnHover fz="sm">
              <Table.Thead style={{ background: '#f8f9fa' }}>
                <Table.Tr>
                  <Table.Th>{uiText('banking.colAccount')}</Table.Th>
                  <Table.Th>{uiText('common.type')}</Table.Th>
                  <Table.Th ta="right">{uiText('common.litres')}</Table.Th>
                  <Table.Th ta="right">{uiText('ui.Total')}{stationCurrency.code})</Table.Th>
                  <Table.Th ta="right">{uiText('pos.posReports.colOutstanding')}</Table.Th>
                  <Table.Th>{uiText('pos.posReports.colCreditUsage')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {byAccount.map(a => (
                  <Table.Tr key={a.id}>
                    <Table.Td><Text fw={600}>{a.account_name}</Text><Text size="xs" c="dimmed">{a.account_number}</Text></Table.Td>
                    <Table.Td><Badge color={a.account_type === 'prepaid' ? 'teal' : 'grape'} variant="light" size="xs" miw="max-content">{a.account_type.toUpperCase()}</Badge></Table.Td>
                    <Table.Td ta="right">{a.totalLitres.toLocaleString('en-ZM', { maximumFractionDigits: 1 })} L</Table.Td>
                    <Table.Td ta="right" fw={600}>{fmtZMW(a.totalAmount)}</Table.Td>
                    <Table.Td ta="right" c={a.outstanding > 0 ? 'orange' : 'dimmed'}>{a.outstanding > 0 ? fmtZMW(a.outstanding) : '-'}</Table.Td>
                    <Table.Td>
                      {a.account_type === 'postpaid' && a.credit_limit > 0 ? (
                        <Box w={120}>
                          <Progress value={a.creditPct} color={a.creditPct >= 80 ? 'red' : a.creditPct >= 60 ? 'orange' : 'teal'} size="sm" />
                          <Text size="xs" c="dimmed">{a.creditPct.toFixed(0)}{uiText('ui.of') + ' '}{fmtZMW(a.credit_limit)}</Text>
                        </Box>
                      ) : <Text size="xs" c="dimmed">-</Text>}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Paper>

        {/* Vehicle Consumption */}
        <Paper withBorder p="md" radius="md">
          <Text fw={700} mb="sm">{uiText('pos.posReports.vehicleConsumption')}</Text>
          <Divider mb="sm" />
          <ScrollArea>
            <Table withColumnBorders highlightOnHover fz="sm">
              <Table.Thead style={{ background: '#f8f9fa' }}>
                <Table.Tr>
                  <Table.Th>{uiText('pos.fleet.colPlate')}</Table.Th>
                  <Table.Th ta="right">{uiText('nav.transactions')}</Table.Th>
                  <Table.Th ta="right">{uiText('pos.posReports.colLitresDispensed')}</Table.Th>
                  <Table.Th ta="right">{uiText('reports.debtorsTransactions.totalAmount')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {byVehicle.length === 0 ? (
                  <Table.Tr><Table.Td colSpan={4}><Text ta="center" c="dimmed" py="md">{uiText('ui.No_vehicle_data_yet')}</Text></Table.Td></Table.Tr>
                ) : byVehicle.map(v => (
                  <Table.Tr key={v.plate}>
                    <Table.Td><Group gap="xs"><IconCar size={14} /><Text fw={600}>{v.plate}</Text></Group></Table.Td>
                    <Table.Td ta="right">{v.txns}</Table.Td>
                    <Table.Td ta="right"><Group gap={4} justify="flex-end"><IconDroplet size={13} color="#e85d04" />{v.litres.toLocaleString('en-ZM', { maximumFractionDigits: 1 })} L</Group></Table.Td>
                    <Table.Td ta="right" fw={600}>{fmtZMW(v.amount)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Paper>

        {/* Account Aging */}
        {aging.length > 0 && (
          <Paper withBorder p="md" radius="md" style={{ borderColor: '#f03e3e' }}>
            <Group gap="xs" mb="sm">
              <IconAlertTriangle size={18} color="#f03e3e" />
              <Text fw={700} c="red">{uiText('pos.posReports.accountAging')}</Text>
            </Group>
            <Divider mb="sm" />
            <ScrollArea>
              <Table withColumnBorders fz="sm">
                <Table.Thead style={{ background: '#fff5f5' }}>
                  <Table.Tr>
                    <Table.Th>{uiText('banking.colAccount')}</Table.Th>
                    <Table.Th ta="right">{uiText('debtors.enquiry.current')}</Table.Th>
                    <Table.Th ta="right">{uiText('pos.posReports.col030')}</Table.Th>
                    <Table.Th ta="right">{uiText('pos.posReports.col3160')}</Table.Th>
                    <Table.Th ta="right">{uiText('pos.posReports.col60plus')}</Table.Th>
                    <Table.Th ta="right">{uiText('pos.cart.totalDue')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {aging.map(a => (
                    <Table.Tr key={a.id}>
                      <Table.Td fw={600}>{a.name}</Table.Td>
                      <Table.Td ta="right">{fmtZMW(a.current)}</Table.Td>
                      <Table.Td ta="right" c={a.overdue30 > 0 ? 'orange' : 'dimmed'}>{a.overdue30 > 0 ? fmtZMW(a.overdue30) : '-'}</Table.Td>
                      <Table.Td ta="right" c={a.overdue60 > 0 ? 'orange' : 'dimmed'}>{a.overdue60 > 0 ? fmtZMW(a.overdue60) : '-'}</Table.Td>
                      <Table.Td ta="right" c={a.overdue90 > 0 ? 'red' : 'dimmed'}>{a.overdue90 > 0 ? fmtZMW(a.overdue90) : '-'}</Table.Td>
                      <Table.Td ta="right" fw={800} c="red">{fmtZMW(a.current + a.overdue30 + a.overdue60 + a.overdue90)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </Paper>
        )}
      </Stack>
    </Screen>
  );
}
