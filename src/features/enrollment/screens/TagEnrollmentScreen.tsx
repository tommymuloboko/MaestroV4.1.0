/**
 * TagEnrollmentScreen — Register & assign RFID tags via a dedicated enrollment reader.
 *
 * Flow:
 *   1. Register the enrollment reader (IP + port)
 *   2. Cards scanned on the reader appear as "Pending" — not yet saved to DB
 *   3. Manager clicks "Register" to save, or "Dismiss" to discard
 *   4. Once registered, manager assigns the tag to an attendant
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Badge,
  Group,
  TextInput,
  NumberInput,
  Card,
  Text,
  Stack,
  Select,
  ActionIcon,
  Tooltip,
  Loader,
  Alert,
  Title,
} from '@mantine/core';
import {
  IconPlug,
  IconPlugOff,
  IconTestPipe,
  IconUserPlus,
  IconX,
  IconCheck,
  IconInfoCircle,
  IconTrash,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import {
  useEnrollmentReader,
  useScannedTags,
  usePendingTags,
  useEnrollmentAttendants,
  useRegisterReader,
  useRemoveReader,
  useTestReader,
  useRegisterTag,
  useDismissTag,
  useDeleteTag,
  useAssignTag,
  useUnassignTag,
} from '../api/enrollment.hooks';

function formatDateTime(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('en-ZM', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function TagEnrollmentScreen() {
  const { t } = useTranslation();
  // ─── Reader setup state ──────────────────────────────────
  const [readerName, setReaderName] = useState('Enrollment Reader');
  const [readerIp, setReaderIp] = useState('');
  const [readerPort, setReaderPort] = useState<number>(8080);

  // ─── Queries ─────────────────────────────────────────────
  const readerQuery = useEnrollmentReader();
  const pendingQuery = usePendingTags();
  const tagsQuery = useScannedTags();
  const attendantsQuery = useEnrollmentAttendants();

  // ─── Mutations ───────────────────────────────────────────
  const registerReaderMut = useRegisterReader();
  const removeMut = useRemoveReader();
  const testMut = useTestReader();
  const registerTagMut = useRegisterTag();
  const dismissMut = useDismissTag();
  const deleteTagMut = useDeleteTag();
  const assignMut = useAssignTag();
  const unassignMut = useUnassignTag();

  const reader = readerQuery.data?.reader ?? null;
  const pending = pendingQuery.data?.pending ?? [];
  const tags = tagsQuery.data?.tags ?? [];
  const attendants = attendantsQuery.data?.attendants ?? [];

  // Attendant options for the Select dropdown — show all, indicate if already tagged
  const attendantOptions = attendants.map(a => ({
    value: a.id,
    label: a.rfid_tag ? `${a.full_name} (has tag)` : a.full_name,
  }));

  // Per-row assignment state
  const [assignMap, setAssignMap] = useState<Record<string, string>>({});

  // ─── Handlers ────────────────────────────────────────────

  function handleRegisterReader() {
    if (!readerIp.trim()) {
      notifications.show({ title: 'Error', message: 'IP address is required', color: 'red' });
      return;
    }
    registerReaderMut.mutate(
      { reader_name: readerName, ip_address: readerIp.trim(), port: readerPort },
      {
        onSuccess: () =>
          notifications.show({
            title: 'Reader Registered',
            message: `Enrollment reader at ${readerIp}:${readerPort}`,
            color: 'green',
          }),
        onError: (err: any) =>
          notifications.show({
            title: 'Error',
            message: err?.response?.data?.error || err.message,
            color: 'red',
          }),
      }
    );
  }

  function handleRemove() {
    removeMut.mutate(undefined, {
      onSuccess: () =>
        notifications.show({ title: 'Removed', message: 'Enrollment reader removed', color: 'orange' }),
    });
  }

  function handleTest() {
    const ip = reader?.ip_address || readerIp.trim();
    const port = reader?.port || readerPort;
    if (!ip) return;

    testMut.mutate(
      { ip_address: ip, port },
      {
        onSuccess: (res) => {
          if (res.success) {
            notifications.show({ title: 'Connection OK', message: `Reader at ${ip}:${port} is reachable`, color: 'green' });
          } else {
            notifications.show({ title: 'Connection Failed', message: res.error || 'Cannot reach reader', color: 'red' });
          }
        },
      }
    );
  }

  function handleRegisterTag(tagNumber: string) {
    registerTagMut.mutate(
      { tag_number: tagNumber },
      {
        onSuccess: () =>
          notifications.show({ title: 'Registered', message: `Tag ${tagNumber} registered`, color: 'green' }),
        onError: (err: any) =>
          notifications.show({
            title: 'Error',
            message: err?.response?.data?.error || err.message,
            color: 'red',
          }),
      }
    );
  }

  function handleDismiss(tagNumber: string) {
    dismissMut.mutate(
      { tag_number: tagNumber },
      {
        onSuccess: () =>
          notifications.show({ title: 'Dismissed', message: `Tag ${tagNumber} dismissed`, color: 'gray' }),
      }
    );
  }

  function handleDeleteTag(tagId: string) {
    deleteTagMut.mutate(tagId, {
      onSuccess: () =>
        notifications.show({ title: 'Deleted', message: 'Tag removed', color: 'red' }),
      onError: (err: any) =>
        notifications.show({
          title: 'Error',
          message: err?.response?.data?.error || err.message,
          color: 'red',
        }),
    });
  }

  function handleAssign(tagId: string) {
    const attendantId = assignMap[tagId];
    if (!attendantId) {
      notifications.show({ title: 'Select attendant', message: 'Choose an attendant first', color: 'yellow' });
      return;
    }
    assignMut.mutate(
      { tag_id: tagId, attendant_id: attendantId },
      {
        onSuccess: (res) => {
          notifications.show({ title: 'Assigned', message: res.tag?.tag_number + ' assigned', color: 'green' });
          setAssignMap(prev => {
            const next = { ...prev };
            delete next[tagId];
            return next;
          });
        },
        onError: (err: any) =>
          notifications.show({
            title: 'Error',
            message: err?.response?.data?.error || err.message,
            color: 'red',
          }),
      }
    );
  }

  function handleUnassign(tagId: string) {
    unassignMut.mutate(
      { tag_id: tagId },
      {
        onSuccess: () =>
          notifications.show({ title: 'Unassigned', message: 'Tag unassigned', color: 'orange' }),
      }
    );
  }

  // ─── Render ──────────────────────────────────────────────

  const unassignedCount = tags.filter(t => !t.attendant_id).length;
  const assignedCount = tags.filter(t => !!t.attendant_id).length;

  return (
    <Screen title={t('enrollment.title')}>
      {/* ─── Reader Setup Card ──────────────────────── */}
      <Card withBorder mb="lg" p="md">
        <Group justify="space-between" mb="sm">
          <Text fw={600} size="lg">{t('enrollment.enrollmentReader')}</Text>
          {reader ? (
            <Badge
              color={reader.connected ? 'green' : 'red'}
              variant="light"
              size="lg"
            >
              {reader.connected ? t('enrollment.connected') : t('enrollment.disconnected')}
            </Badge>
          ) : (
            <Badge color="gray" variant="light" size="lg">{t('enrollment.notRegistered')}</Badge>
          )}
        </Group>

        {reader ? (
          <Stack gap="xs">
            <Group gap="lg">
              <Text size="sm" c="dimmed">Name: <Text span fw={500}>{reader.reader_name}</Text></Text>
              <Text size="sm" c="dimmed">IP: <Text span fw={500}>{reader.ip_address}:{reader.port}</Text></Text>
            </Group>
            <Group>
              <Button
                leftSection={<IconTestPipe size={16} />}
                variant="light"
                size="xs"
                onClick={handleTest}
                loading={testMut.isPending}
              >
                {t('enrollment.testConnection')}
              </Button>
              <Button
                leftSection={<IconPlugOff size={16} />}
                variant="light"
                color="red"
                size="xs"
                onClick={handleRemove}
                loading={removeMut.isPending}
              >
                {t('enrollment.removeReader')}
              </Button>
            </Group>
          </Stack>
        ) : (
          <Stack gap="xs">
            <Group grow>
              <TextInput
                label={t('enrollment.readerName')}
                value={readerName}
                onChange={(e) => setReaderName(e.currentTarget.value)}
                placeholder={t('enrollment.readerNamePlaceholder')}
              />
              <TextInput
                label={t('enrollment.ipAddress')}
                value={readerIp}
                onChange={(e) => setReaderIp(e.currentTarget.value)}
                placeholder={t('enrollment.ipAddressPlaceholder')}
              />
              <NumberInput
                label="Port"
                value={readerPort}
                onChange={(v) => setReaderPort(typeof v === 'number' ? v : 8080)}
                min={1}
                max={65535}
              />
            </Group>
            <Group>
              <Button
                leftSection={<IconPlug size={16} />}
                onClick={handleRegisterReader}
                loading={registerReaderMut.isPending}
              >
                {t('enrollment.registerReader')}
              </Button>
              <Button
                leftSection={<IconTestPipe size={16} />}
                variant="light"
                onClick={handleTest}
                loading={testMut.isPending}
                disabled={!readerIp.trim()}
              >
                {t('enrollment.testConnection')}
              </Button>
            </Group>
          </Stack>
        )}
      </Card>

      {/* ─── Info Alert ─────────────────────────────── */}
      {reader && reader.connected && (
        <Alert icon={<IconInfoCircle size={18} />} color="blue" mb="lg" variant="light">
          {t('enrollment.alertInfo')}
        </Alert>
      )}

      {/* ─── Pending Scans Section ──────────────────── */}
      {pending.length > 0 && (
        <Card withBorder mb="lg" p="md" bg="yellow.0">
          <Group justify="space-between" mb="sm">
            <Text fw={600} size="lg">{t('enrollment.pendingScans')}</Text>
            <Group gap="xs">
              <Badge size="lg" variant="light" color="yellow">
                {t('enrollment.awaitingApproval', { count: pending.length })}
              </Badge>
              {pendingQuery.isFetching && <Loader size="xs" />}
            </Group>
          </Group>

          <DataTable
            data={pending}
            getRowKey={(row: any) => row.tag_number}
            emptyMessage=""
            columns={[
              {
                key: 'tag_number',
                header: t('enrollment.tagNumber'),
                render: (row: any) => (
                  <Text fw={600} ff="monospace">{row.tag_number}</Text>
                ),
              },
              {
                key: 'scanned_at',
                header: t('enrollment.scannedAt'),
                render: (row: any) => formatDateTime(row.scanned_at),
              },
              {
                key: 'actions',
                header: t('enrollment.action'),
                render: (row: any) => (
                  <Group gap="xs">
                    <Button
                      size="xs"
                      color="green"
                      leftSection={<IconCheck size={14} />}
                      onClick={() => handleRegisterTag(row.tag_number)}
                      loading={registerTagMut.isPending}
                    >
                      {t('enrollment.register')}
                    </Button>
                    <Button
                      size="xs"
                      color="gray"
                      variant="light"
                      leftSection={<IconX size={14} />}
                      onClick={() => handleDismiss(row.tag_number)}
                      loading={dismissMut.isPending}
                    >
                      {t('enrollment.dismiss')}
                    </Button>
                  </Group>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* ─── Summary Badges ─────────────────────────── */}
      <Group mb="md" gap="lg">
        <Badge size="lg" variant="light" color="orange">
          {t('enrollment.unassignedBadge', { count: unassignedCount })}
        </Badge>
        <Badge size="lg" variant="light" color="green">
          {t('enrollment.assignedBadge', { count: assignedCount })}
        </Badge>
        <Badge size="lg" variant="light" color="blue">
          {tags.length} Registered Tags
        </Badge>
        {tagsQuery.isFetching && <Loader size="xs" />}
      </Group>

      {/* ─── Registered Tags Table ──────────────────── */}
      <DataTable
        data={tags}
        getRowKey={(row: any) => row.id}
        isLoading={tagsQuery.isLoading}
        emptyMessage="No tags registered yet. Scan a card and click Register."
        columns={[
          {
            key: 'tag_number',
            header: 'Tag Number',
            render: (row: any) => (
              <Text fw={600} ff="monospace">{row.tag_number}</Text>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (row: any) =>
              row.attendant_id ? (
                <Badge color="green" variant="light">Assigned</Badge>
              ) : (
                <Badge color="orange" variant="light">Unassigned</Badge>
              ),
          },
          {
            key: 'attendant_name',
            header: 'Attendant',
            render: (row: any) =>
              row.attendant_id ? (
                <Text size="sm">{row.attendant_name}</Text>
              ) : (
                <Group gap="xs" wrap="nowrap">
                  <Select
                    placeholder="Select attendant"
                    data={attendantOptions}
                    value={assignMap[row.id] || null}
                    onChange={(val) =>
                      setAssignMap(prev => ({ ...prev, [row.id]: val || '' }))
                    }
                    size="xs"
                    searchable
                    clearable
                    style={{ minWidth: 180 }}
                  />
                  <Tooltip label="Assign tag">
                    <ActionIcon
                      color="green"
                      variant="light"
                      size="sm"
                      onClick={() => handleAssign(row.id)}
                      loading={assignMut.isPending}
                      disabled={!assignMap[row.id]}
                    >
                      <IconUserPlus size={14} />
                    </ActionIcon>
                  </Tooltip>
                </Group>
              ),
          },
          {
            key: 'created_at',
            header: 'Registered At',
            render: (row: any) => formatDateTime(row.registered_at || row.created_at),
          },
          {
            key: 'actions',
            header: '',
            render: (row: any) =>
              row.attendant_id ? (
                <Tooltip label="Unassign">
                  <ActionIcon
                    color="red"
                    variant="light"
                    size="sm"
                    onClick={() => handleUnassign(row.id)}
                    loading={unassignMut.isPending}
                  >
                    <IconX size={14} />
                  </ActionIcon>
                </Tooltip>
              ) : (
                <Tooltip label="Delete tag">
                  <ActionIcon
                    color="red"
                    variant="light"
                    size="sm"
                    onClick={() => handleDeleteTag(row.id)}
                    loading={deleteTagMut.isPending}
                  >
                    <IconTrash size={14} />
                  </ActionIcon>
                </Tooltip>
              ),
          },
        ]}
      />
    </Screen>
  );
}
