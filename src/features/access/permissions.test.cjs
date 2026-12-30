const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const ts=require('typescript')
function load(name,imports={},storage={}){
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,name+'.ts'),'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  const out={}
  new Function('exports','require','localStorage','window',code)(out,k=>imports[k],storage,{dispatchEvent(){}})
  return out
}
const policy=load('policy')
test('attendant transactions and legacy bookmarks use report access',()=>{
  for(const path of ['/reports/attendant-transactions','/management/rfid-transactions?day=2026-12-29']){
    assert.equal(policy.routeAllowed(path,id=>id==='reports.view'),true)
    assert.equal(policy.routeAllowed(path,id=>id==='attendants.manage'),false)
  }
  assert.equal(policy.routeAllowed('/management/rfid-tags',id=>id==='attendants.manage'),true)
})
const {resolveAccess,upgradeRole,accessIssue,validateConditions,limitDecision,allActions}=policy

function enrollmentFixture(){
  const plan={station:'S',company:'C',source:'manual',number:' 00ff ',label:'Front',notes:'Test',tagId:'',
    attendantId:'',attendantName:'',email:'',phone:'123',country:'Zambia',nrc:''}
  const employee={id:'user',active:true,name:'Fuel Attendant',role:'attendant',stations:['S']}
  const people=[],tags=[],calls=[],pending=[{station_id:'S',company_id:'C',tag_number:'00FF'}]
  const register=(kind,body)=>{
    calls.push(kind)
    const tag={...body,id:'tag',is_active:true,station_id:'S',company_id:'C'}
    tags.push(tag)
    return tag
  }
  const enrollment={
    getPendingTags:async()=>({success:true,pending}),
    getEnrollmentAttendants:async()=>({success:true,attendants:people}),
    registerTag:async body=>({tag:register('scan',body)}),
    assignTag:async body=>{
      calls.push('assign')
      assert.equal(body.tag_id,String(tags[0].id))
      assert.equal(body.attendant_id,people[0].id)
      tags[0].attendant_id=body.attendant_id
      people[0].tag_number=tags[0].tag_number
      return {success:true,tag:tags[0]}
    }
  }
  const flow=load('employeeRfid',{
    './policy':policy,
    '../enrollment/api/enrollment.api':enrollment,
    '../rfidTags/api/rfidTags.api':{getRfidTags:async()=>tags,getRfidTag:async()=>({station_id:'S',company_id:'C',...tags[0]}),
      registerRfidTag:async body=>register('manual',body)},
    '../attendants/api/attendants.api':{getAttendant:async id=>people.find(a=>a.id===id),createAttendant:async body=>{
      calls.push('profile')
      people.push({...body,id:'person'})
      return people[0]
    }}
  })
  return {plan,employee,people,tags,calls,pending,enrollment,flow}
}

test('RFID is optional for attendants, station managers and supervisors at their authorized station',()=>{
  const {plan,employee,flow}=enrollmentFixture()
  for(const name of ['Fuel Attendant','Pump Attendant','Manager','Station Manager','Supervisor','Shift Supervisor']){
    const role={id:'uuid',name}
    flow.checkEmployee(plan,employee,role,'S','C')
    assert.throws(()=>flow.checkEmployee(plan,{...employee,active:false},role,'S','C'))
    assert.throws(()=>flow.checkEmployee(plan,{...employee,stations:['B']},role,'S','C'))
    assert.throws(()=>flow.checkEmployee(plan,employee,role,'S','elsewhere'))
  }
  for(const role of policy.presets)assert.equal(policy.supportsAttendantCard(role),['attendant','manager'].includes(role.id))
  assert.equal(policy.supportsAttendantCard({id:'other',name:'Inventory Manager'}),false)
  assert.match(flow.cardIssue({...plan,number:'  '}),/card number/)
  assert.match(flow.cardIssue({...plan,email:'abc'}),/email/)
})

test('manual and reader enrollment use station APIs, preserve leading zeros and resume after a lost assignment response',async()=>{
  for(const source of ['scan','manual']){
    const {plan,employee,people,tags,calls,enrollment,flow}=enrollmentFixture()
    plan.source=source
    if(source==='scan')Object.assign(plan,{label:'',notes:''})
    await flow.inspectCard(plan)
    assert.deepEqual(calls,[])
    const assign=enrollment.assignTag
    enrollment.assignTag=async body=>{await assign(body);throw Error('Lost response')}
    const progress={employee}
    await assert.rejects(flow.finishCard(plan,progress),/Lost response/)
    assert.equal(await flow.finishCard(plan,progress),'person')
    assert.equal(tags[0].tag_number,'00FF')
    assert.equal(people[0].full_name,employee.name)
    assert.equal(people[0].station_id,plan.station)
    assert.deepEqual(calls,[source,'profile','assign'])
  }
})

test('scans with a label or notes retain both through the RFID registration endpoint',async()=>{
  const {plan,employee,tags,calls,flow}=enrollmentFixture()
  await flow.finishCard({...plan,source:'scan'},{employee})
  assert.deepEqual(calls,['manual','profile','assign'])
  assert.equal(tags[0].label,plan.label)
  assert.equal(tags[0].notes,plan.notes)
})

test('existing attendant and available RFID tag are reused with no duplicate records',async()=>{
  const {plan,employee,people,tags,calls,flow}=enrollmentFixture()
  Object.assign(plan,{source:'registered',tagId:'37',attendantId:'a',attendantName:'A'})
  people.push({id:'a',full_name:'A',company_id:'C',station_id:'S'})
  tags.push({id:37,tag_number:'00ff',is_active:true})
  await flow.inspectCard(plan)
  assert.equal(await flow.finishCard(plan,{employee}),'a')
  assert.deepEqual(calls,['assign'])
  await assert.rejects(flow.inspectCard(plan),/assigned/)
})

test('rejects expired or foreign scans, changed tags, blocked attendants and existing card assignments before saving',async()=>{
  const {plan,people,tags,pending,calls,flow}=enrollmentFixture()
  plan.source='scan'
  pending[0].station_id='other'
  await assert.rejects(flow.inspectCard(plan),/no longer pending/)
  pending.length=0
  await assert.rejects(flow.inspectCard(plan),/no longer pending/)
  tags.push({id:'tag',tag_number:'00FF',is_active:true})
  await assert.rejects(flow.inspectCard(plan),/already registered/)
  Object.assign(plan,{source:'registered',tagId:'old'})
  await assert.rejects(flow.inspectCard(plan),/changed/)
  plan.tagId='tag'
  tags[0].is_active=false
  await assert.rejects(flow.inspectCard(plan),/inactive/)
  Object.assign(tags[0],{is_active:true,station_id:'other'})
  await assert.rejects(flow.inspectCard(plan),/station/)
  tags[0].station_id='S'
  people.push({id:'p',company_id:'C',station_id:'S',full_name:'Staff',blocked:true})
  Object.assign(plan,{attendantId:'p',attendantName:'Staff'})
  await assert.rejects(flow.inspectCard(plan),/not active/)
  Object.assign(people[0],{blocked:false,tag_number:'other'})
  await assert.rejects(flow.inspectCard(plan),/has a card/)
  assert.deepEqual(calls,[])
})

test('cashiers stay in the register even with old dashboard, workspace or report grants',()=>{
  for(const [login,session] of [['cashier'],['Cashier'],['user',{role:'Cashier'}],['cashier',{role:'Till operator'}]]){
    const only=policy.isCashierOnly(login,session)
    assert.equal(only,true)
    for(const path of ['/dashboard','/me/shift','/reports/x-read','/settings/users','/inventory','/pos-terminal/other']){
      assert.equal(policy.routeAllowed(path,()=>true,[],only),false)
    }
    assert.equal(policy.routeAllowed('/pos-terminal',id=>id==='pos.sell',[],only),true)
    assert.equal(policy.routeAllowed('/pos-terminal',()=>false,[],only),false)
  }
})

test('managers, admins and other users retain their own authorized pages',()=>{
  for(const [login,session] of [['manager'],['user',{role:'Station Manager'}],['cashier',{role:'Administrator',administrator:true}],['attendant'],['supervisor']]){
    assert.equal(policy.isCashierOnly(login,session),false)
  }
  const manager=id=>['dashboard.view','pos.sell'].includes(id)
  assert.equal(policy.routeAllowed('/dashboard',manager),true)
  assert.equal(policy.routeAllowed('/pos-terminal',manager),true)
  assert.equal(policy.routeAllowed('/settings/users',manager),false)
})

test('the manual is available in the back office without granting station settings or leaving cashier-only mode',()=>{
  assert.equal(policy.routeAllowed('/support?topic=backup',()=>false),true)
  assert.equal(policy.routeAllowed('/support/settings',()=>true),false)
  assert.equal(policy.routeAllowed('/settings/data-backup',()=>false),false)
  assert.equal(policy.routeAllowed('/support',()=>true,[],true),false)
})
test('document design requires station settings access',()=>{
  assert.equal(policy.routeAllowed('/settings/document-design',key=>key==='settings.stations'),true)
  assert.equal(policy.routeAllowed('/settings/document-design',key=>key==='settings.users'),false)
  assert.equal(policy.routeAllowed('/settings/document-design',()=>true,[],true),false)
})

test('role grants, individual additions and revocations are independent of other employees',()=>{
  const role={id:'custom',name:'Shift lead',grants:['pos.sell','inventory.manage'],conditions:{maxDiscountPct:5}}
  const migrated=upgradeRole(role)
  assert.ok(migrated.grants.includes('pos.hold')&&migrated.grants.includes('inventory.count'))
  const a=resolveAccess(migrated,{grant:['pos.discount'],revoke:['pos.hold','inventory.count'],conditions:{maxDiscountPct:1}})
  assert.equal(a.conditions.maxDiscountPct,1)
  assert.ok(a.grants.includes('pos.discount')&&!a.grants.includes('pos.hold')&&!a.grants.includes('inventory.count'))
  assert.deepEqual(upgradeRole({...migrated,grants:a.grants}).grants,a.grants)
  assert.equal(resolveAccess(role).conditions.maxDiscountPct,5)
  assert.deepEqual(resolveAccess(policy.presets[0],{revoke:allActions,conditions:{days:[1]}}),{grants:allActions,conditions:{}})
  assert.equal(allActions.length,new Set(allActions).size)
})
test('overnight work ends at the configured time and station and terminal must match',()=>{
  const c=validateConditions({days:[1],hours:{from:'22:00',to:'05:00'},terminals:['POS-A'],branches:['S']})
  const check=(day,hour,till='pos-a',station='S')=>accessIssue(c,station,till,new Date(2026,11,day,hour,0))
  assert.equal(check(28,22),'')
  assert.equal(check(29,4),'')
  assert.ok(check(28,4)&&check(29,5)&&check(28,23,'')&&check(28,23,'pos-a','other'))
  assert.throws(()=>validateConditions({hours:{from:'25:00',to:''}}))
  assert.throws(()=>validateConditions({maxPriceDropPct:-1}))
  assert.throws(()=>validateConditions({days:[]}))
})
test('limits use minor units and approval or refusal applies only above the boundary',()=>{
  const c={maxDiscountPct:10,maxPriceDropPct:2.5,maxRefund:10.50}
  assert.equal(limitDecision(c,'maxDiscountPct',100,1000),undefined)
  assert.equal(limitDecision(c,'maxDiscountPct',101,1000),'APPROVAL')
  assert.equal(limitDecision(c,'maxPriceDropPct',25,1000),undefined)
  assert.equal(limitDecision({...c,onExceed:'DENY'},'maxPriceDropPct',26,1000),'DENY')
  assert.equal(limitDecision(c,'maxRefund',1050),undefined)
  assert.equal(limitDecision(c,'maxRefund',1051),'APPROVAL')
})
test('audit combines scoped journals, ignores broken data and exports safe CSV without private fields',()=>{
  const user={companyId:'C',stationId:'A',username:'operator'}
  const store={getItem(k){return store[k]},setItem(k,v){store[k]=v}}
  const {deviceHistory,scopeOf,record,auditCsv}=load('activity',{
    '@/config/env':{env:{apiUrl:'example'}},'@/lib/storage/secureStore':{getStoredUser:()=>user}},store)
  const scope=scopeOf(user)
  store['maestro.pos.v1:'+scope+':shift']=JSON.stringify([{time:'2026-12-28',id:'test',action:'Hold',cashier:'Test',notes:'sensitive'}])
  store['maestro_pump_log_A_2026-12-28']='['
  store['maestro_payments_records_B']=JSON.stringify({payments:[{date:'2026-12-28',ref:'wrong station'}],refunds:[]})
  record('Sign in','=FORMULA()')
  const {rows,errors}=deviceHistory(user)
  assert.equal(rows.length,2)
  assert.equal(errors.length,1)
  const csv=auditCsv(rows)
  assert.match(csv,/"'=FORMULA/)
  assert.doesNotMatch(csv,/wrong station|sensitive/)
  assert.equal(deviceHistory({...user,stationId:'Z'}).rows.length,0)
})
test('audit separates the station journals from simulation, preserving dates without inventing a time',()=>{
  const user={companyId:'C',stationId:'A'}
  const store={getItem(k){return store[k]}}
  const {deviceHistory,scopeOf}=load('activity',{'@/config/env':{env:{apiUrl:'example'}}},store)
  const time='2026-12-28T12:00:00Z',date='2026-12-28'
  store['maestro.stockroom.v1:'+scopeOf(user)]=JSON.stringify({events:[{date:time,kind:'count',sku:'A1'}]})
  store['nozzles|example|C|A|live']=JSON.stringify({events:[{at:time,pump:2,kind:'lift'}]})
  store['nozzles|example|C|A|simulation']=store['nozzles|example|C|A|live']
  store.maestro_fraud_rules_A=JSON.stringify({changes:[{day:date,time:'12:00:00',user:'staff',details:'rules'}]})
  store.maestro_report_cash_A_shift=JSON.stringify({movements:[{time,kind:'Pay Out',cashier:'staff'}]})
  store['maestro_pump_log_A_'+date]=JSON.stringify([{start:time,pump:2,status:'Idle'}])
  store.maestro_payments_records_A=JSON.stringify({payments:[{date,ref:'a',status:'Completed'}],refunds:[{date,reference:'b'}]})
  store.maestro_payments_demo_A=store.maestro_payments_records_A
  const {rows,errors}=deviceHistory(user)
  assert.deepEqual(errors,[])
  assert.equal(rows.length,7)
  assert.equal(new Set(rows.map(r=>r.source)).size,6)
  assert.deepEqual(rows.filter(r=>r.source==='Payment journal').map(r=>r.time),[date,date])
})
