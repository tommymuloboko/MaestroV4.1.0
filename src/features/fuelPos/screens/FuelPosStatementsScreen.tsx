import { useState, useMemo } from 'react';
import {
  Stack, Group, Text, Select, Badge, Paper, Divider,
  Table, ScrollArea, Button, SimpleGrid, Box, ThemeIcon,
} from '@mantine/core';
import { IconFileText, IconDownload, IconPrinter, IconTrendingUp, IconTrendingDown } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { AccountsStore, TransactionsStore, PaymentsStore, fmtZMW } from '../storage';
import type { FuelAccount, FuelPosTransaction, FuelPayment } from '../types';
import { usePrint } from '@/hooks/usePrint';

const PRINT_ID = 'fuelpos-statement-print';

export function FuelPosStatementsScreen() {
  const { printById } = usePrint();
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
    return items.map((item, i) => {
      if (item.isTxn) {
        const t = item.data as FuelPosTransaction;
        const debit = t.total_amount;
        runningBalance += debit;
        return { id: t.id, date: t.date_time.slice(0, 10), ref: t.reference, description: `${t.product} – Pump ${t.pump_number}`, vehicle: t.vehicle_plate ?? '—', product: t.product, litres: t.litres > 0 ? `${t.litres.toFixed(2)} L` : '—', debit, credit: 0, balance: runningBalance, isPayment: false };
      } else {
        const p = item.data as FuelPayment;
        const credit = p.amount;
        runningBalance -= credit;
        return { id: p.id, date: p.date, ref: p.reference, description: `Payment – ${p.method.replace('_', ' ')}`, vehicle: '—', product: '—', litres: '—', debit: 0, credit, balance: runningBalance, isPayment: true };
      }
    });
  }, [account, transactions, payments]);

  const totalDebit = lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = lines.reduce((s, l) => s + l.credit, 0);
  const closingBalance = totalDebit - totalCredit;

  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.account_number} – ${a.account_name}` }));

  return (
    <Screen
      title="Fuel POS — Account Statements"
      actions={
        <Group gap="sm">
          <Select data={accountOptions} value={selectedId} onChange={v => setSelectedId(v ?? accounts[0]?.id ?? '')} w={300} placeholder="Select account…" searchable />
          <Button variant="default" leftSection={<IconPrinter size={16} />} onClick={() => printById(PRINT_ID)}>Print</Button>
        </Group>
      }
    >
      <Stack gap="md">
        {account ? (
          <>
            {/* Account Summary Card */}
            <Paper withBorder p="md" radius="md" style={{ borderLeft: '4px solid #FB7E14' }}>
              <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
                <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">Account</Text><Text fw={700}>{account.account_name}</Text></Box>
                <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">Number</Text><Text fw={700}>{account.account_number}</Text></Box>
                <Box><Text size="xs" c="dimmed" fw={600} tt="uppercase">Type</Text><Badge color={account.account_type === 'prepaid' ? 'teal' : 'grape'} variant="light">{account.account_type.toUpperCase()}</Badge></Box>
                <Box>
                  <Text size="xs" c="dimmed" fw={600} tt="uppercase">Balance / Outstanding</Text>
                  <Text fw={800} size="lg" c={account.account_type === 'postpaid' ? 'orange' : 'teal'}>{fmtZMW(closingBalance)}</Text>
                </Box>
              </SimpleGrid>
            </Paper>

            {/* Statement Table */}
            <div id={PRINT_ID}>
              <Paper withBorder radius="md" p="md">
                <Group justify="space-between" mb="sm">
                  <Group gap="xs">
                    <IconFileText size={18} color="#FB7E14" />
                    <Text fw={700}>Customer Statement — {account.account_name}</Text>
                  </Group>
                  <Text size="xs" c="dimmed">Printed: {new Date().toLocaleDateString('en-ZM')}</Text>
                </Group>
                <Divider mb="sm" />
                <ScrollArea>
                  <Table withColumnBorders highlightOnHover fz="xs" miw={900}>
                    <Table.Thead style={{ backgroundColor: '#f8f9fa' }}>
                      <Table.Tr>
                        <Table.Th>Date</Table.Th>
                        <Table.Th>Reference</Table.Th>
                        <Table.Th>Description</Table.Th>
                        <Table.Th>Vehicle</Table.Th>
                        <Table.Th>Product</Table.Th>
                        <Table.Th>Litres</Table.Th>
                        <Table.Th ta="right">Debit (K)</Table.Th>
                        <Table.Th ta="right">Credit (K)</Table.Th>
                        <Table.Th ta="right">Balance (K)</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {lines.length === 0 ? (
                        <Table.Tr>
                          <Table.Td colSpan={9}>
                            <Text ta="center" c="dimmed" py="md">No transactions on record for this account.</Text>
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
                            <Table.Td ta="right" c="red">{line.debit > 0 ? line.debit.toLocaleString('en-ZM', { minimumFractionDigits: 2 }) : '—'}</Table.Td>
                            <Table.Td ta="right" c="green">{line.credit > 0 ? line.credit.toLocaleString('en-ZM', { minimumFractionDigits: 2 }) : '—'}</Table.Td>
                            <Table.Td ta="right" fw={600} c={line.balance < 0 ? 'red' : 'dark'}>{line.balance.toLocaleString('en-ZM', { minimumFractionDigits: 2 })}</Table.Td>
                          </Table.Tr>
                        ))
                      )}
                    </Table.Tbody>
                    <Table.Tfoot style={{ backgroundColor: '#f1f3f5' }}>
                      <Table.Tr>
                        <Table.Th colSpan={6} ta="right">TOTALS</Table.Th>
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
                    <Group gap="xs"><ThemeIcon size={20} color="red" variant="light"><IconTrendingUp size={12} /></ThemeIcon><Text size="xs"><b>Total Fuel:</b> {fmtZMW(totalDebit)}</Text></Group>
                    <Group gap="xs"><ThemeIcon size={20} color="green" variant="light"><IconTrendingDown size={12} /></ThemeIcon><Text size="xs"><b>Total Paid:</b> {fmtZMW(totalCredit)}</Text></Group>
                  </Group>
                  <Text size="sm" fw={800}>Outstanding: <span style={{ color: closingBalance > 0 ? '#e85d04' : '#2f9e44' }}>{fmtZMW(closingBalance)}</span></Text>
                </Group>
              </Paper>
            </div>
          </>
        ) : (
          <Text ta="center" c="dimmed" py="xl">Select an account to view its statement.</Text>
        )}
      </Stack>
    </Screen>
  );
}
