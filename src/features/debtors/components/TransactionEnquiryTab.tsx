import { uiText, useUiLanguage } from '@/lib/i18n';
/**
 * TransactionEnquiryTab - Account summary, aging, and transaction history.
 * Mirrors the Hipos "Transaction Enquiry" window.
 */

import {
    Grid, Paper, Text, Table, Badge, Loader, Center, Group, Divider,
} from '@mantine/core';
import { useDebtorTransactions, useDebtorBalance } from '../api/debtors.hooks';
import type { Debtor } from '@/types/debtors';

interface Props {
    debtor: Debtor;
}

function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-ZM', {
        style: 'decimal',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value);
}

function StatBox({ label, value, negative }: { label: string; value: number; negative?: boolean }) {
    const color = negative && value < 0 ? 'red' : undefined;
    return (
        <div>
            <Text size="xs" c="dimmed">{label}</Text>
            <Text fw={700} size="lg" c={color}>{formatCurrency(value)}</Text>
        </div>
    );
}

export function TransactionEnquiryTab({ debtor }: Props) {
  useUiLanguage();
    const { data: transactions, isLoading: txLoading, isError } = useDebtorTransactions(debtor.id);
    const { data: aging, isLoading: agingLoading } = useDebtorBalance(debtor.id);

    const totalDebits = (transactions ?? []).reduce((s, t) => s + t.debit, 0);
    const totalCredits = (transactions ?? []).reduce((s, t) => s + t.credit, 0);

    if (txLoading || agingLoading) {
        return <Center h={200}><Loader size="lg" /></Center>;
    }

    return (
        <>
            {/* ── Account Summary ── */}
            <Grid gutter="md" mb="lg">
                <Grid.Col span={{ base: 12, md: 4 }}>
                    <Paper p="md" withBorder radius="md">
                        <Text fw={600} mb="sm">{uiText('common.details')}</Text>
                        <Group gap="xl">
                            <div>
                                <Text size="xs" c="dimmed">{uiText('debtors.enquiry.acNumber')}</Text>
                                <Text fw={600}>{debtor.accountNumber}</Text>
                            </div>
                            <div>
                                <Text size="xs" c="dimmed">{uiText('settings.attendantsPanel.colName')}</Text>
                                <Text fw={600}>{debtor.companyName}</Text>
                            </div>
                        </Group>
                        <Group gap="xl" mt="sm">
                            <div>
                                <Text size="xs" c="dimmed">{uiText('debtors.enquiry.deposit')}</Text>
                                <Text>{formatCurrency(debtor.deposit)}</Text>
                            </div>
                            <div>
                                <Text size="xs" c="dimmed">{uiText('debtors.settingsTab.creditLimit')}</Text>
                                <Text>{formatCurrency(debtor.creditLimit)}</Text>
                            </div>
                            <div>
                                <Text size="xs" c="dimmed">{uiText('debtors.enquiry.acType')}</Text>
                                <Badge variant="light" size="sm">
                                    {debtor.accountType === 'balance_brought_forward' ? uiText('debtors.general.balanceBroughtForward') : uiText('debtors.general.openItem')}
                                </Badge>
                            </div>
                        </Group>
                    </Paper>
                </Grid.Col>

                <Grid.Col span={{ base: 12, md: 4 }}>
                    <Paper p="md" withBorder radius="md">
                        <Text fw={600} mb="sm">{uiText('debtors.enquiry.current')}</Text>
                        <StatBox label={uiText('debtors.enquiry.openingBalance')} value={debtor.openingBalance} negative />
                        <StatBox label={uiText('ui.Fuel_sales_shown_below')} value={totalDebits} />
                        <Divider my="xs" />
                        <StatBox label={uiText('common.balance')} value={debtor.currentBalance} negative />
                    </Paper>
                </Grid.Col>

                <Grid.Col span={{ base: 12, md: 4 }}>
                    <Paper p="md" withBorder radius="md">
                        <Text fw={600} mb="sm">{uiText('debtors.enquiry.aging')}</Text>
                        {aging ? (
                            <>
                                <StatBox label={uiText('debtors.enquiry.current')} value={aging.currentAmount} negative />
                                <StatBox label={uiText('debtors.discount.days30')} value={aging.days30} negative />
                                <StatBox label={uiText('debtors.enquiry.days60')} value={aging.days60} negative />
                                <StatBox label={uiText('debtors.enquiry.days90')} value={aging.days90} negative />
                                <StatBox label={uiText('debtors.enquiry.days120plus')} value={aging.days120Plus} negative />
                            </>
                        ) : (
                            <Text size="sm" c="dimmed">{uiText('debtors.enquiry.noAging')}</Text>
                        )}
                    </Paper>
                </Grid.Col>
            </Grid>

            {/* ── Transaction History ── */}
            <Paper p="md" withBorder radius="md">
                <Text fw={600} mb="md">{uiText('ui.Fuel_transaction_history_latest_100')}</Text>
                {isError && <Text role="alert" c="red">{uiText('ui.Unable_to_load_fuel_transactions')}</Text>}
                <Table striped highlightOnHover>
                    <Table.Thead>
                        <Table.Tr>
                            <Table.Th>{uiText('common.date')}</Table.Th>
                            <Table.Th>{uiText('common.type')}</Table.Th>
                            <Table.Th>{uiText('debtors.enquiry.colDocNo')}</Table.Th>
                            <Table.Th>{uiText('debtors.enquiry.colReference')}</Table.Th>
                            <Table.Th>{uiText('common.description')}</Table.Th>
                            <Table.Th ta="right">{uiText('debtors.enquiry.colDebit')}</Table.Th>
                            <Table.Th ta="right">{uiText('debtors.enquiry.colCredit')}</Table.Th>
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {(transactions ?? []).map((txn) => (
                            <Table.Tr key={txn.id}>
                                <Table.Td>{new Date(txn.date).toLocaleDateString()}</Table.Td>
                                <Table.Td>
                                    <Badge
                                        size="sm"
                                        variant="light"
                                        color={txn.type === 'payment' || txn.type === 'credit_note' ? 'green' : 'blue'}
                                    >
                                        {txn.type.replace('_', ' ')}
                                    </Badge>
                                </Table.Td>
                                <Table.Td ff="monospace">{txn.docNo}</Table.Td>
                                <Table.Td>{txn.reference}</Table.Td>
                                <Table.Td>{txn.description}</Table.Td>
                                <Table.Td ta="right" c={txn.debit > 0 ? 'red' : undefined}>
                                    {txn.debit > 0 ? formatCurrency(txn.debit) : '-'}
                                </Table.Td>
                                <Table.Td ta="right" c={txn.credit > 0 ? 'green' : undefined}>
                                    {txn.credit > 0 ? formatCurrency(txn.credit) : '-'}
                                </Table.Td>
                            </Table.Tr>
                        ))}
                    </Table.Tbody>
                    <Table.Tfoot>
                        <Table.Tr>
                            <Table.Td colSpan={5}><Text fw={700}>{uiText('debtors.enquiry.totals')}</Text></Table.Td>
                            <Table.Td ta="right"><Text fw={700} c="red">{formatCurrency(totalDebits)}</Text></Table.Td>
                            <Table.Td ta="right"><Text fw={700} c="green">{formatCurrency(totalCredits)}</Text></Table.Td>
                        </Table.Tr>
                    </Table.Tfoot>
                </Table>

                {!isError && (!transactions || transactions.length === 0) && (
                    <Text size="sm" c="dimmed" ta="center" py="md">{uiText('ui.No_fuel_sales_returned')}</Text>
                )}
            </Paper>
        </>
    );
}
