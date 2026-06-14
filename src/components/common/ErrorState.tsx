
import { Stack, Text, ThemeIcon, Button } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <Stack align="center" gap="md" py="xl">
      <ThemeIcon size={64} radius="xl" variant="light" color="red">
        <IconAlertCircle size={32} />
      </ThemeIcon>
      <Text size="lg" fw={500}>
        {t(title, title)}
      </Text>
      <Text size="sm" c="dimmed" ta="center" maw={400}>
        {t(message, message)}
      </Text>
      {onRetry && (
        <Button variant="light" color="red" onClick={onRetry}>
          {t('error.try_again', 'Try Again')}
        </Button>
      )}
    </Stack>
  );
}
