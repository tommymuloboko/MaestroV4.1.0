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
                notifications.show({ color: 'green', title: 'Updated', message: 'Driver updated.' });
            } else {
                await createDriverMut.mutateAsync(payload);
                notifications.show({ color: 'green', title: 'Added', message: 'Driver added.' });
            }
            setModalOpen(false);
            resetForm();
        } catch (e) {
            notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Error' });
        }
    };

    const handleDelete = async (d: Driver) => {
        if (!confirm(`Remove driver ${d.full_name}?`)) return;
        try {
            await deleteDriverMut.mutateAsync(d.id);
            notifications.show({ color: 'green', title: 'Removed', message: `${d.full_name} removed.` });
        } catch (e) {
            notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Error' });
        }
    };

    if (isLoading) {
        return <Center h={200}><Loader size="lg" /></Center>;
    }

    return (
        <>
            <Group justify="space-between" mb="md">
                <Text fw={600}>Drivers</Text>
                <Button
                    size="sm"
                    leftSection={<IconPlus size={14} />}
                    onClick={openAdd}
                    disabled={!vehicles || vehicles.length === 0}
                >
                    Add Driver
                </Button>
            </Group>

            {(!vehicles || vehicles.length === 0) && (
                <Text size="sm" c="dimmed" ta="center" py="md">
                    Add vehicles first before assigning drivers
                </Text>
            )}

            {vehicles && vehicles.length > 0 && (
                <>
                    <Table striped highlightOnHover>
                        <Table.Thead>
                            <Table.Tr>
                                <Table.Th>Full Name</Table.Th>
                                <Table.Th>Vehicle</Table.Th>
                                <Table.Th>NRC</Table.Th>
                                <Table.Th>Nationality</Table.Th>
                                <Table.Th>Phone</Table.Th>
                                <Table.Th>Status</Table.Th>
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
                                            {d.is_active ? 'Active' : 'Inactive'}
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
                        <Text size="sm" c="dimmed" ta="center" py="md">No drivers assigned to this debtor's vehicles</Text>
                    )}
                </>
            )}

            {/* ── Add / Edit Driver Modal ── */}
            <Modal
                opened={modalOpen}
                onClose={() => { setModalOpen(false); resetForm(); }}
                title={editingId ? 'Edit Driver' : 'Add Driver'}
                centered
            >
                <Stack gap="sm">
                    <TextInput
                        label="Full Name"
                        placeholder="Driver full name"
                        value={fullName}
                        onChange={(e) => setFullName(e.currentTarget.value)}
                        required
                    />
                    <Select
                        label="Assigned Vehicle"
                        placeholder="Select vehicle"
                        data={vehicleOptions}
                        value={vehicleId}
                        onChange={setVehicleId}
                        clearable
                    />
                    <TextInput
                        label="NRC"
                        placeholder="National Registration Card"
                        value={nrc}
                        onChange={(e) => setNrc(e.currentTarget.value)}
                    />
                    <Select
                        label="Nationality"
                        data={['Zambian', 'Zimbabwean', 'Congolese', 'Tanzanian', 'Malawian', 'Mozambican', 'South African', 'Other']}
                        value={nationality}
                        onChange={(v) => setNationality(v ?? 'Zambian')}
                    />
                    <TextInput
                        label="Phone"
                        placeholder="Phone number"
                        value={phone}
                        onChange={(e) => setPhone(e.currentTarget.value)}
                    />
                    <TextInput
                        label="Email"
                        placeholder="Email address"
                        value={email}
                        onChange={(e) => setEmail(e.currentTarget.value)}
                    />
                    <Switch
                        label="Active"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.currentTarget.checked)}
                    />
                    <Button
                        fullWidth
                        loading={createDriverMut.isPending || updateDriverMut.isPending}
                        onClick={handleSubmit}
                        disabled={!fullName.trim()}
                    >
                        {editingId ? 'Save Changes' : 'Add Driver'}
                    </Button>
                </Stack>
            </Modal>
        </>
    );
}
