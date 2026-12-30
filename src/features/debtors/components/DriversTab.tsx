import { uiText, useUiLanguage } from '@/lib/i18n';
/**
 * DriversTab - Driver list for a debtor, wired to /api/drivers.
 * Shows drivers linked to the debtor's vehicles.
 */

import { useState, useMemo } from 'react';
import {
    Table, Button, Group, Text, ActionIcon, Modal, TextInput, Select,
    Switch, Stack, Loader, Center, Badge,
} from '@mantine/core';
import { IconPlus, IconTrash, IconEdit } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useDebtorVehicles, useDrivers, useCreateDriver, useUpdateDriver, useDeleteDriver } from '../api/debtors.hooks';
import type { Driver } from '@/types/debtors';

interface Props {
    debtorId: string;
}

export function DriversTab({ debtorId }: Props) {
  useUiLanguage();
    const { data: vehicles } = useDebtorVehicles(debtorId);
    const { data: allDrivers, isLoading } = useDrivers();
    const createDriverMut = useCreateDriver();
    const updateDriverMut = useUpdateDriver();
    const deleteDriverMut = useDeleteDriver();

    // Filter drivers to only those linked to this debtor's vehicles
    const vehicleIds = useMemo(() => new Set((vehicles ?? []).map((v) => v.id)), [vehicles]);
    const drivers = useMemo(
        () => (allDrivers ?? []).filter((d) => d.vehicle_id && vehicleIds.has(d.vehicle_id)),
        [allDrivers, vehicleIds],
    );

    // Vehicle options for the driver form
    const vehicleOptions = useMemo(
        () => (vehicles ?? []).map((v) => ({ value: v.id, label: `${v.number_plate} (${v.fuel_type})` })),
        [vehicles],
    );

    // ── Modal state ──
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [fullName, setFullName] = useState('');
    const [vehicleId, setVehicleId] = useState<string | null>(null);
    const [nrc, setNrc] = useState('');
    const [nationality, setNationality] = useState('Zambian');
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [isActive, setIsActive] = useState(true);

    const resetForm = () => {
        setEditingId(null);
        setFullName('');
        setVehicleId(null);
        setNrc('');
        setNationality('Zambian');
        setPhone('');
        setEmail('');
        setIsActive(true);
    };

    const openAdd = () => { resetForm(); setModalOpen(true); };

    const openEdit = (d: Driver) => {
        setEditingId(d.id);
        setFullName(d.full_name);
        setVehicleId(d.vehicle_id);
        setNrc(d.nrc ?? '');
        setNationality(d.nationality);
        setPhone(d.phone ?? '');
        setEmail(d.email ?? '');
        setIsActive(d.is_active);
        setModalOpen(true);
    };

    const handleSubmit = async () => {
        if (!fullName.trim()) return;
        const payload: Partial<Driver> = {
            vehicle_id: vehicleId,
            full_name: fullName.trim(),
            nrc: nrc.trim() || null,
            nationality,
            phone: phone.trim() || null,
            email: email.trim() || null,
            is_active: isActive,
        };

        try {
            if (editingId) {
                await updateDriverMut.mutateAsync({ id: editingId, data: payload });
                notifications.show({ color: 'green', title: uiText('ui.Updated'), message: uiText('ui.Driver_updated') });
            } else {
                await createDriverMut.mutateAsync(payload);
                notifications.show({ color: 'green', title: uiText('ui.Added'), message: uiText('ui.Driver_added') });
            }
            setModalOpen(false);
            resetForm();
        } catch (e) {
            notifications.show({ color: 'red', title: uiText('debtors.failed'), message: e instanceof Error ? e.message : uiText('attendants.missingContextTitle') });
        }
    };

    const handleDelete = async (d: Driver) => {
        if (!confirm(`Remove driver ${d.full_name}?`)) return;
        try {
            await deleteDriverMut.mutateAsync(d.id);
            notifications.show({ color: 'green', title: uiText('ui.Removed'), message: `${d.full_name} removed.` });
        } catch (e) {
            notifications.show({ color: 'red', title: uiText('debtors.failed'), message: e instanceof Error ? e.message : uiText('attendants.missingContextTitle') });
        }
    };

    if (isLoading) {
        return <Center h={200}><Loader size="lg" /></Center>;
    }

    return (
        <>
            <Group justify="space-between" mb="md">
                <Text fw={600}>{uiText('debtors.tabDrivers')}</Text>
                <Button
                    size="sm"
                    leftSection={<IconPlus size={14} />}
                    onClick={openAdd}
                    disabled={!vehicles || vehicles.length === 0}
                >{uiText('debtors.drivers.addDriver')}</Button>
            </Group>

            {(!vehicles || vehicles.length === 0) && (
                <Text size="sm" c="dimmed" ta="center" py="md">{uiText('debtors.drivers.noVehiclesFirst')}</Text>
            )}

            {vehicles && vehicles.length > 0 && (
                <>
                    <Table striped highlightOnHover>
                        <Table.Thead>
                            <Table.Tr>
                                <Table.Th>{uiText('attendants.fullName')}</Table.Th>
                                <Table.Th>{uiText('debtors.drivers.colVehicle')}</Table.Th>
                                <Table.Th>NRC</Table.Th>
                                <Table.Th>{uiText('debtors.drivers.colNationality')}</Table.Th>
                                <Table.Th>{uiText('settings.attendantsPanel.colPhone')}</Table.Th>
                                <Table.Th>{uiText('settings.attendantsPanel.colStatus')}</Table.Th>
                                <Table.Th />
                            </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {drivers.map((d) => (
                                <Table.Tr key={d.id}>
                                    <Table.Td fw={600}>{d.full_name}</Table.Td>
                                    <Table.Td ff="monospace">{d.number_plate ?? '-'}</Table.Td>
                                    <Table.Td>{d.nrc ?? '-'}</Table.Td>
                                    <Table.Td>{d.nationality}</Table.Td>
                                    <Table.Td>{d.phone ?? '-'}</Table.Td>
                                    <Table.Td>
                                        <Badge color={d.is_active ? 'green' : 'gray'} size="sm">
                                            {d.is_active ? uiText('settings.attendantsPanel.tagActive') : uiText('common.inactive')}
                                        </Badge>
                                    </Table.Td>
                                    <Table.Td>
                                        <Group gap={4}>
                                            <ActionIcon variant="subtle" color="blue" size="sm" onClick={() => openEdit(d)}>
                                                <IconEdit size={14} />
                                            </ActionIcon>
                                            <ActionIcon variant="subtle" color="red" size="sm" onClick={() => handleDelete(d)}>
                                                <IconTrash size={14} />
                                            </ActionIcon>
                                        </Group>
                                    </Table.Td>
                                </Table.Tr>
                            ))}
                        </Table.Tbody>
                    </Table>

                    {drivers.length === 0 && (
                        <Text size="sm" c="dimmed" ta="center" py="md">{uiText('debtors.drivers.noDrivers')}</Text>
                    )}
                </>
            )}

            {/* ── Add / Edit Driver Modal ── */}
            <Modal
                opened={modalOpen}
                onClose={() => { setModalOpen(false); resetForm(); }}
                title={editingId ? uiText('debtors.drivers.editTitle') : uiText('debtors.drivers.addDriver')}
                centered
            >
                <Stack gap="sm">
                    <TextInput
                        label={uiText('attendants.fullName')}
                        placeholder={uiText('debtors.drivers.namePlaceholder')}
                        value={fullName}
                        onChange={(e) => setFullName(e.currentTarget.value)}
                        required
                    />
                    <Select
                        label={uiText('debtors.drivers.assignedVehicle')}
                        placeholder={uiText('debtors.drivers.selectVehicle')}
                        data={vehicleOptions}
                        value={vehicleId}
                        onChange={setVehicleId}
                        clearable
                    />
                    <TextInput
                        label="NRC"
                        placeholder={uiText('debtors.drivers.nrcLabel')}
                        value={nrc}
                        onChange={(e) => setNrc(e.currentTarget.value)}
                    />
                    <Select
                        label={uiText('debtors.drivers.colNationality')}
                        data={['Zambian', 'Zimbabwean', 'Congolese', 'Tanzanian', 'Malawian', 'Mozambican', 'South African', 'Other']}
                        value={nationality}
                        onChange={(v) => setNationality(v ?? 'Zambian')}
                    />
                    <TextInput
                        label={uiText('settings.attendantsPanel.colPhone')}
                        placeholder={uiText('debtors.drivers.phonePlaceholder')}
                        value={phone}
                        onChange={(e) => setPhone(e.currentTarget.value)}
                    />
                    <TextInput
                        label={uiText('attendants.email')}
                        placeholder={uiText('debtors.drivers.emailPlaceholder')}
                        value={email}
                        onChange={(e) => setEmail(e.currentTarget.value)}
                    />
                    <Switch
                        label={uiText('settings.attendantsPanel.tagActive')}
                        checked={isActive}
                        onChange={(e) => setIsActive(e.currentTarget.checked)}
                    />
                    <Button
                        fullWidth
                        loading={createDriverMut.isPending || updateDriverMut.isPending}
                        onClick={handleSubmit}
                        disabled={!fullName.trim()}
                    >
                        {editingId ? uiText('settings.attendantsPanel.saveBtn') : uiText('debtors.drivers.addDriver')}
                    </Button>
                </Stack>
            </Modal>
        </>
    );
}
