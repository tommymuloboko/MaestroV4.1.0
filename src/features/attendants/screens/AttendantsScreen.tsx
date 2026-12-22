import { useAccess } from '@/features/access/useAccess';
/**
 * AttendantsScreen - full CRUD for attendants.
 * Lists all attendants with search, create, edit and delete.
 */

import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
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
  const {can}=useAccess();
  const { t } = useTranslation();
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
        title: t('attendants.missingContextTitle'),
        message: t('attendants.missingContextMsg'),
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
      notifications.show({ color: 'green', title: t('attendants.created'), message: t('attendants.added', { name: fullName }) });
      setAddOpen(false);
      resetForm();
    } catch (e) {
      notifications.show({
        color: 'red',
        title: t('attendants.failed'),
        message: e instanceof Error ? e.message : t('common.error'),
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
      notifications.show({ color: 'green', title: t('attendants.updated'), message: t('attendants.updatedMsg', { name: fullName }) });
      setEditOpen(false);
      setEditTarget(null);
      resetForm();
    } catch (e) {
      notifications.show({
        color: 'red',
        title: t('attendants.failed'),
        message: e instanceof Error ? e.message : t('common.error'),
      });
    }
  };

  const handleDelete = async (a: AttendantDto) => {
    if (!confirm(t('attendants.deleteConfirm', { name: a.full_name }))) return;
    try {
      await deleteMut.mutateAsync(a.id);
      notifications.show({ color: 'green', title: t('attendants.deleted'), message: t('attendants.removed', { name: a.full_name }) });
    } catch (e) {
      notifications.show({
        color: 'red',
        title: t('attendants.failed'),
        message: e instanceof Error ? e.message : t('common.error'),
      });
    }
  };

  const columns = [
      { key: 'full_name', header: t('attendants.fullName'), render: (a: AttendantDto) => a.full_name },
      { key: 'phone', header: t('attendants.phone'), render: (a: AttendantDto) => a.phone ?? '-' },
      { key: 'email', header: t('attendants.email'), render: (a: AttendantDto) => a.email ?? '-' },
      { key: 'nrc', header: t('attendants.nrc'), render: (a: AttendantDto) => a.nrc ?? '-' },
      {
        key: 'country',
        header: t('attendants.country'),
        render: (a: AttendantDto) => (
          <Badge variant="light" color="blue">{a.country}</Badge>
        ),
      },
      {
        key: 'created_at',
        header: t('attendants.created'),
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
              disabled={!can('attendants.manage')} onClick={(e: React.MouseEvent) => { e.stopPropagation(); openEditModal(a); }}
            >
              <IconEdit size={16} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              color="red"
              size="sm"
              disabled={!can('attendants.manage')} onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleDelete(a); }}
            >
              <IconTrash size={16} />
            </ActionIcon>
          </Group>
        ),
      },
    ];

  const csvColumns: CsvColumnDef<AttendantDto>[] = useMemo(
    () => [
      { header: t('attendants.fullName'), accessor: 'full_name' },
      { header: t('attendants.phone'), accessor: (a) => a.phone ?? '-' },
      { header: t('attendants.email'), accessor: (a) => a.email ?? '-' },
      { header: t('attendants.nrc'), accessor: (a) => a.nrc ?? '-' },
      { header: t('attendants.country'), accessor: 'country' },
      { header: t('attendants.created'), accessor: (a) => formatDate(a.created_at) },
    ],
    [t],
  );

  if (isLoading) {
    return (
      <Screen title={t('attendants.title')}>
        <Center h={300}><Loader size="lg" /></Center>
      </Screen>
    );
  }

  return (
    <Screen
      title={t('attendants.title')}
      actions={
        <Button disabled={!can('attendants.register')} leftSection={<IconPlus size={16} />} onClick={() => { resetForm(); setAddOpen(true); }}>
          {t('attendants.newAttendant')}
        </Button>
      }
    >
      <Paper p="sm" withBorder radius="md" mb="md">
        <TextInput
          placeholder={t('attendants.searchPlaceholder')}
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />
      </Paper>

      {filtered.length === 0 ? (
        <Text size="sm" c="dimmed" py="md">
          {search ? t('attendants.noMatching') : t('attendants.noAttendants')}
        </Text>
      ) : null}

      <DataTable
        data={filtered}
        columns={columns}
        isLoading={isLoading}
        getRowKey={(a) => a.id}
        emptyMessage={t('attendants.noAttendantsFound')}
        csvColumns={csvColumns}
        exportFilename="attendants"
        printTitle={t('attendants.listTitle')}
      />

      {/* ── Create Modal ── */}
      <Modal opened={addOpen} onClose={() => setAddOpen(false)} title={t('attendants.newAttendant')} centered>
        <Stack gap="sm">
          <TextInput label={t('attendants.fullName')} placeholder={t('attendants.fullNamePlaceholder')} value={fullName} onChange={(e) => setFullName(e.currentTarget.value)} required />
          <TextInput label={t('attendants.phone')} placeholder={t('attendants.phonePlaceholder')} value={phone} onChange={(e) => setPhone(e.currentTarget.value)} />
          <TextInput label={t('attendants.email')} placeholder={t('attendants.emailPlaceholder')} value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
          <TextInput label={t('attendants.nrc')} placeholder={t('attendants.nrcPlaceholder')} value={nrc} onChange={(e) => setNrc(e.currentTarget.value)} />
          <TextInput label={t('attendants.country')} value={country} onChange={(e) => setCountry(e.currentTarget.value)} />
          <Button fullWidth loading={createMut.isPending} onClick={handleCreate} disabled={!fullName.trim()}>
            {t('attendants.createAttendant')}
          </Button>
        </Stack>
      </Modal>

      {/* ── Edit Modal ── */}
      <Modal opened={editOpen} onClose={() => { setEditOpen(false); setEditTarget(null); }} title={t('attendants.editAttendant')} centered>
        <Stack gap="sm">
          <TextInput label={t('attendants.fullName')} value={fullName} onChange={(e) => setFullName(e.currentTarget.value)} required />
          <TextInput label={t('attendants.phone')} value={phone} onChange={(e) => setPhone(e.currentTarget.value)} />
          <TextInput label={t('attendants.email')} value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
          <TextInput label={t('attendants.nrc')} value={nrc} onChange={(e) => setNrc(e.currentTarget.value)} />
          <TextInput label={t('attendants.country')} value={country} onChange={(e) => setCountry(e.currentTarget.value)} />
          <Button fullWidth loading={updateMut.isPending} onClick={handleUpdate} disabled={!fullName.trim()}>
            {t('attendants.saveChanges')}
          </Button>
        </Stack>
      </Modal>
    </Screen>
  );
}
