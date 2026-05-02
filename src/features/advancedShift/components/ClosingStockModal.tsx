/**
 * ClosingStockModal
 *
 * Opens immediately after a shift is ended.
 * Shows ATG tank readings for Diesel and Unleaded, allows the user to enter
 * manual dip readings, calculates the variance, and on Submit saves the record
 * as "Closing Stock" — which automatically becomes the Opening Stock for the
 * next shift.
 */

import { useState, useMemo } from 'react';
import {
  Modal,
  Stack,
  Group,
  Text,
  Title,
  NumberInput,
  Button,
  Table,
  Badge,
  Divider,
  Paper,
  SimpleGrid,
  Alert,
  ScrollArea,
  Box,
} from '@mantine/core';
import {
  IconDroplet,
  IconRuler,
  IconThermometer,
  IconAlertTriangle,
  IconCheck,
  IconDatabase,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useTanks } from '@/features/tanks/api/tanks.hooks';
import type { Tank } from '@/types/tanks';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ClosingStockRecord {
  id: string;
  shift_id: string;
  shift_number: string;
  recorded_at: string;
  tanks: ClosingTankEntry[];
}

export interface ClosingTankEntry {
  name: string;                  // e.g. "Diesel", "Unleaded"
  atg_product_height_mm: number;
  atg_volume_litres: number;
  atg_temperature_c: number;
  manual_height_mm: number;
  manual_volume_litres: number;
  variance_litres: number;       // atg_volume - manual_volume
}

// ─── Storage helpers ─────────────────────────────────────────────────────────

const STORAGE_KEY = 'closingStockReports';

function loadRecords(): ClosingStockRecord[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function saveRecord(record: ClosingStockRecord) {
  const all = loadRecords();
  all.unshift(record);                     // newest first
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

/** Latest closing stock — used as opening stock for the new shift */
export function getLatestClosingStock(): ClosingStockRecord | null {
  const all = loadRecords();
  return all.length > 0 ? all[0] : null;
}

// ─── Demo / fallback ATG data ─────────────────────────────────────────────────

interface AtgReading {
  name: string;
  atgHeight: number;   // mm
  atgVolume: number;   // L
  atgTemp: number;     // °C
  fuelType: string;
}

const DEMO_ATG: AtgReading[] = [
  { name: 'Diesel ATG Tank',    atgHeight: 677.8,  atgVolume: 8955.3, atgTemp: 29.0, fuelType: 'diesel' },
  { name: 'Unleaded ATG Tank',  atgHeight: 677.8,  atgVolume: 8955.3, atgTemp: 29.0, fuelType: 'unleaded' },
];

function mapTanksToAtg(tanks: Tank[]): AtgReading[] {
  const diesel   = tanks.find(t => t.fuelType?.toLowerCase().includes('diesel'));
  const unleaded = tanks.find(t =>
    t.fuelType?.toLowerCase().includes('unleaded') ||
    t.fuelType?.toLowerCase().includes('petrol'),
  );

  return [
    {
      name:      diesel ? `${diesel.name} ATG Tank` : 'Diesel ATG Tank',
      atgHeight: diesel ? (diesel.productHeight ?? 677.8) : 677.8,
      atgVolume: diesel ? (diesel.currentVolume ?? 8955.3) : 8955.3,
      atgTemp:   diesel ? (diesel.temperature   ?? 29.0)   : 29.0,
      fuelType:  'diesel',
    },
    {
      name:      unleaded ? `${unleaded.name} ATG Tank` : 'Unleaded ATG Tank',
      atgHeight: unleaded ? (unleaded.productHeight ?? 677.8) : 677.8,
      atgVolume: unleaded ? (unleaded.currentVolume ?? 8955.3) : 8955.3,
      atgTemp:   unleaded ? (unleaded.temperature   ?? 29.0)   : 29.0,
      fuelType:  'unleaded',
    },
  ];
}

// ─── Per-tank row state ───────────────────────────────────────────────────────

interface TankDipState {
  manualHeight: number | string;
  manualVolume: number | string;
}

const emptyDip = (): TankDipState => ({ manualHeight: '', manualVolume: '' });

// ─── Sub-component: single tank card ─────────────────────────────────────────

interface TankCardProps {
  atg: AtgReading;
  dip: TankDipState;
  onChange: (d: TankDipState) => void;
  index: number;
}

function TankCard({ atg, dip, onChange }: TankCardProps) {
  const manualVol = typeof dip.manualVolume === 'number' ? dip.manualVolume : parseFloat(String(dip.manualVolume)) || 0;
  const variance  = atg.atgVolume - manualVol;
  const hasVariance = dip.manualVolume !== '' && dip.manualVolume !== undefined;

  return (
    <Paper withBorder p="md" radius="md" style={{ borderLeft: '4px solid #228be6' }}>
      <Stack gap="sm">
        {/* Header */}
        <Group gap="xs">
          <IconDroplet size={18} color="#228be6" />
          <Title order={5} style={{ color: '#228be6' }}>{atg.name}</Title>
          <Badge color="blue" variant="light" size="sm">ATG Reading</Badge>
        </Group>

        {/* ATG Readings — read only */}
        <Table withColumnBorders withRowBorders={false} fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Measure</Table.Th>
              <Table.Th>ATG Value</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            <Table.Tr>
              <Table.Td>
                <Group gap="xs">
                  <IconRuler size={14} />
                  <Text size="sm">Closing ATG Product Height</Text>
                </Group>
              </Table.Td>
              <Table.Td>
                <Text fw={600}>{atg.atgHeight.toFixed(1)} mm</Text>
              </Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td>
                <Group gap="xs">
                  <IconDroplet size={14} />
                  <Text size="sm">Closing ATG Volume</Text>
                </Group>
              </Table.Td>
              <Table.Td>
                <Text fw={600}>{atg.atgVolume.toLocaleString('en-ZM', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} L</Text>
              </Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td>
                <Group gap="xs">
                  <IconThermometer size={14} />
                  <Text size="sm">ATG Temperature</Text>
                </Group>
              </Table.Td>
              <Table.Td>
                <Text fw={600}>{atg.atgTemp.toFixed(1)} °C</Text>
              </Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>

        <Divider label="Manual Tank Dip" labelPosition="left" />

        {/* Manual inputs */}
        <SimpleGrid cols={2}>
          <NumberInput
            label="Product Height (mm)"
            placeholder="e.g. 675.0"
            decimalScale={1}
            step={0.1}
            min={0}
            value={dip.manualHeight}
            onChange={(v) => onChange({ ...dip, manualHeight: v })}
            leftSection={<IconRuler size={14} />}
          />
          <NumberInput
            label="Volume (L)"
            placeholder="e.g. 8955.3"
            decimalScale={1}
            step={1}
            min={0}
            thousandSeparator=","
            value={dip.manualVolume}
            onChange={(v) => onChange({ ...dip, manualVolume: v })}
            leftSection={<IconDroplet size={14} />}
          />
        </SimpleGrid>

        {/* Variance */}
        {hasVariance && (
          <Paper
            withBorder
            p="xs"
            radius="sm"
            style={{
              borderColor: Math.abs(variance) > 50 ? '#f03e3e' : '#2f9e44',
              backgroundColor: Math.abs(variance) > 50 ? '#fff5f5' : '#f8fff8',
            }}
          >
            <Group justify="space-between">
              <Group gap="xs">
                {Math.abs(variance) > 50
                  ? <IconAlertTriangle size={16} color="#f03e3e" />
                  : <IconCheck size={16} color="#2f9e44" />}
                <Text size="sm" fw={600}>Tank Deviation (Variance)</Text>
              </Group>
              <Text
                fw={700}
                size="sm"
                style={{ color: Math.abs(variance) > 50 ? '#f03e3e' : '#2f9e44' }}
              >
                {variance >= 0 ? '+' : ''}{variance.toLocaleString('en-ZM', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} L
              </Text>
            </Group>
            <Text size="xs" c="dimmed" mt={4}>
              ATG Volume ({atg.atgVolume.toFixed(1)} L) − Manual Volume ({manualVol.toFixed(1)} L) = {variance.toFixed(1)} L
              {Math.abs(variance) > 50 && ' — Variance exceeds 50 L, please recheck dip reading.'}
            </Text>
          </Paper>
        )}
      </Stack>
    </Paper>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface ClosingStockModalProps {
  opened: boolean;
  shiftId: string;
  shiftNumber: string;
  onClose: () => void;
}

export function ClosingStockModal({ opened, shiftId, shiftNumber, onClose }: ClosingStockModalProps) {
  const { data: tanks } = useTanks();

  const atgReadings = useMemo(
    () => (tanks && tanks.length >= 2 ? mapTanksToAtg(tanks) : DEMO_ATG),
    [tanks],
  );

  const [dips, setDips] = useState<TankDipState[]>(() => atgReadings.map(emptyDip));
  const [submitting, setSubmitting] = useState(false);

  // Keep dips length in sync if atgReadings changes
  const dipList = dips.length === atgReadings.length ? dips : atgReadings.map(emptyDip);

  const handleSubmit = () => {
    // Validate all fields filled
    const incomplete = dipList.some(
      d => d.manualHeight === '' || d.manualHeight === undefined || d.manualVolume === '' || d.manualVolume === undefined,
    );
    if (incomplete) {
      notifications.show({ color: 'orange', title: 'Incomplete', message: 'Please enter manual dip readings for all tanks before submitting.' });
      return;
    }

    setSubmitting(true);
    try {
      const record: ClosingStockRecord = {
        id:           `CS-${Date.now()}`,
        shift_id:     shiftId,
        shift_number: shiftNumber,
        recorded_at:  new Date().toISOString(),
        tanks: atgReadings.map((atg, i) => {
          const manualVol = typeof dipList[i].manualVolume === 'number'
            ? (dipList[i].manualVolume as number)
            : parseFloat(String(dipList[i].manualVolume)) || 0;
          const manualHt = typeof dipList[i].manualHeight === 'number'
            ? (dipList[i].manualHeight as number)
            : parseFloat(String(dipList[i].manualHeight)) || 0;
          return {
            name:                  atg.name.replace(' ATG Tank', ''),
            atg_product_height_mm: atg.atgHeight,
            atg_volume_litres:     atg.atgVolume,
            atg_temperature_c:     atg.atgTemp,
            manual_height_mm:      manualHt,
            manual_volume_litres:  manualVol,
            variance_litres:       atg.atgVolume - manualVol,
          };
        }),
      };
      saveRecord(record);
      notifications.show({
        color:   'green',
        title:   'Closing Stock Saved',
        message: `Closing stock for ${shiftNumber} has been recorded. This will become the opening stock for the next shift.`,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDipChange = (index: number, d: TankDipState) => {
    setDips(prev => {
      const next = [...prev];
      next[index] = d;
      return next;
    });
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <IconDatabase size={20} color="#FB7E14" />
          <Box>
            <Text fw={700} size="md">Closing Stock Report</Text>
            <Text size="xs" c="dimmed">Shift Reference: {shiftNumber}</Text>
          </Box>
        </Group>
      }
      size="xl"
      closeOnClickOutside={false}
      closeOnEscape={false}
      zIndex={400}
    >
      <ScrollArea mah="80vh" offsetScrollbars>
        <Stack gap="md" p="xs">
          <Alert color="blue" icon={<IconDatabase size={16} />} variant="light">
            <Text size="sm">
              ATG readings are automatically loaded from the tank gauging system.
              Enter the manual dip readings below for each tank to calculate variance.
              On Submit, this closing stock will become the <strong>Opening Stock</strong> for the next shift.
            </Text>
          </Alert>

          {atgReadings.map((atg, i) => (
            <TankCard
              key={atg.fuelType}
              index={i}
              atg={atg}
              dip={dipList[i] ?? emptyDip()}
              onChange={(d) => handleDipChange(i, d)}
            />
          ))}

          <Divider />

          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={onClose} disabled={submitting}>
              Skip for Now
            </Button>
            <Button
              color="orange"
              style={{ backgroundColor: '#FB7E14', border: 'none' }}
              leftSection={<IconCheck size={16} />}
              loading={submitting}
              onClick={handleSubmit}
            >
              Submit &amp; Save Closing Stock
            </Button>
          </Group>
        </Stack>
      </ScrollArea>
    </Modal>
  );
}
