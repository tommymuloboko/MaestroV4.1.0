import { Badge, Group, Tooltip } from '@mantine/core';
import { IconWifi, IconWifiOff, IconLoader, IconPlugConnected, IconPlugConnectedX } from '@tabler/icons-react';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

const getApiConfig = (t: TFunction) => ({
    connected: { color: 'green', label: t('status.api'), icon: IconWifi, tooltip: t('status.api_connected') },
    disconnected: { color: 'red', label: t('status.api'), icon: IconWifiOff, tooltip: t('status.api_disconnected') },
    connecting: { color: 'yellow', label: t('status.api'), icon: IconLoader, tooltip: t('status.api_connecting') },
    error: { color: 'orange', label: t('status.api'), icon: IconWifiOff, tooltip: t('status.api_error') },
});

const getWsConfig = (t: TFunction) => ({
    connected: { color: 'green', label: t('status.live'), icon: IconPlugConnected, tooltip: t('status.ws_connected') },
    disconnected: { color: 'gray', label: t('status.ws'), icon: IconPlugConnectedX, tooltip: t('status.ws_disconnected') },
    connecting: { color: 'yellow', label: t('status.ws'), icon: IconLoader, tooltip: t('status.ws_connecting') },
    error: { color: 'orange', label: t('status.ws'), icon: IconPlugConnectedX, tooltip: t('status.ws_error') },
});

function StatusBadge({ color, label, icon: Icon, tooltip }: { color: string; label: string; icon: typeof IconWifi; tooltip: string }) {
    return (
        <Tooltip label={tooltip} withArrow>
            <Badge
                size="lg"
                radius="md"
                leftSection={<Icon size={14} />}
                styles={{
                    root: {
                        height: 36,
                        fontWeight: 600,
                        paddingInline: 12,
                        display: 'flex',
                        alignItems: 'center',
                        background: `var(--mantine-color-${color}-light)`,
                        color: `var(--mantine-color-${color}-filled)`,
                        border: `1px solid var(--mantine-color-${color}-light-hover)`,
                        textTransform: 'none',
                    },
                }}
            >
                {label}
            </Badge>
        </Tooltip>
    );
}

/**
 * Shows API + WebSocket connection status in the header.
 */
export default function BackendStatusIndicator({ dashboard = false }: { dashboard?: boolean }) {
    const { apiStatus, wsStatus } = useConnectivity();
    const { t } = useTranslation();
    if (dashboard && apiStatus === 'connected' && wsStatus === 'connected') {
        return <Badge size="xl" color="green" variant="light" tt="none">● System Online</Badge>;
    }
    const apiConfig = getApiConfig(t);
    const wsConfig = getWsConfig(t);
    return (
        <Group gap={6}>
            <StatusBadge {...apiConfig[apiStatus]} />
            <StatusBadge {...wsConfig[wsStatus]} />
        </Group>
    );
}
