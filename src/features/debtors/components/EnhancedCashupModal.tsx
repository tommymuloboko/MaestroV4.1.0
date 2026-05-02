/**
 * Enhanced Cashup Component
 * Allows selecting specific PTS transactions for debtor accounts during cashup
 */

import { useState, useEffect } from 'react';
import {
    Modal,
    Button,
    Group,
    TextInput,
    NumberInput,
    Select,
    ActionIcon,
    Text,
    Card,
    Stack,
    Grid,
    Badge,
    Divider,
    Alert,
    ScrollArea,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { IconPlus, IconTrash, IconAlertCircle, IconCheck, IconX } from '@tabler/icons-react';
import {
    useDebtors,
    useAvailablePtsTransactions,
    useSubmitEnhancedCashup,
} from '../api/debtors.hooks';
import type {
    EnhancedCashupRequest,
    EnhancedCashupDebtorTransaction,
    AvailablePtsTransaction,
} from '@/types/debtors';

interface EnhancedCashupModalProps {
    opened: boolean;
    onClose: () => void;
    shiftId: string;
    pumpId: number;
    pumpName?: string;
    attendantId?: string;
}

interface SelectedTransaction extends AvailablePtsTransaction {
    debtor_id: string;
    driver_name: string;
    vehicle_id?: string;
}

export function EnhancedCashupModal({
    opened,
    onClose,
    shiftId,
    pumpId,
    pumpName = `Pump ${pumpId}`,
    attendantId,
}: EnhancedCashupModalProps) {
    const [selectedTransactions, setSelectedTransactions] = useState<SelectedTransaction[]>([]);
    
    const form = useForm<Pick<EnhancedCashupRequest, 'declared_card' | 'declared_mobile' | 'declared_cash'>>({
        initialValues: {
            declared_card: 0,
            declared_mobile: 0,
            declared_cash: 0,
        },
    });

    const { data: debtors = [] } = useDebtors();
    const { data: availablePts = [] } = useAvailablePtsTransactions(shiftId, pumpId);
    const submitCashup = useSubmitEnhancedCashup();

    // Calculate totals
    const debtorTotal = selectedTransactions.reduce((sum, tx) => sum + tx.amount, 0);
    const declaredTotal = (form.values.declared_card ?? 0) + (form.values.declared_mobile ?? 0) + (form.values.declared_cash ?? 0) + debtorTotal;
    const ptsTotal = availablePts.reduce((sum, tx) => sum + tx.amount, 0);
    const variance = declaredTotal - ptsTotal;

    // Reset form when modal closes
    useEffect(() => {
        if (!opened) {
            form.reset();
            setSelectedTransactions([]);
        }
    }, [opened]);

    const addDebtorTransaction = () => {
        setSelectedTransactions(prev => [...prev, {
            id: `temp-${Date.now()}`,
            transaction_id: '',
            pump_id: pumpId,
            amount: 0,
            volume: 0,
            fuel_grade: '',
            price_per_litre: 0,
            transaction_date: '',
            debtor_id: '',
            driver_name: '',
            vehicle_id: undefined,
        }]);
    };

    const removeDebtorTransaction = (index: number) => {
        setSelectedTransactions(prev => prev.filter((_, i) => i !== index));
    };

    const updateDebtorTransaction = (index: number, field: keyof SelectedTransaction, value: any) => {
        setSelectedTransactions(prev => prev.map((tx, i) => {
            if (i !== index) return tx;
            
            if (field === 'transaction_id') {
                // Find the PTS transaction and populate details
                const ptsTransaction = availablePts.find(pts => pts.transaction_id === value);
                if (ptsTransaction) {
                    return {
                        ...tx,
                        transaction_id: value,
                        amount: ptsTransaction.amount,
                        volume: ptsTransaction.volume,
                        fuel_grade: ptsTransaction.fuel_grade,
                        price_per_litre: ptsTransaction.price_per_litre,
                        transaction_date: ptsTransaction.transaction_date,
                    };
                }
            }
            
            return { ...tx, [field]: value };
        }));
    };

    const handleSubmit = async (values: typeof form.values) => {
        try {
            // Validate all debtor transactions
            const invalidTransactions = selectedTransactions.filter(tx => 
                !tx.debtor_id || !tx.transaction_id || !tx.driver_name
            );
            
            if (invalidTransactions.length > 0) {
                notifications.show({
                    title: 'Validation Error',
                    message: 'Please complete all debtor transaction details',
                    color: 'red',
                    icon: <IconX size={16} />,
                });
                return;
            }

            // Check for duplicate PTS transactions
            const transactionIds = selectedTransactions.map(tx => tx.transaction_id);
            const duplicates = transactionIds.filter((id, index) => transactionIds.indexOf(id) !== index);
            
            if (duplicates.length > 0) {
                notifications.show({
                    title: 'Validation Error',
                    message: 'Cannot assign the same PTS transaction to multiple debtors',
                    color: 'red',
                    icon: <IconX size={16} />,
                });
                return;
            }

            const debtorTransactions: EnhancedCashupDebtorTransaction[] = selectedTransactions.map(tx => ({
                debtor_id: tx.debtor_id,
                pts_transaction_id: tx.transaction_id,
                driver_name: tx.driver_name,
                vehicle_id: tx.vehicle_id,
                amount: tx.amount,
                volume: tx.volume,
                fuel_grade: tx.fuel_grade,
                price_per_litre: tx.price_per_litre,
                transaction_time: tx.transaction_date,
            }));

            await submitCashup.mutateAsync({
                shiftId,
                data: {
                    pump_id: pumpId,
                    attendant_id: attendantId,
                    declared_card: values.declared_card,
                    declared_mobile: values.declared_mobile,
                    declared_cash: values.declared_cash,
                    debtor_transactions: debtorTransactions,
                },
            });

            notifications.show({
                title: 'Cashup Submitted',
                message: `Enhanced cashup for ${pumpName} completed successfully`,
                color: 'green',
                icon: <IconCheck size={16} />,
            });

            onClose();
        } catch (error) {
            notifications.show({
                title: 'Error',
                message: error instanceof Error ? error.message : 'Failed to submit cashup',
                color: 'red',
                icon: <IconX size={16} />,
            });
        }
    };

    // Get unused PTS transactions (not already selected)
    const usedPtsIds = selectedTransactions.map(tx => tx.transaction_id).filter(Boolean);
    const unusedPtsTransactions = availablePts.filter(pts => !usedPtsIds.includes(pts.transaction_id));

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={`Enhanced Cashup - ${pumpName}`}
            size="xl"
            scrollAreaComponent={ScrollArea.Autosize}
        >
            <form onSubmit={form.onSubmit(handleSubmit)}>
                <Stack gap="lg">
                    {/* Summary Card */}
                    <Card withBorder>
                        <Grid>
                            <Grid.Col span={6}>
                                <Text size="sm" c="dimmed">System Total</Text>
                                <Text size="lg" fw={600}>R {ptsTotal.toFixed(2)}</Text>
                            </Grid.Col>
                            <Grid.Col span={6}>
                                <Text size="sm" c="dimmed">Declared Total</Text>
                                <Text size="lg" fw={600}>R {declaredTotal.toFixed(2)}</Text>
                            </Grid.Col>
                        </Grid>
                        <Divider my="sm" />
                        <Group justify="space-between" align="center">
                            <Text size="sm" c="dimmed">Variance</Text>
                            <Badge
                                color={variance === 0 ? 'green' : variance > 0 ? 'orange' : 'red'}
                                size="lg"
                            >
                                R {variance.toFixed(2)} {variance === 0 ? '(Matched)' : variance > 0 ? '(Over)' : '(Short)'}
                            </Badge>
                        </Group>
                    </Card>

                    {/* Declared Amounts */}
                    <Card withBorder>
                        <Text fw={600} mb="md">Declared Amounts</Text>
                        <Grid>
                            <Grid.Col span={4}>
                                <NumberInput
                                    label="Card Sales"
                                    placeholder="0.00"
                                    decimalScale={2}
                                    leftSection="R"
                                    {...form.getInputProps('declared_card')}
                                />
                            </Grid.Col>
                            <Grid.Col span={4}>
                                <NumberInput
                                    label="Mobile Money"
                                    placeholder="0.00"
                                    decimalScale={2}
                                    leftSection="R"
                                    {...form.getInputProps('declared_mobile')}
                                />
                            </Grid.Col>
                            <Grid.Col span={4}>
                                <NumberInput
                                    label="Cash Sales"
                                    placeholder="0.00"
                                    decimalScale={2}
                                    leftSection="R"
                                    {...form.getInputProps('declared_cash')}
                                />
                            </Grid.Col>
                        </Grid>
                    </Card>

                    {/* Debtor Transactions */}
                    <Card withBorder>
                        <Group justify="space-between" mb="md">
                            <Text fw={600}>Debtor Transactions</Text>
                            <Button
                                leftSection={<IconPlus size={16} />}
                                size="sm"
                                variant="light"
                                onClick={addDebtorTransaction}
                                disabled={unusedPtsTransactions.length === 0}
                            >
                                Add Debtor Sale
                            </Button>
                        </Group>

                        {selectedTransactions.length === 0 ? (
                            <Alert icon={<IconAlertCircle size={16} />}>
                                No debtor transactions added. Use the "Add Debtor Sale" button to assign PTS transactions to debtor accounts.
                            </Alert>
                        ) : (
                            <Stack gap="md">
                                {selectedTransactions.map((tx, index) => (
                                    <Card key={index} withBorder p="sm" bg="gray.0">
                                        <Grid align="end">
                                            <Grid.Col span={3}>
                                                <Select
                                                    label="PTS Transaction"
                                                    placeholder="Select transaction"
                                                    data={unusedPtsTransactions.concat(
                                                        tx.transaction_id ? [availablePts.find(pts => pts.transaction_id === tx.transaction_id)!] : []
                                                    ).filter(Boolean).map(pts => ({
                                                        value: pts.transaction_id,
                                                        label: `${pts.transaction_id} - R${pts.amount.toFixed(2)} (${pts.volume.toFixed(1)}L)`,
                                                    }))}
                                                    value={tx.transaction_id}
                                                    onChange={(value) => updateDebtorTransaction(index, 'transaction_id', value)}
                                                />
                                            </Grid.Col>
                                            <Grid.Col span={3}>
                                                <Select
                                                    label="Debtor Account"
                                                    placeholder="Select debtor"
                                                    data={debtors.map(debtor => ({
                                                        value: debtor.id,
                                                        label: `${debtor.companyName} (${debtor.accountNumber})`,
                                                    }))}
                                                    value={tx.debtor_id}
                                                    onChange={(value) => updateDebtorTransaction(index, 'debtor_id', value)}
                                                />
                                            </Grid.Col>
                                            <Grid.Col span={3}>
                                                <TextInput
                                                    label="Driver Name"
                                                    placeholder="Enter driver name"
                                                    value={tx.driver_name}
                                                    onChange={(e) => updateDebtorTransaction(index, 'driver_name', e.target.value)}
                                                />
                                            </Grid.Col>
                                            <Grid.Col span={2}>
                                                <Text size="sm" c="dimmed">Amount</Text>
                                                <Text fw={600}>R {tx.amount.toFixed(2)}</Text>
                                            </Grid.Col>
                                            <Grid.Col span={1}>
                                                <ActionIcon
                                                    color="red"
                                                    variant="light"
                                                    onClick={() => removeDebtorTransaction(index)}
                                                >
                                                    <IconTrash size={16} />
                                                </ActionIcon>
                                            </Grid.Col>
                                        </Grid>
                                    </Card>
                                ))}
                                
                                <Group justify="space-between">
                                    <Text c="dimmed">Total Debtor Sales:</Text>
                                    <Text fw={600} size="lg">R {debtorTotal.toFixed(2)}</Text>
                                </Group>
                            </Stack>
                        )}
                    </Card>

                    {/* Actions */}
                    <Group justify="flex-end">
                        <Button variant="outline" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            loading={submitCashup.isPending}
                            disabled={declaredTotal === 0}
                        >
                            Submit Cashup
                        </Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    );
}