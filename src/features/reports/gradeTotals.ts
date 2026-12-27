import type { Cell } from './fuelData';

export type FuelLine = {fuel_grade?:Cell; volume?:Cell; amount?:Cell};
type Total = {grade:string; litres:number|null; amount:number|null};
export type GradeSummary = {title:string; grades:Total[]; total:Total};

function add(value:Cell|undefined, previous:number|null) {
  if(previous===null || value==null || String(value).trim()==='' || !Number.isFinite(Number(value))) return null;
  return previous+Number(value);
}

export function gradeTotals(lines:FuelLine[],title='Totals per grade'):GradeSummary|undefined {
  if(!lines.length) return;
  const groups=new Map<string,Total>();
  const total:Total={grade:'Grand total',litres:0,amount:0};
  for(const line of lines) {
    const grade=String(line.fuel_grade??'').trim()||'Unspecified';
    const key=grade.toLowerCase();
    const group=groups.get(key)??{grade,litres:0,amount:0};
    for(const row of [group,total]){
      row.litres=add(line.volume,row.litres);
      row.amount=add(line.amount,row.amount);
    }
    groups.set(key,group);
  }
  return {title,grades:[...groups.values()].sort((a,b)=>a.grade.localeCompare(b.grade)),total};
}

export function rowTotals(rows:Cell[][],grade:number,litres:number,amount:number,title?:string) {
  return gradeTotals(rows.map(row=>({fuel_grade:row[grade],volume:row[litres],amount:row[amount]})),title);
}

export function appendTotals(csv:string,...summaries:(GradeSummary|undefined)[]) {
  for(const summary of summaries) {
    if(!summary) continue;
    csv+='\n\n'+summary.title+'\nFuel grade,Total litres (L),Total amount (ZMW)';
    for(const row of [...summary.grades,summary.total]){
      const grade=row.grade.replace(/^[=+@-]/,"'$&").replaceAll('"','""');
      csv+='\n"'+grade+'",'+(row.litres?.toFixed(3)??'')+','+(row.amount?.toFixed(2)??'');
    }
  }
  return csv;
}

// Only additive monetary columns belong here. Payment portions can repeat the sale total.
export function amountRows(headers:string[],rows:Cell[][]):Cell[][] {
  if(!rows.length)return rows;
  const verified=headers[1]==='Currency';
  const index=verified?3:headers.findIndex(h=>['Attempted (ZMW)','Refund (ZMW)','Payment (ZMW)',
    'POS (ZMW)','Credit incl. VAT','Total','Amount'].includes(h));
  if(index<0)return rows;
  const sums=new Map<Cell,number>();
  for(const row of rows){
    const currency=verified?row[1]:'ZMW';
    if(row[index]==null||!Number.isFinite(Number(row[index])))return rows;
    sums.set(currency,(sums.get(currency)??0)+Math.round(Number(row[index])*100));
  }
  return [...rows,...Array.from(sums,([currency,cents])=>{
    const total:Cell[]=Array(headers.length).fill(null);
    total[0]='Total amount';
    if(verified)total[1]=currency;
    total[index]=cents/100;
    return total;
  })];
}
