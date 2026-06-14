import { Badge } from '@mantine/core';
import type { ConnectionStatus } from '@/types/common';
import { useTranslation } from 'react-i18next';

interface StatusBadgeProps {
  label: string;
  status: ConnectionStatus;
}

const statusColors: Record<ConnectionStatus, string> = {
  connected: 'green',
  disconnected: 'red',
  connecting: 'yellow',
  error: 'red',
};



export function StatusBadge({ label, status }: StatusBadgeProps) {
  const { t } = useTranslation();
  const statusLabels: Record<ConnectionStatus, string> = {
    connected: t('status.connected', 'Connected'),
    disconnected: t('status.offline', 'Offline'),
    connecting: t('status.connecting', 'Connecting...'),
    error: t('status.error', 'Error'),
  };
  return (
    <Badge
      variant="dot"
      color={statusColors[status]}
      size="sm"
    >
      {label}: {statusLabels[status]}
    </Badge>
  );
}
