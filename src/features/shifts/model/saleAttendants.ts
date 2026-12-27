import type {RfidTagDto} from '@/features/rfidTags/api/rfidTags.api';
import type {ShiftPtsSaleDto} from '../api/stationShifts.api';

const key=(tag?:string|null)=>String(tag??'').trim().toUpperCase();

export function identifySales(rows:ShiftPtsSaleDto[],tags:RfidTagDto[]){
  const byTag=new Map(tags.filter(t=>t.attendant_id&&key(t.tag_number)).map(t=>[key(t.tag_number),t]));
  return rows.map(row=>{
    const match=byTag.get(key(row.Tag??row.tag));
    const name=row.attendant_name||row.AttendantName;
    const time=Date.parse(row.DateTime??row.date_time??'');
    if(!match || (row.attendant_id && row.attendant_id!==match.attendant_id)
      || (name && name!==match.attendant_name)
      || (match.assigned_at && !(time>=Date.parse(match.assigned_at)))
      || (match.deactivated_at && !(time<Date.parse(match.deactivated_at)))) return row;
    return {...row,attendant_id:match.attendant_id,attendant_name:name||match.attendant_name};
  });
}

export function saleTeam(rows:ShiftPtsSaleDto[],shift_id:string){
  const seen=new Set<string>();
  return rows.flatMap(t=>{
    const pump_id=Number(t.Pump??t.pump);
    const full_name=t.attendant_name||t.AttendantName||t.attendant_id;
    const id=shift_id+'-'+pump_id+'-'+(t.attendant_id||full_name);
    if(!full_name||seen.has(id))return [];
    seen.add(id);
    return [{id,shift_id,pump_id,full_name,phone:null,attendant_id:t.attendant_id||''}];
  });
}
