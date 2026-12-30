import { uiText, useUiLanguage } from '@/lib/i18n';
import { Table, Text, Loader, Center } from '@mantine/core';
import type { FuelTransaction } from '@/types/fuel';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { formatDateTime } from '@/lib/utils/dates';

interface PumpTransactionsTableProps {
  transactions: FuelTransaction[];
  isLoading?: boolean;
}

export function PumpTransactionsTable({ transactions, isLoading }: PumpTransactionsTableProps) {
  useUiLanguage();
  if (isLoading) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    );
  }

  if (transactions.length === 0) {
    return (
      <Text size="sm" c="dimmed" ta="center" py="xl">{uiText('dashboard.noTransactions')}</Text>
    );
  }

  return (
    <Table striped highlightOnHover>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{uiText('common.time')}</Table.Th>
          <Table.Th>{uiText('common.fuel')}</Table.Th>
          <Table.Th>{uiText('common.volume')}</Table.Th>
          <Table.Th>{uiText('common.amount')}</Table.Th>
          <Table.Th>{uiText('settings.attendantsPanel.colAttendant')}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {transactions.map((tx) => (
          <Table.Tr key={tx.id}>
            <Table.Td>{formatDateTime(tx.timestamp)}</Table.Td>
            <Table.Td>{tx.fuelType}</Table.Td>
            <Table.Td>{formatVolume(tx.volume)}</Table.Td>
            <Table.Td>{formatMoney(tx.amount)}</Table.Td>
            <Table.Td>{tx.attendantId ?? '-'}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
