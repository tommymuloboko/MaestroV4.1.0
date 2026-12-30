import { uiText, useUiLanguage } from '@/lib/i18n';
import { Stack, Select, Button, Text, Alert, Paper, Group, SimpleGrid, ThemeIcon, Divider } from '@mantine/core';
import { IconPrinter, IconInfoCircle, IconRefresh, IconDeviceFloppy, IconTestPipe, IconCheck } from '@tabler/icons-react';
import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { getAvailablePrinters } from '@/lib/utils/print';
import { getSetting, setSetting } from '@/lib/storage/settings';

export function PrintersPanel() {
  useUiLanguage();
  const [defaultPrinter, setDefaultPrinter] = useState<string | null>(
    () => getSetting<string | null>('printer_default', null)
  );
  const [receiptPrinter, setReceiptPrinter] = useState<string | null>(
    () => getSetting<string | null>('printer_receipt', null)
  );
  const [availablePrinters, setAvailablePrinters] = useState<{ value: string; label: string }[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const printers = await getAvailablePrinters();
      setAvailablePrinters(printers.map((name) => ({ value: name, label: name })));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void handleRefresh();
  }, [handleRefresh]);

  return (
    <Stack gap="lg">
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">{uiText('ui.Configure_printers_for_reports_and_receipts_Printer_selection_re')}</Alert>

      <Group justify="flex-end">
        <Button
          size="xs"
          variant="light"
          leftSection={<IconRefresh size={14} />}
          onClick={handleRefresh}
          loading={isRefreshing}
        >{uiText('settings.printersPanel.refreshPrinters')}</Button>
      </Group>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
          <Stack gap="md">
            <Group gap="sm">
              <ThemeIcon size={32} radius="md" color="blue" variant="light">
                <IconPrinter size={16} stroke={1.5} />
              </ThemeIcon>
              <Text fw={600} size="sm">{uiText('settings.printersPanel.defaultPrinter')}</Text>
            </Group>

            <Select
              description={uiText('settings.printersPanel.defaultPrinterDesc')}
              placeholder={uiText('ui.Select_printer')}
              data={availablePrinters}
              value={defaultPrinter}
              onChange={setDefaultPrinter}
              leftSection={<IconPrinter size={16} />}
            />

            <Button
              size="xs"
              variant="light"
              leftSection={<IconTestPipe size={14} />}
              disabled={!defaultPrinter}
            >{uiText('settings.printersPanel.testPrint')}</Button>
          </Stack>
        </Paper>

        <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
          <Stack gap="md">
            <Group gap="sm">
              <ThemeIcon size={32} radius="md" color="orange" variant="light">
                <IconPrinter size={16} stroke={1.5} />
              </ThemeIcon>
              <Text fw={600} size="sm">{uiText('settings.printersPanel.receiptPrinter')}</Text>
            </Group>

            <Select
              description={uiText('settings.printersPanel.receiptPrinterDesc')}
              placeholder={uiText('ui.Select_printer')}
              data={availablePrinters}
              value={receiptPrinter}
              onChange={setReceiptPrinter}
              leftSection={<IconPrinter size={16} />}
            />

            <Button
              size="xs"
              variant="light"
              leftSection={<IconTestPipe size={14} />}
              disabled={!receiptPrinter}
            >{uiText('settings.printersPanel.testPrint')}</Button>
          </Stack>
        </Paper>
      </SimpleGrid>

      <Divider />

      <Group>
        <Button
          leftSection={<IconDeviceFloppy size={16} />}
          color="brand"
          onClick={() => {
            setSetting('printer_default', defaultPrinter);
            setSetting('printer_receipt', receiptPrinter);
            notifications.show({
              color: 'green',
              title: uiText('ui.Printer_settings_saved'),
              message: uiText('ui.Default_and_receipt_printer_preferences_were_updated'),
              icon: <IconCheck size={16} />,
            });
          }}
        >{uiText('settings.printersPanel.saveSettings')}</Button>
      </Group>
    </Stack>
  );
}
