import { useAccess } from '@/features/access/useAccess';
import { useClosingTanks } from '../useClosingTanks';
import { useState } from 'react';
import { Button, Divider, Group, Modal, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useCloseRfidShift, useOpenRfidShift } from '../api/rfidShifts.hooks';
import type { RfidShiftDto } from '../api/rfidShifts.api';
import { saveRecord, type ClosingStockRecord } from '../closingStock';
import { closingEntries, completeDips, completePayments, type Payments, type Dips } from '../closingValues';
import { DipFields, PaymentFields } from './ClosingFields';

export function ClosingStockModal({ shift, onClose }: { shift: RfidShiftDto; onClose: () => void }) {
  const {can}=useAccess();
  const source = useClosingTanks();
  const close = useCloseRfidShift();
  const open = useOpenRfidShift();
  const [payments, setPayments] = useState<Partial<Payments>>({});
  const [dips, setDips] = useState<Dips>({});
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy || !completePayments(payments) || !completeDips(source.tanks, dips)) return;
    setBusy(true);
    const pending = 'pendingClosingStock:' + shift.station_id + ':' + shift.id;
    const record: ClosingStockRecord = {
      id: 'CS-' + shift.id, station_id: shift.station_id, shift_id: shift.id,
      shift_number: 'SFT-' + shift.id, recorded_at: new Date().toISOString(),
      payments, tanks: closingEntries(source.tanks, dips),
    };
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

  return <Modal opened onClose={()=>{if (!busy) onClose();}} withCloseButton={!busy}
    title={<Text fw={700}>End Shift · {new Date(shift.start_datetime).toLocaleString()}</Text>}
    size="lg" radius="lg" closeOnClickOutside={false}>
    <Stack>
      <PaymentFields values={payments} onChange={(key,value)=>setPayments(prev=>({...prev,[key]:value}))}/>
      <Divider/>
      <DipFields source={source} dips={dips} onChange={setDips}/>
      <Text size="sm" c="dimmed">Enter 0 for unused payment methods. Saving ends this shift{can('shifts.open')?' and starts the next one':''}.</Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button color="pink" loading={busy} onClick={submit}
          disabled={!completePayments(payments) || !completeDips(source.tanks,dips)}>Save &amp; End Shift</Button>
      </Group>
    </Stack>
  </Modal>;
}
