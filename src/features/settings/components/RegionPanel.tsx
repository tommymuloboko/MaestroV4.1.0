import { uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from 'react';
import { Alert, Badge, Button, Group, Loader, Paper, Select, SimpleGrid, Stack, Switch, Text, ThemeIcon } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconDeviceFloppy, IconWorld } from '@tabler/icons-react';
import { countries, regionFor, type Country, type RegionChoice } from '@/config/stationDefaults';
import { useStationConfig } from '@/hooks/useStationConfig';

export function RegionPanel() {
  useUiLanguage();
  const {regional, stationName} = useStationConfig();
  const [draft, edit] = useState<RegionChoice>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const {country, registered, taxFuel} = draft ?? regional.region;
  const {currency, vatRate} = regionFor({country, registered, taxFuel});
  const disabled = busy || !regional.save;
  const changed = country !== regional.region.country || registered !== regional.region.registered || taxFuel !== regional.region.taxFuel;
  async function save() {
    if (!regional.save || !changed || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await regional.save({country, registered, taxFuel});
      edit(undefined);
      notifications.show({color:'green', title:regional.local ? uiText('ui.Saved_on_this_PC') : uiText('ui.Station_settings_saved'),
        message:result.name+' · '+result.currency.code+' · '+(result.registered ? result.vatRate+'% standard VAT' : 'VAT off')});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save the station country.');
    } finally { setBusy(false); }
  }
  return <Paper p="lg" withBorder radius="lg">
    <Stack gap="md">
      <Group justify="space-between">
        <Group gap="sm">
          <ThemeIcon size={42} color="pink" radius="md" variant="light"><IconWorld/></ThemeIcon>
          <div><Text fw={800} size="lg">{uiText('ui.Country_currency_VAT')}</Text>
            <Text size="sm" c="dimmed">{stationName || uiText('ui.Current_station')}</Text></div>
        </Group>
        {regional.loading ? <Loader size="sm"/> : regional.error ? <Button variant="light" onClick={()=>void regional.reload()}>{uiText('common.retry')}</Button> :
          <Badge color={regional.local?'orange':'teal'} variant="light">{regional.local?uiText('ui.This_PC_only'):uiText('ui.Station_settings')}</Badge>}
      </Group>
      {regional.error && <Alert color="red">{uiText('ui.Station_settings_could_not_be_loaded') + ' '}{regional.error.message}</Alert>}
      <SimpleGrid cols={{base:1,md:3}} spacing="sm">
        <Select label={uiText('ui.Station_country')} searchable allowDeselect={false} data={countries} value={country}
          disabled={disabled} onChange={value=>{if(value)edit({country:value as Country, registered, taxFuel})}}/>
        <Paper p="xs" bg="var(--mantine-color-gray-0)" radius="md">
          <Text size="xs" fw={600} c="dimmed">{uiText('ui.Currency')}</Text>
          <Text fw={800}>{currency.code} · {currency.symbol}</Text><Text size="xs">{currency.name}</Text>
        </Paper>
        <Paper p="xs" bg="var(--mantine-color-pink-0)" radius="md">
          <Text size="xs" fw={600} c="dimmed">{uiText('ui.Standard_VAT')}</Text>
          <Text fw={800} c="pink.9">{vatRate}%</Text><Text size="xs">{registered?uiText('ui.Included_in_taxable_prices'):uiText('ui.VAT_collection_off')}</Text>
        </Paper>
      </SimpleGrid>
      <Switch label={uiText('ui.Station_is_VAT_registered')} checked={registered} disabled={disabled} color="pink"
        onChange={e=>edit({country, registered:e.currentTarget.checked, taxFuel})}/>
      <Switch label={uiText('ui.Apply_standard_VAT_to_taxable_fuel')} checked={registered && taxFuel} disabled={disabled || !registered} color="pink"
        onChange={e=>edit({country, registered, taxFuel:e.currentTarget.checked})}/>
      <Text size="sm" c="dimmed">{uiText('ui.Confirm_the_fuel_and_product_tax_treatment_for_this_station_Item')}</Text>
      {regional.local && <Alert color="orange">{uiText('ui.Only_this_PC_uses_these_settings_Install_the_station_update_to_a')}</Alert>}
      {error && <Alert color="red">{error}</Alert>}
      <Group justify="end">
        {changed && <Button variant="subtle" color="gray" disabled={busy} onClick={()=>{edit(undefined);setError('')}}>{uiText('common.cancel')}</Button>}
        <Button leftSection={<IconDeviceFloppy size={17}/>} color="pink" disabled={!changed || disabled} loading={busy} onClick={save}>
          {regional.local?uiText('ui.Save_on_this_PC'):uiText('ui.Save_country_settings')}
        </Button>
      </Group>
    </Stack>
  </Paper>;
}
