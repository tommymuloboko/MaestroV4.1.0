// Shared by the desktop preview and the station service. Historical records default to ZMW.
type Cell=string|number|null;
export type Section={title:string;headers:string[];rows:Cell[][]};
export type Issue={area:string;message:string;blocking:boolean};
export type Balance={id:string;opening:number|null;closing:number|null};
export type Opening={tanks:Record<string,number>;meters:Record<string,number>};
export type ClosingData={
  currency?:{code:string;symbol:string};
  missing:string[];
  shifts:{id:string;cashier:string;closed:boolean;expected:number|null;actual:number|null;sales:number|null}[];
  fuel:{ref:string;grade:string;pump:number;nozzle:number;attendant:string;litres:number;amount:number;status:string}[];
  shop:{item:string;units:number;amount:number}[];
  tenders:{ref:string;method:string;amount:number;settled:number|null;status:string}[];
  tanks:(Balance&{product:string;sold:number|null;received:number|null})[];
  meters:Balance[];
  deliveries:{ref:string;tank:string;supplier:string;litres:number;note:number|null;estimated:boolean}[];
  accounts:{type:'Customer'|'Supplier';name:string;ref:string;action:string;amount:number;posted:boolean}[];
  expenses:{reference:string;description:string;amount:number}[];
  refunds:number;discounts:number;allowance:number;
};
const money=(v:number)=>Math.round(v*100)/100;
const litres=(v:number)=>Math.round(v*1000)/1000;
const valid=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const sum=(values:number[])=>money(values.reduce((n,v)=>n+v,0));
const volume=(values:number[])=>litres(values.reduce((n,v)=>n+v,0));
export function buildClosing(d:ClosingData,previous?:Opening){
  const {code,symbol}=d.currency??{code:'ZMW',symbol:'K'};
  const issues:Issue[]=[];
  const sections:Section[]=[];
  const carry:Opening={tanks:{},meters:{}};
  const issue=(area:string,message:string,blocking=false)=>issues.push({area,message,blocking});
  const add=(title:string,headers:string[],rows:Cell[][])=>sections.push({title,headers,rows});
  for(const source of d.missing)issue(source,'Required records unavailable or incomplete',true);
  if(!valid(d.allowance)||d.allowance>100)issue('Stock','Invalid loss tolerance',true);
  if(!d.shifts.length)issue('Shifts','No cashier shifts recorded',true);
  for(const s of d.shifts){
    if(!s.closed)issue('Shifts',s.id+' is still open',true);
    else if(!valid(s.expected)||!valid(s.actual)||!valid(s.sales))issue('Cash-up',s.id+' needs a complete cash count and sales declaration',true);
    else if(money(s.actual-s.expected))issue('Cash-up',s.id+' · '+(s.actual<s.expected?'shortage':'overage')+' '+symbol+money(Math.abs(s.actual-s.expected)).toFixed(2));
  }
  add('Cashier performance',['Shift','Cashier','State','Sales','Expected cash','Counted','Variance'],d.shifts.map(s=>[
    s.id,s.cashier,s.closed?'Closed':'Open',s.sales,s.expected,s.actual,s.actual==null||s.expected==null?null:money(s.actual-s.expected)]));
  const seen=new Set<string>();
  for(const t of d.fuel){
    const key=t.pump+'/'+t.ref;
    if(!t.ref||seen.has(key)||!valid(t.amount)||!valid(t.litres)||!t.pump||!t.nozzle)issue('Fuel transactions','Check duplicate or invalid ticket '+key,true);
    seen.add(key);
    if(t.status==='Voided')issue('Fuel transactions','Voided ticket '+key);
    else if(t.status!=='Completed')issue('Fuel transactions',key+' · '+t.status,true);
    else if(!t.attendant)issue('Attendants','Unassigned ticket '+key);
  }
  const sales=d.fuel.filter(t=>t.status==='Completed');
  for(const field of ['grade','pump','nozzle','attendant'] as const){
    const groups=new Map<string,typeof sales>();
    for(const t of sales){
      const k=field==='nozzle'?t.pump+'/'+t.nozzle:String(t[field]||'Unassigned');
      if(!groups.has(k))groups.set(k,[]);
      groups.get(k)!.push(t);
    }
    add(field==='attendant'?'Attendant performance':'Fuel sales by '+field,[field==='nozzle'?'Pump / nozzle':field,'Tickets','Litres','Revenue ('+code+')'],
      [...groups].map(([k,rows])=>[k,rows.length,volume(rows.map(t=>t.litres)),sum(rows.map(t=>t.amount))]));
  }
  if(d.shop.some(t=>!valid(t.units)||!valid(t.amount)))issue('Shop','Invalid shop sales',true);
  add('Shop sales',['Product','Units','Revenue ('+code+')'],d.shop.map(t=>[t.item,t.units,t.amount]));
  const paid=d.tenders.filter(t=>t.status==='Completed');
  const methods=[...new Set(['Cash','Card','Mobile Money','MaestroPay','Account',...paid.map(t=>t.method)])];
  for(const t of d.tenders){
    if(!valid(t.amount)||!t.ref||!t.method)issue('Payments','Invalid payment '+t.ref,true);
    if(t.status!=='Completed')issue('Payments',t.ref+' · '+t.status,t.status!=='Failed');
    else if(!['Cash','Account'].includes(t.method)){
      if(!valid(t.settled))issue('Payments',t.ref+' · settlement pending',true);
      else if(money(t.settled-t.amount))issue('Payments',t.ref+' · settlement variance '+symbol+money(t.settled-t.amount));
    }
  }
  add('Payment summary',['Method','Sales','Amount ('+code+')'],methods.map(method=>{
    const items=paid.filter(t=>t.method===method);
    return [method,new Set(items.map(t=>t.ref)).size,sum(items.map(t=>t.amount))];
  }));
  add('Payment reconciliation',['Reference','Method','Amount','Settlement','Status'],d.tenders.map(t=>[t.ref,t.method,t.amount,t.settled,t.status]));
  for(const type of ['meters','tanks'] as const){
    if(!d[type].length)issue(type,'No closing readings',true);
    for(const b of d[type]){
      if(!b.id||Object.hasOwn(carry[type],b.id)||!valid(b.opening)||!valid(b.closing)){issue(type,'Invalid or missing readings for '+b.id,true);continue;}
      carry[type][b.id]=b.closing;
      const prior=previous?.[type][b.id];
      if(prior!=null&&litres(prior-b.opening))issue(type,b.id+' opening differs from prior close by '+litres(b.opening-prior)+' L');
    }
    for(const id of Object.keys(previous?.[type]??{}))if(!Object.hasOwn(carry[type],id))issue(type,id+' missing from closing readings',true);
  }
  for(const t of sales)if(!Object.hasOwn(carry.meters,t.pump+'/'+t.nozzle))issue('Meters','Missing meter for '+t.pump+'/'+t.nozzle,true);
  add('Pump reconciliation',['Pump / nozzle','Opening','Closing','Movement (L)','Sold (L)','Difference'],d.meters.map(b=>{
    const sold=volume(sales.filter(t=>t.pump+'/'+t.nozzle===b.id).map(t=>t.litres));
    const movement=b.opening==null||b.closing==null?null:litres(b.closing-b.opening);
    const diff=movement==null?null:litres(movement-sold);
    if(diff)issue('Meters',b.id+' · '+diff+' L difference',movement!<0);
    return [b.id,b.opening,b.closing,movement,sold,diff];
  }));
  add('Tank reconciliation',['Tank','Fuel','Opening','Received','Sold','Closing','Gain / loss (L)','Variance %'],d.tanks.map(t=>{
    const received=volume(d.deliveries.filter(item=>item.tank===t.id).map(item=>item.litres));
    if(!valid(t.sold)||!valid(t.received))issue('Stock','Missing movements for tank '+t.id,true);
    else if(litres(t.received-received))issue('Deliveries','Tank '+t.id+' receipts do not match delivery records');
    const diff=t.closing==null||t.opening==null||t.received==null||t.sold==null?null:litres(t.closing-t.opening-t.received+t.sold);
    const pct=diff!=null&&t.sold?Math.abs(diff)*100/t.sold:null;
    if(diff&&(pct==null||pct>d.allowance))issue('Stock','Tank '+t.id+' · '+diff+' L'+(pct==null?'':' ('+pct.toFixed(3)+'%)'));
    return [t.id,t.product,t.opening,t.received,t.sold,t.closing,diff,pct==null?null:litres(pct)];
  }));
  for(const t of d.deliveries){
    if(!valid(t.litres)||!Object.hasOwn(carry.tanks,t.tank))issue('Deliveries','Invalid receipt '+t.ref,true);
    if(!t.supplier||!t.ref||t.estimated||!valid(t.note))issue('Deliveries','Verify supplier and delivery note for tank '+t.tank,true);
    else if(litres(t.litres-t.note))issue('Deliveries',t.ref+' · '+litres(t.litres-t.note)+' L variance');
  }
  add('Supplier deliveries',['Reference','Supplier','Tank','Note (L)','Received (L)','Source'],d.deliveries.map(t=>[t.ref,t.supplier,t.tank,t.note,t.litres,t.estimated?'Estimated':'Recorded']));
  for(const a of d.accounts)if(!a.posted||!a.ref||!Number.isFinite(a.amount))issue('Accounts','Unposted or invalid movement '+a.ref,true);
  add('Customer and supplier movements',['Account type','Name','Reference','Movement','Amount'],d.accounts.map(a=>[a.type,a.name,a.ref,a.action,a.amount]));
  if(!valid(d.refunds)||!valid(d.discounts)||d.expenses.some(e=>!valid(e.amount)))issue('Accounting','Invalid adjustments',true);
  const fuel=sum(sales.map(t=>t.amount)),shop=sum(d.shop.map(t=>t.amount)),payments=sum(paid.map(t=>t.amount));
  const net=money(fuel+shop-d.discounts-d.refunds);
  if(net>0&&!paid.length)issue('Payments','No completed payment records for recorded sales',true);
  const gap=money(payments-d.refunds-net);
  if(gap)issue('Accounting','Payments versus sales · '+symbol+gap.toFixed(2));
  if(d.shifts.every(s=>valid(s.sales))&&money(sum(d.shifts.map(s=>s.sales!))-net))issue('Accounting','Declared shift totals differ from net sales');
  const litresSold=volume(sales.map(t=>t.litres));
  if(litres(volume(d.tanks.map(t=>t.sold??0))-litresSold))issue('Stock','Tank sales allocation differs from total pump sales');
  add('Expense register',['Reference','Description',code],d.expenses.map(e=>[e.reference,e.description,e.amount]));
  add('Accounting summary',['Item',code],[['Fuel',fuel],['Shop',shop],['Discounts',d.discounts],['Refunds',d.refunds],['Net sales',net],['Payments before refunds',payments],['Payment variance',gap],['Operating expenses',sum(d.expenses.map(e=>e.amount))]]);
  return {sections,issues,carry,litresSold,net,payments};
}
export type Closing=ReturnType<typeof buildClosing>;
