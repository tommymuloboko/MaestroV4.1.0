import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Paper,
  Stack,
  Group,
  Button,
  Table,
  Badge,
  ActionIcon,
  TextInput,
  Modal,
  Select,
  Text,
  Textarea,
  LoadingOverlay,
  SegmentedControl,
  Menu,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconPlus,
  IconUserPlus,
  IconUserMinus,
  IconToggleLeft,
  IconSearch,
  IconDotsVertical,
  IconTag,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import {
  useRfidTags,
  useRegisterRfidTag,
  useAssignRfidTag,
  useUnassignRfidTag,
  useUpdateRfidTagStatus,
} from '../api/rfidTags.hooks';
import { useAttendants } from '@/features/attendants/api/attendants.hooks';
import type { RfidTagDto } from '../api/rfidTags.api';

type FilterMode = 'all' | 'active' | 'inactive' | 'assigned' | 'unassigned';

export function RfidTagsScreen() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');

  // Modals
  const [registerOpened, { open: openRegister, close: closeRegister }] = useDisclosure(false);
  const [assignOpened, { open: openAssign, close: closeAssign }] = useDisclosure(false);
  const [statusOpened, { open: openStatus, close: closeStatus }] = useDisclosure(false);
  const [selectedTag, setSelectedTag] = useState<RfidTagDto | null>(null);

  // Form state
  const [tagNumber, setTagNumber] = useState('');
  const [tagLabel, setTagLabel] = useState('');
  const [tagNotes, setTagNotes] = useState('');
  const [attendantId, setAttendantId] = useState<string | null>(null);
  const [statusReason, setStatusReason] = useState('');

  // Queries
  const queryParams = (() => {
    switch (filter) {
      case 'active': return { is_active: true };
      case 'inactive': return { is_active: false };
      case 'assigned': return { assigned: true };
      case 'unassigned': return { assigned: false };
      default: return undefined;
    }
  })();
  const { data: tags = [], isLoading } = useRfidTags(queryParams);
  const { data: attendants = [] } = useAttendants();

  // Mutations
  const registerTag = useRegisterRfidTag();
  const assignTag = useAssignRfidTag();
  const unassignTag = useUnassignRfidTag();
  const updateStatus = useUpdateRfidTagStatus();

  // Filtered by search
  const filteredTags = tags.filter((t) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      t.tag_number.toLowerCase().includes(q) ||
      (t.label?.toLowerCase().includes(q)) ||
      (t.attendant_name?.toLowerCase().includes(q))
    );
  });

  // ─── Handlers ───────────────────────────────────────────────

  const handleRegister = () => {
    if (!tagNumber.trim()) {
      notifications.show({ title: 'Error', message: 'Tag number is required', color: 'red' });
      return;
    }
    registerTag.mutate(
      { tag_number: tagNumber.trim(), label: tagLabel || undefined, notes: tagNotes || undefined },
      {
        onSuccess: () => {
          notifications.show({ title: 'Success', message: `Tag ${tagNumber} registered`, color: 'green' });
          setTagNumber('');
          setTagLabel('');
          setTagNotes('');
          closeRegister();
        },
        onError: (err) => {
          notifications.show({ title: 'Error', message: err.message, color: 'red' });
        },
      }
    );
  };

  const handleAssign = () => {
    if (!selectedTag || !attendantId) return;
    assignTag.mutate(
      { id: String(selectedTag.id), data: { attendant_id: attendantId } },
      {
        onSuccess: () => {
          notifications.show({ title: 'Success', message: `Tag assigned`, color: 'green' });
          setAttendantId(null);
          setSelectedTag(null);
          closeAssign();
        },
        onError: (err) => {
          notifications.show({ title: 'Error', message: err.message, color: 'red' });
        },
      }
    );
  };

  const handleUnassign = (tag: RfidTagDto) => {
    unassignTag.mutate(String(tag.id), {
      onSuccess: () => {
        notifications.show({ title: 'Success', message: `Tag ${tag.tag_number} unassigned`, color: 'green' });
      },
      onError: (err) => {
        notifications.show({ title: 'Error', message: err.message, color: 'red' });
      },
    });
  };

  const handleStatusToggle = () => {
    if (!selectedTag) return;
    const newActive = !selectedTag.is_active;
    updateStatus.mutate(
      { id: String(selectedTag.id), data: { is_active: newActive, reason: statusReason || undefined } },
      {
        onSuccess: () => {
          notifications.show({
            title: 'Success',
            message: `Tag ${selectedTag.tag_number} is now ${newActive ? 'active' : 'inactive'}`,
            color: 'green',
          });
          setStatusReason('');
          setSelectedTag(null);
          closeStatus();
        },
        onError: (err) => {
          notifications.show({ title: 'Error', message: err.message, color: 'red' });
        },
      }
    );
  };

  const openAssignModal = (tag: RfidTagDto) => {
    setSelectedTag(tag);
    setAttendantId(tag.attendant_id);
    openAssign();
  };

  const openStatusModal = (tag: RfidTagDto) => {
    setSelectedTag(tag);
    setStatusReason('');
    openStatus();
  };

  // ─── Render ─────────────────────────────────────────────────

  const attendantOptions = attendants
    .filter((a) => a.full_name)
    .map((a) => ({
      value: a.id,
      label: a.full_name,
    }));

  return (
    <Screen
      title={t('rfidTags.title')}
      actions={
        <Button leftSection={<IconPlus size={16} />} onClick={openRegister}>
          {t('rfidTags.registerTag')}
        </Button>
      }
    >
      <Paper p="md" radius="md" withBorder pos="relative">
        <LoadingOverlay visible={isLoading} />
        <Stack gap="md">
          {/* Filters */}
          <Group justify="space-between">
            <SegmentedControl
              size="sm"
              value={filter}
              onChange={(v) => setFilter(v as FilterMode)}
              data={[
                { label: t('rfidTags.all'), value: 'all' },
                { label: t('rfidTags.active'), value: 'active' },
                { label: t('rfidTags.inactive'), value: 'inactive' },
                { label: t('rfidTags.assigned'), value: 'assigned' },
                { label: t('rfidTags.unassigned'), value: 'unassigned' },
              ]}
            />
            <TextInput
              placeholder={t('rfidTags.searchPlaceholder')}
              leftSection={<IconSearch size={16} />}
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              w={260}
            />
          </Group>

          {/* Table */}
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('rfidTags.tagNumber')}</Table.Th>
                <Table.Th>{t('rfidTags.label')}</Table.Th>
                <Table.Th>{t('common.status')}</Table.Th>
                <Table.Th>{t('rfidTags.assignedTo')}</Table.Th>
                <Table.Th>{t('rfidTags.assignedAt')}</Table.Th>
                <Table.Th>{t('rfidTags.registered')}</Table.Th>
                <Table.Th w={60}>{t('common.actions')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredTags.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text ta="center" c="dimmed" py="xl">
                      {isLoading ? t('common.loading') : t('rfidTags.noTagsFound')}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ) : (
                filteredTags.map((tag) => (
                  <Table.Tr key={tag.id}>
                    <Table.Td>
                      <Group gap={6}>
                        <IconTag size={14} />
                        <Text fw={600} ff="monospace" size="sm">{tag.tag_number}</Text>
                      </Group>
                    </Table.Td>
                    <Table.Td>{tag.label || '-'}</Table.Td>
                    <Table.Td>
                      <Badge color={tag.is_active ? 'green' : 'red'} variant="light" size="sm">
                        {tag.is_active ? t('rfidTags.active') : t('rfidTags.inactive')}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {tag.attendant_name ? (
                        <Text size="sm">{tag.attendant_name}</Text>
                      ) : (
                        <Text size="sm" c="dimmed">{t('rfidTags.unassigned')}</Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {tag.assigned_at ? new Date(tag.assigned_at).toLocaleDateString() : '-'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {tag.registered_at ? new Date(tag.registered_at).toLocaleDateString() : '-'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <ActionIcon variant="subtle" color="gray">
                            <IconDotsVertical size={16} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          {tag.is_active && (
                            <Menu.Item
                              leftSection={<IconUserPlus size={14} />}
                              onClick={() => openAssignModal(tag)}
                            >
                              {tag.attendant_id ? t('rfidTags.reassign') : t('rfidTags.assignToAttendant')}
                            </Menu.Item>
                          )}
                          {tag.attendant_id && (
                            <Menu.Item
                              leftSection={<IconUserMinus size={14} />}
                              color="orange"
                              onClick={() => handleUnassign(tag)}
                            >
                              {t('rfidTags.unassign')}
                            </Menu.Item>
                          )}
                          <Menu.Item
                            leftSection={<IconToggleLeft size={14} />}
                            color={tag.is_active ? 'red' : 'green'}
                            onClick={() => openStatusModal(tag)}
                          >
                            {tag.is_active ? t('rfidTags.deactivate') : t('rfidTags.reactivate')}
                          </Menu.Item>
                        </Menu.Dropdown>
                      </Menu>
                    </Table.Td>
                  </Table.Tr>
                ))
              )}
            </Table.Tbody>
          </Table>

          <Text size="xs" c="dimmed">
            {t('rfidTags.showingCount', { count: filteredTags.length })}
          </Text>
        </Stack>
      </Paper>

      {/* ─── Register Modal ──────────────────────────────────── */}
      <Modal opened={registerOpened} onClose={closeRegister} title={t('rfidTags.registerModal.title')} centered>
        <Stack gap="md">
          <TextInput
            label={t('rfidTags.tagNumber')}
            description={t('rfidTags.registerModal.tagNumberDesc')}
            placeholder={t('rfidTags.registerModal.tagNumberPlaceholder')}
            value={tagNumber}
            onChange={(e) => setTagNumber(e.currentTarget.value)}
            required
          />
          <TextInput
            label={t('rfidTags.label')}
            description={t('rfidTags.registerModal.labelDesc')}
            placeholder={t('rfidTags.registerModal.labelPlaceholder')}
            value={tagLabel}
            onChange={(e) => setTagLabel(e.currentTarget.value)}
          />
          <Textarea
            label={t('common.notes')}
            placeholder={t('rfidTags.registerModal.notesPlaceholder')}
            value={tagNotes}
            onChange={(e) => setTagNotes(e.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={closeRegister}>{t('common.cancel')}</Button>
            <Button onClick={handleRegister} loading={registerTag.isPending}>
              {t('rfidTags.registerModal.register')}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─── Assign Modal ────────────────────────────────────── */}
      <Modal opened={assignOpened} onClose={closeAssign} title={t('rfidTags.assignModal.title')} centered>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Tag: <Text span fw={600} ff="monospace">{selectedTag?.tag_number}</Text>
            {selectedTag?.label && ` (${selectedTag.label})`}
          </Text>
          {selectedTag?.attendant_name && (
            <Text size="sm" c="orange">
              {t('rfidTags.assignModal.currentlyAssigned', { name: selectedTag.attendant_name })}
            </Text>
          )}
          <Select
            label={t('common.attendant')}
            placeholder={t('rfidTags.assignModal.selectAttendant')}
            data={attendantOptions}
            value={attendantId}
            onChange={setAttendantId}
            searchable
            required
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={closeAssign}>{t('common.cancel')}</Button>
            <Button onClick={handleAssign} loading={assignTag.isPending} disabled={!attendantId}>
              {t('rfidTags.assignModal.assign')}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─── Status Modal ────────────────────────────────────── */}
      <Modal
        opened={statusOpened}
        onClose={closeStatus}
        title={selectedTag?.is_active ? t('rfidTags.statusModal.deactivateTitle') : t('rfidTags.statusModal.reactivateTitle')}
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            {selectedTag?.is_active
              ? t('rfidTags.statusModal.deactivateMsg', { tag: selectedTag?.tag_number })
              : t('rfidTags.statusModal.reactivateMsg', { tag: selectedTag?.tag_number })}
          </Text>
          <TextInput
            label={t('rfidTags.statusModal.reason')}
            placeholder={t('rfidTags.statusModal.reasonPlaceholder')}
            value={statusReason}
            onChange={(e) => setStatusReason(e.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={closeStatus}>{t('common.cancel')}</Button>
            <Button
              color={selectedTag?.is_active ? 'red' : 'green'}
              onClick={handleStatusToggle}
              loading={updateStatus.isPending}
            >
              {selectedTag?.is_active ? t('rfidTags.deactivate') : t('rfidTags.reactivate')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Screen>
  );
}
