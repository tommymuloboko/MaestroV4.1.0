import { useAuth } from '@/hooks/useAuth';
import { useState } from 'react';
import {
  Stack,
  Text,
  PasswordInput,
  TextInput,
  Button,
  Alert,
  Divider,
  Group,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { IconCheck, IconAlertCircle } from '@tabler/icons-react';
import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

// ─── Change Password ────────────────────────────────────────

export function ChangePasswordForm() {
  const {logout}=useAuth();
  const [loading, setLoading] = useState(false);

  const form = useForm({
    initialValues: { current_password: '', new_password: '', confirm_password: '' },
    validate: {
      current_password: (v) => (v.length < 1 ? 'Required' : null),
      new_password: (v) => (v.trim().length < 12 ? 'Must be at least 12 characters' : new TextEncoder().encode(v).length>72 ? 'Use at most 72 UTF-8 bytes' : null),
      confirm_password: (v, values) =>
        v !== values.new_password ? 'Passwords do not match' : null,
    },
  });

  const handleSubmit = async (values: typeof form.values) => {
    setLoading(true);
    try {
      await api.put<{ success: boolean; message: string }>(endpoints.auth.changePassword, {
        current_password: values.current_password,
        new_password: values.new_password,
      });
      notifications.show({
        title: 'Password Updated',
        message: 'Password changed. Sign in again with your new password.',
        color: 'green',
        icon: <IconCheck size={16} />,
      });
      form.reset();
      logout();
    } catch (err) {
      notifications.show({
        title: 'Failed',
        message: (err as Error).message || 'Could not change password',
        color: 'red',
        icon: <IconAlertCircle size={16} />,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack gap="sm">
      <Text fw={600} size="sm">Change Password</Text>
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="sm">
          <PasswordInput
            label="Current Password"
            placeholder="Enter current password"
            {...form.getInputProps('current_password')}
          />
          <PasswordInput
            label="New Password"
            placeholder="At least 12 characters"
            {...form.getInputProps('new_password')}
          />
          <PasswordInput
            label="Confirm New Password"
            placeholder="Repeat new password"
            {...form.getInputProps('confirm_password')}
          />
          <Group justify="flex-end">
            <Button type="submit" loading={loading} color="green">
              Update Password
            </Button>
          </Group>
        </Stack>
      </form>
    </Stack>
  );
}

// ─── Change Username ────────────────────────────────────────

function ChangeUsernameForm() {
  const [loading, setLoading] = useState(false);

  const form = useForm({
    initialValues: { new_username: '', current_password: '' },
    validate: {
      new_username: (v) =>
        v.trim().length < 3
          ? 'Must be at least 3 characters'
          : !/^[a-zA-Z0-9._@-]+$/.test(v.trim())
          ? 'Only letters, numbers and . _ @ - allowed'
          : null,
      current_password: (v) => (v.length < 1 ? 'Required to confirm identity' : null),
    },
  });

  const handleSubmit = async (values: typeof form.values) => {
    setLoading(true);
    try {
      const res = await api.put<{ success: boolean; message: string; username: string }>(
        endpoints.auth.changeUsername,
        {
          new_username: values.new_username.trim(),
          current_password: values.current_password,
        }
      );
      notifications.show({
        title: 'Username Updated',
        message: `Your username is now "${res.username}". Please log in again if prompted.`,
        color: 'green',
        icon: <IconCheck size={16} />,
      });
      form.reset();
    } catch (err) {
      notifications.show({
        title: 'Failed',
        message: (err as Error).message || 'Could not change username',
        color: 'red',
        icon: <IconAlertCircle size={16} />,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack gap="sm">
      <Text fw={600} size="sm">Change Username</Text>
      <Alert color="blue" icon={<IconAlertCircle size={16} />} variant="light">
        Changing your username will not log you out, but your next login must use the new username.
      </Alert>
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="sm">
          <TextInput
            label="New Username"
            placeholder="e.g. john.doe"
            {...form.getInputProps('new_username')}
          />
          <PasswordInput
            label="Current Password"
            placeholder="Confirm your identity"
            {...form.getInputProps('current_password')}
          />
          <Group justify="flex-end">
            <Button type="submit" loading={loading} color="blue">
              Update Username
            </Button>
          </Group>
        </Stack>
      </form>
    </Stack>
  );
}

// ─── Panel ──────────────────────────────────────────────────

export function AccountPanel() {
  return (
    <Stack gap="xl">
      <ChangePasswordForm />
      <Divider />
      <ChangeUsernameForm />
    </Stack>
  );
}
