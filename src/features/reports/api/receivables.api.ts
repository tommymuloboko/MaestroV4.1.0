import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

type Balance={id:string;station_id:string;account_no:string|null;customer_name:string;current_balance:number|string};

export async function getStationReceivables(station:string){
  const records=new Map<string,Balance>();
  for(let offset=0;;){
    const page=await api.get<{success:boolean;debtors:Balance[]}>(endpoints.debtors.list,{
      params:{station_id:station,limit:200,offset},
    });
    if(!page.success || !Array.isArray(page.debtors)) throw new Error('Customer balances unavailable');
    for(const row of page.debtors){
      if(records.has(row.id)) throw new Error('Repeated debtor page');
      records.set(row.id,row);
    }
    if(page.debtors.length<200)break;
    offset+=page.debtors.length;
  }
  return [...records.values()].filter(r=>r.station_id===station).map(r=>{
    if(r.current_balance==null||!Number.isFinite(Number(r.current_balance)))throw new Error('Missing customer balance');
    return {accountNumber:r.account_no,companyName:r.customer_name,currentBalance:Number(r.current_balance)};
  });
}
