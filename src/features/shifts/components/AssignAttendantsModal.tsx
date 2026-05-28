/**
 * AssignAttendantsModal — assign attendants to pumps for a shift.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal, Stack, Group, Select, NumberInput, Button, ActionIcon, Text, Paper,
} from '@mantine/core';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import type { AttendantDto } from '@/features/attendants/api/attendants.api';

interface Assignment {
  attendant_id: string;
  pump_id: number;
}

interface AssignAttendantsModalProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (assignments: Assignment[]) => Promise<void>;
  attendants: AttendantDto[];
  isLoading?: boolean;
}

export function AssignAttendantsModal({
  opened,
  onClose,
  onSubmit,
  attendants,
  isLoading,
}: AssignAttendantsModalProps) {  const { t } = useTranslation();  const [rows, setRows] = useState<Assignment[]>([{ attendant_id: '', pump_id: 1 }]);
  const [submitting, setSubmitting] = useState(false);

  const addRow = () => {
    setRows((prev) => [...prev, { attendant_id: '', pump_id: prev.length + 1 }]);
  };

  const removeRow = (idx: number) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateRow = (idx: number, field: keyof Assignment, value: string | number) => {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)),
    );
  };

  const attendantOptions = attendants.map((a) => ({
    value: a.id,
    label: a.full_name,
  }));

  const handleSubmit = async () => {
    const valid = rows.filter((r) => r.attendant_id && r.pump_id >= 1);
    if (valid.length === 0) return;
    setSubmitting(true);
    try {
      await onSubmit(valid);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t('shifts.assignAttendants')} centered size="lg">
      <Stack gap="md">
        {rows.map((row, idx) => (
          <Paper key={idx} p="sm" withBorder radius="md">
            <Group gap="sm" align="flex-end">
              <Select
                label={t('shifts.form.attendant')}
                data={attendantOptions}
                value={row.attendant_id}
                onChange={(v) => updateRow(idx, 'attendant_id', v ?? '')}
                placeholder={t('shifts.form.selectAttendant')}
                searchable
                style={{ flex: 1 }}
              />
              <NumberInput
                label={t('shifts.form.pumpNumber')}
                value={row.pump_id}
                onChange={(v) => updateRow(idx, 'pump_id', Number(v) || 1)}
                min={1}
                max={20}
                style={{ width: 100 }}
              />
              {rows.length > 1 && (
                <ActionIcon variant="subtle" color="red" onClick={() => removeRow(idx)}>
                  <IconTrash size={16} />
                </ActionIcon>
              )}
            </Group>
          </Paper>
        ))}

        <Button variant="subtle" leftSection={<IconPlus size={16} />} onClick={addRow}>
          {t('shifts.form.addAnother')}
        </Button>

        <Text size="xs" c="dimmed">
          {t('shifts.form.attendantsAssigned', { count: rows.filter((r) => r.attendant_id).length })}
        </Text>

        <Button
          fullWidth
          onClick={handleSubmit}
          loading={submitting || isLoading}
          disabled={rows.every((r) => !r.attendant_id)}
        >
          {t('shifts.assignAttendantsSubmit')}
        </Button>
      </Stack>
    </Modal>
  );
}
