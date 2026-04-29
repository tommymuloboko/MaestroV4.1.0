import { useState } from 'react';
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
      title="RFID Tags"
      actions={
        <Button leftSection={<IconPlus size={16} />} onClick={openRegister}>
          Register Tag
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
                { label: 'All', value: 'all' },
                { label: 'Active', value: 'active' },
                { label: 'Inactive', value: 'inactive' },
                { label: 'Assigned', value: 'assigned' },
                { label: 'Unassigned', value: 'unassigned' },
              ]}
            />
            <TextInput
              placeholder="Search tags..."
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
                <Table.Th>Tag Number</Table.Th>
                <Table.Th>Label</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Assigned To</Table.Th>
                <Table.Th>Assigned At</Table.Th>
                <Table.Th>Registered</Table.Th>
                <Table.Th w={60}>Actions</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredTags.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text ta="center" c="dimmed" py="xl">
                      {isLoading ? 'Loading...' : 'No RFID tags found'}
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
                    <Table.Td>{tag.label || '—'}</Table.Td>
                    <Table.Td>
                      <Badge color={tag.is_active ? 'green' : 'red'} variant="light" size="sm">
                        {tag.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {tag.attendant_name ? (
                        <Text size="sm">{tag.attendant_name}</Text>
                      ) : (
                        <Text size="sm" c="dimmed">Unassigned</Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {tag.assigned_at ? new Date(tag.assigned_at).toLocaleDateString() : '—'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {tag.registered_at ? new Date(tag.registered_at).toLocaleDateString() : '—'}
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
                              {tag.attendant_id ? 'Reassign' : 'Assign to Attendant'}
                            </Menu.Item>
                          )}
                          {tag.attendant_id && (
                            <Menu.Item
                              leftSection={<IconUserMinus size={14} />}
                              color="orange"
                              onClick={() => handleUnassign(tag)}
                            >
                              Unassign
                            </Menu.Item>
                          )}
                          <Menu.Item
                            leftSection={<IconToggleLeft size={14} />}
                            color={tag.is_active ? 'red' : 'green'}
                            onClick={() => openStatusModal(tag)}
                          >
                            {tag.is_active ? 'Deactivate' : 'Reactivate'}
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
            Showing {filteredTags.length} tag{filteredTags.length !== 1 ? 's' : ''}
          </Text>
        </Stack>
      </Paper>

      {/* ─── Register Modal ──────────────────────────────────── */}
      <Modal opened={registerOpened} onClose={closeRegister} title="Register RFID Tag" centered>
        <Stack gap="md">
          <TextInput
            label="Tag Number"
            description="Hex UID from the RFID card (e.g. 4A00E005)"
            placeholder="Enter tag number"
            value={tagNumber}
            onChange={(e) => setTagNumber(e.currentTarget.value)}
            required
          />
          <TextInput
            label="Label"
            description="Friendly name (e.g. Blue Card #12)"
            placeholder="Optional label"
            value={tagLabel}
            onChange={(e) => setTagLabel(e.currentTarget.value)}
          />
          <Textarea
            label="Notes"
            placeholder="Optional notes"
            value={tagNotes}
            onChange={(e) => setTagNotes(e.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={closeRegister}>Cancel</Button>
            <Button onClick={handleRegister} loading={registerTag.isPending}>
              Register
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─── Assign Modal ────────────────────────────────────── */}
      <Modal opened={assignOpened} onClose={closeAssign} title="Assign Tag to Attendant" centered>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Tag: <Text span fw={600} ff="monospace">{selectedTag?.tag_number}</Text>
            {selectedTag?.label && ` (${selectedTag.label})`}
          </Text>
          {selectedTag?.attendant_name && (
            <Text size="sm" c="orange">
              Currently assigned to: {selectedTag.attendant_name}. Assigning to a new attendant will replace the current assignment.
            </Text>
          )}
          <Select
            label="Attendant"
            placeholder="Select attendant"
            data={attendantOptions}
            value={attendantId}
            onChange={setAttendantId}
            searchable
            required
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={closeAssign}>Cancel</Button>
            <Button onClick={handleAssign} loading={assignTag.isPending} disabled={!attendantId}>
              Assign
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─── Status Modal ────────────────────────────────────── */}
      <Modal
        opened={statusOpened}
        onClose={closeStatus}
        title={selectedTag?.is_active ? 'Deactivate Tag' : 'Reactivate Tag'}
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            {selectedTag?.is_active
              ? `Deactivating tag ${selectedTag?.tag_number} will prevent it from being used for scanning.`
              : `Reactivating tag ${selectedTag?.tag_number} will allow it to be used again.`}
          </Text>
          <TextInput
            label="Reason"
            placeholder={selectedTag?.is_active ? 'e.g. lost, stolen, damaged' : 'e.g. recovered, replaced'}
            value={statusReason}
            onChange={(e) => setStatusReason(e.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={closeStatus}>Cancel</Button>
            <Button
              color={selectedTag?.is_active ? 'red' : 'green'}
              onClick={handleStatusToggle}
              loading={updateStatus.isPending}
            >
              {selectedTag?.is_active ? 'Deactivate' : 'Reactivate'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Screen>
  );
}
