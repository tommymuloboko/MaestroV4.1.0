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
      notifications.show({color:'red', title:'Could not confirm shift closure', message:String(error)});
      setBusy(false);
      return;
    }
    try {
      saveRecord(record);
      localStorage.removeItem(pending);
    } catch {
      notifications.show({color:'red', message:'Shift closed. Closing entries remain in local recovery storage.'});
    }
    if(!can('shifts.open')){
      notifications.show({color:'green',message:'Shift closed.'});
      onClose();
      return;
    }
    try {
      await open.mutateAsync({company_id: shift.company_id, station_id: shift.station_id});
      notifications.show({color:'green', message:'Shift closed and next shift started.'});
    } catch (error) {
      notifications.show({color:'orange', title:'Shift closed. Next shift could not start.', message:String(error)});
    }
    onClose();
  }

  async function closeForLaterReview() {
    if (busy) return;
    setBusy(true);
    try {
      const readings = await captureReadings();
      await finish({
        id: 'CS-' + shift.id,
        station_id: shift.station_id,
        shift_id: shift.id,
        shift_number: 'SFT-' + shift.id,
        recorded_at: new Date().toISOString(),
        ...readings,
        tanks: [],
      });
    } catch (error) {
      notifications.show({
        color: 'red',
        title: 'Could not capture closing readings',
        message: error instanceof Error ? error.message : String(error),
      });
      setBusy(false);
    }
  }

  async function submit() {
    if (busy) return;
    const declaredPayments = payments;
    if (!completePayments(declaredPayments)) return;
    setBusy(true);
    try {
      const readings = await captureReadings();
      if (!completeDips(readings.tanks, dips)) {
        notifications.show({ color: 'red', title: 'Closing dips are incomplete', message: 'Enter a closing dip for every tank.' });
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
        title: 'Could not capture closing readings',
        message: error instanceof Error ? error.message : String(error),
      });
      setBusy(false);
    }
  }

  return <Modal opened onClose={()=>{if (!busy) onClose();}} withCloseButton={!busy}
    title={<Text fw={700}>End Shift · {new Date(shift.start_datetime).toLocaleString()}</Text>}
    size="lg" radius="lg" closeOnClickOutside={false}>
    {step === 'confirm' ? <Stack>
      <Text fw={600}>{t('manageShifts.endShiftConfirmTitle')}</Text>
      <Text size="sm" c="dimmed">{t('manageShifts.endShiftReviewLaterMsg')}</Text>
      <Group justify="space-between">
        <Button variant="default" onClick={onClose} disabled={busy}>Cancel</Button>
        <Group>
          <Button variant="light" onClick={()=>setStep('details')} disabled={busy}>
            {t('manageShifts.endShiftReviewDetails')}
          </Button>
          <Button color="orange" loading={busy} onClick={closeForLaterReview}>
            {t('manageShifts.endShiftReviewLater')}
          </Button>
        </Group>
      </Group>
    </Stack> : <Stack>
      <PaymentFields values={payments} onChange={(key,value)=>setPayments(prev=>({...prev,[key]:value}))}/>
      <Divider/>
      <DipFields source={source} dips={dips} onChange={setDips}/>
      <Text size="sm" c="dimmed">Enter 0 for unused payment methods. Saving ends this shift{can('shifts.open')?' and starts the next one':''}.</Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={()=>setStep('confirm')} disabled={busy}>Back</Button>
        <Button color="pink" loading={busy} onClick={submit}
          disabled={!completePayments(payments) || !completeDips(source.tanks,dips)}>Save &amp; End Shift</Button>
      </Group>
    </Stack>}
  </Modal>;
}
