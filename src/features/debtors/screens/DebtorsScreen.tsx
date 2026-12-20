import { useAccess } from '@/features/access/useAccess';
/**
 * DebtorsScreen — main screen with debtor list + tabbed detail view.
 * Mirrors Hipos "Debtors Maintenance" window.
 */

import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Grid, Paper, TextInput, Table, Badge, Tabs, Button,
    Group, Text, Loader, Center, ActionIcon, Modal, Stack, ScrollArea,
} from '@mantine/core';
import {
    IconSearch, IconPlus, IconTrash, IconUser,
    IconSettings, IconDiscount, IconCar, IconReceipt, IconSteeringWheel,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { useDebtors, useCreateDebtor, useUpdateDebtor, useDeleteDebtor } from '../api/debtors.hooks';
import { GeneralTab } from '../components/GeneralTab';
import { SettingsTab } from '../components/SettingsTab';
import { DiscountTab } from '../components/DiscountTab';
import { VehiclesTab } from '../components/VehiclesTab';
import { DriversTab } from '../components/DriversTab';
import { TransactionEnquiryTab } from '../components/TransactionEnquiryTab';
import type { Debtor } from '@/types/debtors';

const emptyContact = { name: '', telephone: '', fax: '', cell: '', email: '' };

function getDefaultDebtor(): Partial<Debtor> {
    return {
        accountNumber: '',
        companyName: '',
        titleInitials: '',
        accountType: 'balance_brought_forward',
        vatRegNo: '',
        companyRegNo: '',
        contact1: { ...emptyContact },
        contact2: { ...emptyContact },
        postalAddress: '',
        physicalAddress: '',
        isMainAccount: true,
        mainAccountNo: '',
        mainAccountName: '',
        debtorCategory: '',
        creditLimit: 1000,
        termsOfPayment: 'Cash',
        chargeInterest: false,
        enterOrderNumber: false,
        enterOdometer: false,
        enterRegionCode: false,
        printBalance: 'system_default',
        statementType: 'monthly',
        sendViaPrint: true,
        sendViaEmail: false,
        accountStatus: 'enabled',
        settlementDiscountPct: 0,
        settlementTerms: 'Cash',
        tradeDiscountCategory: '',
        tradeDiscountPct: 0,
        openingBalance: 0,
        currentBalance: 0,
        deposit: 0,
    };
}

function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-ZM', {
        style: 'decimal',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value);
}

export function DebtorsScreen() {
  const {can}=useAccess();
    const { t } = useTranslation();
    const { data: debtors, isLoading } = useDebtors();
    const createDebtor = useCreateDebtor();
    const updateDebtor = useUpdateDebtor();
    const deleteDebtorMut = useDeleteDebtor();

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [addOpen, setAddOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [newAccNo, setNewAccNo] = useState('');
    const [editedDebtor, setEditedDebtor] = useState<Debtor | null>(null);
    const [hasChanges, setHasChanges] = useState(false);

    // When selecting a debtor, copy it into editable state
    const selectDebtor = useCallback((d: Debtor) => {
        setSelectedId(d.id);
        setEditedDebtor({ ...d });
        setHasChanges(false);
    }, []);

    // Handle field changes on the editable copy
    const handleChange = useCallback((patch: Partial<Debtor>) => {
        setEditedDebtor((prev) => prev ? { ...prev, ...patch } : prev);
        setHasChanges(true);
    }, []);

    // Save changes
    const handleSave = async () => {
        if (!editedDebtor || !selectedId) return;
        try {
            await updateDebtor.mutateAsync({ id: selectedId, data: editedDebtor });
            notifications.show({ color: 'green', title: t('common.save'), message: t('debtors.savedMsg') });
            setHasChanges(false);
        } catch (e) {
            notifications.show({ color: 'red', title: t('debtors.failed'), message: e instanceof Error ? e.message : t('common.error') });
        }
    };

    // Create debtor
    const handleCreate = async () => {
        if (!newName.trim()) return;
        try {
            const created = await createDebtor.mutateAsync({
                ...getDefaultDebtor(),
                accountNumber: newAccNo.trim(),
                companyName: newName.trim(),
            });
            notifications.show({ color: 'green', title: t('debtors.created'), message: `${created.companyName} ${t('debtors.addedMsg')}` });
            setAddOpen(false);
            setNewName('');
            setNewAccNo('');
            selectDebtor(created);
        } catch (e) {
            notifications.show({ color: 'red', title: t('debtors.failed'), message: e instanceof Error ? e.message : t('common.error') });
        }
    };

    // Delete debtor
    const handleDelete = async (d: Debtor) => {
        if (!confirm(t('debtors.deleteConfirm', { name: d.companyName, account: d.accountNumber }))) return;
        try {
            await deleteDebtorMut.mutateAsync(d.id);
            notifications.show({ color: 'green', title: t('debtors.deleted'), message: `${d.companyName} ${t('debtors.removedMsg')}` });
            if (selectedId === d.id) {
                setSelectedId(null);
                setEditedDebtor(null);
            }
        } catch (e) {
            notifications.show({ color: 'red', title: t('debtors.failed'), message: e instanceof Error ? e.message : t('common.error') });
        }
    };

    // Filter debtors by search
    const filtered = (debtors ?? []).filter((d) => {
        const q = search.toLowerCase();
        return (
            d.companyName.toLowerCase().includes(q) ||
            d.accountNumber.toLowerCase().includes(q)
        );
    });

    if (isLoading) {
        return (
            <Screen title={t('debtors.title')}>
                <Center h={300}><Loader size="lg" /></Center>
            </Screen>
        );
    }

    return (
        <Screen
            title={t('debtors.title')}
            actions={
                <Button leftSection={<IconPlus size={16} />} disabled={!can('accounts.post')} onClick={() => { setNewName(''); setNewAccNo(''); setAddOpen(true); }}>
                    {t('debtors.newAccount')}
                </Button>
            }
        >
            <Grid gutter="md">
                {/* ── Left: Account Holder List ── */}
                <Grid.Col span={{ base: 12, md: 4, lg: 3 }}>
                    <Paper p="sm" withBorder radius="md" h="100%">
                        <TextInput
                            placeholder={t('debtors.searchPlaceholder')}
                            leftSection={<IconSearch size={16} />}
                            value={search}
                            onChange={(e) => setSearch(e.currentTarget.value)}
                            mb="sm"
                        />
                        <ScrollArea h="calc(100vh - 280px)">
                            <Table striped highlightOnHover>
                                <Table.Thead>
                                    <Table.Tr>
                                        <Table.Th>{t('debtors.account')}</Table.Th>
                                        <Table.Th>{t('common.name')}</Table.Th>
                                        <Table.Th ta="right">{t('common.balance')}</Table.Th>
                                        <Table.Th />
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {filtered.map((d) => (
                                        <Table.Tr
                                            key={d.id}
                                            onClick={() => selectDebtor(d)}
                                            style={{
                                                cursor: 'pointer',
                                                background: selectedId === d.id ? 'var(--mantine-color-blue-light)' : undefined,
                                            }}
                                        >
                                            <Table.Td fw={600}>{d.accountNumber}</Table.Td>
                                            <Table.Td>{d.companyName}</Table.Td>
                                            <Table.Td ta="right" c={d.currentBalance < 0 ? 'red' : 'green'}>
                                                {formatCurrency(d.currentBalance)}
                                            </Table.Td>
                                            <Table.Td>
                                                <ActionIcon
                                                    variant="subtle" color="red" size="sm"
                                                    disabled={!can('accounts.post')} onClick={(e) => { e.stopPropagation(); handleDelete(d); }}
                                                >
                                                    <IconTrash size={14} />
                                                </ActionIcon>
                                            </Table.Td>
                                        </Table.Tr>
                                    ))}
                                </Table.Tbody>
                            </Table>
                            {filtered.length === 0 && (
                                <Text size="sm" c="dimmed" ta="center" py="md">
                                    {search ? t('debtors.noMatching') : t('debtors.noDebtors')}
                                </Text>
                            )}
                        </ScrollArea>
                    </Paper>
                </Grid.Col>

                {/* ── Right: Tabbed Detail View ── */}
                <Grid.Col span={{ base: 12, md: 8, lg: 9 }}>
                    {editedDebtor ? (
                        <Paper p="md" withBorder radius="md">
                            <Group justify="space-between" mb="md">
                                <Group gap="sm">
                                    <Text fw={700} size="lg">{editedDebtor.companyName}</Text>
                                    <Badge color={editedDebtor.accountStatus === 'enabled' ? 'green' : 'red'}>
                                        {editedDebtor.accountStatus}
                                    </Badge>
                                </Group>
                                <Group gap="sm">
                                    {hasChanges && (
                                        <Button size="sm" loading={updateDebtor.isPending} disabled={!can('accounts.post')} onClick={handleSave}>
                                            {t('debtors.saveChanges')}
                                        </Button>
                                    )}
                                    <Button size="sm" variant="subtle" onClick={() => { setSelectedId(null); setEditedDebtor(null); }}>
                                        {t('common.close')}
                                    </Button>
                                </Group>
                            </Group>

                            <Tabs defaultValue="general">
                                <Tabs.List mb="md">
                                    <Tabs.Tab value="general" leftSection={<IconUser size={16} />}>{t('debtors.tabGeneral')}</Tabs.Tab>
                                    <Tabs.Tab value="settings" leftSection={<IconSettings size={16} />}>{t('debtors.tabSettings')}</Tabs.Tab>
                                    <Tabs.Tab value="discount" leftSection={<IconDiscount size={16} />}>{t('debtors.tabDiscount')}</Tabs.Tab>
                                    <Tabs.Tab value="vehicles" leftSection={<IconCar size={16} />}>{t('debtors.tabVehicles')}</Tabs.Tab>
                                    <Tabs.Tab value="drivers" leftSection={<IconSteeringWheel size={16} />}>{t('debtors.tabDrivers')}</Tabs.Tab>
                                    <Tabs.Tab value="enquiry" leftSection={<IconReceipt size={16} />}>{t('debtors.tabEnquiry')}</Tabs.Tab>
                                </Tabs.List>

                                <Tabs.Panel value="general">
                                    <GeneralTab debtor={editedDebtor} onChange={handleChange} />
                                </Tabs.Panel>

                                <Tabs.Panel value="settings">
                                    <SettingsTab debtor={editedDebtor} onChange={handleChange} />
                                </Tabs.Panel>

                                <Tabs.Panel value="discount">
                                    <DiscountTab debtor={editedDebtor} onChange={handleChange} />
                                </Tabs.Panel>

                                <Tabs.Panel value="vehicles">
                                    <VehiclesTab debtorId={editedDebtor.id} />
                                </Tabs.Panel>

                                <Tabs.Panel value="drivers">
                                    <DriversTab debtorId={editedDebtor.id} />
                                </Tabs.Panel>

                                <Tabs.Panel value="enquiry">
                                    <TransactionEnquiryTab debtor={editedDebtor} />
                                </Tabs.Panel>
                            </Tabs>
                        </Paper>
                    ) : (
                        <Paper p="xl" withBorder radius="md" h="100%">
                            <Center h={300}>
                                <Stack align="center" gap="sm">
                                    <IconUser size={48} color="var(--mantine-color-gray-5)" />
                                    <Text size="lg" c="dimmed">{t('debtors.selectPrompt')}</Text>
                                    <Text size="sm" c="dimmed">{t('debtors.orCreateNew')}</Text>
                                </Stack>
                            </Center>
                        </Paper>
                    )}
                </Grid.Col>
            </Grid>

            {/* ── New Account Holder Modal ── */}
            <Modal opened={addOpen} onClose={() => setAddOpen(false)} title="New Account Holder" centered>
                <Stack gap="sm">
                    <TextInput
                        label="Account Number"
                        placeholder="e.g. 043"
                        value={newAccNo}
                        onChange={(e) => setNewAccNo(e.currentTarget.value)}
                        required
                    />
                    <TextInput
                        label="Company / Surname"
                        placeholder="Company name"
                        value={newName}
                        onChange={(e) => setNewName(e.currentTarget.value)}
                        required
                    />
                    <Button
                        fullWidth
                        loading={createDebtor.isPending}
                        onClick={handleCreate}
                        disabled={!can('accounts.post') || !newName.trim() || !newAccNo.trim()}
                    >
                        Create Debtor
                    </Button>
                </Stack>
            </Modal>
        </Screen>
    );
}
