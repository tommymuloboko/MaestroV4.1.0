/**
 * CashUpModal — declare cash/card/mobile/debtor for one attendant.
 */

import { useState } from 'react';
import { Modal, Stack, TextInput, Group, Button, Text, Divider } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { useSubmitCashup } from '../api/rfidShifts.hooks';
import type { AttendantGroup } from '../api/rfidShifts.api';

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
    <Modal
      opened={opened}
      onClose={onClose}
      title={`Cash Up — ${attendant.attendant_name ?? 'UNTAGGED'}`}
      size="md"
    >
      <Stack gap="sm">
        {/* PTS Summary */}
        <Group justify="space-between">
          <Text size="sm" c="dimmed">PTS Total:</Text>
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
        <TextInput
          label="Cash"
          type="number"
          min={0}
          step="0.01"
          value={cash}
          onChange={(e) => setCash(e.currentTarget.value)}
          placeholder="0.00"
        />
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
  );
}
