import { uiText, useUiLanguage } from '@/lib/i18n';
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
  useUiLanguage();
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
    <Alert color="blue" title={uiText('ui.PTS_2_pump_configuration')}>{uiText('ui.Pumps_are_detected_automatically_from_the_PTS_2_controller_Optio')}<form onSubmit={event=>{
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
          <label>{uiText('ui.PTS_2_pump_numbers') + ' '}<input name="ids" key={ids?.join(',')??'empty'} required defaultValue={ids?.join(', ')} placeholder={uiText('ui.Comma_separated_IDs')}/></label>
          <button type="submit" disabled={!station}>{uiText('ui.Save_pump_numbers')}</button>
        </Group>
      </form>
      <Group mt="sm">
        <input aria-label={uiText('ui.PTS_2_pump_configuration_JSON')} type="file" disabled={!station} accept=".json" onChange={async e=>{
          const file=e.target.files?.[0];
          e.target.value='';
          if(!file)return;
          try{
            const numbers=readPumpConfiguration(JSON.parse(await file.text()));
            if(!numbers.length)throw new Error();
            save(numbers);
          }catch{setError('Could not load the file. Select a PTS-2 PumpsConfiguration export containing pump IDs.');}
        }}/>
        {ids&&<><Text size="sm">{uiText('ui.Fallback_IDs') + ' '}{ids.join(', ')}</Text>{hasSavedIds&&<button onClick={()=>save(null)}>{uiText('ui.Clear_saved_list')}</button>}</>}
      </Group>
      {error&&<Text c="red">{error}</Text>}
    </Alert>
    <PumpReadings/>
  </Stack>;
}

function PumpReadings(){
  useUiLanguage();
  const { data: pumps, isLoading, error } = useLivePumps();

  if (isLoading) {
    return (
      <Center py="xl">
        <Loader size="md" />
      </Center>
    );
  }

  if (error) {
    return (
      <Alert icon={<IconAlertTriangle size={18} />} color="red" variant="light" radius="md">{uiText('ui.Failed_to_load_pump_configuration_Please_check_your_server_conne')}</Alert>
    );
  }

  if (!pumps || pumps.length === 0) {
    return (
      <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light" radius="md">{uiText('ui.No_pumps_found_Pumps_will_appear_here_once_the_PTS_controller_is')}</Alert>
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
        {pumps.every(p=>p.configurationConfirmed)?'Configured pumps · '+pumps.length:uiText('ui.Status_readings_only_Pump_offline_alerts_are_paused_until_the_co')}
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
                      <Text size="xs" c="dimmed">{uiText('shifts.form.pumpNumber')}{pump.number}</Text>
                    </div>
                  </Group>
                  <Badge color={statusColor[pump.status]} variant="light" size="sm">
                    {pump.statusUnknown?uiText('common.unknown'):statusLabel[pump.status]}
                  </Badge>
                </Group>

                {/* Config fields */}
                <Table withRowBorders={false} verticalSpacing={2} fz="xs">
                  <Table.Tbody>
                    <Table.Tr>
                      <Table.Td c="dimmed" style={{ width: '50%' }}>{uiText('ui.Pump_ID')}</Table.Td>
                      <Table.Td fw={500}>{pump.id}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">{uiText('ui.PTS_Pump')}</Table.Td>
                      <Table.Td fw={500}>{pump.number}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">{uiText('ui.Nozzles')}</Table.Td>
                      <Table.Td fw={500}>{pump.nozzles.length}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">{uiText('settings.attendantsPanel.tagActive')}</Table.Td>
                      <Table.Td>
                        {isOnline ? (
                          <Group gap={4}>
                            <IconCircleCheck size={14} color="var(--mantine-color-green-6)" />
                            <Text size="xs" fw={500} c="green">{uiText('common.yes')}</Text>
                          </Group>
                        ) : (
                          <Group gap={4}>
                            <IconCircleX size={14} color="var(--mantine-color-gray-5)" />
                            <Text size="xs" fw={500} c="dimmed">{uiText('pumps.status.offline')}</Text>
                          </Group>
                        )}
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td c="dimmed">{uiText('settings.fuelPrice.colLastUpdated')}</Table.Td>
                      <Table.Td fw={500}>
                        {pump.lastUpdated
                          ? new Date(pump.lastUpdated).toLocaleTimeString()
                          : '-'}
                      </Table.Td>
                    </Table.Tr>
                  </Table.Tbody>
                </Table>

                {/* Nozzles breakdown */}
                {pump.nozzles.length > 0 && (
                  <div>
                    <Text size="xs" c="dimmed" fw={500} mb={4}>{uiText('ui.Nozzles')}</Text>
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
