import { useState } from 'react';
import {
  Stack,
  TextInput,
  Button,
  Alert,
  Paper,
  Group,
  Text,
  ThemeIcon,
  Badge,
  Loader,
} from '@mantine/core';
import {
  IconServer,
  IconDeviceFloppy,
  IconCheck,
  IconInfoCircle,
  IconPlugConnected,
  IconPlugConnectedX,
  IconRefresh,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { getServerIp, setServerIp, buildApiUrl } from '@/lib/storage/serverConfig';
import { env } from '@/config/env';

export function ServerConnectionPanel() {
  const [ip, setIp] = useState(getServerIp() ?? 'localhost');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'fail' | null>(null);

  const handleSave = () => {
    const value = ip.trim() || 'localhost';
    setServerIp(value);
    setIp(value);
    setTestResult(null);

    notifications.show({
      title: 'Server Updated',
      message: `Connecting to ${value}. The app will use the new server address.`,
      color: 'green',
      icon: <IconCheck size={16} />,
    });
  };

  const handleTest = async () => {
    const value = ip.trim() || 'localhost';
    const testUrl = `${buildApiUrl(value)}/health`;

    setTesting(true);
    setTestResult(null);

    try {
      const res = await fetch(testUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      setTestResult(res.ok ? 'success' : 'fail');
    } catch {
      setTestResult('fail');
    } finally {
      setTesting(false);
    }
  };

  const currentUrl = env.apiUrl;

  return (
    <Stack gap="lg">
      <Alert
        icon={<IconInfoCircle size={18} />}
        color="blue"
        variant="light"
        radius="md"
      >
        Enter the address of your Maestro server. For example:{' '}
        <Text component="span" fw={600}>192.168.1.100</Text>,{' '}
        <Text component="span" fw={600}>localhost</Text>, or{' '}
        <Text component="span" fw={600}>https://api.example.com</Text>.
      </Alert>

      <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
        <Stack gap="md">
          <Group gap="sm">
            <ThemeIcon size={32} radius="md" color="violet" variant="light">
              <IconServer size={16} stroke={1.5} />
            </ThemeIcon>
            <Text fw={600} size="sm">Server Address</Text>
          </Group>

          <TextInput
            label="Server Address"
            description="IP, hostname, or full URL — port and protocol are added automatically when needed"
            placeholder="e.g. 192.168.1.100 or https://api.example.com"
            leftSection={<IconServer size={16} />}
            value={ip}
            onChange={(e) => {
              setIp(e.currentTarget.value);
              setTestResult(null);
            }}
          />

          <Group gap="xs">
            <Text size="xs" c="dimmed">Currently connecting to:</Text>
            <Badge variant="light" color="gray" size="sm" radius="sm" tt="none">
              {currentUrl}
            </Badge>
          </Group>

          {testResult === 'success' && (
            <Alert
              icon={<IconPlugConnected size={16} />}
              color="green"
              variant="light"
              radius="md"
            >
              Connection successful! Server is reachable.
            </Alert>
          )}

          {testResult === 'fail' && (
            <Alert
              icon={<IconPlugConnectedX size={16} />}
              color="red"
              variant="light"
              radius="md"
            >
              Could not reach the server. Check the IP address and make sure the server is running.
            </Alert>
          )}
        </Stack>
      </Paper>

      <Group>
        <Button
          leftSection={<IconDeviceFloppy size={16} />}
          color="brand"
          onClick={handleSave}
        >
          Save & Connect
        </Button>
        <Button
          variant="light"
          color="gray"
          leftSection={testing ? <Loader size={14} /> : <IconRefresh size={16} />}
          onClick={handleTest}
          disabled={testing}
        >
          {testing ? 'Testing...' : 'Test Connection'}
        </Button>
      </Group>
    </Stack>
  );
}
