/**
 * AttendantsScreen — full CRUD for attendants.
 * Lists all attendants with search, create, edit and delete.
 */

import React, { useState, useMemo } from 'react';
import {
  Button, TextInput, Modal, Stack, Group, Badge, Loader, Center, Text,
  ActionIcon, Paper,
} from '@mantine/core';
import { IconPlus, IconSearch, IconEdit, IconTrash } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { DataTable } from '@/components/common/DataTable';
import type { CsvColumnDef } from '@/components/common/DataTable';
import { getStoredUser, getStoredStationId } from '@/lib/storage/secureStore';
import {
  useAttendants,
  useCreateAttendant,
  useUpdateAttendant,
  useDeleteAttendant,
} from '../api/attendants.hooks';
import type { AttendantDto } from '../api/attendants.api';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-ZM', {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

export function AttendantsScreen() {
  const { data: attendants, isLoading } = useAttendants();
  const createMut = useCreateAttendant();
  const updateMut = useUpdateAttendant();
  const deleteMut = useDeleteAttendant();

  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AttendantDto | null>(null);

  // Form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [nrc, setNrc] = useState('');
  const [country, setCountry] = useState('Zambia');

  const resetForm = () => {
    setFullName('');
    setPhone('');
    setEmail('');
    setNrc('');
    setCountry('Zambia');
  };

  const openEditModal = (a: AttendantDto) => {
    setEditTarget(a);
    setFullName(a.full_name);
    setPhone(a.phone ?? '');
    setEmail(a.email ?? '');
    setNrc(a.nrc ?? '');
    setCountry(a.country ?? 'Zambia');
    setEditOpen(true);
  };

  const filtered = useMemo(() => {
    if (!attendants) return [];
    const q = search.toLowerCase();
    return attendants.filter(
      (a) =>
        (a.full_name ?? '').toLowerCase().includes(q) ||
        (a.phone ?? '').toLowerCase().includes(q) ||
        (a.nrc ?? '').toLowerCase().includes(q) ||
        (a.email ?? '').toLowerCase().includes(q),
    );
  }, [attendants, search]);

  const handleCreate = async () => {
    if (!fullName.trim()) return;
    const user = getStoredUser();
    const station_id = user?.stationId || getStoredStationId() || '';
    const company_id = user?.companyId || '';

    if (!company_id || !station_id) {
      notifications.show({
        color: 'red',
        title: 'Missing context',
        message: 'Could not determine company or station from your session.',
      });
      return;
    }

    try {
      await createMut.mutateAsync({
        company_id,
        station_id,
        full_name: fullName.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        nrc: nrc.trim() || undefined,
        country: country.trim() || 'Zambia',
      });
      notifications.show({ color: 'green', title: 'Created', message: `${fullName} added.` });
      setAddOpen(false);
      resetForm();
    } catch (e) {
      notifications.show({
        color: 'red',
        title: 'Failed',
        message: e instanceof Error ? e.message : 'Error',
      });
    }
  };

  const handleUpdate = async () => {
    if (!editTarget || !fullName.trim()) return;
    try {
      await updateMut.mutateAsync({
        id: editTarget.id,
        data: {
          full_name: fullName.trim(),
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          nrc: nrc.trim() || undefined,
          country: country.trim() || undefined,
        },
      });
      notifications.show({ color: 'green', title: 'Updated', message: `${fullName} updated.` });
      setEditOpen(false);
      setEditTarget(null);
      resetForm();
    } catch (e) {
      notifications.show({
        color: 'red',
        title: 'Failed',
        message: e instanceof Error ? e.message : 'Error',
      });
    }
  };

  const handleDelete = async (a: AttendantDto) => {
    if (!confirm(`Delete attendant "${a.full_name}"?`)) return;
    try {
      await deleteMut.mutateAsync(a.id);
      notifications.show({ color: 'green', title: 'Deleted', message: `${a.full_name} removed.` });
    } catch (e) {
      notifications.show({
        color: 'red',
        title: 'Failed',
        message: e instanceof Error ? e.message : 'Error',
      });
    }
  };

  const columns = useMemo(
    () => [
      { key: 'full_name', header: 'Full Name', render: (a: AttendantDto) => a.full_name },
      { key: 'phone', header: 'Phone', render: (a: AttendantDto) => a.phone ?? '-' },
      { key: 'email', header: 'Email', render: (a: AttendantDto) => a.email ?? '-' },
      { key: 'nrc', header: 'NRC', render: (a: AttendantDto) => a.nrc ?? '-' },
      {
        key: 'country',
        header: 'Country',
        render: (a: AttendantDto) => (
          <Badge variant="light" color="blue">{a.country}</Badge>
        ),
      },
      {
        key: 'created_at',
        header: 'Created',
        render: (a: AttendantDto) => formatDate(a.created_at),
      },
      {
        key: 'actions',
        header: '',
        render: (a: AttendantDto) => (
          <Group gap="xs" justify="flex-end">
            <ActionIcon
              variant="subtle"
              color="blue"
              size="sm"
              onClick={(e: React.MouseEvent) => { e.stopPropagation(); openEditModal(a); }}
            >
              <IconEdit size={16} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              color="red"
              size="sm"
              onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleDelete(a); }}
            >
              <IconTrash size={16} />
            </ActionIcon>
          </Group>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const csvColumns: CsvColumnDef<AttendantDto>[] = useMemo(
    () => [
      { header: 'Full Name', accessor: 'full_name' },
      { header: 'Phone', accessor: (a) => a.phone ?? '-' },
      { header: 'Email', accessor: (a) => a.email ?? '-' },
      { header: 'NRC', accessor: (a) => a.nrc ?? '-' },
      { header: 'Country', accessor: 'country' },
      { header: 'Created', accessor: (a) => formatDate(a.created_at) },
    ],
    [],
  );

  if (isLoading) {
    return (
      <Screen title="Attendants">
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  return (
    <Screen
      title="Attendants"
      actions={
        <Button leftSection={<IconPlus size={16} />} onClick={() => { resetForm(); setAddOpen(true); }}>
          New Attendant
        </Button>
      }
    >
      <Paper p="sm" withBorder radius="md" mb="md">
        <TextInput
          placeholder="Search by name, phone, NRC or email..."
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />
      </Paper>

      {filtered.length === 0 ? (
        <Text size="sm" c="dimmed" py="md">
          {search ? 'No matching attendants' : 'No attendants yet. Click "New Attendant" to create one.'}
        </Text>
      ) : null}

      <DataTable
        data={filtered}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(a) => a.id}
        emptyMessage="No attendants found"
        csvColumns={csvColumns}
        exportFilename="attendants"
        printTitle="Attendants List"
      />

      {/* ── Create Modal ── */}
      <Modal opened={addOpen} onClose={() => setAddOpen(false)} title="New Attendant" centered>
        <Stack gap="sm">
          <TextInput label="Full Name" placeholder="e.g. John Mwanza" value={fullName} onChange={(e) => setFullName(e.currentTarget.value)} required />
          <TextInput label="Phone" placeholder="e.g. +260 97X XXX XXX" value={phone} onChange={(e) => setPhone(e.currentTarget.value)} />
          <TextInput label="Email" placeholder="e.g. john@example.com" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
          <TextInput label="NRC" placeholder="e.g. 123456/78/1" value={nrc} onChange={(e) => setNrc(e.currentTarget.value)} />
          <TextInput label="Country" value={country} onChange={(e) => setCountry(e.currentTarget.value)} />
          <Button fullWidth loading={createMut.isPending} onClick={handleCreate} disabled={!fullName.trim()}>
            Create Attendant
          </Button>
        </Stack>
      </Modal>

      {/* ── Edit Modal ── */}
      <Modal opened={editOpen} onClose={() => { setEditOpen(false); setEditTarget(null); }} title="Edit Attendant" centered>
        <Stack gap="sm">
          <TextInput label="Full Name" value={fullName} onChange={(e) => setFullName(e.currentTarget.value)} required />
          <TextInput label="Phone" value={phone} onChange={(e) => setPhone(e.currentTarget.value)} />
          <TextInput label="Email" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
          <TextInput label="NRC" value={nrc} onChange={(e) => setNrc(e.currentTarget.value)} />
          <TextInput label="Country" value={country} onChange={(e) => setCountry(e.currentTarget.value)} />
          <Button fullWidth loading={updateMut.isPending} onClick={handleUpdate} disabled={!fullName.trim()}>
            Save Changes
          </Button>
        </Stack>
      </Modal>
    </Screen>
  );
}
