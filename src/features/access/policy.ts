export const modules = [
  ['Dashboard', 'dashboard', {view:'View dashboard'}],
  ['Tank Monitoring','tanks',{levels:'View levels',deliveries:'View deliveries',trends:'View trends',alarms:'View alarms'}],
  ['Point of Sale','pos',{sell:'Sell fuel',void:'Void sales',refund:'Refund',discount:'Discount',reprint:'Reprint',history:'View transactions'}],
  ['Pumps','pumps',{view:'View pumps',authorize:'Authorize',stop:'Stop',configure:'Configure'}],
  ['Forecourt','forecourt',{prices:'Manage prices',controls:'Forecourt controls'}],
  ['Fuel Deliveries','deliveries',{receive:'Receive',reconcile:'Reconcile',approve:'Approve'}],
  ['Shift Management','shifts',{view:'View shifts',open:'Open',close:'Close',reopen:'Reopen',approve:'Approve',reconcile:'Reconcile'}],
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
export const gatedActions = ['pos.void','pos.refund','pos.discount','pumps.authorize','pumps.configure',
  'deliveries.approve','shifts.close','shifts.reopen','shifts.approve','accounts.approve','accounts.post','forecourt.prices'];
export interface Role { id:string; name:string; grants:string[] }
export interface Station { id:string; name:string }
export interface Employee { id:string; name:string; username:string; role:string; stations:string[]; active:boolean }
export interface Audit { time:string; actor:string; action:string; target:string; result:string; station:string }
export interface Directory { roles:Role[]; employees:Employee[]; stations:Station[]; rules:string[]; logs:Audit[] }
export interface Session { administrator?:boolean; grants:string[]; stations:Station[]; rules:string[]; role:string; legacy?:boolean }
export const presets:Role[] = [
  {id:'admin',name:'Administrator',grants:allActions},
  {id:'manager',name:'Station Manager',grants:allActions.filter(a=>/^(dashboard|tanks|pos|pumps|deliveries|shifts|reports|supervisor)\./.test(a))},
  {id:'cashier',name:'Cashier',grants:['dashboard.view','pos.sell','pos.reprint','self.shift']},
  {id:'attendant',name:'Pump Attendant',grants:['self.pumps','self.sales','self.shift']},
  {id:'accountant',name:'Accountant',grants:['dashboard.view','accounts.view','accounts.post','shifts.reconcile','reports.finance','reports.export','reports.print']},
];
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
export function routeAllowed(path:string, can:(id:string)=>boolean, finance:string[]=[]) {
  const [,section,key,sub] = path.split('?')[0].split('/');
  const any=(prefix:string)=>allActions.some(id=>id.startsWith(prefix+'.') && can(id));
  switch(section){
    case 'dashboard': return can('dashboard.view');
    case 'me': return can('self.'+key);
    case 'monitoring': return key==='tanks' ? (sub ? can('tanks.levels') : any('tanks')) : can('pumps.view');
    case 'pos-terminal': return can('pos.sell');
    case 'fuel-pos':
      if(key==='otp-orders') return can('deliveries.receive');
      if(key==='transactions') return can('pos.history');
      if(key==='reports') return can('reports.view');
      if(key==='rules') return can('settings.stations');
      return can('accounts.view');
    case 'accounts': case 'banking': case 'debtors': return can('accounts.view');
    case 'forecourt': return can(key==='unit-master'?'forecourt.controls':'forecourt.prices');
    case 'inventory': case 'fuel-deliveries': return any('deliveries');
    case 'attendants': case 'management': case 'tag-enrollment': return any('attendants');
    case 'station-shifts': case 'advanced-shifts':
      return sub==='cashup' ? can('shifts.close') : can('shifts.view');
    case 'run-day-end': return can('shifts.approve');
    case 'smart-questions':
    case 'day-end-report': case 'general-maestro-report': return can('reports.view');
    case 'reports': return can('reports.view') || (can('reports.finance') && finance.includes(key)) ||
      (can('shifts.reconcile') && key==='shift-summary');
    case 'security': return can('security.view');
    case 'settings': return key ? pages.some(([slug,,grant])=>slug===key && can(grant)) : can('settings.stations');
    case 'admin': return can('settings.permissions');
    default: return false;
  }
}
