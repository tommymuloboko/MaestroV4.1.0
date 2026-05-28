import { Table, Badge, Button, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { paths } from '@/routes/paths';
import { formatMoney } from '@/lib/utils/money';
import { formatDateTime } from '@/lib/utils/dates';
import { useRecentUnverifiedShifts } from '../api/dashboard.hooks';

export function LatestUnverifiedTable() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: shifts = [], isLoading, isError } = useRecentUnverifiedShifts();

  if (isLoading) {
    return <Text size="sm" c="dimmed" ta="center" py="md">{t('dashboard.loadingShifts')}</Text>;
  }

  if (isError) {
    return <Text size="sm" c="red" ta="center" py="md">{t('dashboard.unableToLoadShifts')}</Text>;
  }

  if (shifts.length === 0) {
    return (
      <Text size="sm" c="dimmed" ta="center" py="md">
        {t('dashboard.allShiftsVerified')}
      </Text>
    );
  }

  return (
    <Table striped highlightOnHover>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{t('dashboard.attendant')}</Table.Th>
          <Table.Th>{t('dashboard.ended')}</Table.Th>
          <Table.Th>{t('dashboard.sales')}</Table.Th>
          <Table.Th>{t('dashboard.variance')}</Table.Th>
          <Table.Th></Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {shifts.map((shift: any) => (
          <Table.Tr key={shift.id}>
            <Table.Td>{shift.attendant?.name ?? t('common.unknown')}</Table.Td>
            <Table.Td>{formatDateTime(shift.endTime ?? shift.startTime)}</Table.Td>
            <Table.Td>{formatMoney(shift.transactions.reduce((sum: number, tx: any) => sum + tx.amount, 0))}</Table.Td>
            <Table.Td>
              <Badge color={(shift.verificationSummary?.varianceAmount ?? shift.variance?.variance ?? 0) < 0 ? 'red' : 'green'}>
                {formatMoney(shift.verificationSummary?.varianceAmount ?? shift.variance?.variance ?? 0)}
              </Badge>
            </Table.Td>
            <Table.Td>
              <Button size="xs" variant="light" onClick={() => navigate(paths.shiftDetails(shift.id))}>
                {t('dashboard.review')}
              </Button>
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
