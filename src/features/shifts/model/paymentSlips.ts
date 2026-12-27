export type Slip={reference:string;party:string;detail:string;amount:string};
export const slipTypes=[
  {title:'Card slips',button:'Slips',reference:'Slip / RRN',party:'Bank or terminal',detail:'Approval code'},
  {title:'Mobile Money',button:'Receipts',reference:'Transaction ID',party:'Provider',detail:'Sender / receipt note'},
  {title:'Account sales',button:'Invoices',reference:'Invoice / voucher',party:'Customer account',detail:'Vehicle / order number'},
];
export function slipTotal(rows:Slip[]){
  return rows.reduce((n,row)=>n+Math.round(Number(row.amount)*100),0)/100;
}
export function validateSlips(rows:Slip[],index:number){
  const seen=new Set<string>();
  for(const [i,row] of rows.entries()){
    const prefix='Entry '+(i+1)+' · ';
    if(!row.reference.trim()||!row.party.trim())return prefix+'Enter the reference and '+slipTypes[index].party.toLowerCase()+'.';
    if(index===0&&[row.reference,row.party,row.detail].some(v=>/\d{13,}/.test(v.replace(/[ -]/g,''))))return prefix+'Use the slip reference only. Do not enter a card number.';
    if(!/^\d{1,9}(\.\d{1,2})?$/.test(row.amount)||Number(row.amount)<=0)return prefix+'Enter a positive amount with up to two decimal places.';
    const key=JSON.stringify([row.party.trim().toLowerCase(),row.reference.trim().toLowerCase()]);
    if(seen.has(key))return prefix+'This reference is already listed for the same '+slipTypes[index].party.toLowerCase()+'.';
    seen.add(key);
  }
  return '';
}
export function readSlips(raw?:string):Slip[]|null{
  if(!raw)return null;
  try{
    const rows=JSON.parse(raw);
    return Array.isArray(rows)&&rows.every(r=>r&&['reference','party','detail','amount'].every(k=>typeof r[k]==='string'))?rows:null;
  }catch{return null}
}
