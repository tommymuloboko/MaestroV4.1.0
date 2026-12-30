import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {shiftSlip} from './shiftSlip';
import {closingData} from './useOperations';
import type {Tank} from './shiftOperations';
import {notifications} from '@mantine/notifications';
import {useStationConfig} from '@/hooks/useStationConfig';
import {usePrint} from '@/hooks/usePrint';

import {api} from '@/lib/api/client';
import type {Item} from '../components/Handover';
import {reconcilePumps} from './reconciliation';
import {sum,cents} from './cashSheet';
import type {Section} from './reconciliationExport';

export const amount=(v?:number|null)=>v==null||!Number.isFinite(v)?'—':v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const stamp=(v:string)=>new Date(v).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});

export function paper(title:string,station:string,status:string,sections:Section[]){
  const root=document.createElement('article');
  function line(tag:string,text:string){
    const el=document.createElement(tag);
    el.textContent=text;
    root.append(el);
  }
  line('strong',station);
  line('h1',title);
  line('p',status);
  for(const section of sections){
    line('h2',section.name);
    const table=document.createElement('table');
    const head=table.createTHead().insertRow();
    section.head.forEach(v=>{head.insertCell().textContent=v});
    const body=table.createTBody();
    for(const row of section.rows){
      const tr=body.insertRow();
      if(row[0]==='Total')tr.className='total';
      row.forEach(v=>{tr.insertCell().textContent=v});
    }
    root.append(table);
  }
  line('footer','Printed '+stamp(new Date().toISOString())+`  •  ${stationCurrency.code}`);
  return `<meta charset="utf-8"><style>
    @page{size:A4;margin:14mm}body{padding:0;font:10pt Arial;font-variant-numeric:tabular-nums}
    article,article *{background:#fff!important;color:#000!important}
    h1{margin:5pt 0;font-size:20pt}p{border-bottom:2px solid;padding-bottom:7pt}
    h2{font-size:10pt;text-transform:uppercase;letter-spacing:.07em;margin:14pt 0 4pt;break-after:avoid}
    table{width:100%;border-collapse:collapse;font-size:9pt}tr{break-inside:avoid}
    article td{border:0;padding:3pt;text-align:right;overflow-wrap:anywhere}
    td:first-child{text-align:left}thead td{font-weight:bold;border-bottom:1px solid}
    .total td,footer{border-top:1px solid;font-weight:bold}footer{margin-top:20pt;padding-top:5pt;font-size:8pt}
  </style>`+root.outerHTML;
}

type Closing={
  id:string;start_datetime:string;end_datetime:string;reconciliation:Item['reconciliation'];
  snapshot:Pick<Item['snapshot'],'shift'|'total'|'transactions'|'pumps'|'attendants'>&{
    tanks:Tank[];
  };
};
export function zRead(station:string,item:Closing,operations:Section[]=[]){
  const {snapshot:s,reconciliation:r}=item;
  const meters=reconcilePumps(s.pumps,undefined,[]);
  const sections:Section[]=[
    {name:'Shift '+item.id,head:['Cashier','Opened','Closed','Transactions',`Sales (${stationCurrency.symbol})`],rows:[
      [s.shift.cashier,stamp(s.shift.start_datetime),stamp(item.end_datetime),String(s.transactions),amount(s.total)]]},
    {name:'Pump totalizers • litres',head:['Pump','Opening','Closing','Sold'],rows:[
      ...meters.rows.map(p=>[String(p.id),amount(p.opening),amount(p.closing),amount(p.sold)]),
      ['Total','','',amount(meters.metered)]]},
    {name:'Tank readings',head:['Tank','Product','Opening L','Source','Closing mm','Closing L','Water mm'],
      rows:s.tanks.map(t=>[String(t.number),t.grade,amount(t.stock),t.manualDip!=null?'Manual':t.source,amount(t.manualDip??t.dip),amount(t.litres),amount(t.water)])}
  ];
  if(r){
    const total=sum([r.cash,r.card,r.mobile,r.account]);
    sections.push({name:`Confirmed collections • ${stationCurrency.code}`,head:['Cash','Card','Mobile','Account','Total','Variance'],
      rows:[[r.cash,r.card,r.mobile,r.account,total,cents(total-s.total)].map(amount)]},
      {name:'Cash review',head:['Reconciled by','Expected','Counted','Variance','Explanation'],
      rows:[[r.by,amount(r.expected),amount(r.cash),amount(r.variance),r.notes||'—']]});
  }
  return paper(r?'RECONCILED Z-READ':'Z-READ',station,r?'Reconciled':'Reconciliation pending',[...sections,...operations]);
}

export async function closingSlip(station:string,item:Closing,recon=false){
  const {sales,operations}=await closingData(item);
  const {snapshot:s,reconciliation:r}=item;
  return shiftSlip({station,id:item.id,start:item.start_datetime,end:item.end_datetime,
    title:recon?'SHIFT RECONCILIATION':r?'RECONCILED Z-READ':'Z-READ',
    status:r?'Reconciled':'Reconciliation pending',sample:false,transactions:s.transactions,total:s.total,
    tx:sales,operations,cashier:s.shift.cashier,notes:r?.notes,
    stock:s.tanks.map(t=>['T'+t.number+' '+t.grade,t.source==='ATG'?t.atgLitres??t.litres:undefined]),
    metered:reconcilePumps(s.pumps,undefined,[]).metered,payments:r?[r.cash,r.card,r.mobile,r.account]:undefined});
}

export function useZRead(){
  const {stationName}=useStationConfig();
  const {printContent,isPrinting}=usePrint();
  async function printZ(record:Closing|string,automatic=false){
    try{
      const item=typeof record==='string'?(await api.get<{items:Item[]}>('/handover/history')).items.find(i=>i.id===record):record;
      if(!item)throw Error('Missing shift');
      const operations=(await closingData(item)).operations;
      await printContent(zRead(stationName,item,operations),{silent:automatic});
    }catch{
      notifications.show({color:'red',message:'Z-Read could not print. Retry from Station Shifts.'});
    }
  }
  return {printZ,isPrinting};
}
