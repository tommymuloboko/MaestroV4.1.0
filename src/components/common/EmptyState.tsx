
import { Stack, Text, ThemeIcon, Button } from '@mantine/core';
import { IconInbox } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: EmptyStateProps) {
  const { t } = useTranslation();
  return (
    <Stack align="center" gap="md" py="xl">
      <ThemeIcon size={64} radius="xl" variant="light" color="gray">
        {icon ?? <IconInbox size={32} />}
      </ThemeIcon>
      <Text size="lg" fw={500}>
        {t(title, title)}
      </Text>
      {description && (
        <Text size="sm" c="dimmed" ta="center" maw={400}>
          {t(description, description)}
        </Text>
      )}
      {action && (
        <Button variant="light" onClick={action.onClick}>
          {t(action.label, action.label)}
        </Button>
      )}
    </Stack>
  );
}
