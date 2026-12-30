import type {StationShiftDto} from '../api/stationShifts.api';

// Assign numbers from the complete station history, before filtering or paging.
export function shiftLabels(shifts:readonly Pick<StationShiftDto,'id'|'start_datetime'>[]){
  const ordered=[...shifts].sort((a,b)=>Date.parse(a.start_datetime)-Date.parse(b.start_datetime)||a.id.localeCompare(b.id));
  const labels=new Map<string,string>();
  for(const {id} of ordered){
    if(!id.startsWith('demo-')&&!labels.has(id))labels.set(id,String(labels.size+1).padStart(3,'0'));
  }
  return (id:string)=>id.startsWith('demo-')?id.toUpperCase():labels.get(id)??id;
}
