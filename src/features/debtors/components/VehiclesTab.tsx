import { uiText, useUiLanguage } from '@/lib/i18n';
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
  useUiLanguage();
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
                notifications.show({ color: 'green', title: uiText('ui.Updated'), message: uiText('ui.Vehicle_updated') });
            } else {
                await addVehicle.mutateAsync({ debtorId, data: payload });
                notifications.show({ color: 'green', title: uiText('ui.Added'), message: uiText('ui.Vehicle_added') });
            }
            setModalOpen(false);
            resetForm();
        } catch (e) {
            notifications.show({ color: 'red', title: uiText('debtors.failed'), message: e instanceof Error ? e.message : uiText('attendants.missingContextTitle') });
        }
    };

    const handleRemove = async (v: DebtorVehicle) => {
        if (!confirm(`Remove vehicle ${v.number_plate}?`)) return;
        try {
            await removeVehicle.mutateAsync({ debtorId, vehicleId: v.id });
            notifications.show({ color: 'green', title: uiText('ui.Removed'), message: `${v.number_plate} removed.` });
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
                <Text fw={600}>{uiText('debtors.tabVehicles')}</Text>
                <Button size="sm" leftSection={<IconPlus size={14} />} onClick={openAdd}>{uiText('debtors.vehicles.addVehicle')}</Button>
            </Group>

            <Table striped highlightOnHover>
                <Table.Thead>
                    <Table.Tr>
                        <Table.Th>{uiText('debtors.vehicles.colPlate')}</Table.Th>
                        <Table.Th ta="right">{uiText('debtors.vehicles.colMileage')}</Table.Th>
                        <Table.Th ta="right">{uiText('debtors.vehicles.colTank')}</Table.Th>
                        <Table.Th>{uiText('debtors.vehicles.colFuelType')}</Table.Th>
                        <Table.Th>{uiText('settings.attendantsPanel.colStatus')}</Table.Th>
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
                                    {v.is_active ? uiText('settings.attendantsPanel.tagActive') : uiText('common.inactive')}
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
                <Text size="sm" c="dimmed" ta="center" py="md">{uiText('debtors.vehicles.noVehicles')}</Text>
            )}

            {/* ── Add / Edit Vehicle Modal ── */}
            <Modal
                opened={modalOpen}
                onClose={() => { setModalOpen(false); resetForm(); }}
                title={editingId ? uiText('debtors.vehicles.editTitle') : uiText('debtors.vehicles.addVehicle')}
                centered
            >
                <Stack gap="sm">
                    <TextInput
                        label={uiText('debtors.vehicles.colPlate')}
                        placeholder={uiText('debtors.vehicles.platePlaceholder')}
                        value={numberPlate}
                        onChange={(e) => setNumberPlate(e.currentTarget.value)}
                        required
                    />
                    <NumberInput
                        label={uiText('debtors.vehicles.colMileage')}
                        placeholder={uiText('debtors.vehicles.mileagePlaceholder')}
                        value={mileage}
                        onChange={(v) => setMileage(Number(v) || 0)}
                        min={0}
                    />
                    <NumberInput
                        label={uiText('pos.fleet.tankCapacity')}
                        placeholder={uiText('common.litres')}
                        value={tankCapacity}
                        onChange={(v) => setTankCapacity(v === '' ? '' : Number(v))}
                        min={0}
                    />
                    <Select
                        label={uiText('debtors.vehicles.colFuelType')}
                        data={FUEL_TYPES}
                        value={fuelType}
                        onChange={(v) => setFuelType(v ?? 'Diesel')}
                    />
                    <Switch
                        label={uiText('settings.attendantsPanel.tagActive')}
                        checked={isActive}
                        onChange={(e) => setIsActive(e.currentTarget.checked)}
                    />
                    <Button
                        fullWidth
                        loading={addVehicle.isPending || updateVehicle.isPending}
                        onClick={handleSubmit}
                        disabled={!numberPlate.trim()}
                    >
                        {editingId ? uiText('settings.attendantsPanel.saveBtn') : uiText('debtors.vehicles.addVehicle')}
                    </Button>
                </Stack>
            </Modal>
        </>
    );
}
