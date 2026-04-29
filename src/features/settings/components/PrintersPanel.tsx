import { Stack, Select, Button, Text, Alert, Paper, Group, SimpleGrid, ThemeIcon, Divider } from '@mantine/core';
import { IconPrinter, IconInfoCircle, IconRefresh, IconDeviceFloppy, IconTestPipe, IconCheck } from '@tabler/icons-react';
import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { getAvailablePrinters } from '@/lib/utils/print';
import { getSetting, setSetting } from '@/lib/storage/settings';

export function PrintersPanel() {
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
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">
        Configure printers for reports and receipts. Printer selection requires desktop app integration.
      </Alert>

      <Group justify="flex-end">
        <Button
          size="xs"
          variant="light"
          leftSection={<IconRefresh size={14} />}
          onClick={handleRefresh}
          loading={isRefreshing}
        >
          Refresh Printers
        </Button>
      </Group>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
          <Stack gap="md">
            <Group gap="sm">
              <ThemeIcon size={32} radius="md" color="blue" variant="light">
                <IconPrinter size={16} stroke={1.5} />
              </ThemeIcon>
              <Text fw={600} size="sm">Default Printer</Text>
            </Group>

            <Select
              description="Used for reports and general printing"
              placeholder="Select printer"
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
            >
              Test Print
            </Button>
          </Stack>
        </Paper>

        <Paper p="md" radius="md" withBorder bg="var(--grey-50)">
          <Stack gap="md">
            <Group gap="sm">
              <ThemeIcon size={32} radius="md" color="orange" variant="light">
                <IconPrinter size={16} stroke={1.5} />
              </ThemeIcon>
              <Text fw={600} size="sm">Receipt Printer</Text>
            </Group>

            <Select
              description="Used for transaction receipts"
              placeholder="Select printer"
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
            >
              Test Print
            </Button>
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
              title: 'Printer settings saved',
              message: 'Default and receipt printer preferences were updated.',
              icon: <IconCheck size={16} />,
            });
          }}
        >
          Save Printer Settings
        </Button>
      </Group>
    </Stack>
  );
}
