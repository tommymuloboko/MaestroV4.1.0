/**
 * CashUpModal - declare cash/card/mobile/debtor for one attendant.
 */

import { useState, useMemo } from 'react';
import { Modal, Stack, TextInput, Group, Button, Text, Divider, Table, NumberInput, ScrollArea, Badge } from '@mantine/core';
import { IconCalculator } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { useSubmitCashup } from '../api/rfidShifts.hooks';
import type { AttendantGroup } from '../api/rfidShifts.api';

// ── Cash Count denomination definitions ──────────────────────────────────────
const DENOMINATIONS = [
  { label: '50 Ngwee (Coin)',   value: 0.50,  type: 'coin' },
  { label: '1 Kwacha (Coin)',   value: 1.00,  type: 'coin' },
  { label: '2 Kwacha (Coin)',   value: 2.00,  type: 'coin' },
  { label: '5 Kwacha (Note)',   value: 5.00,  type: 'note' },
  { label: '10 Kwacha (Note)',  value: 10.00, type: 'note' },
  { label: '20 Kwacha (Note)',  value: 20.00, type: 'note' },
  { label: '50 Kwacha (Note)',  value: 50.00, type: 'note' },
  { label: '100 Kwacha (Note)', value: 100.00, type: 'note' },
  { label: '200 Kwacha (Note)', value: 200.00, type: 'note' },
  { label: '500 Kwacha (Note)', value: 500.00, type: 'note' },
] as const;

// ── Cash Count inner modal ────────────────────────────────────────────────────
interface CashCountModalProps {
  opened: boolean;
  onClose: () => void;
  onApply: (total: number) => void;
}

function CashCountModal({ opened, onClose, onApply }: CashCountModalProps) {
  const [qtys, setQtys] = useState<Record<string, number>>({});

  const setQty = (label: string, qty: number) =>
    setQtys((prev) => ({ ...prev, [label]: qty }));

  const rowTotal = (label: string, value: number) =>
    (qtys[label] ?? 0) * value;

  const subtotalNotes = useMemo(
    () =>
      DENOMINATIONS.filter((d) => d.type === 'note').reduce(
        (sum, d) => sum + rowTotal(d.label, d.value),
        0,
      ),
    [qtys],
  );

  const grandTotal = useMemo(
    () => DENOMINATIONS.reduce((sum, d) => sum + rowTotal(d.label, d.value), 0),
    [qtys],
  );

  const handleApply = () => {
    onApply(parseFloat(grandTotal.toFixed(2)));
    onClose();
  };

  const handleReset = () => setQtys({});

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Text fw={700} size="sm">
          CASH COUNT TABLE (ZMW)
        </Text>
      }
      size="lg"
      zIndex={310}
    >
      <ScrollArea>
        <Table striped highlightOnHover withTableBorder withColumnBorders fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Denomination</Table.Th>
              <Table.Th style={{ textAlign: 'right' }}>Value (ZMW)</Table.Th>
              <Table.Th style={{ textAlign: 'center', width: 120 }}>Counted Qty</Table.Th>
              <Table.Th style={{ textAlign: 'right' }}>Total (ZMW)</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {DENOMINATIONS.map((d) => (
              <Table.Tr key={d.label}>
                <Table.Td>{d.label}</Table.Td>
                <Table.Td style={{ textAlign: 'right' }}>{d.value.toFixed(2)}</Table.Td>
                <Table.Td style={{ textAlign: 'center' }}>
                  <NumberInput
                    size="xs"
                    min={0}
                    step={1}
                    value={qtys[d.label] ?? ''}
                    onChange={(v) => setQty(d.label, Number(v) || 0)}
                    placeholder="0"
                    styles={{ input: { textAlign: 'center', width: 90 } }}
                    hideControls={false}
                  />
                </Table.Td>
                <Table.Td style={{ textAlign: 'right' }}>
                  {rowTotal(d.label, d.value).toFixed(2)}
                </Table.Td>
              </Table.Tr>
            ))}

            {/* Subtotal - Notes */}
            <Table.Tr style={{ fontWeight: 700 }}>
              <Table.Td colSpan={3}>
                <Text fw={700} size="sm">Subtotal - Notes</Text>
              </Table.Td>
              <Table.Td style={{ textAlign: 'right' }}>
                <Text fw={700} size="sm">{subtotalNotes.toFixed(2)}</Text>
              </Table.Td>
            </Table.Tr>

            {/* Grand Total */}
            <Table.Tr style={{ background: 'var(--mantine-color-blue-light)' }}>
              <Table.Td colSpan={3}>
                <Text fw={700} size="sm" c="blue">Grand Total (Cash)</Text>
              </Table.Td>
              <Table.Td style={{ textAlign: 'right' }}>
                <Badge color="blue" size="md" variant="filled">
                  ZMW {grandTotal.toFixed(2)}
                </Badge>
              </Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </ScrollArea>

      <Group justify="flex-end" mt="md" gap="sm">
        <Button variant="subtle" color="gray" onClick={handleReset}>
          Reset
        </Button>
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button color="green" onClick={handleApply}>
          Apply to Cash
        </Button>
      </Group>
    </Modal>
  );
}

interface Props {
  shiftId: string;
  attendant: AttendantGroup;
  opened: boolean;
  onClose: () => void;
}

export function CashUpModal({ shiftId, attendant, opened, onClose }: Props) {
  const [cash, setCash] = useState('');
  const [card, setCard] = useState('');
  const [mobile, setMobile] = useState('');
  const [debtor, setDebtor] = useState('');
  const [notes, setNotes] = useState('');
  const [cashCountOpen, setCashCountOpen] = useState(false);

  const mutation = useSubmitCashup(shiftId);

  const declared = (parseFloat(cash) || 0) + (parseFloat(card) || 0) + (parseFloat(mobile) || 0) + (parseFloat(debtor) || 0);
  const variance = declared - attendant.total_amount;

  const handleSubmit = async () => {
    try {
      await mutation.mutateAsync({
        attendant_id: attendant.attendant_id,
        tag_number: attendant.tag,
        attendant_name: attendant.attendant_name,
        pts_total: attendant.total_amount,
        pts_volume: attendant.total_volume,
        pts_count: attendant.count,
        declared_cash: parseFloat(cash) || 0,
        declared_card: parseFloat(card) || 0,
        declared_mobile: parseFloat(mobile) || 0,
        declared_debtor: parseFloat(debtor) || 0,
        notes: notes || undefined,
      });
      notifications.show({ color: 'green', title: 'Cash-Up Saved', message: `${attendant.attendant_name ?? 'Untagged'} cashed up.` });
      onClose();
    } catch (e) {
      notifications.show({ color: 'red', title: 'Failed', message: e instanceof Error ? e.message : 'Unknown error' });
    }
  };

  return (
    <>
      <CashCountModal
        opened={cashCountOpen}
        onClose={() => setCashCountOpen(false)}
        onApply={(total) => setCash(total.toString())}
      />

      <Modal
        opened={opened}
        onClose={onClose}
        title={`Cash Up - ${attendant.attendant_name ?? 'UNTAGGED'}`}
        size="md"
        zIndex={300}
      >
        <Stack gap="sm">
          {/* PTS Summary */}
          <Group justify="space-between">
            <Text size="sm" c="dimmed">System Total:</Text>
            <Text fw={700}>{formatMoney(attendant.total_amount)}</Text>
          </Group>
          <Group justify="space-between">
            <Text size="sm" c="dimmed">Volume:</Text>
            <Text>{formatVolume(attendant.total_volume)}</Text>
          </Group>
          <Group justify="space-between">
            <Text size="sm" c="dimmed">Transactions:</Text>
            <Text>{attendant.count}</Text>
          </Group>

          <Divider my="xs" />

          {/* Declaration inputs */}
          <Stack gap={4}>
            <Group align="flex-end" gap="xs">
              <TextInput
                label="Cash"
                type="number"
                min={0}
                step="0.01"
                value={cash}
                onChange={(e) => setCash(e.currentTarget.value)}
                placeholder="0.00"
                style={{ flex: 1 }}
              />
              <Button
                variant="light"
                color="teal"
                leftSection={<IconCalculator size={16} />}
                onClick={() => setCashCountOpen(true)}
                style={{ marginBottom: 1 }}
              >
                Count Cash
              </Button>
            </Group>
          </Stack>
          <TextInput
            label="Card"
            type="number"
            min={0}
            step="0.01"
            value={card}
            onChange={(e) => setCard(e.currentTarget.value)}
            placeholder="0.00"
          />
          <TextInput
            label="Mobile Money"
            type="number"
            min={0}
            step="0.01"
            value={mobile}
            onChange={(e) => setMobile(e.currentTarget.value)}
            placeholder="0.00"
          />
          <TextInput
            label="Debtor"
            type="number"
            min={0}
            step="0.01"
            value={debtor}
            onChange={(e) => setDebtor(e.currentTarget.value)}
            placeholder="0.00"
          />
          <TextInput
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.currentTarget.value)}
            placeholder="Optional notes..."
          />

          <Divider my="xs" />

          {/* Totals */}
          <Group justify="space-between">
            <Text size="sm" fw={600}>Declared Total:</Text>
            <Text fw={700}>{formatMoney(declared)}</Text>
          </Group>
          <Group justify="space-between">
            <Text size="sm" fw={600}>Variance:</Text>
            <Text fw={700} c={variance < 0 ? 'red' : variance > 0 ? 'green' : undefined}>
              {formatMoney(variance)}
            </Text>
          </Group>

          <Button fullWidth mt="sm" onClick={handleSubmit} loading={mutation.isPending}>
            Submit Cash-Up
          </Button>
        </Stack>
      </Modal>
    </>
  );
}
