import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useState, useMemo, useRef } from 'react';
import {
  Stack, Group, Text, Select, Badge, Paper, Divider,
  Table, ScrollArea, Button, SimpleGrid, Box, ThemeIcon,
} from '@mantine/core';
import { IconFileText, IconPrinter, IconTrendingUp, IconTrendingDown } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { AccountsStore, TransactionsStore, PaymentsStore, fmtZMW } from '../storage';
import type { FuelAccount, FuelPosTransaction, FuelPayment } from '../types';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAccess } from '@/features/access/useAccess';
import { notifications } from '@mantine/notifications';
import { BusinessPaper, printPaper, StatementBody } from '../../inventory/screens/BusinessPaper';

export function FuelPosStatementsScreen() {
  useUiLanguage();
  const { stationName } = useStationConfig();
  const canPrint = useAccess().can('reports.print');
  const paper = useRef<HTMLElement>(null);
  const accounts = AccountsStore.list();
  const [selectedId, setSelectedId] = useState<string>(accounts[0]?.id ?? '');

  const account: FuelAccount | undefined = accounts.find(a => a.id === selectedId);
  const transactions: FuelPosTransaction[] = useMemo(
    () => TransactionsStore.forAccount(selectedId).sort((a, b) => a.date_time.localeCompare(b.date_time)),
    [selectedId],
  );
  const payments: FuelPayment[] = useMemo(
    () => PaymentsStore.forAccount(selectedId),
    [selectedId],
  );

  // Build statement lines (transactions + payments merged by date)
  type StatLine = {
    id: string; date: string; ref: string; description: string; vehicle: string;
    product: string; litres: string; debit: number; credit: number; balance: number;
    isPayment: boolean;
  };

  const lines = useMemo<StatLine[]>(() => {
    if (!account) return [];
    const items: Array<{ date: string; isTxn: boolean; data: FuelPosTransaction | FuelPayment }> = [
      ...transactions.map(t => ({ date: t.date_time, isTxn: true, data: t as FuelPosTransaction | FuelPayment })),
      ...payments.map(p => ({ date: p.date + 'T00:00:00Z', isTxn: false, data: p as FuelPosTransaction | FuelPayment })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    let runningBalance = 0;
    return items.map((item) => {
      if (item.isTxn) {
        const t = item.data as FuelPosTransaction;
        const debit = t.total_amount;
        runningBalance += debit;
        return { id: t.id, date: t.date_time.slice(0, 10), ref: t.reference, description: `${t.product} - Pump ${t.pump_number}`, vehicle: t.vehicle_plate ?? '-', product: t.product, litres: t.litres > 0 ? `${t.litres.toFixed(2)} L` : '-', debit, credit: 0, balance: runningBalance, isPayment: false };
      } else {
        const p = item.data as FuelPayment;
        const credit = p.amount;
        runningBalance -= credit;
        return { id: p.id, date: p.date, ref: p.reference, description: `Payment - ${p.method.replace('_', ' ')}`, vehicle: '-', product: '-', litres: '-', debit: 0, credit, balance: runningBalance, isPayment: true };
      }
    });
  }, [account, transactions, payments]);

  const totalDebit = lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = lines.reduce((s, l) => s + l.credit, 0);
  const closingBalance = totalDebit - totalCredit;

  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.account_number} - ${a.account_name}` }));

  return (
    <Screen
      title={uiText('pos.statements.title')}
      actions={
        <Group gap="sm">
          <Select data={accountOptions} value={selectedId} onChange={v => setSelectedId(v ?? accounts[0]?.id ?? '')} w={300} placeholder={uiText('pos.statements.selectAccount')} searchable />
          <Button variant="default" disabled={!account || !canPrint} leftSection={<IconPrinter size={16} />}
            onClick={() => canPrint && paper.current && printPaper(paper.current).catch(() =>
              notifications.show({color:'red',message:uiText('ui.Could_not_print_the_customer_statement')}))}>{uiText('common.print')}</Button>
        </Group>
      }
    >
      <Stack gap="md">
        {account ? (
          <>
            {/* Account Summary Card */}
            <Paper withBorder p="md" radius="md" style={{ borderLeft: '4px solid #FB7E14' }}>
              <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
                <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('banking.colAccount')}</Text><Text fw={700}>{account.account_name}</Text></Box>
                <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.statements.colNumber')}</Text><Text fw={700}>{account.account_number}</Text></Box>
                <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('common.type')}</Text><Badge color={account.account_type === 'prepaid' ? 'teal' : 'grape'} variant="light">{account.account_type.toUpperCase()}</Badge></Box>
                <Box>
                  <Text size="xs" c="dimmed" fw={600} tt="uppercase">{uiText('pos.accounts.colBalance')}</Text>
                  <Text fw={800} size="lg" c={account.account_type === 'postpaid' ? 'orange' : 'teal'}>{fmtZMW(closingBalance)}</Text>
                </Box>
              </SimpleGrid>
            </Paper>

            {/* Statement Table */}
            <div hidden>
              <BusinessPaper ref={paper} documentType="customerStatement" title={uiText('ui.Customer_Statement')} number={account.account_number}
                station={stationName || 'Maestro Station'} audit={'Fuel POS · ' + new Date().toLocaleDateString('en-GB')}>
                <StatementBody party={account.account_name} currency={stationCurrency.code}
                  note={'Total fuel ' + fmtZMW(totalDebit) + ' · Total paid ' + fmtZMW(totalCredit)}
                  rows={[
                    [lines[0]?.date || '', 'Opening balance', '', '', '', 0],
                    ...lines.map(l => [l.date, l.isPayment ? l.description : [l.description, l.vehicle, l.litres].join(' · '),
                      l.ref, l.debit || '', l.credit || '', l.balance]),
                    [lines.at(-1)?.date || '', 'Closing balance', '', '', '', closingBalance],
                  ]}/>
              </BusinessPaper>
            </div>
            <div>
              <Paper withBorder radius="md" p="md">
                <Group justify="space-between" mb="sm">
                  <Group gap="xs">
                    <IconFileText size={18} color="#FB7E14" />
                    <Text fw={700}>{uiText('pos.statements.statementTitle') + ' '}{account.account_name}</Text>
                  </Group>
                  <Text size="xs" c="dimmed">{uiText('pos.statements.printed') + ' '}{new Date().toLocaleDateString('en-ZM')}</Text>
                </Group>
                <Divider mb="sm" />
                <ScrollArea>
                  <Table withColumnBorders highlightOnHover fz="xs" miw={900}>
                    <Table.Thead style={{ backgroundColor: '#f8f9fa' }}>
                      <Table.Tr>
                        <Table.Th>{uiText('common.date')}</Table.Th>
                        <Table.Th>{uiText('debtors.enquiry.colReference')}</Table.Th>
                        <Table.Th>{uiText('common.description')}</Table.Th>
                        <Table.Th>{uiText('debtors.drivers.colVehicle')}</Table.Th>
                        <Table.Th>{uiText('common.product')}</Table.Th>
                        <Table.Th>{uiText('common.litres')}</Table.Th>
                        <Table.Th ta="right">{uiText('ui.Debit')}{stationCurrency.symbol})</Table.Th>
                        <Table.Th ta="right">{uiText('ui.Credit')}{stationCurrency.symbol})</Table.Th>
                        <Table.Th ta="right">{uiText('ui.Balance_2')}{stationCurrency.symbol})</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {lines.length === 0 ? (
                        <Table.Tr>
                          <Table.Td colSpan={9}>
                            <Text ta="center" c="dimmed" py="md">{uiText('pos.statements.noTransactions')}</Text>
                          </Table.Td>
                        </Table.Tr>
                      ) : (
                        lines.map(line => (
                          <Table.Tr key={line.id} style={{ backgroundColor: line.isPayment ? '#f0fff4' : undefined }}>
                            <Table.Td>{line.date}</Table.Td>
                            <Table.Td><Text fw={600} c="blue" size="xs">{line.ref}</Text></Table.Td>
                            <Table.Td>{line.description}</Table.Td>
                            <Table.Td>{line.vehicle}</Table.Td>
                            <Table.Td>{line.product}</Table.Td>
                            <Table.Td ta="right">{line.litres}</Table.Td>
                            <Table.Td ta="right" c="red">{line.debit > 0 ? line.debit.toLocaleString('en-ZM', { minimumFractionDigits: 2 }) : '-'}</Table.Td>
                            <Table.Td ta="right" c="green">{line.credit > 0 ? line.credit.toLocaleString('en-ZM', { minimumFractionDigits: 2 }) : '-'}</Table.Td>
                            <Table.Td ta="right" fw={600} c={line.balance < 0 ? 'red' : 'dark'}>{line.balance.toLocaleString('en-ZM', { minimumFractionDigits: 2 })}</Table.Td>
                          </Table.Tr>
                        ))
                      )}
                    </Table.Tbody>
                    <Table.Tfoot style={{ backgroundColor: '#f1f3f5' }}>
                      <Table.Tr>
                        <Table.Th colSpan={6} ta="right">{uiText('pos.statements.totals')}</Table.Th>
                        <Table.Th ta="right" style={{ color: 'red' }}>{totalDebit.toLocaleString('en-ZM', { minimumFractionDigits: 2 })}</Table.Th>
                        <Table.Th ta="right" style={{ color: 'green' }}>{totalCredit.toLocaleString('en-ZM', { minimumFractionDigits: 2 })}</Table.Th>
                        <Table.Th ta="right" style={{ fontWeight: 800 }}>{closingBalance.toLocaleString('en-ZM', { minimumFractionDigits: 2 })}</Table.Th>
                      </Table.Tr>
                    </Table.Tfoot>
                  </Table>
                </ScrollArea>

                <Divider my="sm" />

                <Group justify="space-between">
                  <Group gap="xl">
                    <Group gap="xs"><ThemeIcon size={20} color="red" variant="light"><IconTrendingUp size={12} /></ThemeIcon><Text size="xs"><b>{uiText('pos.statements.totalFuel')}</b> {fmtZMW(totalDebit)}</Text></Group>
                    <Group gap="xs"><ThemeIcon size={20} color="green" variant="light"><IconTrendingDown size={12} /></ThemeIcon><Text size="xs"><b>{uiText('pos.statements.totalPaid')}</b> {fmtZMW(totalCredit)}</Text></Group>
                  </Group>
                  <Text size="sm" fw={800}>{uiText('pos.statements.outstanding') + ' '}<span style={{ color: closingBalance > 0 ? '#e85d04' : '#2f9e44' }}>{fmtZMW(closingBalance)}</span></Text>
                </Group>
              </Paper>
            </div>
          </>
        ) : (
          <Text ta="center" c="dimmed" py="xl">{uiText('ui.Select_an_account_to_view_its_statement')}</Text>
        )}
      </Stack>
    </Screen>
  );
}
