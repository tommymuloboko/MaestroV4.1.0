import { uiText, useUiLanguage } from '@/lib/i18n';
/**
 * Debtor Fuel Transactions List Component
 * Shows detailed transaction history with filtering and management
 */

import { useState } from 'react';
import {
    Card,
    Table,
    Group,
    TextInput,
    Select,
    Badge,
    ActionIcon,
    Text,
    Stack,
    Pagination,
    Alert,
    LoadingOverlay,
    Modal,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { DatePickerInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { 
    IconSearch, 
    IconTrash, 
    IconEye, 
    IconAlertCircle,
    IconCheck,
    IconX,
} from '@tabler/icons-react';
import { format, parseISO } from 'date-fns';
import {
    useDebtorFuelTransactions,
    useDeleteDebtorFuelTransaction,
    useDebtors,
} from '../api/debtors.hooks';
import type { DebtorFuelTransaction } from '@/types/debtors';

interface DebtorTransactionsListProps {
    shiftId?: string;
    debtorId?: string;
    limit?: number;
}

export function DebtorTransactionsList({ 
    shiftId, 
    debtorId, 
    limit = 50 
}: DebtorTransactionsListProps) {
  useUiLanguage();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [debouncedSearch] = useDebouncedValue(search, 300);
    const [dateRange, setDateRange] = useState<[string | null, string | null]>([null, null]);
    const [selectedDebtor, setSelectedDebtor] = useState<string>('');
    const [selectedTransaction, setSelectedTransaction] = useState<DebtorFuelTransaction | null>(null);
    const [showDetails, setShowDetails] = useState(false);

    const { data: debtors = [] } = useDebtors();
    const deleteTransaction = useDeleteDebtorFuelTransaction();

    const queryParams = {
        shift_id: shiftId,
        debtor_id: debtorId || selectedDebtor || undefined,
        start_date: dateRange[0] ?? undefined,
        end_date: dateRange[1] ?? undefined,
        limit,
        offset: (page - 1) * limit,
    };

    const { data: transactions = [], isLoading } = useDebtorFuelTransactions(queryParams);

    const handleDeleteTransaction = async (transaction: DebtorFuelTransaction) => {
        if (!confirm(`Are you sure you want to delete this transaction? This will adjust the debtor balance by -R${transaction.amount.toFixed(2)}.`)) {
            return;
        }

        try {
            await deleteTransaction.mutateAsync(transaction.id);
            notifications.show({
                title: uiText('ui.Transaction_Deleted'),
                message: uiText('ui.Debtor_transaction_has_been_deleted_and_balance_adjusted'),
                color: 'green',
                icon: <IconCheck size={16} />,
            });
        } catch (error) {
            notifications.show({
                title: uiText('attendants.missingContextTitle'),
                message: error instanceof Error ? error.message : uiText('ui.Failed_to_delete_transaction'),
                color: 'red',
                icon: <IconX size={16} />,
            });
        }
    };

    const filteredTransactions = transactions.filter(tx => 
        !debouncedSearch || 
        tx.customer_name?.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        tx.driver_name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        tx.pts_transaction_id.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        tx.number_plate?.toLowerCase().includes(debouncedSearch.toLowerCase())
    );

    return (
        <Card withBorder>
            <Stack gap="md">
                {/* Header */}
                <Group justify="space-between">
                    <Text size="lg" fw={600}>{uiText('debtors.transactions.title')}{filteredTransactions.length > 0 && (
                            <Badge ml="sm" size="sm">
                                {filteredTransactions.length}{' ' + uiText('ui.transactions')}</Badge>
                        )}
                    </Text>
                </Group>

                {/* Filters */}
                <Group>
                    <TextInput
                        placeholder={uiText('debtors.transactions.searchPlaceholder')}
                        leftSection={<IconSearch size={16} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        style={{ flex: 1 }}
                    />
                    
                    {!debtorId && (
                        <Select
                            placeholder={uiText('debtors.transactions.filterDebtor')}
                            data={[
                                { value: '', label: 'All debtors' },
                                ...debtors.map(debtor => ({
                                    value: debtor.id,
                                    label: `${debtor.companyName} (${debtor.accountNumber})`,
                                })),
                            ]}
                            value={selectedDebtor}
                            onChange={(value) => setSelectedDebtor(value || '')}
                            clearable
                        />
                    )}

                    <DatePickerInput
                        type="range"
                        placeholder={uiText('debtors.transactions.filterDate')}
                        value={dateRange}
                        onChange={setDateRange}
                        clearable
                    />
                </Group>

                {/* Table */}
                <div style={{ position: 'relative' }}>
                    <LoadingOverlay visible={isLoading} />
                    
                    {filteredTransactions.length === 0 ? (
                        <Alert icon={<IconAlertCircle size={16} />}>
                            {isLoading ? uiText('debtors.transactions.loading') : 
                             search || selectedDebtor || dateRange[0] ? 
                             uiText('debtors.transactions.noResults') : 
                             uiText('debtors.transactions.noTransactions')}
                        </Alert>
                    ) : (
                        <Table striped highlightOnHover>
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th>{uiText('debtors.transactions.colDate')}</Table.Th>
                                    <Table.Th>{uiText('shifts.cashUpModal.ptsTransaction')}</Table.Th>
                                    <Table.Th>{uiText('debtors.transactions.colDebtor')}</Table.Th>
                                    <Table.Th>{uiText('debtors.transactions.colDriver')}</Table.Th>
                                    <Table.Th>{uiText('debtors.drivers.colVehicle')}</Table.Th>
                                    <Table.Th>{uiText('common.pump')}</Table.Th>
                                    <Table.Th>{uiText('common.fuel')}</Table.Th>
                                    <Table.Th style={{ textAlign: 'right' }}>{uiText('common.volume')}</Table.Th>
                                    <Table.Th style={{ textAlign: 'right' }}>{uiText('common.amount')}</Table.Th>
                                    <Table.Th>{uiText('settings.attendantsPanel.colActions')}</Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {filteredTransactions.map((transaction) => (
                                    <Table.Tr key={transaction.id}>
                                        <Table.Td>
                                            <Text size="sm">
                                                {format(parseISO(transaction.transaction_time), 'dd/MM/yyyy')}
                                            </Text>
                                            <Text size="xs" c="dimmed">
                                                {format(parseISO(transaction.transaction_time), 'HH:mm')}
                                            </Text>
                                        </Table.Td>
                                        <Table.Td>
                                            <Text size="sm" fw={500}>
                                                {transaction.pts_transaction_id}
                                            </Text>
                                        </Table.Td>
                                        <Table.Td>
                                            <Text size="sm" fw={500}>
                                                {transaction.customer_name}
                                            </Text>
                                            <Text size="xs" c="dimmed">
                                                {transaction.account_no}
                                            </Text>
                                        </Table.Td>
                                        <Table.Td>
                                            <Text size="sm">{transaction.driver_name}</Text>
                                        </Table.Td>
                                        <Table.Td>
                                            <Text size="sm">
                                                {transaction.number_plate || '-'}
                                            </Text>
                                            {transaction.fuel_type && (
                                                <Text size="xs" c="dimmed">
                                                    {transaction.fuel_type}
                                                </Text>
                                            )}
                                        </Table.Td>
                                        <Table.Td>
                                            <Badge size="sm" variant="light">{uiText('common.pump') + ' '}{transaction.pump_id}
                                            </Badge>
                                        </Table.Td>
                                        <Table.Td>
                                            <Text size="sm">{transaction.fuel_grade}</Text>
                                            <Text size="xs" c="dimmed">
                                                R{transaction.price_per_litre.toFixed(2)}/L
                                            </Text>
                                        </Table.Td>
                                        <Table.Td style={{ textAlign: 'right' }}>
                                            <Text size="sm">
                                                {transaction.volume.toFixed(1)}L
                                            </Text>
                                        </Table.Td>
                                        <Table.Td style={{ textAlign: 'right' }}>
                                            <Text size="sm" fw={600}>
                                                R{transaction.amount.toFixed(2)}
                                            </Text>
                                        </Table.Td>
                                        <Table.Td>
                                            <Group gap="xs">
                                                <ActionIcon
                                                    variant="light"
                                                    size="sm"
                                                    onClick={() => {
                                                        setSelectedTransaction(transaction);
                                                        setShowDetails(true);
                                                    }}
                                                >
                                                    <IconEye size={14} />
                                                </ActionIcon>
                                                <ActionIcon
                                                    variant="light"
                                                    color="red"
                                                    size="sm"
                                                    loading={deleteTransaction.isPending}
                                                    onClick={() => handleDeleteTransaction(transaction)}
                                                >
                                                    <IconTrash size={14} />
                                                </ActionIcon>
                                            </Group>
                                        </Table.Td>
                                    </Table.Tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    )}
                </div>

                {/* Pagination */}
                {filteredTransactions.length >= limit && (
                    <Group justify="center">
                        <Pagination
                            total={Math.ceil(filteredTransactions.length / limit)}
                            value={page}
                            onChange={setPage}
                        />
                    </Group>
                )}
            </Stack>

            {/* Transaction Details Modal */}
            <Modal
                opened={showDetails}
                onClose={() => setShowDetails(false)}
                title={uiText('debtors.transactions.detailTitle')}
                size="md"
            >
                {selectedTransaction && (
                    <Stack gap="md">
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('debtors.transactions.ptsId')}</Text>
                            <Text fw={600}>{selectedTransaction.pts_transaction_id}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('debtors.transactions.colDate')}</Text>
                            <Text fw={500}>
                                {format(parseISO(selectedTransaction.transaction_time), 'dd/MM/yyyy HH:mm:ss')}
                            </Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('shifts.cashUpModal.debtorAccount')}</Text>
                            <Stack gap={0} align="flex-end">
                                <Text fw={500}>{selectedTransaction.customer_name}</Text>
                                <Text size="sm" c="dimmed">{selectedTransaction.account_no}</Text>
                            </Stack>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('debtors.transactions.colDriver')}</Text>
                            <Text fw={500}>{selectedTransaction.driver_name}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('debtors.drivers.colVehicle')}</Text>
                            <Text fw={500}>{selectedTransaction.number_plate || uiText('ui.Not_specified')}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('common.pump')}</Text>
                            <Badge>{uiText('common.pump') + ' '}{selectedTransaction.pump_id}</Badge>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('settings.fuelPrice.colGrade')}</Text>
                            <Text fw={500}>{selectedTransaction.fuel_grade}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('common.volume')}</Text>
                            <Text fw={600}>{selectedTransaction.volume.toFixed(3)}{' ' + uiText('common.litres')}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('settings.fuelPrice.pricePerLitre')}</Text>
                            <Text fw={500}>R{selectedTransaction.price_per_litre.toFixed(2)}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">{uiText('reports.debtorsTransactions.totalAmount')}</Text>
                            <Text fw={700} size="lg">R{selectedTransaction.amount.toFixed(2)}</Text>
                        </Group>
                    </Stack>
                )}
            </Modal>
        </Card>
    );
}