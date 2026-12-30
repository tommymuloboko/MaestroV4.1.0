export const modules = [
  ['Dashboard', 'dashboard', {view:'View dashboard'}],
  ['Tank Monitoring','tanks',{levels:'View levels',deliveries:'View deliveries',trends:'View trends',alarms:'View alarms',
    charts:'View strapping tables',importChart:'Import strapping tables',createChart:'Create calibration charts',editChart:'Edit draft charts',
    approveChart:'Approve calibration charts',activateChart:'Activate calibration charts',archiveChart:'Archive calibration charts',changeCapacity:'Change registered tank capacity',
    recordDip:'Record manual dips',approveVariance:'Approve dip variances',exportChart:'Export calibration charts'}],
  ['Point of Sale','pos',{sell:'Make sales',void:'Void items',refund:'Record refunds',discount:'Discount',reprint:'Reprint',history:'View transactions',
    hold:'Hold sale',recall:'Recall sale',noSale:'No sale',payIn:'Pay in',payOut:'Pay out',safeDrop:'Safe drop'}],
  ['Pumps','pumps',{view:'View pumps',authorize:'Authorize',stop:'Stop',configure:'Configure'}],
  ['Forecourt','forecourt',{prices:'Manage prices',controls:'Forecourt controls'}],
  ['Products & Procurement','inventory',{view:'View station inventory',manage:'Manage inventory records',catalog:'Categories & units',product:'Edit products',price:'Change prices',adjust:'Adjust stock',count:'Stock counts',transfer:'Transfers',supplier:'Suppliers',purchase:'Purchase orders & quotes',receive:'Receive & return',invoice:'Supplier invoices'}],
  ['Fuel Deliveries','deliveries',{receive:'Receive',reconcile:'Reconcile',approve:'Approve'}],
  ['Shift Management','shifts',{view:'View shifts',open:'Open',close:'Close',reopen:'Reopen',approve:'Approve',reconcile:'Reconcile'}],
  ['Customers','customers',{view:'View customers',create:'Create customer',edit:'Edit profile, fleet and documents',balance:'View customer balance',approve:'Approve account, rules and credentials',limit:'Change credit limit',pricing:'Approve pricing and rewards',payment:'Receive customer payment',topup:'Process prepaid top-up',refund:'Approve refund, credit note or reversal',block:'Block or suspend customer',statement:'Generate statements',reports:'View customer reports'}],
  ['Accounts','accounts',{view:'View balances',post:'Post transactions',approve:'Approve payments'}],
  ['Attendants','attendants',{register:'Register',assign:'Assign pumps',manage:'Manage employees'}],
  ['Reports','reports',{view:'View reports',finance:'Financial reports',print:'Print',export:'Export'}],
  ['Smart Security','security',{view:'View incidents',acknowledge:'Acknowledge alerts'}],
  ['Settings','settings',{stations:'Configure stations',users:'Manage users',permissions:'Manage permissions',access:'Assign station access',rules:'Approval rules',audit:'View audit logs'}],
  ['Employee workspace','self',{pumps:'Assigned Pumps',sales:'My Sales',shift:'My Shift'}],
  ['Approvals','supervisor',{approve:'Authorize with PIN'}],
] as const;
export const actions = modules.flatMap(([title,prefix,items]) =>
  Object.entries(items).map(([key,label])=>({id:prefix+'.'+key,title,label})));
export const allActions = actions.map(a=>a.id);
export const gatedActions = ['customers.limit','customers.approve','customers.refund','customers.pricing','customers.payment','customers.topup','pos.void','pos.refund','pos.discount','pumps.authorize','pumps.configure',
  'deliveries.approve','shifts.close','shifts.reopen','shifts.approve','accounts.approve','accounts.post','forecourt.prices',
  'pos.hold','pos.recall','pos.noSale','pos.payIn','pos.payOut','pos.safeDrop','inventory.price','inventory.adjust','inventory.transfer','inventory.count','inventory.receive'];
export interface Role { id:string; name:string; grants:string[]; conditions?:Conditions; granular?:boolean }
export interface Station { id:string; name:string }
export interface Employee { id:string; name:string; username:string; role:string; stations:string[]; active:boolean; access?:Overrides; attendantId?:string }
export interface Audit { time:string; actor:string; action:string; target:string; result:string; station:string; source?:string; id?:string }
export interface Directory { roles:Role[]; employees:Employee[]; stations:Station[]; rules:string[]; logs:Audit[] }
export interface Session { administrator?:boolean; grants:string[]; stations:Station[]; rules:string[]; role:string; legacy?:boolean; granular?:boolean; conditions?:Conditions; employeeRfid?:boolean }
export const supervisorTemplate:Role={id:'',name:'Supervisor',granular:true,grants:['dashboard.view','pumps.view','shifts.view','reports.view','supervisor.approve']}
export function supportsAttendantCard(role:Role|undefined) {
  if(!role||['admin','cashier','accountant'].includes(role.id))return false
  return [role.id,role.name].some(value=>/^(?:(?:fuel|pump)?attendant|(?:station|fuelstation)?manager|(?:station|shift|fuel|pump|forecourt)?supervisor)$/.test(
    value.toLowerCase().replace(/[-_ ]/g,'').replace(/^custom/,'')
  ))
}
export const presets:Role[] = [
  {id:'admin',name:'Administrator',grants:allActions},
  {id:'manager',name:'Station Manager',grants:allActions.filter(a=>/^(dashboard|customers|tanks|pos|pumps|deliveries|inventory|shifts|reports|supervisor)\./.test(a)&&!['pos.payIn','pos.payOut','pos.safeDrop'].includes(a))},
  {id:'cashier',name:'Cashier',grants:['dashboard.view','pos.sell','pos.reprint','pos.hold','pos.recall','pos.noSale','customers.view','customers.balance','self.shift'],conditions:{maxDiscountPct:10,onExceed:'APPROVAL'}},
  {id:'attendant',name:'Pump Attendant',grants:['self.pumps','self.sales','self.shift']},
  {id:'accountant',name:'Accountant',grants:['dashboard.view','accounts.view','accounts.post','customers.view','customers.balance','customers.statement','customers.reports','customers.payment','customers.topup','shifts.reconcile','reports.finance','reports.export','reports.print']},
];
// Granular controls used by the register, the inventory editor and the station guard.
export const posAction:Record<string,string>={
  Hold:'pos.hold',Recall:'pos.recall','No Sale':'pos.noSale',Void:'pos.void',
  'Pay In':'pos.payIn','Pay Out':'pos.payOut','Safe Drop':'pos.safeDrop'
}
export const stockAction:Record<string,string>={
  productEntry:'inventory.product',
  product:'inventory.product',price:'inventory.price',categories:'inventory.catalog',brands:'inventory.catalog',
  units:'inventory.catalog',locations:'inventory.catalog',count:'inventory.count',adjust:'inventory.adjust',
  transfer:'inventory.transfer',supplier:'inventory.supplier',request:'inventory.purchase',requestDecision:'inventory.manage',rfq:'inventory.purchase',
  quote:'inventory.purchase',order:'inventory.purchase',receive:'inventory.receive',return:'inventory.receive',
  invoice:'inventory.invoice',payment:'accounts.post'
}
// Compound product saves must satisfy the same grants and approvals as separate entries.
export function productEntryActions(input:Record<string,string>){
  const actions:string[]=[]
  if(input.newCategory==='1')actions.push('inventory.catalog')
  if(input.newSupplier==='1')actions.push('inventory.supplier')
  if(Number(input.stock)>0)actions.push('inventory.adjust')
  if(input.updatePrice==='1')actions.push('inventory.price')
  return actions
}
export const stockActions=[...new Set(Object.values(stockAction).filter(id=>id!=='accounts.post'))]
// Expand old saved roles once. A new explicit choice, including a revocation, must win.
export function upgradeRole(role:Role):Role{
  if(role.id==='admin')return {...presets[0],grants:[...allActions]}
  if(role.granular)return role
  const grants=new Set(role.grants)
  if(grants.has('pos.sell'))for(const action of ['pos.hold','pos.recall','pos.noSale'])grants.add(action)
  if(grants.has('accounts.post'))for(const action of ['pos.payIn','pos.payOut','pos.safeDrop'])grants.add(action)
  if(grants.has('inventory.manage'))for(const action of stockActions)grants.add(action)
  return {...role,grants:[...grants],granular:true}
}

export type Conditions={
  days?:number[]; hours?:{from:string;to:string}; branches?:string[]; terminals?:string[];
  maxDiscountPct?:number; maxPriceDropPct?:number; maxRefund?:number; onExceed?:'APPROVAL'|'DENY'
}
export type Overrides={grant?:string[];revoke?:string[];conditions?:Conditions}
export function validateConditions(c:Conditions={}):Conditions{
  if(!c||Array.isArray(c)||typeof c!=='object')throw Error('Invalid conditions.')
  const result:Conditions={}
  if(c.days!==undefined){
    if(!Array.isArray(c.days)||!c.days.length||!c.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6))throw Error('Select valid working days.')
    result.days=[...new Set(c.days)]
  }
  if(c.hours!==undefined){
    const hhmm=/^(?:[01]\d|2[0-3]):[0-5]\d$/
    if(!hhmm.test(c.hours?.from)||!hhmm.test(c.hours?.to)||c.hours.from===c.hours.to)throw Error('Choose a start and end time, or clear both.')
    result.hours={from:c.hours.from,to:c.hours.to}
  }
  for(const key of ['branches','terminals'] as const){
    const list=c[key]
    if(list===undefined)continue
    if(!Array.isArray(list)||!list.length||list.length>100||list.some(v=>typeof v!=='string'||!v.trim()||v.length>100))throw Error('Check allowed stations and tills.')
    result[key]=[...new Set(list.map(v=>v.trim()))]
  }
  for(const key of ['maxDiscountPct','maxPriceDropPct','maxRefund'] as const){
    const n=c[key]
    if(n===undefined)continue
    if(!Number.isFinite(n)||n<0||n>(key==='maxRefund'?999999999:100))throw Error('Use a positive amount or a percentage from 0 to 100.')
    result[key]=Math.round(n*100)/100
  }
  if(c.onExceed!==undefined){
    if(!['DENY','APPROVAL'].includes(c.onExceed))throw Error('Choose how to handle limits.')
    result.onExceed=c.onExceed
  }
  return result
}

export function resolveAccess(role:Role,access:Overrides={}){
  if(role.id==='admin')return {grants:[...allActions],conditions:{} as Conditions}
  const grants=new Set(upgradeRole(role).grants)
  for(const id of access.grant??[])if(allActions.includes(id))grants.add(id)
  for(const id of access.revoke??[])grants.delete(id)
  return {grants:[...grants],conditions:{...validateConditions(role.conditions),...validateConditions(access.conditions)}}
}

export function accessIssue(c:Conditions,station:string,till:string,now=new Date()){
  if(c.branches&&!c.branches.includes(station))return 'Your role does not allow this station.'
  if(c.terminals&&!c.terminals.some(t=>t.toLowerCase()===till.toLowerCase()))return 'Your account cannot use this till ('+(till||'unidentified')+').'
  let day=now.getDay()
  if(c.hours){
    const time=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')
    const {from,to}=c.hours
    const overnight=from>to
    if(!(overnight?time>=from||time<to:time>=from&&time<to))return 'Working hours are '+from+' to '+to+'.'
    if(overnight&&time<to)day=(day+6)%7
  }
  if(c.days&&!c.days.includes(day))return 'This is outside your permitted working days.'
  return ''
}

export function limitDecision(c:Conditions,key:'maxDiscountPct'|'maxPriceDropPct'|'maxRefund',value:number,base=100){
  const limit=c[key]
  if(limit===undefined||value<=0)return
  if(key==='maxRefund'?value>Math.round(limit*100):value*10000>base*Math.round(limit*100))return c.onExceed??'APPROVAL'
}
export function roleFor(name:string) {
  const key=name.toLowerCase().replace(/[-_ ]/g,'');
  return presets.find(r=>r.id===key||r.name.toLowerCase().replaceAll(' ','')===key||
    (r.id==='admin' && ['superadmin','systemadministrator'].includes(key)));
}
export const pages = [
  ['users','User Management','settings.users'],['roles','Roles & Permissions','settings.permissions'],
  ['stations','Station Access','settings.access'],['approvals','Approval Rules','settings.rules'],['audit','Audit Logs','settings.audit'],
] as const;
export const workspace = [['pumps','Assigned Pumps'],['sales','My Sales'],['shift','My Shift']] as const;
// POS permissions are also assigned to managers. Only the Cashier role is terminal-only.
export function isCashierOnly(loginRole?:string, session?:Pick<Session,'role'|'administrator'>) {
  if (session?.administrator) return false;
  const role = typeof session?.role==='string' ? roleFor(session.role) : undefined;
  return (role ?? (typeof loginRole==='string' ? roleFor(loginRole) : undefined))?.id==='cashier';
}
export function routeAllowed(path:string, can:(id:string)=>boolean, finance:string[]=[], cashierOnly=false) {
  if (cashierOnly) return /^\/pos-terminal\/?$/i.test(path.split('?')[0]) && can('pos.sell');
  const [,section,key,sub] = path.split('?')[0].split('/');
  // Existing bookmarks and the Monitoring tab use the same nozzle permissions.
  if ((section==='monitoring' && (!key || key==='nozzles')) || (section==='security' && key==='nozzles'))
    return can('pumps.view') || can('pumps.configure') || can('security.view');
  const any=(prefix:string)=>allActions.some(id=>id.startsWith(prefix+'.') && can(id));
  switch(section){
    case 'support': return !key;
    case 'customers':
      if(!can('customers.view'))return false
      if(['reports','transactions'].includes(key))return can('customers.reports')&&can('customers.balance')
      if(key==='statements')return can('customers.statement')&&can('customers.balance')
      return !['credit','prepaid','payments'].includes(key)||can('customers.balance')
    case 'dashboard': return can('dashboard.view');
    case 'me': return can('self.'+key);
    case 'tank-stock':
      if(key==='manual')return can('tanks.recordDip')
      if(key==='history')return can('tanks.charts')||can('tanks.recordDip')||can('tanks.approveVariance')
      return can('tanks.charts')
    case 'monitoring': return key==='tanks' ? (sub ? can('tanks.levels') : ['levels','deliveries','alarms','trends'].some(k=>can('tanks.'+k))) : can('pumps.view');
    case 'pos-terminal': return can('pos.sell');
    case 'fuel-pos':
      if(key==='otp-orders') return can('deliveries.receive');
      if(key==='transactions') return can('pos.history');
      if(key==='reports') return can('reports.view');
      if(key==='rules') return can('settings.stations');
      return can('accounts.view');
    case 'accounts': case 'banking': case 'debtors': return can('accounts.view');
    case 'forecourt': return can(key==='unit-master'?'forecourt.controls':'forecourt.prices');
    case 'inventory': return key==='device'?any('deliveries'):any('inventory')||any('deliveries')||can('accounts.post');
    case 'fuel-deliveries': return any('deliveries');
    case 'management': return key==='rfid-transactions'?can('reports.view'):any('attendants');
    case 'attendants': case 'tag-enrollment': return any('attendants');
    case 'station-shifts': case 'advanced-shifts':
      return sub==='cashup' ? can('shifts.close') : can('shifts.view');
    case 'run-day-end': return can('shifts.approve');
    case 'smart-questions':
    case 'day-end-report': return can('reports.view');
    case 'reports': if(key?.startsWith('calibration-'))return can('reports.view')&&can('tanks.charts')
      return can('reports.view') || (can('reports.finance') && finance.includes(key)) ||
      (can('shifts.reconcile') && key==='shift-summary');
    case 'security': return can('security.view');
    case 'settings':
      if (!key || key==='document-design' || key==='data-backup' || key==='translations') return can('settings.stations');
      return pages.some(([slug,,grant])=>slug===key && can(grant));
    case 'admin': return can('settings.permissions');
    default: return false;
  }
}
