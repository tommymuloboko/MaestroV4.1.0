import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import { useState, useEffect } from 'react';
import {
  Card,
  Group,
  Text,
  Badge,
  Loader,
  Center,
  Stack,
  NumberInput,
  Button,
  Alert,
  Table,
  Divider,
  SimpleGrid,
  ThemeIcon,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconDroplet,
  IconRefresh,
  IconAlertCircle,
  IconCheck,
  IconPencil,
} from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { useFuelPrices, useSetFuelPrices } from '../api/forecourt.hooks';

export function SetFuelPricesScreen() {
  useUiLanguage();
  const { data, isLoading, isError, error, refetch, isFetching } = useFuelPrices();
  const setMutation = useSetFuelPrices();
  const [editPrices, setEditPrices] = useState<Record<number, number>>({});

  const fuelGrades = data?.fuel_grades ?? [];

  // Populate edit form when data loads
  useEffect(() => {
    if (fuelGrades.length > 0 && Object.keys(editPrices).length === 0) {
      const initial: Record<number, number> = {};
      fuelGrades.forEach((fg) => {
        initial[fg.Id] = Number(fg.Price);
      });
      setEditPrices(initial);
    }
  }, [fuelGrades]);

  const hasChanges = fuelGrades.some(
    (fg) => editPrices[fg.Id] !== undefined && editPrices[fg.Id] !== Number(fg.Price)
  );

  const changedGrades = fuelGrades.filter(
    (fg) => editPrices[fg.Id] !== undefined && editPrices[fg.Id] !== Number(fg.Price)
  );

  const handleApply = async () => {
    if (changedGrades.length === 0) return;

    const payload = changedGrades.map((fg) => ({
      Id: fg.Id,
      Name: fg.Name,
      Price: editPrices[fg.Id],
    }));

    try {
      await setMutation.mutateAsync(payload);
      notifications.show({
        title: uiText('forecourt.setFuelPrices.pricesUpdated'),
        message: `${payload.length} fuel grade(s) updated successfully`,
        color: 'green',
        icon: <IconCheck size={16} />,
      });
      // Reset edit state so it picks up new values from refetch
      setEditPrices({});
    } catch (err) {
      notifications.show({
        title: uiText('attendants.missingContextTitle'),
        message: (err as Error).message || uiText('forecourt.setFuelPrices.errorMsg'),
        color: 'red',
      });
    }
  };

  if (isLoading) {
    return (
      <Screen title={uiText('nav.setFuelPrices')}>
        <Center h={300}>
          <Loader size="lg" />
        </Center>
      </Screen>
    );
  }

  if (isError) {
    return (
      <Screen title={uiText('nav.setFuelPrices')}>
        <Alert icon={<IconAlertCircle size={16} />} color="red" title={uiText('forecourt.fuelPrices.errorLoading')}>
          {(error as Error)?.message || uiText('forecourt.fuelPrices.couldNotConnect')}
        </Alert>
      </Screen>
    );
  }

  return (
    <Screen
      title={uiText('nav.setFuelPrices')}
      actions={
        <Button
          variant="light"
          leftSection={<IconRefresh size={16} />}
          onClick={() => {
            setEditPrices({});
            refetch();
          }}
          loading={isFetching}
        >{uiText('common.refresh')}</Button>
      }
    >
      <Stack gap="lg">
        {/* ── Current Prices Section ── */}
        <Card shadow="sm" padding="lg" radius="md" withBorder>
          <Text fw={600} size="lg" mb="sm">{uiText('forecourt.setFuelPrices.currentPrices')}</Text>
          <Text size="sm" c="dimmed" mb="md">{uiText('forecourt.setFuelPrices.currentPricesDesc')}</Text>

          {fuelGrades.length === 0 ? (
            <Alert color="yellow">{uiText('settings.fuelPrice.noGrades')}</Alert>
          ) : (
            <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
              {fuelGrades.map((fg) => (
                <Card
                  key={fg.Id}
                  padding="sm"
                  radius="sm"
                  withBorder
                  style={{ background: 'var(--mantine-color-gray-0)' }}
                >
                  <Group gap="xs" mb={4}>
                    <ThemeIcon size={24} radius="xl" variant="light" color={getGradeColor(fg.Id)}>
                      <IconDroplet size={14} />
                    </ThemeIcon>
                    <Text size="sm" fw={500}>
                      {fg.Name || `Grade ${fg.Id}`}
                    </Text>
                  </Group>
                  <Text size="lg" fw={700} c={getGradeColor(fg.Id)}>
                    {stationCurrency.symbol}{Number(fg.Price).toFixed(2)}
                  </Text>
                </Card>
              ))}
            </SimpleGrid>
          )}
        </Card>

        <Divider />

        {/* ── Edit Prices Section ── */}
        <Card shadow="sm" padding="lg" radius="md" withBorder>
          <Group justify="space-between" mb="md">
            <div>
              <Text fw={600} size="lg">
                <IconPencil size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />{uiText('forecourt.setFuelPrices.changePrices')}</Text>
              <Text size="sm" c="dimmed">{uiText('forecourt.setFuelPrices.changePricesDesc')}</Text>
            </div>
            {hasChanges && (
              <Badge color="orange" size="lg" variant="filled">
                {changedGrades.length}{' ' + uiText('ui.change')}{changedGrades.length > 1 ? 's' : ''}{' ' + uiText('ui.pending')}</Badge>
            )}
          </Group>

          <Table striped highlightOnHover withTableBorder withColumnBorders>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>ID</Table.Th>
                <Table.Th>{uiText('settings.fuelPrice.colGrade')}</Table.Th>
                <Table.Th>{uiText('ui.Current_Price')}{stationCurrency.symbol})</Table.Th>
                <Table.Th>{uiText('ui.New_Price')}{stationCurrency.symbol})</Table.Th>
                <Table.Th>{uiText('reports.zRead.difference')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {fuelGrades.map((fg) => {
                const current = Number(fg.Price);
                const newPrice = editPrices[fg.Id] ?? current;
                const diff = newPrice - current;
                const changed = diff !== 0;

                return (
                  <Table.Tr
                    key={fg.Id}
                    style={changed ? { background: 'var(--mantine-color-orange-0)' } : undefined}
                  >
                    <Table.Td>{fg.Id}</Table.Td>
                    <Table.Td fw={500}>{fg.Name || `Grade ${fg.Id}`}</Table.Td>
                    <Table.Td>{stationCurrency.symbol}{current.toFixed(2)}</Table.Td>
                    <Table.Td>
                      <NumberInput
                        value={newPrice}
                        onChange={(val) =>
                          setEditPrices((prev) => ({
                            ...prev,
                            [fg.Id]: (val as number) ?? current,
                          }))
                        }
                        min={0}
                        step={0.01}
                        decimalScale={2}
                        fixedDecimalScale
                        prefix={stationCurrency.symbol}
                        size="sm"
                        style={{ maxWidth: 160 }}
                      />
                    </Table.Td>
                    <Table.Td>
                      {changed ? (
                        <Text
                          size="sm"
                          fw={600}
                          c={diff > 0 ? 'red' : 'green'}
                        >
                          {diff > 0 ? '+' : ''}{stationCurrency.symbol}{diff.toFixed(2)}
                        </Text>
                      ) : (
                        <Text size="sm" c="dimmed">
                          -
                        </Text>
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>

          <Group justify="flex-end" mt="lg">
            <Button
              variant="light"
              onClick={() => {
                const reset: Record<number, number> = {};
                fuelGrades.forEach((fg) => {
                  reset[fg.Id] = Number(fg.Price);
                });
                setEditPrices(reset);
              }}
              disabled={!hasChanges}
            >{uiText('common.reset')}</Button>
            <Button
              color="green"
              onClick={handleApply}
              loading={setMutation.isPending}
              disabled={!hasChanges}
              leftSection={<IconCheck size={16} />}
            >{uiText('ui.Apply') + ' '}{changedGrades.length > 0 ? `(${changedGrades.length})` : ''}{' ' + uiText('ui.Price_Change')}{changedGrades.length > 1 ? 's' : ''}
            </Button>
          </Group>
        </Card>
      </Stack>
    </Screen>
  );
}

function getGradeColor(id: number): string {
  const colors = ['blue', 'green', 'orange', 'grape', 'teal', 'red', 'cyan', 'pink', 'indigo', 'yellow'];
  return colors[(id - 1) % colors.length];
}
