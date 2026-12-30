import type { Account, Posting } from '../accounts/ledger';
import { getLocalDayKey } from '../../lib/utils/dayKey';
import {initialRegion} from '../../config/stationDefaults';

// Prior trading history for the accounting exercise only. It precedes the first
// practice shift, so checkout activity is always read from the actual journal.
export function practiceHistory(start: string) {
  const rows:Posting[]=[];
  const first=new Date(start);
  // New training sessions have a full 30-day comparison period.
  for (let ago=61;ago>0;ago--) {
    const at=new Date(first);
    at.setDate(first.getDate()-ago);
    const date=getLocalDayKey(at);
    function add(memo:string,debit:Account,credit:Account,value:number) {
      const vat=Math.round(value*100*initialRegion.vatRate/(100+initialRegion.vatRate));
      rows.push({date,ref:'TRAIN-'+String(rows.length+1).padStart(3,'0'),memo,debit,credit,value:value*100,
        ...(credit==='sales'?{outputVat:vat,vatRate:initialRegion.vatRate}:{}),
        ...(debit==='stock'?{inputVat:vat,vatRate:initialRegion.vatRate}:{})});
    }
    if (ago===61) {
      add('Opening balance','bank','opening',250000);
      add('Opening balance','till','opening',12000);
      add('Customer balances','customers','opening',28600);
      add('Supplier balances','opening','suppliers',74200);
      continue;
    }
    const n=1+(60-ago)%12+Math.floor((60-ago)/15);
    add('Cash sales','till','sales',4950+n*320);
    add('Card sales','card','sales',3020+n*110);
    add('Mobile sales','mobile','sales',1350+n*120);
    add('Credit sales','customers','sales',3300+n*140);
    add('Operating costs','expenses','bank',8400+n*365);
    add('Customer receipts','bank','customers',3100+n*125);
    add('Supplier purchases','stock','suppliers',7600+n*230);
    add('Supplier payments','suppliers','bank',7100+n*175);
    add('Till deposit','bank','till',4400+n*320);
    add('Card settlement','bank','card',3020+n*110);
    add('Mobile settlement','bank','mobile',1350+n*120);
  }
  return rows;
}
