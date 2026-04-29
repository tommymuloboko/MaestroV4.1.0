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
                title: 'Transaction Deleted',
                message: 'Debtor transaction has been deleted and balance adjusted',
                color: 'green',
                icon: <IconCheck size={16} />,
            });
        } catch (error) {
            notifications.show({
                title: 'Error',
                message: error instanceof Error ? error.message : 'Failed to delete transaction',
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
                    <Text size="lg" fw={600}>
                        Debtor Fuel Transactions
                        {filteredTransactions.length > 0 && (
                            <Badge ml="sm" size="sm">
                                {filteredTransactions.length} transactions
                            </Badge>
                        )}
                    </Text>
                </Group>

                {/* Filters */}
                <Group>
                    <TextInput
                        placeholder="Search transactions..."
                        leftSection={<IconSearch size={16} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        style={{ flex: 1 }}
                    />
                    
                    {!debtorId && (
                        <Select
                            placeholder="Filter by debtor"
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
                        placeholder="Filter by date range"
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
                            {isLoading ? 'Loading transactions...' : 
                             search || selectedDebtor || dateRange[0] ? 
                             'No transactions found matching your filters.' : 
                             'No debtor transactions found.'}
                        </Alert>
                    ) : (
                        <Table striped highlightOnHover>
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th>Date & Time</Table.Th>
                                    <Table.Th>PTS Transaction</Table.Th>
                                    <Table.Th>Debtor</Table.Th>
                                    <Table.Th>Driver</Table.Th>
                                    <Table.Th>Vehicle</Table.Th>
                                    <Table.Th>Pump</Table.Th>
                                    <Table.Th>Fuel</Table.Th>
                                    <Table.Th style={{ textAlign: 'right' }}>Volume</Table.Th>
                                    <Table.Th style={{ textAlign: 'right' }}>Amount</Table.Th>
                                    <Table.Th>Actions</Table.Th>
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
                                            <Badge size="sm" variant="light">
                                                Pump {transaction.pump_id}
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
                title="Transaction Details"
                size="md"
            >
                {selectedTransaction && (
                    <Stack gap="md">
                        <Group justify="space-between">
                            <Text c="dimmed">PTS Transaction ID</Text>
                            <Text fw={600}>{selectedTransaction.pts_transaction_id}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Date & Time</Text>
                            <Text fw={500}>
                                {format(parseISO(selectedTransaction.transaction_time), 'dd/MM/yyyy HH:mm:ss')}
                            </Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Debtor Account</Text>
                            <Stack gap={0} align="flex-end">
                                <Text fw={500}>{selectedTransaction.customer_name}</Text>
                                <Text size="sm" c="dimmed">{selectedTransaction.account_no}</Text>
                            </Stack>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Driver</Text>
                            <Text fw={500}>{selectedTransaction.driver_name}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Vehicle</Text>
                            <Text fw={500}>{selectedTransaction.number_plate || 'Not specified'}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Pump</Text>
                            <Badge>Pump {selectedTransaction.pump_id}</Badge>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Fuel Grade</Text>
                            <Text fw={500}>{selectedTransaction.fuel_grade}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Volume</Text>
                            <Text fw={600}>{selectedTransaction.volume.toFixed(3)} Litres</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Price per Litre</Text>
                            <Text fw={500}>R{selectedTransaction.price_per_litre.toFixed(2)}</Text>
                        </Group>
                        <Group justify="space-between">
                            <Text c="dimmed">Total Amount</Text>
                            <Text fw={700} size="lg">R{selectedTransaction.amount.toFixed(2)}</Text>
                        </Group>
                    </Stack>
                )}
            </Modal>
        </Card>
    );
}