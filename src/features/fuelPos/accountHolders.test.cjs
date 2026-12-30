const {test} = require('node:test')
const assert = require('node:assert/strict')
const {buildSync} = require('esbuild')
const result = buildSync({
  stdin:{contents:"export * from './accountHolders'; export {AccountsStore} from './storage'",resolveDir:__dirname},
  bundle:true, platform:'node', write:false, alias:{'@':require('node:path').resolve(__dirname,'../..')},
})

function setup(training=true) {
  const store = new Map()
  const mod = {exports:{}}
  new Function('module','localStorage','document',result.outputFiles[0].text)(mod, {
    getItem:key=>store.get(key)??null, setItem:(key,value)=>store.set(key,value),
  }, {documentElement:{dataset:{training:String(training)}}})
  return {...mod.exports, store}
}

function form(fields={}) {
  const data = new FormData()
  const defaults = {account_type:'prepaid',account_name:'Example Co',account_number:'FP-005',billing_cycle:'monthly',status:'active'}
  for (const [key,value] of Object.entries({...defaults,...fields})) data.set(key,value)
  return data
}

test('new live storage has no example accounts and malformed storage is never overwritten',()=>{
  const {AccountsStore,store} = setup(false)
  assert.deepEqual(AccountsStore.list(),[])
  store.set('fuelpos_accounts','incomplete')
  assert.throws(()=>AccountsStore.list())
  assert.equal(store.get('fuelpos_accounts'),'incomplete')
})

test('the register separates prepaid funds from debt and filters by contact, type and status',()=>{
  const {AccountsStore,accountTotals,filterAccounts,nextAccountNumber,creditWarning} = setup()
  const rows = AccountsStore.list()
  assert.equal(nextAccountNumber(rows),'FP-005')
  assert.deepEqual(accountTotals(rows),{total:4,postpaid:3,prepaid:1,outstanding:678200})
  assert.deepEqual(filterAccounts(rows,'prepaid','active','  mulenga '),[rows[2]])
  assert.equal(filterAccounts(rows,'postpaid','active','FP-003').length,0)
  assert.equal(filterAccounts(rows,'','closed','').length,0)
  assert.equal(creditWarning({...rows[0],current_balance:400000}),true)
  assert.equal(nextAccountNumber([{account_number:'other'},{account_number:'fp-1024'}]),'FP-1025')
})

test('prepaid balances round trip, duplicate numbers and invalid amounts are rejected',()=>{
  const {AccountsStore,accountDetails,store} = setup()
  const list = AccountsStore.list()
  const item = accountDetails(form({current_balance:'412.53',contact_person:'  Louise  '}),list)
  AccountsStore.add({...item,id:'a5'})
  assert.equal(AccountsStore.list()[0].current_balance,412.53)
  assert.equal(AccountsStore.list()[0].contact_person,'Louise')
  assert.equal(AccountsStore.hasLinks('a5'),false)
  store.set('fuelpos_invoices',JSON.stringify([{account_id:'a5'}]))
  assert.equal(AccountsStore.hasLinks('a5'),true)
  assert.throws(()=>accountDetails(form({account_number:' fp-001 '}),list),/already in use/)
  for (const amount of ['-5','0.001','Infinity','1x']) assert.throws(()=>accountDetails(form({current_balance:amount}),list))
})

test('editing credit details retains the original outstanding amount',()=>{
  const {AccountsStore,accountDetails} = setup()
  const list = AccountsStore.list()
  const current = list[0]
  const details = accountDetails(form({...current,credit_limit:'650000',payment_terms_days:'60',current_balance:'0'}),list,current)
  assert.equal(details.current_balance,148200)
  assert.equal(details.credit_limit,650000)
  assert.equal(details.payment_terms_days,60)
  assert.throws(()=>accountDetails(form({...current,account_type:'prepaid'}),list,current),/Settle/)
})
