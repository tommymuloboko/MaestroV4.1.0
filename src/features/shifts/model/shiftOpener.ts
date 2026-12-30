import type {User} from '@/types/auth';
import type {StationShiftDto} from '../api/stationShifts.api';

function key(server:string,shift:StationShiftDto){
  return JSON.stringify(['maestro.shift.opener',server,shift.company_id,shift.station_id,shift.id,shift.start_datetime]);
}

// Display only. The server owns authorization and the audit record.
export function rememberOpener(server:string,shift:StationShiftDto,user:User|null){
  if(!user?.id||!shift.id||shift.station_id!==user.stationId||shift.company_id!==user.companyId||
    (shift.created_by&&shift.created_by!==user.id))return;
  try{
    localStorage.setItem(key(server,shift),JSON.stringify({id:user.id,name:user.name?.trim()||user.username}));
  }catch{/* Storage failure must never trigger another shift opening. */}
}

export function openerName(server:string,shift:StationShiftDto,user:User|null){
  if(shift.cashier?.trim())return shift.cashier.trim();
  if(shift.created_by&&shift.created_by===user?.id)return user.name?.trim()||user.username;
  try{
    const saved=JSON.parse(localStorage.getItem(key(server,shift))||'null');
    if(saved?.id&&(!shift.created_by||shift.created_by===saved.id)&&typeof saved.name==='string')return saved.name;
  }catch{/* Ignore unreadable local metadata. */}
  return undefined;
}
