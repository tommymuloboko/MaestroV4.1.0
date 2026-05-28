import { Modal, Stack, Button, Textarea, Text } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useTranslation } from 'react-i18next';

interface EndShiftModalProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (values: EndShiftValues) => void;
  isLoading?: boolean;
}

export interface EndShiftValues {
  notes?: string;
}

export function EndShiftModal({ opened, onClose, onSubmit, isLoading }: EndShiftModalProps) {
  const { t } = useTranslation();
  const form = useForm<EndShiftValues>({
    initialValues: {
      notes: '',
    },
  });

  return (
    <Modal opened={opened} onClose={onClose} title={t('shifts.endShift')} centered radius="lg">
      <form onSubmit={form.onSubmit(onSubmit)}>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            {t('shifts.endShiftModal.description')}
          </Text>

          <Textarea
            label={t('shifts.endShiftModal.notesLabel')}
            placeholder={t('shifts.endShiftModal.notesPlaceholder')}
            {...form.getInputProps('notes')}
          />

          <Button type="submit" fullWidth loading={isLoading}>
            {t('shifts.endShift')}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}
