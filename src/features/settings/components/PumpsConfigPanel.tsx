import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLivePumps,usePumpConfiguration } from '@/hooks/useLivePumps';
import { readPumpConfiguration } from '@/features/pumps/api/pumps.normalizers';
import {
  Stack,
  Text,
  Alert,
  Badge,
  Group,
  ThemeIcon,
  Paper,
  SimpleGrid,
  Loader,
  Center,
  Table,
} from '@mantine/core';
import {
  IconInfoCircle,
  IconAlertTriangle,
  IconGasStation,
  IconCircleCheck,
  IconCircleX,
} from '@tabler/icons-react';

import type { PumpStatus } from '@/types/pumps';

const statusColor: Record<PumpStatus, string> = {
  idle: 'green',
  calling: 'blue',
  authorized: 'cyan',
  fueling: 'teal',
  offline: 'gray',
  error: 'red',
};

const statusLabel: Record<PumpStatus, string> = {
  idle: 'Idle',
  calling: 'Calling',
  authorized: 'Authorized',
  fueling: 'Fueling',
  offline: 'Offline',
  error: 'Error',
};

export function PumpsConfigPanel() {
  const {station,key,ids,hasSavedIds}=usePumpConfiguration();
  const client=useQueryClient();
  const [error,setError]=useState('');
  function save(value:number[]|null){
    if(!station)return;
    if(value) localStorage.setItem(key,JSON.stringify(value));
    else localStorage.removeItem(key);
    client.setQueryData([key],value);
    setError('');
  }
  return <Stack>
    <Alert color="blue" title="PTS-2 pump configuration">
      The controller list takes priority. If the server only sends status readings, enter the exact configured pump numbers or load a PumpsConfiguration JSON export for this station. Only pump numbers are saved on this device. Replace the export after controller changes.
      <form onSubmit={event=>{
        event.preventDefault();
        const value=String(new FormData(event.currentTarget).get('ids')??'').trim();
        const numbers=value.split(/[,\s]+/).map(Number);
        if(!numbers.every(n=>Number.isSafeInteger(n)&&n>0)||new Set(numbers).size!==numbers.length){
          setError('Enter unique positive pump numbers separated by commas.');
          return;
        }
        try{save(numbers);}catch{setError('Could not save pump configuration.');}
      }}>
        <Group mt="sm">
          <label>PTS-2 pump numbers <input name="ids" key={ids?.join(',')??'empty'} required defaultValue={ids?.join(', ')} placeholder="Comma-separated IDs"/></label>
          <button type="submit" disabled={!station}>Save pump numbers</button>
        </Group>
      </form>
      <Group mt="sm">
        <input aria-label="PTS-2 pump configuration JSON" type="file" disabled={!station} accept=".json" onChange={async e=>{
          const file=e.target.files?.[0];
          e.target.value='';
          if(!file)return;
          try{
            const numbers=readPumpConfiguration(JSON.parse(await file.text()));
            if(!numbers.length)throw new Error();
            save(numbers);
          }catch{setError('Could not load the file. Select a PTS-2 PumpsConfiguration export containing pump IDs.');}
        }}/>
        {ids&&<><Text size="sm">Fallback IDs · {ids.join(', ')}</Text>{hasSavedIds&&<button onClick={()=>save(null)}>Clear saved list</button>}</>}
      </Group>
      {error&&<Text c="red">{error}</Text>}
    </Alert>
    <PumpReadings/>
  </Stack>;
}

function PumpReadings(){
  const { data: pumps, isLoading, error, configurationMissing } = useLivePumps();
  if(configurationMissing)return <Alert color="orange">Status readings received without configuration. Confirm the pump numbers above to enable monitoring and alerts.</Alert>;

  if (isLoading) {
    return (
      <Center py="xl">
        <Loader size="md" />
      </Center>
    );
  }

  if (error) {
    return (
      <Alert icon={<IconAlertTriangle size={18} />} color="red" variant="light" radius="md">
        Failed to load pump configuration. Please check your server connection.
      </Alert>
    );
  }

  if (!pumps || pumps.length === 0) {
    return (
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">
        No pumps found. Pumps will appear here once the PTS controller is connected.
      </Alert>
    );
  }

  return (
    <Stack gap="lg">
      <Alert
        icon={<IconInfoCircle size={18} />}
        color="blue"
        variant="light"
        radius="md"
      >
        {pumps.every(p=>p.configurationConfirmed)?'Configured pumps · '+pumps.length:'Status readings only. Pump offline alerts are paused until the configuration is available.'}
      </Alert>

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {pumps.map((pump) => {
          const isOnline = pump.status !== 'offline' && pump.status !== 'error';

          return (
            <Paper key={pump.id} p="md" radius="md" withBorder>
              <Stack gap="sm">
                {/* Header */}
                <Group justify="space-between" wrap="nowrap">
                  <Group gap="sm" wrap="nowrap">
                    <ThemeIcon
                      size={36}
                      radius="md"
                      color={isOnline ? 'green' : 'gray'}
                      variant="light"
                    >
                      <IconGasStation size={18} stroke={1.5} />
                    </ThemeIcon>
                    <div>
                      <Text fw={600} size="sm" lineClamp={1}>{pump.name}</Text>
                      <Text size="xs" c="dimmed">Pump #{pump.number}</Text>
                    </div>
                  </Group>
                  <Badge color={statusColor[pump.status]} variant="light" size="sm">
                    {pump.statusUnknown?'Unknown':statusLabel[pump.status]}
                  </Badge>
                </Group>

                {/* Config fields */}
                <Table withRowBorders={false} verticalSpacing={2} fz="xs">
                  <Table.Tbody>
                    <Table.Tr>
                      <Table.Td c="dimmed" style={{ width: '50%' }}>Pump ID</Table.Td>
                      <Table.Td fw={500}>{pump.id}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">PTS Pump #</Table.Td>
                      <Table.Td fw={500}>{pump.number}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">Nozzles</Table.Td>
                      <Table.Td fw={500}>{pump.nozzles.length}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">Active</Table.Td>
                      <Table.Td>
                        {isOnline ? (
                          <Group gap={4}>
                            <IconCircleCheck size={14} color="var(--mantine-color-green-6)" />
                            <Text size="xs" fw={500} c="green">Yes</Text>
                          </Group>
                        ) : (
                          <Group gap={4}>
                            <IconCircleX size={14} color="var(--mantine-color-gray-5)" />
                            <Text size="xs" fw={500} c="dimmed">Offline</Text>
                          </Group>
                        )}
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">Last Updated</Table.Td>
                      <Table.Td fw={500}>
                        {pump.lastUpdated
                          ? new Date(pump.lastUpdated).toLocaleTimeString()
                          : '—'}
                      </Table.Td>
                    </Table.Tr>
                  </Table.Tbody>
                </Table>

                {/* Nozzles breakdown */}
                {pump.nozzles.length > 0 && (
                  <div>
                    <Text size="xs" c="dimmed" fw={500} mb={4}>Nozzles</Text>
                    <Group gap={4} wrap="wrap">
                      {pump.nozzles.map((nozzle) => (
                        <Badge key={nozzle.id} variant="outline" size="xs" color="blue">
                          N{nozzle.number}: {nozzle.fuelType}
                        </Badge>
                      ))}
                    </Group>
                  </div>
                )}
              </Stack>
            </Paper>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}
