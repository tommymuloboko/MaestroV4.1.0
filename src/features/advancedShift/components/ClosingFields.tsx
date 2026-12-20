import type { useClosingTanks } from '../useClosingTanks';

import { Alert, Button, Group, NumberInput, Paper, SimpleGrid, Stack, Text } from '@mantine/core';
import { formatMoney } from '@/lib/utils/money';
import { paymentLabels, paymentKeys, paymentSummary, type Dips, type Payments } from '../closingValues';



const numeric = (v: string | number) => v === '' ? undefined : Number(v);

export function PaymentFields({ values, onChange }: {
  values: Partial<Payments>;
  onChange: (key: keyof Payments, value: number | undefined) => void;
}) {
  const {total, difference} = paymentSummary(values);
  return <Stack gap="xs">
    <SimpleGrid cols={{base: 1, sm: 2}} spacing="xs">
      {paymentKeys.map(key => <NumberInput key={key} label={paymentLabels[key]} required
        style={key === 'moneySold' ? {gridColumn:'1/-1'} : undefined}
        min={0} allowNegative={false} decimalScale={2} thousandSeparator="," hideControls
        placeholder="0.00" value={values[key] ?? ''} onChange={v=>onChange(key, numeric(v))}/>)}
    </SimpleGrid>
    <Group justify="space-between">
      <Text fw={600}>Payments {formatMoney(total)}</Text>
      {values.moneySold !== undefined && <Text c={difference ? 'orange' : 'green'} fw={600}>
        {difference < 0 ? 'Short' : difference > 0 ? 'Over' : 'Balanced'} {formatMoney(Math.abs(difference))}
      </Text>}
    </Group>
  </Stack>;
}

export function DipFields({ source, dips, onChange }: {
  source: ReturnType<typeof useClosingTanks>; dips: Dips; onChange: (value: Dips) => void;
}) {
  const { tanks, loading, retry, simulated } = source;
  return <Stack gap="xs">
    <Text fw={700}>Tank Closing Dip</Text>
    {loading ? <Text>Loading tanks…</Text> : !tanks.length && <Alert color="orange">
      No tanks available. <Button variant="subtle" onClick={()=>void retry()}>Retry</Button>
    </Alert>}
    {tanks.map(tank => {
      const dip = dips[tank.id] ?? {};
      const update = (key: 'height' | 'litres', value: number | string) =>
        onChange({...dips, [tank.id]: {...dip, [key]: numeric(value)}});
      const offline = ['offline','sensor_fault'].includes(tank.status);
      return <Paper key={tank.id} withBorder radius="md" p="sm">
        <Group justify="space-between">
          <Text fw={650}>{tank.name} · {tank.fuelType}</Text>
          <Text size="sm" c="dimmed">{offline ? 'ATG unavailable' :
            (simulated || tank.atgSource === 'SIMULATOR' ? 'Simulated' : 'ATG') + ' · ' + tank.currentVolume.toLocaleString() + ' L'}</Text>
        </Group>
        <Group grow>
          <NumberInput label="Dip height (mm)" required min={0} allowNegative={false} decimalScale={2}
            value={dip.height ?? ''} onChange={v=>update('height',v)} hideControls/>
          <NumberInput label="Closing volume (L)" required min={0} allowNegative={false} decimalScale={2}
            error={tank.capacity > 0 && (dip.litres ?? 0) > tank.capacity ? 'Above tank capacity' : undefined}
            value={dip.litres ?? ''} onChange={v=>update('litres',v)} hideControls thousandSeparator=","/>
        </Group>
        {!offline && dip.litres !== undefined && <Text size="xs" mt={4}>ATG minus dip { (tank.currentVolume-dip.litres).toFixed(2) } L</Text>}
      </Paper>;
    })}
  </Stack>;
}
