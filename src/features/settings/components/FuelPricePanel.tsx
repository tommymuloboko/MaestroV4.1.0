import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * FuelPricePanel - Allows managers to view and change fuel prices per grade.
 * Uses mock data until backend endpoints are available.
 */

import { useState, useEffect, useCallback } from 'react';
import {
    Stack, Table, NumberInput, Button, Group, Text, Badge,
    Loader, Center, Paper, ActionIcon, Modal, TextInput, Alert, ThemeIcon, ScrollArea,
} from '@mantine/core';
import { IconPlus, IconPencil, IconCheck, IconX, IconGasStation, IconInfoCircle } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';

// ─── Types ───────────────────────────────────────────────────

interface FuelGrade {
    id: string;
    name: string;
    currentPrice: number;
    previousPrice: number;
    unit: string;
    lastChanged: string;
    changedBy: string;
}

// ─── Mock Data ───────────────────────────────────────────────

const INITIAL_GRADES: FuelGrade[] = [
    {
        id: 'fg-1', name: 'Diesel 50ppm', currentPrice: 25.50, previousPrice: 24.80,
        unit: `${stationCurrency.symbol}/L`, lastChanged: '2026-02-15T10:00:00Z', changedBy: 'Admin',
    },
    {
        id: 'fg-2', name: 'Petrol 93', currentPrice: 27.00, previousPrice: 26.50,
        unit: `${stationCurrency.symbol}/L`, lastChanged: '2026-02-15T10:00:00Z', changedBy: 'Admin',
    },
    {
        id: 'fg-3', name: 'Petrol 95', currentPrice: 28.20, previousPrice: 27.80,
        unit: `${stationCurrency.symbol}/L`, lastChanged: '2026-02-15T10:00:00Z', changedBy: 'Admin',
    },
    {
        id: 'fg-4', name: 'Kerosene', currentPrice: 22.00, previousPrice: 21.50,
        unit: `${stationCurrency.symbol}/L`, lastChanged: '2026-01-28T08:00:00Z', changedBy: 'Admin',
    },
];

// Simulate API delay
const delay = (ms = 300) => new Promise<void>((r) => setTimeout(r, ms));

function formatCurrency(value: number): string {
    return value.toFixed(2);
}

function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-ZM', {
        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
}

// ─── Component ───────────────────────────────────────────────

export function FuelPricePanel() {
  useUiLanguage();
    const [grades, setGrades] = useState<FuelGrade[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // Editing state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editPrice, setEditPrice] = useState<number>(0);
    const [saving, setSaving] = useState(false);

    // Add grade modal
    const [addOpen, setAddOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [newPrice, setNewPrice] = useState<number>(0);

    const loadData = useCallback(async () => {
        setIsLoading(true);
        await delay();
        setGrades([...INITIAL_GRADES]);
        setIsLoading(false);
    }, []);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    // Start editing a price
    const startEdit = (grade: FuelGrade) => {
        setEditingId(grade.id);
        setEditPrice(grade.currentPrice);
    };

    // Cancel editing
    const cancelEdit = () => {
        setEditingId(null);
        setEditPrice(0);
    };

    // Save price change
    const savePrice = async (grade: FuelGrade) => {
        if (editPrice <= 0) {
            notifications.show({ color: 'red', title: uiText('ui.Invalid'), message: uiText('ui.Price_must_be_greater_than_zero') });
            return;
        }
        if (editPrice === grade.currentPrice) {
            cancelEdit();
            return;
        }

        setSaving(true);
        await delay(500);

        setGrades((prev) =>
            prev.map((g) =>
                g.id === grade.id
                    ? {
                        ...g,
                        previousPrice: g.currentPrice,
                        currentPrice: editPrice,
                        lastChanged: new Date().toISOString(),
                        changedBy: 'Manager', // Would come from auth context in production
                    }
                    : g,
            ),
        );

        notifications.show({
            color: 'green',
            title: uiText('settings.fuelPrice.priceUpdated'),
            message: `${grade.name}: ${stationCurrency.symbol}${formatCurrency(grade.currentPrice)} → ${stationCurrency.symbol}${formatCurrency(editPrice)}`,
        });

        setSaving(false);
        setEditingId(null);
    };

    // Add new fuel grade
    const handleAddGrade = async () => {
        if (!newName.trim() || newPrice <= 0) return;
        setSaving(true);
        await delay(400);

        const newGrade: FuelGrade = {
            id: `fg-${Date.now()}`,
            name: newName.trim(),
            currentPrice: newPrice,
            previousPrice: 0,
            unit: `${stationCurrency.symbol}/L`,
            lastChanged: new Date().toISOString(),
            changedBy: 'Manager',
        };

        setGrades((prev) => [...prev, newGrade]);
        notifications.show({ color: 'green', title: uiText('ui.Added'), message: `${newGrade.name} added at ${stationCurrency.symbol}${formatCurrency(newPrice)}/L.` });
        setAddOpen(false);
        setNewName('');
        setNewPrice(0);
        setSaving(false);
    };

    if (isLoading) {
        return <Center h={200}><Loader size="lg" /></Center>;
    }

    return (
        <Stack gap="lg">
            <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">{uiText('ui.Update_selling_prices_for_each_fuel_grade_Changes_take_effect_im')}</Alert>

            <Group justify="flex-end">
                <Button
                    size="sm"
                    leftSection={<IconPlus size={14} />}
                    color="brand"
                    onClick={() => { setNewName(''); setNewPrice(0); setAddOpen(true); }}
                >{uiText('settings.fuelPrice.addGrade')}</Button>
            </Group>

            <Paper radius="md" withBorder>
                <ScrollArea>
                    <Table striped highlightOnHover>
                        <Table.Thead>
                            <Table.Tr>
                                <Table.Th>{uiText('settings.fuelPrice.colGrade')}</Table.Th>
                                <Table.Th ta="right">{uiText('settings.fuelPrice.colCurrent')}</Table.Th>
                                <Table.Th ta="right">{uiText('settings.fuelPrice.colPrevious')}</Table.Th>
                                <Table.Th ta="center">{uiText('settings.fuelPrice.colChange')}</Table.Th>
                                <Table.Th>{uiText('settings.fuelPrice.colLastUpdated')}</Table.Th>
                                <Table.Th>{uiText('settings.fuelPrice.colChangedBy')}</Table.Th>
                                <Table.Th style={{ width: 100 }}>{uiText('settings.attendantsPanel.colActions')}</Table.Th>
                            </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {grades.map((grade) => {
                                const diff = grade.currentPrice - grade.previousPrice;
                                const pctChange = grade.previousPrice > 0
                                    ? ((diff / grade.previousPrice) * 100).toFixed(1)
                                    : '-';
                                const isEditing = editingId === grade.id;

                                return (
                                    <Table.Tr key={grade.id}>
                                        <Table.Td>
                                            <Group gap="xs">
                                                <ThemeIcon size={28} radius="md" color="orange" variant="light">
                                                    <IconGasStation size={14} />
                                                </ThemeIcon>
                                                <Text fw={600} size="sm">{grade.name}</Text>
                                            </Group>
                                        </Table.Td>
                                        <Table.Td ta="right">
                                            {isEditing ? (
                                                <NumberInput
                                                    value={editPrice}
                                                    onChange={(v) => setEditPrice(Number(v) || 0)}
                                                    decimalScale={2}
                                                    fixedDecimalScale
                                                    prefix={`${stationCurrency.symbol} `}
                                                    min={0.01}
                                                    step={0.10}
                                                    size="sm"
                                                    style={{ maxWidth: 140 }}
                                                    autoFocus
                                                />
                                            ) : (
                                                <Text fw={700}>{stationCurrency.symbol} {formatCurrency(grade.currentPrice)}</Text>
                                            )}
                                        </Table.Td>
                                        <Table.Td ta="right" c="dimmed">
                                            {stationCurrency.symbol} {formatCurrency(grade.previousPrice)}
                                        </Table.Td>
                                        <Table.Td ta="center">
                                    {grade.previousPrice > 0 ? (
                                        <Badge
                                            size="sm"
                                            variant="light"
                                            color={diff > 0 ? 'red' : diff < 0 ? 'green' : 'gray'}
                                        >
                                            {diff > 0 ? '+' : ''}{pctChange}%
                                        </Badge>
                                    ) : (
                                        <Text size="sm" c="dimmed">{uiText('settings.fuelPrice.newBadge')}</Text>
                                    )}
                                </Table.Td>
                                <Table.Td>
                                    <Text size="sm">{formatDate(grade.lastChanged)}</Text>
                                </Table.Td>
                                <Table.Td>
                                    <Text size="sm">{grade.changedBy}</Text>
                                </Table.Td>
                                <Table.Td>
                                    {isEditing ? (
                                        <Group gap={4}>
                                            <ActionIcon
                                                variant="filled" color="green" size="sm"
                                                loading={saving}
                                                onClick={() => savePrice(grade)}
                                            >
                                                <IconCheck size={14} />
                                            </ActionIcon>
                                            <ActionIcon variant="light" color="gray" size="sm" onClick={cancelEdit}>
                                                <IconX size={14} />
                                            </ActionIcon>
                                        </Group>
                                    ) : (
                                        <ActionIcon variant="light" color="blue" size="sm" onClick={() => startEdit(grade)}>
                                            <IconPencil size={14} />
                                        </ActionIcon>
                                    )}
                                </Table.Td>
                            </Table.Tr>
                        );
                    })}
                </Table.Tbody>
                </Table>
                </ScrollArea>
            </Paper>

            {grades.length === 0 && (
                <Text size="sm" c="dimmed" ta="center" py="md">{uiText('settings.fuelPrice.noGrades')}</Text>
            )}

            {/* Summary cards */}
            <Paper p="md" withBorder radius="md" bg="var(--grey-50)">
                <Text size="xs" c="dimmed" tt="uppercase" fw={700} mb="sm">{uiText('settings.fuelPrice.priceSummary')}</Text>
                <Group gap="xl">
                    {grades.map((g) => (
                        <div key={g.id}>
                            <Text size="xs" c="dimmed">{g.name}</Text>
                            <Text fw={700} size="lg">{stationCurrency.symbol} {formatCurrency(g.currentPrice)}<Text span size="xs" c="dimmed"> /{g.unit.replace(`${stationCurrency.symbol}/`, '')}</Text></Text>
                        </div>
                    ))}
                </Group>
            </Paper>

            {/* Add Grade Modal */}
            <Modal opened={addOpen} onClose={() => setAddOpen(false)} title={uiText('settings.fuelPrice.addGradeTitle')} centered>
                <Stack gap="sm">
                    <TextInput
                        label={uiText('settings.fuelPrice.gradeName')}
                        placeholder={uiText('settings.fuelPrice.gradeNamePlaceholder')}
                        value={newName}
                        onChange={(e) => setNewName(e.currentTarget.value)}
                        required
                    />
                    <NumberInput
                        label={uiText('settings.fuelPrice.pricePerLitre')}
                        prefix={`${stationCurrency.symbol} `}
                        value={newPrice}
                        onChange={(v) => setNewPrice(Number(v) || 0)}
                        decimalScale={2}
                        fixedDecimalScale
                        min={0.01}
                        required
                    />
                    <Button
                        fullWidth loading={saving}
                        onClick={handleAddGrade}
                        disabled={!newName.trim() || newPrice <= 0}
                    >{uiText('settings.fuelPrice.addGrade')}</Button>
                </Stack>
            </Modal>
        </Stack>
    );
}
