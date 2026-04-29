import React, { useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Collapse,
  Divider,
  Group,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import {
  IconCheck,
  IconLock,
  IconPlugConnected,
  IconPlugConnectedX,
  IconPower,
  IconServer,
  IconUser,
} from "@tabler/icons-react";
import { getServerIp, setServerIp, buildApiUrl } from '@/lib/storage/serverConfig';

type LoginFormProps = {
  onSubmit?: (values: { username: string; password: string }) => void;
  loading?: boolean;
};

export default function LoginForm({ onSubmit, loading }: LoginFormProps) {
  // Auto-open server section on fresh installs (no saved server IP) so users
  // know they need to configure the server address before signing in.
  const [serverOpen, setServerOpen] = useState(() => !getServerIp());
  const [serverIp, setServerIpState] = useState(getServerIp() ?? 'localhost');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'fail' | null>(null);

  const handleSaveServer = () => {
    const value = serverIp.trim() || 'localhost';
    setServerIp(value);
    setServerIpState(value);
    setTestResult(null);
  };

  const handleTestServer = async () => {
    const value = serverIp.trim() || 'localhost';
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(`${buildApiUrl(value)}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      setTestResult(res.ok ? 'success' : 'fail');
      if (res.ok) {
        setServerIp(value);
        setServerIpState(value);
      }
    } catch {
      setTestResult('fail');
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const form = e.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    const username = String(data.get("username") ?? "");
    const password = String(data.get("password") ?? "");

    // Always persist whatever server address is in the field before logging in,
    // so the API client uses the correct URL on fresh installs.
    const serverValue = serverIp.trim() || 'localhost';
    setServerIp(serverValue);
    setServerIpState(serverValue);

    onSubmit?.({ username, password });
  };

  return (
    <form onSubmit={handleSubmit}>
      <Group justify="center" mb={18}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 999,
            background: "linear-gradient(160deg, #f97316 0%, #ea580c 100%)",
            display: "grid",
            placeItems: "center",
            border: "1px solid rgba(255,255,255,0.45)",
            boxShadow: "0 10px 22px rgba(234, 88, 12, 0.28)",
          }}
        >
          <IconUser size={28} color="white" />
        </div>
      </Group>

      <Title order={3} ta="center" c="#1e293b">
        System Login
      </Title>
      <Text size="sm" ta="center" c="#64748b" mt={6}>
        Please identify yourself
      </Text>

      <Divider my="lg" color="rgba(148,163,184,0.3)" />

      <Stack gap="md">
        <TextInput
          name="username"
          label="Username"
          placeholder="admin"
          leftSection={<IconUser size={16} />}
          required
          styles={{
            label: { color: "#475569", fontWeight: 600 },
            input: {
              background: "rgba(255,255,255,0.9)",
              borderColor: "rgba(148,163,184,0.35)",
              color: "#0f172a",
            },
            section: { color: "#64748b" },
          }}
        />

        <PasswordInput
          name="password"
          label="Password"
          placeholder="••••••••"
          leftSection={<IconLock size={16} />}
          required
          styles={{
            label: { color: "#475569", fontWeight: 600 },
            input: {
              background: "rgba(255,255,255,0.9)",
              borderColor: "rgba(148,163,184,0.35)",
              color: "#0f172a",
            },
            section: { color: "#64748b" },
          }}
        />

        <Button
          type="submit"
          size="md"
          radius="md"
          fullWidth
          mt={4}
          loading={loading}
          styles={{
            root: {
              background: "linear-gradient(160deg, #f97316 0%, #ea580c 100%)",
              color: "white",
              border: "1px solid rgba(194,65,12,0.45)",
              boxShadow: "0 10px 20px rgba(234, 88, 12, 0.2)",
            },
          }}
        >
          Sign In
        </Button>

        <Group justify="center" mt={6} gap="xs">
          <Tooltip label="Configure server" position="bottom" withArrow>
            <Button
              type="button"
              variant="outline"
              color={serverOpen ? 'blue' : 'orange'}
              size="xs"
              px={10}
              radius="md"
              onClick={() => setServerOpen((o) => !o)}
              styles={{
                root: {
                  borderColor: serverOpen
                    ? 'rgba(59,130,246,0.5)'
                    : 'rgba(234,88,12,0.45)',
                  color: serverOpen ? '#1d4ed8' : '#9a3412',
                  background: 'rgba(255,255,255,0.75)',
                },
              }}
            >
              <IconServer size={22} stroke={1.8} />
            </Button>
          </Tooltip>

          <Button
            type="button"
            variant="outline"
            color="orange"
            size="xs"
            px={10}
            radius="md"
            styles={{
              root: {
                borderColor: "rgba(234,88,12,0.45)",
                color: "#9a3412",
                background: "rgba(255,255,255,0.75)",
              },
            }}
            title="Shutdown"
          >
            <IconPower size={22} stroke={1.8} />
          </Button>
        </Group>

        {/* Server connection panel */}
        <Collapse in={serverOpen}>
          <Stack
            gap="xs"
            mt="sm"
            p="sm"
            style={{
              background: 'rgba(241,245,249,0.85)',
              borderRadius: 10,
              border: '1px solid rgba(148,163,184,0.3)',
            }}
          >
            <Text size="xs" fw={600} c="#475569">
              Server Address
            </Text>
            <PasswordInput
              size="xs"
              placeholder="e.g. 192.168.1.100 or https://api.example.com"
              leftSection={<IconServer size={14} />}
              visible={false}
              visibilityToggleIcon={() => null}
              value={serverIp}
              onChange={(e) => {
                setServerIpState(e.currentTarget.value);
                setTestResult(null);
              }}
              styles={{
                input: {
                  background: 'rgba(255,255,255,0.9)',
                  borderColor: 'rgba(148,163,184,0.35)',
                  color: '#0f172a',
                  fontSize: 12,
                },
                section: { color: '#64748b' },
                visibilityToggle: { display: 'none' },
              }}
            />
            {testResult === 'success' && (
              <Badge
                size="sm"
                color="green"
                variant="light"
                leftSection={<IconPlugConnected size={12} />}
                radius="sm"
                tt="none"
              >
                Connected — saved!
              </Badge>
            )}
            {testResult === 'fail' && (
              <Badge
                size="sm"
                color="red"
                variant="light"
                leftSection={<IconPlugConnectedX size={12} />}
                radius="sm"
                tt="none"
              >
                Cannot reach server
              </Badge>
            )}
            <Group gap="xs">
              <Button
                size="xs"
                variant="light"
                color="blue"
                onClick={handleTestServer}
                loading={testing}
                leftSection={!testing ? <IconPlugConnected size={14} /> : undefined}
                style={{ flex: 1 }}
              >
                Test & Save
              </Button>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                onClick={handleSaveServer}
                title="Save without testing"
              >
                <IconCheck size={14} />
              </ActionIcon>
            </Group>
          </Stack>
        </Collapse>
      </Stack>
    </form>
  );
}

