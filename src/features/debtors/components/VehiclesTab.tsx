/**
 * VehiclesTab - Vehicle list for a debtor, wired to /api/vehicles.
 * Columns: number_plate, mileage, tank_capacity, fuel_type, is_active
 */

import { useState } from 'react';
import {
    Table, Button, Group, Text, ActionIcon, Modal, TextInput, Select,
    NumberInput, Switch, Stack, Loader, Center, Badge,
} from '@mantine/core';
import { IconPlus, IconTrash, IconEdit } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useDebtorVehicles, useAddVehicle, useUpdateVehicle, useRemoveVehicle } from '../api/debtors.hooks';
import type { DebtorVehicle } from '@/types/debtors';

interface Props {
    debtorId: string;
}

const FUEL_TYPES = ['Diesel', 'Petrol', 'Unleaded', 'Paraffin', 'LPG'];

export function VehiclesTab({ debtorId }: Props) {
    const { data: vehicles, isLoading } = useDebtorVehicles(debtorId);
    const addVehicle = useAddVehicle();
    const updateVehicle = useUpdateVehicle();
    const removeVehicle = useRemoveVehicle();

    // ── Modal state ──
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [numberPlate, setNumberPlate] = useState('');
    const [mileage, setMileage] = useState<number>(0);
    const [tankCapacity, setTankCapacity] = useState<number | ''>('');
    const [fuelType, setFuelType] = useState('Diesel');
    const [isActive, setIsActive] = useState(true);

    const resetForm = () => {
        setEditingId(null);
        setNumberPlate('');
        setMileage(0);
        setTankCapacity('');
        setFuelType('Diesel');
        setIsActive(true);
    };

    const openAdd = () => { resetForm(); setModalOpen(true); };

    const openEdit = (v: DebtorVehicle) => {
        setEditingId(v.id);
        setNumberPlate(v.number_plate);
        setMileage(v.mileage);
        setTankCapacity(v.tank_capacity ?? '');
        setFuelType(v.fuel_type);
        setIsActive(v.is_active);
        setModalOpen(true);
    };

    const handleSubmit = async () => {
        if (!numberPlate.trim()) return;
        const payload: Partial<DebtorVehicle> = {
            number_plate: numberPlate.trim().toUpperCase(),
            mileage,
            tank_capacity: tankCapacity === '' ? null : Number(tankCapacity),
            fuel_type: fuelType,
            is_active: isActive,
        };

        try {
            if (editingId) {
                payload.debtor_id = debtorId;
                await updateVehicle.mutateAsync({ id: editingId, data: payload });
                notifications.show({ color: 'green', title: 'Updated', message: 'Vehicle updated.' });
            } else {
                await addVehicle.mutateAsync({ debtorId, data: payload });
                notifications.show({ color: 'green', title: 'Added', message: 'Vehicle added.' });
            }
            setModalOpen(false);
            resetForm();
        } catch (e) {
            notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Error' });
        }
    };

    const handleRemove = async (v: DebtorVehicle) => {
        if (!confirm(`Remove vehicle ${v.number_plate}?`)) return;
        try {
            await removeVehicle.mutateAsync({ debtorId, vehicleId: v.id });
            notifications.show({ color: 'green', title: 'Removed', message: `${v.number_plate} removed.` });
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
                <Text fw={600}>Vehicles</Text>
                <Button size="sm" leftSection={<IconPlus size={14} />} onClick={openAdd}>
                    Add Vehicle
                </Button>
            </Group>

            <Table striped highlightOnHover>
                <Table.Thead>
                    <Table.Tr>
                        <Table.Th>Number Plate</Table.Th>
                        <Table.Th ta="right">Mileage (km)</Table.Th>
                        <Table.Th ta="right">Tank (L)</Table.Th>
                        <Table.Th>Fuel Type</Table.Th>
                        <Table.Th>Status</Table.Th>
                        <Table.Th />
                    </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                    {(vehicles ?? []).map((v) => (
                        <Table.Tr key={v.id}>
                            <Table.Td fw={600} ff="monospace">{v.number_plate}</Table.Td>
                            <Table.Td ta="right">{v.mileage.toLocaleString()}</Table.Td>
                            <Table.Td ta="right">{v.tank_capacity ?? '-'}</Table.Td>
                            <Table.Td>{v.fuel_type}</Table.Td>
                            <Table.Td>
                                <Badge color={v.is_active ? 'green' : 'gray'} size="sm">
                                    {v.is_active ? 'Active' : 'Inactive'}
                                </Badge>
                            </Table.Td>
                            <Table.Td>
                                <Group gap={4}>
                                    <ActionIcon variant="subtle" color="blue" size="sm" onClick={() => openEdit(v)}>
                                        <IconEdit size={14} />
                                    </ActionIcon>
                                    <ActionIcon variant="subtle" color="red" size="sm" onClick={() => handleRemove(v)}>
                                        <IconTrash size={14} />
                                    </ActionIcon>
                                </Group>
                            </Table.Td>
                        </Table.Tr>
                    ))}
                </Table.Tbody>
            </Table>

            {(!vehicles || vehicles.length === 0) && (
                <Text size="sm" c="dimmed" ta="center" py="md">No vehicles registered for this debtor</Text>
            )}

            {/* ── Add / Edit Vehicle Modal ── */}
            <Modal
                opened={modalOpen}
                onClose={() => { setModalOpen(false); resetForm(); }}
                title={editingId ? 'Edit Vehicle' : 'Add Vehicle'}
                centered
            >
                <Stack gap="sm">
                    <TextInput
                        label="Number Plate"
                        placeholder="e.g. ALU 1234 ZM"
                        value={numberPlate}
                        onChange={(e) => setNumberPlate(e.currentTarget.value)}
                        required
                    />
                    <NumberInput
                        label="Mileage (km)"
                        placeholder="Current mileage"
                        value={mileage}
                        onChange={(v) => setMileage(Number(v) || 0)}
                        min={0}
                    />
                    <NumberInput
                        label="Tank Capacity (L)"
                        placeholder="Litres"
                        value={tankCapacity}
                        onChange={(v) => setTankCapacity(v === '' ? '' : Number(v))}
                        min={0}
                    />
                    <Select
                        label="Fuel Type"
                        data={FUEL_TYPES}
                        value={fuelType}
                        onChange={(v) => setFuelType(v ?? 'Diesel')}
                    />
                    <Switch
                        label="Active"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.currentTarget.checked)}
                    />
                    <Button
                        fullWidth
                        loading={addVehicle.isPending || updateVehicle.isPending}
                        onClick={handleSubmit}
                        disabled={!numberPlate.trim()}
                    >
                        {editingId ? 'Save Changes' : 'Add Vehicle'}
                    </Button>
                </Stack>
            </Modal>
        </>
    );
}
