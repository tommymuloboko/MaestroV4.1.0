import { uiText, useUiLanguage } from '@/lib/i18n';
import { Stack, Table, Button, Group, Text, Badge, Switch, ActionIcon, Paper, ThemeIcon, Alert, ScrollArea } from '@mantine/core';
import { IconPlus, IconEdit, IconTrash, IconInfoCircle, IconCreditCard } from '@tabler/icons-react';
import type { PaymentType } from '@/types/common';
import { usePaymentTypes } from '../api/settings.hooks';
import { paymentTypeLabels } from '@/config/stationDefaults';

interface ConfiguredPaymentType {
  id: string;
  code: PaymentType;
  name: string;
  isActive: boolean;
}

export function PaymentTypesPanel() {
  useUiLanguage();
  const { data: paymentTypesData = [], isLoading } = usePaymentTypes();
  const paymentTypes: ConfiguredPaymentType[] = paymentTypesData.map((code) => ({
    id: code,
    code,
    name: paymentTypeLabels[code],
    isActive: true,
  }));

  if (isLoading) {
    return (
      <Text size="sm" c="dimmed">{uiText('ui.Loading_payment_types')}</Text>
    );
  }

  return (
    <Stack gap="lg">
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">{uiText('ui.Configure_available_payment_methods_for_transactions_Enable_or_d')}</Alert>

      <Group justify="flex-end">
        <Button size="sm" leftSection={<IconPlus size={16} />} color="brand">{uiText('settings.paymentTypesPanel.addPaymentType')}</Button>
      </Group>

      <Paper radius="md" withBorder>
        <ScrollArea>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ width: 50 }}></Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colName')}</Table.Th>
                <Table.Th>{uiText('settings.paymentTypesPanel.colCode')}</Table.Th>
                <Table.Th>{uiText('settings.attendantsPanel.colStatus')}</Table.Th>
                <Table.Th style={{ width: 100 }}>{uiText('settings.attendantsPanel.colActions')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {paymentTypes.map((pt) => (
                <Table.Tr key={pt.id}>
                  <Table.Td>
                    <ThemeIcon size={28} radius="md" color="grape" variant="light">
                      <IconCreditCard size={14} />
                    </ThemeIcon>
                  </Table.Td>
                  <Table.Td>
                    <Text fw={500} size="sm">{pt.name}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color="gray">{pt.code}</Badge>
                  </Table.Td>
                  <Table.Td>
                    <Switch checked={pt.isActive} readOnly color="brand" />
                  </Table.Td>
                  <Table.Td>
                    <Group gap="xs">
                      <ActionIcon variant="light" size="sm" color="blue">
                        <IconEdit size={14} />
                      </ActionIcon>
                      <ActionIcon variant="light" size="sm" color="red">
                        <IconTrash size={14} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      </Paper>
    </Stack>
  );
}
