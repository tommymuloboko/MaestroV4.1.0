import {getStationShifts,type StationShiftDto} from '@/features/shifts/api/stationShifts.api';

export async function stationShifts(station:string) {
  const records=new Map<string,StationShiftDto>();
  for(let offset=0;;){
    const page=await getStationShifts({station_id:station,limit:100,offset});
    if(!page.length) break;
    const before=records.size;
    for(const row of page) records.set(row.id,row);
    if(records.size===before) break;
    offset+=page.length;
    if(page.length<100) break;
  }
  return [...records.values()].filter(row=>row.station_id===station)
    .sort((a,b)=>Date.parse(b.start_datetime)-Date.parse(a.start_datetime));
}

