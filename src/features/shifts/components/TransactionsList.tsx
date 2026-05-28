import { Table, Badge, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { FuelTransaction } from '@/types/fuel';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { formatTime } from '@/lib/utils/dates';
import { paymentTypeLabels } from '@/config/stationDefaults';

interface TransactionsListProps {
  transactions?: FuelTransaction[];
}

export function TransactionsList({ transactions = [] }: TransactionsListProps) {
  const { t } = useTranslation();
  if (transactions.length === 0) {
    return (
      <Text size="sm" c="dimmed" ta="center" py="md">
        {t('shifts.transactions.noTransactions')}
      </Text>
    );
  }

  return (
    <Table striped highlightOnHover>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{t('common.time')}</Table.Th>
          <Table.Th>{t('common.pump')}</Table.Th>
          <Table.Th>{t('common.fuel')}</Table.Th>
          <Table.Th>{t('common.volume')}</Table.Th>
          <Table.Th>{t('common.amount')}</Table.Th>
          <Table.Th>{t('common.payment')}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {transactions.map((tx) => (
          <Table.Tr key={tx.id}>
            <Table.Td>{formatTime(tx.timestamp)}</Table.Td>
            <Table.Td>{tx.pumpId}</Table.Td>
            <Table.Td>{tx.fuelType}</Table.Td>
            <Table.Td>{formatVolume(tx.volume)}</Table.Td>
            <Table.Td>{formatMoney(tx.amount)}</Table.Td>
            <Table.Td>
              <Badge variant="light">
                {tx.paymentType ? paymentTypeLabels[tx.paymentType] : t('shifts.transactions.unassigned')}
              </Badge>
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
