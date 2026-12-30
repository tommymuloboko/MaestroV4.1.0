import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState, useEffect, useCallback } from 'react';
import {
  Stack, Table, Button, Group, Text, Badge, ActionIcon,
  Loader, Center, Modal, TextInput, Select, Paper, ThemeIcon, Alert, ScrollArea,
} from '@mantine/core';
import { IconPlus, IconEdit, IconTrash, IconTag, IconTagOff, IconUserPlus, IconInfoCircle } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { attendantShiftsApi } from '@/features/shifts/api/attendantShiftsApi';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import {
  createAttendant,
  updateAttendant,
  deleteAttendant,
} from '@/features/settings/api/settings.api';
import type { Attendant, AttendantTag } from '@/features/shifts/type/attendantShift';

function getErrorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Unknown error';
}

export function AttendantsTagsPanel() {
  useUiLanguage();
  const [attendants, setAttendants] = useState<Attendant[]>([]);
  const [tags, setTags] = useState<AttendantTag[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // ── Modal state ─────────────────────────────────────────────
  const [addAttendantOpen, setAddAttendantOpen] = useState(false);
  const [editingAttendant, setEditingAttendant] = useState<Attendant | null>(null);
  const [assignTagOpen, setAssignTagOpen] = useState(false);

  // Form fields: Add / Edit attendant
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');

  // Form fields: Assign tag
  const [tagNumber, setTagNumber] = useState('');
  const [tagAttendantId, setTagAttendantId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);

  // ── Load data ───────────────────────────────────────────────

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [attendantsRes, tagsRes] = await Promise.all([
        attendantShiftsApi.getAttendants({ limit: 100, offset: 0 }),
        attendantShiftsApi.getAttendantTags(),
      ]);
      setAttendants(attendantsRes.attendants ?? []);
      setTags(tagsRes.data ?? []);
    } catch (error) {
      console.error('Failed to load attendants:', error);
      notifications.show({
        color: 'red',
        title: uiText('ui.Failed_to_load_data'),
        message: getErrorMessage(error),
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ── Handlers ────────────────────────────────────────────────

  const handleAddAttendant = async () => {
    if (!formName.trim()) return;
    setSubmitting(true);
    try {
      await createAttendant({ name: formName.trim(), phone: formPhone.trim() || undefined } as any);
      notifications.show({ color: 'green', title: uiText('ui.Success'), message: uiText('ui.Attendant_created') });
      setAddAttendantOpen(false);
      setFormName('');
      setFormPhone('');
      await loadData();
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditAttendant = async () => {
    if (!editingAttendant || !formName.trim()) return;
    setSubmitting(true);
    try {
      await updateAttendant(editingAttendant.id, { name: formName.trim(), phone: formPhone.trim() } as any);
      notifications.show({ color: 'green', title: uiText('ui.Updated'), message: uiText('ui.Attendant_updated') });
      setEditingAttendant(null);
      setFormName('');
      setFormPhone('');
      await loadData();
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAttendant = async (att: Attendant) => {
    if (!confirm(`Delete attendant ${att.attendant_name ?? att.attendant_no}?`)) return;
    try {
      await deleteAttendant(att.id);
      notifications.show({ color: 'green', title: uiText('debtors.deleted'), message: uiText('ui.Attendant_removed') });
      await loadData();
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
    }
  };

  const handleAssignTag = async () => {
    if (!tagNumber.trim() || !tagAttendantId) return;
    setSubmitting(true);
    try {
      const user = getStoredUser();
      const stationId = user?.stationId || getStoredStationId() || '';
      if (!stationId) throw new Error('No station configured');

      await attendantShiftsApi.createTag({
        attendant_id: tagAttendantId,
        station_id: stationId,
        tag_number: tagNumber.trim(),
      });
      notifications.show({ color: 'green', title: uiText('ui.Success'), message: uiText('ui.Tag_assigned') });
      setAssignTagOpen(false);
      setTagNumber('');
      setTagAttendantId(null);
      await loadData();
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeTag = async (tag: AttendantTag) => {
    if (!confirm(`Revoke tag ${tag.tag_number}?`)) return;
    try {
      await attendantShiftsApi.revokeTag(tag.id);
      notifications.show({ color: 'green', title: uiText('settings.attendantsPanel.tagRevoked'), message: `Tag ${tag.tag_number} revoked.` });
      await loadData();
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
    }
  };

  const handleActivateTag = async (tag: AttendantTag) => {
    try {
      await attendantShiftsApi.activateTag(tag.id);
      notifications.show({ color: 'green', title: uiText('ui.Activated'), message: `Tag ${tag.tag_number} activated.` });
      await loadData();
    } catch (e) {
      notifications.show({ color: 'red', title: uiText('debtors.failed'), message: getErrorMessage(e) });
    }
  };

  // ── Render ──────────────────────────────────────────────────

  if (isLoading) {
    return (
      <Center h={200}>
        <Loader size="lg" />
      </Center>
    );
  }

  return (
    <Stack gap="xl">
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">{uiText('ui.Manage_attendants_and_their_RFID_tags_Tags_are_used_for_shift_au')}</Alert>

      {/* ── Attendants ── */}
      <Paper p="md" radius="md" withBorder>
        <Group justify="space-between" mb="md">
          <Group gap="sm">
            <ThemeIcon size={32} radius="md" color="green" variant="light">
              <IconUserPlus size={16} stroke={1.5} />
            </ThemeIcon>
            <Text fw={600} size="sm">{uiText('nav.attendants')}</Text>
          </Group>
          <Button
            size="sm"
            leftSection={<IconPlus size={14} />}
            color="brand"
            onClick={() => {
              setFormName('');
              setFormPhone('');
              setAddAttendantOpen(true);
            }}
          >{uiText('settings.attendantsPanel.addAttendant')}</Button>
        </Group>

        <ScrollArea>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{uiText('settings.attendantsPanel.colNo')}</Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colName')}</Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colPhone')}</Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colStatus')}</Table.Th>
                <Table.Th style={{ width: 100 }}>{uiText('settings.attendantsPanel.colActions')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {attendants.map((att) => (
                <Table.Tr key={att.id}>
                  <Table.Td>
                    <Badge variant="light" color="gray">{att.attendant_no}</Badge>
                  </Table.Td>
                  <Table.Td>
                    <Text fw={500} size="sm">{att.attendant_name ?? att.attendant_no}</Text>
                  </Table.Td>
                  <Table.Td>{att.phone ?? '-'}</Table.Td>
                  <Table.Td>
                    <Badge color={att.is_active ? 'green' : 'gray'} variant="light">
                      {att.is_active ? uiText('settings.attendantsPanel.tagActive') : uiText('common.inactive')}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap="xs">
                      <ActionIcon
                        variant="light"
                        size="sm"
                        color="blue"
                        onClick={() => {
                          setEditingAttendant(att);
                          setFormName(att.attendant_name ?? att.attendant_no ?? '');
                          setFormPhone(att.phone ?? '');
                        }}
                      >
                        <IconEdit size={14} />
                      </ActionIcon>
                      <ActionIcon
                        variant="light"
                        size="sm"
                        color="red"
                        onClick={() => handleDeleteAttendant(att)}
                      >
                        <IconTrash size={14} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>

        {attendants.length === 0 && (
          <Text size="sm" c="dimmed" ta="center" py="md">{uiText('ui.No_attendants_configured')}</Text>
        )}
      </Paper>

      {/* ── RFID Tags ── */}
      <Paper p="md" radius="md" withBorder>
        <Group justify="space-between" mb="md">
          <Group gap="sm">
            <ThemeIcon size={32} radius="md" color="orange" variant="light">
              <IconTag size={16} stroke={1.5} />
            </ThemeIcon>
            <Text fw={600} size="sm">{uiText('nav.rfidTags')}</Text>
          </Group>
          <Button
            size="sm"
            leftSection={<IconPlus size={14} />}
            color="brand"
            onClick={() => {
              setTagNumber('');
              setTagAttendantId(null);
              setAssignTagOpen(true);
            }}
          >{uiText('settings.attendantsPanel.assignTag')}</Button>
        </Group>

        <ScrollArea>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{uiText('settings.attendantsPanel.colTagNumber')}</Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colAttendant')}</Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colIssued')}</Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colStatus')}</Table.Th>
                <Table.Th style={{ width: 100 }}>{uiText('settings.attendantsPanel.colActions')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {tags.map((tag) => (
                <Table.Tr key={tag.id}>
                  <Table.Td>
                    <Badge ff="monospace" variant="light" color="orange">{tag.tag_number}</Badge>
                  </Table.Td>
                  <Table.Td>
                    <Text fw={500} size="sm">{tag.attendant_name ?? tag.attendant_no ?? '-'}</Text>
                  </Table.Td>
                  <Table.Td>
                    {new Date(tag.issued_at).toLocaleDateString()}
                  </Table.Td>
                  <Table.Td>
                    <Badge color={tag.is_active ? 'green' : 'red'} variant="light">
                      {tag.is_active ? uiText('settings.attendantsPanel.tagActive') : uiText('settings.attendantsPanel.tagRevoked')}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    {tag.is_active ? (
                      <ActionIcon
                        variant="light"
                        size="sm"
                        color="red"
                        title={uiText('settings.attendantsPanel.revokeTag')}
                        onClick={() => handleRevokeTag(tag)}
                      >
                        <IconTagOff size={14} />
                      </ActionIcon>
                    ) : (
                      <ActionIcon
                        variant="light"
                        size="sm"
                        color="green"
                        title={uiText('settings.attendantsPanel.activateTag')}
                        onClick={() => handleActivateTag(tag)}
                      >
                        <IconTag size={14} />
                      </ActionIcon>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>

        {tags.length === 0 && (
          <Text size="sm" c="dimmed" ta="center" py="md">{uiText('settings.attendantsPanel.noTags')}</Text>
        )}
      </Paper>

      {/* ── Add Attendant Modal ── */}
      <Modal
        opened={addAttendantOpen}
        onClose={() => setAddAttendantOpen(false)}
        title={uiText('settings.attendantsPanel.addAttendant')}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label={uiText('settings.attendantsPanel.colName')}
            placeholder={uiText('settings.attendantsPanel.namePlaceholder')}
            value={formName}
            onChange={(e) => setFormName(e.currentTarget.value)}
            required
          />
          <TextInput
            label={uiText('settings.attendantsPanel.colPhone')}
            placeholder="0977..."
            value={formPhone}
            onChange={(e) => setFormPhone(e.currentTarget.value)}
          />
          <Button
            fullWidth
            loading={submitting}
            onClick={handleAddAttendant}
            disabled={!formName.trim()}
          >{uiText('settings.attendantsPanel.createBtn')}</Button>
        </Stack>
      </Modal>

      {/* ── Edit Attendant Modal ── */}
      <Modal
        opened={!!editingAttendant}
        onClose={() => setEditingAttendant(null)}
        title={uiText('settings.attendantsPanel.editTitle')}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label={uiText('settings.attendantsPanel.colName')}
            placeholder={uiText('settings.attendantsPanel.namePlaceholder')}
            value={formName}
            onChange={(e) => setFormName(e.currentTarget.value)}
            required
          />
          <TextInput
            label={uiText('settings.attendantsPanel.colPhone')}
            placeholder="0977..."
            value={formPhone}
            onChange={(e) => setFormPhone(e.currentTarget.value)}
          />
          <Button
            fullWidth
            loading={submitting}
            onClick={handleEditAttendant}
            disabled={!formName.trim()}
          >{uiText('settings.attendantsPanel.saveBtn')}</Button>
        </Stack>
      </Modal>

      {/* ── Assign Tag Modal ── */}
      <Modal
        opened={assignTagOpen}
        onClose={() => setAssignTagOpen(false)}
        title={uiText('settings.attendantsPanel.assignTitle')}
        centered
      >
        <Stack gap="sm">
          <Select
            label={uiText('settings.attendantsPanel.colAttendant')}
            placeholder={uiText('shifts.form.selectAttendant')}
            data={attendants.map((a) => ({
              value: a.id,
              label: `${a.attendant_no} - ${a.attendant_name ?? a.attendant_no}`,
            }))}
            value={tagAttendantId}
            onChange={setTagAttendantId}
            required
          />
          <TextInput
            label={uiText('settings.attendantsPanel.colTagNumber')}
            placeholder="e.g. 4B00B690"
            value={tagNumber}
            onChange={(e) => setTagNumber(e.currentTarget.value)}
            required
          />
          <Button
            fullWidth
            loading={submitting}
            onClick={handleAssignTag}
            disabled={!tagNumber.trim() || !tagAttendantId}
          >{uiText('settings.attendantsPanel.assignTag')}</Button>
        </Stack>
      </Modal>
    </Stack>
  );
}
