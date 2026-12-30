import { uiText, useUiLanguage } from '@/lib/i18n';
import {useCalibration} from '../../calibration/CalibrationScreen'
import {calibrated,lookup} from '../../calibration/engine'
import type { useClosingTanks } from '../useClosingTanks';

import { Alert, Button, Group, NumberInput, Paper, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { formatMoney } from '@/lib/utils/money';
import { paymentLabels, paymentKeys, paymentSummary, type Dips, type Payments } from '../closingValues';



const numeric = (v: string | number) => v === '' ? undefined : Number(v);

export function PaymentFields({ values, onChange }: {
  values: Partial<Payments>;
  onChange: (key: keyof Payments, value: number | undefined) => void;
}) {
  useUiLanguage();
  const {total, difference} = paymentSummary(values);
  return <Stack gap="xs">
    <SimpleGrid cols={{base: 1, sm: 2}} spacing="xs">
      {paymentKeys.map(key => <NumberInput key={key} label={paymentLabels[key]} required
        style={key === 'moneySold' ? {gridColumn:'1/-1'} : undefined}
        min={0} allowNegative={false} decimalScale={2} thousandSeparator="," hideControls
        placeholder="0.00" value={values[key] ?? ''} onChange={v=>onChange(key, numeric(v))}/>)}
    </SimpleGrid>
    <Group justify="space-between">
      <Text fw={600}>{uiText('pos.invoices.tabPayments') + ' '}{formatMoney(total)}</Text>
      {values.moneySold !== undefined && <Text c={difference ? 'orange' : 'green'} fw={600}>
        {difference < 0 ? uiText('ui.Short') : difference > 0 ? uiText('reports.shiftSummary.over') : uiText('ui.Balanced')} {formatMoney(Math.abs(difference))}
      </Text>}
    </Group>
  </Stack>;
}

export function DipFields({ source, dips, onChange }: {
  source: ReturnType<typeof useClosingTanks>; dips: Dips; onChange: (value: Dips) => void;
}) {
  useUiLanguage();
  const { tanks, loading, retry, simulated } = source;
  const charts=useCalibration()
  return <Stack gap="xs">
    <Text fw={700}>{uiText('ui.Tank_Closing_Dip')}</Text>
    {loading ? <Text>{uiText('ui.Loading_tanks')}</Text> : !tanks.length && <Alert color="orange">{uiText('ui.No_tanks_available') + ' '}<Button variant="subtle" onClick={()=>void retry()}>{uiText('common.retry')}</Button>
    </Alert>}
    {tanks.map(tank => {
      const dip = dips[tank.id] ?? {};
      const matches=charts.data?.tanks.filter(t=>t.number===tank.number&&t.grade.trim().toLowerCase()===tank.fuelType.trim().toLowerCase())
      const chart=matches?.length===1?calibrated(matches[0]):undefined
      const update = (value: number | string) =>{
        const height=numeric(value)
        onChange({...dips,[tank.id]:{height,litres:chart&&lookup(chart,height)?.litres,version:chart?.version,chartTank:chart?.id,tolerance:chart?.tolerance}})
      }
      const offline = ['offline','sensor_fault'].includes(tank.status);
      return <Paper key={tank.id} withBorder radius="md" p="sm">
        <Group justify="space-between">
          <Text fw={650}>{tank.name} · {tank.fuelType}</Text>
          <Text size="sm" c="dimmed">{offline ? uiText('ui.ATG_unavailable') :
            (simulated || tank.atgSource === 'SIMULATOR' ? 'Simulated' : 'ATG') + ' · ' + tank.currentVolume.toLocaleString() + ' L'}</Text>
        </Group>
        <Group grow>
          <NumberInput label={uiText('ui.Dip_height_mm')} required min={0} allowNegative={false} decimalScale={2}
            value={dip.height ?? ''} onChange={v=>update(v)} hideControls/>
          <NumberInput label={uiText('ui.Closing_volume_L')} readOnly hideControls value={dip.litres??''}
            error={!chart?.version?uiText('ui.Active_chart_required'):dip.height!=null&&dip.litres==null?uiText('ui.Check_chart_range'):undefined}/>
        </Group>
        <TextInput label={uiText('ui.Variance_remarks')} value={dip.remarks??''} onChange={e=>onChange({...dips,[tank.id]:{...dip,remarks:e.target.value}})}/>
        {!offline && dip.litres !== undefined && <Text size="xs" mt={4}>{uiText('ui.Dip_minus_ATG') + ' '}{ (dip.litres-tank.currentVolume).toFixed(2) } L</Text>}
      </Paper>;
    })}
  </Stack>;
}
