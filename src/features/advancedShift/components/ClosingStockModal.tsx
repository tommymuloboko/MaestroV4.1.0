import { uiText } from '@/lib/i18n';
import { useAccess } from '@/features/access/useAccess';
import { useClosingTanks } from '../useClosingTanks';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Divider, Group, Modal, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useCloseRfidShift, useOpenRfidShift } from '../api/rfidShifts.hooks';
import type { RfidShiftDto } from '../api/rfidShifts.api';
import { saveRecord, type ClosingStockRecord } from '../closingStock';
import {
  captureAtgReadings,
  capturePumpReadings,
  closingEntries,
  completeDips,
  completePayments,
  type Payments,
  type Dips,
} from '../closingValues';
import { DipFields, PaymentFields } from './ClosingFields';
import { useLivePumps } from '@/hooks/useLivePumps';

export function ClosingStockModal({ shift, onClose }: { shift: RfidShiftDto; onClose: () => void }) {
  const {can}=useAccess();
  const { t } = useTranslation();
  const source = useClosingTanks();
  const livePumps = useLivePumps();
  const close = useCloseRfidShift();
  const open = useOpenRfidShift();
  const [payments, setPayments] = useState<Partial<Payments>>({});
  const [dips, setDips] = useState<Dips>({});
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'confirm' | 'details'>('confirm');

  async function captureReadings() {
    const [pumpResult, tankResult] = await Promise.all([
      livePumps.refetch(),
      source.simulated ? Promise.resolve(null) : source.retry(),
    ]);
    if (pumpResult.isError) throw pumpResult.error;
    if (!pumpResult.data?.length) throw new Error('No pump electronic readings were returned.');
    if (!source.simulated && (!tankResult || tankResult.isError)) {
      throw tankResult?.error ?? new Error('ATG tank readings are unavailable.');
    }
    const tanks = source.simulated ? source.tanks : tankResult?.data ?? [];
    if (!tanks.length) throw new Error('No ATG tank readings were returned.');
    return {
      tanks,
      pumpReadings: capturePumpReadings(pumpResult.data),
      atgReadings: captureAtgReadings(tanks),
    };
  }

  async function finish(record: ClosingStockRecord) {
    const pending = 'pendingClosingStock:' + shift.station_id + ':' + shift.id;
    try {
      localStorage.setItem(pending, JSON.stringify(record));
      await close.mutateAsync(shift.id);
    } catch (error) {
      notifications.show({color:'red', title:uiText('ui.Could_not_confirm_shift_closure'), message:String(error)});
      setBusy(false);
      return;
    }
    try {
      saveRecord(record);
      localStorage.removeItem(pending);
    } catch {
      notifications.show({color:'red', message:uiText('ui.Shift_closed_Closing_entries_remain_in_local_recovery_storage')});
    }
    if(!can('shifts.open')){
      notifications.show({color:'green',message:uiText('ui.Shift_closed')});
      onClose();
      return;
    }
    try {
      await open.mutateAsync({company_id: shift.company_id, station_id: shift.station_id});
      notifications.show({color:'green', message:uiText('ui.Shift_closed_and_next_shift_started')});
    } catch (error) {
      notifications.show({color:'orange', title:uiText('ui.Shift_closed_Next_shift_could_not_start'), message:String(error)});
    }
    onClose();
  }

  async function submit() {
    if (busy) return;
    const declaredPayments = payments;
    if (!completePayments(declaredPayments)) return;
    setBusy(true);
    try {
      const readings = await captureReadings();
      if (!completeDips(readings.tanks, dips)) {
        notifications.show({ color: 'red', title: uiText('ui.Closing_dips_are_incomplete'), message: uiText('ui.Enter_a_closing_dip_for_every_tank') });
        setBusy(false);
        return;
      }
      await finish({
        id: 'CS-' + shift.id,
        station_id: shift.station_id,
        shift_id: shift.id,
        shift_number: 'SFT-' + shift.id,
        recorded_at: new Date().toISOString(),
        payments: declaredPayments,
        atgReadings: readings.atgReadings,
        pumpReadings: readings.pumpReadings,
        tanks: closingEntries(readings.tanks, dips),
      });
    } catch (error) {
      notifications.show({
        color: 'red',
        title: uiText('ui.Could_not_capture_closing_readings'),
        message: error instanceof Error ? error.message : String(error),
      });
      setBusy(false);
    }
  }

  return <Modal opened onClose={()=>{if (!busy) onClose();}} withCloseButton={!busy}
    title={<Text fw={700}>{uiText('ui.End_Shift') + ' '}{new Date(shift.start_datetime).toLocaleString()}</Text>}
    size="lg" radius="lg" closeOnClickOutside={false}>
    {step === 'confirm' ? <Stack>
      <Text fw={600}>{t('manageShifts.endShiftConfirmTitle')}</Text>
      <Text size="sm" c="dimmed">{uiText('ui.Record_closing_tank_dips_before_ending_the_shift')}</Text>
      <Group justify="space-between">
        <Button variant="default" onClick={onClose} disabled={busy}>{uiText('common.cancel')}</Button>
        <Group>
          <Button variant="light" onClick={()=>setStep('details')} disabled={busy}>
            {t('manageShifts.endShiftReviewDetails')}
          </Button>

        </Group>
      </Group>
    </Stack> : <Stack>
      <PaymentFields values={payments} onChange={(key,value)=>setPayments(prev=>({...prev,[key]:value}))}/>
      <Divider/>
      <DipFields source={source} dips={dips} onChange={setDips}/>
      <Text size="sm" c="dimmed">{uiText('ui.Enter_0_for_unused_payment_methods_Saving_ends_this_shift')}{can('shifts.open')?' ' + uiText('ui.and_starts_the_next_one'):''}.</Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={()=>setStep('confirm')} disabled={busy}>{uiText('common.back')}</Button>
        <Button color="pink" loading={busy} onClick={submit}
          disabled={!completePayments(payments) || !completeDips(source.tanks,dips)}>{uiText('ui.Save_End_Shift')}</Button>
      </Group>
    </Stack>}
  </Modal>;
}
