import type { Pump } from '@/types/pumps';
import type { AttendantDto } from '@/features/attendants/api/attendants.api';
import type { RfidTagDto } from '@/features/rfidTags/api/rfidTags.api';
import type { RfidTransactionDto } from '@/features/rfidTags/api/rfidTransactions.api';

const tagKey=(value?:string|null)=>value?.trim().toUpperCase();
export function dispensingAttendant(pump:Pump,staff:AttendantDto[],tags:RfidTagDto[],sales:RfidTransactionDto[]){
  const tx=pump.currentTransaction;
  if(!tx||pump.status!=='fueling')return;
  if(tx.attendant?.trim())return tx.attendant.trim();
  const matches=sales.filter(row=>{
    if(row.end_datetime || /cancel|void|complete|closed|failed/i.test(row.status))return false;
    const number=row.pump_name?.match(/^pump\s*0*(\d+)$/i)?.[1]??row.pump_id;
    if(Number(number)!==pump.number)return false;
    if(tx.attendantId && row.attendant_id && tx.attendantId!==String(row.attendant_id))return false;
    if(tx.tag && row.tag_number && tagKey(tx.tag)!==tagKey(row.tag_number))return false;
    const sameNumber=!!tx.transactionNumber && tx.transactionNumber===String(row.pts_transaction_number);
    if(tx.transactionNumber && row.pts_transaction_number && !sameNumber)return false;
    if(tx.startTime && row.start_datetime)return Math.abs(Date.parse(tx.startTime)-Date.parse(row.start_datetime))<2000;
    return sameNumber;
  });
  const match=matches.length===1?matches[0]:undefined;
  if(match?.attendant_name?.trim())return match.attendant_name.trim();
  const id=tx.attendantId||match?.attendant_id;
  const key=tagKey(tx.tag||match?.tag_number);
  const assigned=key?tags.filter(t=>t.is_active&&tagKey(t.tag_number)===key):[];
  const tag=assigned.length===1?assigned[0]:undefined;
  const staffId=id||tag?.attendant_id;
  const name=staffId&&staff.find(a=>String(a.id)===String(staffId))?.full_name;
  if(name)return name;
  if(tag && (!id||String(tag.attendant_id)===String(id)))return tag.attendant_name||undefined;
}
