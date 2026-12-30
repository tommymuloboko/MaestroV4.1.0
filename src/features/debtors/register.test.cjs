const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {buildSync}=require('esbuild')
const result=buildSync({
  stdin:{contents:"export * from './register';export * from './api/debtors.api'",resolveDir:__dirname},
  alias:{'@/lib/api/endpoints':path.resolve(__dirname,'../../lib/api/endpoints.ts')},
  external:['@/lib/api/client','@/lib/storage/secureStore'],
  bundle:true,platform:'node',write:false,
})
const storage={getStoredUser:()=>({stationId:'s1',companyId:'c1'})}
function setup(api={}) {
  const module={exports:{}},values=new Map()
  const requireMock=key=>key.endsWith('/client')?{api}:storage
  new Function('module','require','localStorage',result.outputFiles[0].text)(module,requireMock,{
    setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),
  })
  return module.exports
}
const row={id:'a1',station_id:'s1',company_id:'c1',customer_name:'Example',account_no:'LD-001',status:'active',
  credit_limit:'450.25',current_balance:'0.00',contact_name:'Test operator'}
const data={companyName:'Example',accountNumber:'LD-001',accountStatus:'suspended',creditLimit:450.25,openingBalance:123.45,statementType:'weekly'}

test('station paging collects each debtor once, normalises decimal balances and separates credits',async()=>{
  const offsets=[]
  const api=setup({get:async (url,{params})=>{
    assert.equal(params.station_id,'s1')
    offsets.push(params.offset)
    return {debtors:params.offset ? [{...row,id:'a201',account_no:'LD-201',status:'closed',current_balance:'-30.00'},
      {...row,id:'a202',station_id:'s2'}] :
      Array.from({length:200},(_,i)=>({...row,id:'a'+i,account_no:'LD-'+(i+1),current_balance:'0.10'}))}
  }})
  const list=await api.getDebtors()
  assert.deepEqual(offsets,[0,200])
  assert.deepEqual(api.summary(list),{counts:[201,200,1],outstanding:20})
  assert.equal(api.nextNumber(list),'LD-202')
  assert.equal(api.selectDebtors(list,2,'In credit',' operator ').length,1)
  assert.equal(api.selectDebtors(list,1,'Outstanding','ld-201').length,0)
  assert.throws(()=>api.validateAccount(list,{...data,accountNumber:' ld-1 '}),/in use/)
  assert.throws(()=>api.validateAccount([],{...data,openingBalance:-1}),/non-negative/)
})

test('old station applies status and opening once, keeps local snapshot and never reposts on edit',async()=>{
  let debtor={...row}
  const operations=[]
  const api=setup({
    post:async (route,fields)=>{
      operations.push(route)
      if(route.endsWith('/balance')){
        assert.equal(fields.type,'correction')
        debtor.current_balance=fields.amount
      }
      return {debtor:{...debtor}}
    },
    put:async (route,fields)=>{
      operations.push(route)
      if(fields.status)debtor.status=fields.status
      if(fields.credit_limit)debtor.credit_limit=fields.credit_limit
      return {debtor:{...debtor}}
    },
    get:async()=>({debtors:[debtor]}),
  })
  const saved=await api.createDebtor(data)
  assert.deepEqual(saved.warnings,[])
  assert.equal(saved.debtor.accountStatus,'suspended')
  assert.equal(saved.debtor.currentBalance,123.45)
  debtor.current_balance='50.10'
  await api.updateDebtor('a1',{...data,creditLimit:700})
  const [current]=await api.getDebtors()
  assert.equal(current.openingBalance,123.45)
  assert.equal(current.statementType,'weekly')
  assert.equal(current.currentBalance,50.1)
  assert.deepEqual(operations,['/debtors','/debtors/a1','/debtors/a1/balance','/debtors/a1'])
})

test('new servers can set opening at creation without a second balance posting',async()=>{
  const calls=[]
  const api=setup({post:async (url,fields)=>{
    calls.push(url)
    return {debtor:{...row,...fields,current_balance:fields.opening_balance}}
  }})
  const {debtor,warnings}=await api.createDebtor(data)
  assert.equal(debtor.currentBalance,123.45)
  assert.equal(debtor.statementType,'weekly')
  assert.deepEqual(calls,['/debtors'])
  assert.deepEqual(warnings,[])
})

test('a lost balance confirmation reports partial success without retrying the charge',async()=>{
  let attempts=0
  const api=setup({post:async url=>{
    if(url==='/debtors')return {debtor:{...row}}
    attempts++
    throw Error('offline')
  }})
  const {warnings,debtor}=await api.createDebtor({...data,accountStatus:'enabled'})
  assert.equal(attempts,1)
  assert.match(warnings.join(' '),/Verify the balance/)
  assert.equal(debtor.openingBalance,0)
})
