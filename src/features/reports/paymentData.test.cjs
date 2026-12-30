const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(name, imports = {}) {
  const source = readFileSync(path.join(__dirname, name), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const out = {};
  new Function('exports', 'require', outputText)(out, id => id === '@/config/stationDefaults' ? {defaultCurrency: require('../../../server/access/countryProfiles.json').ZM.currency} : imports[id]);
  return out;
}


const {paymentSheet,otpSheet,invoicePayments,savePayment,saveRefund,readJournal}=load('paymentData.ts',{
  '@/lib/utils/dayKey':load('../../lib/utils/dayKey.ts'),
});
const date='2026-12-20';
const sale={date,ref:'A',status:'Completed',operator:'Jane',parts:[{method:'Cash',amount:40},{method:'Card',amount:60,settled:0}]};
const journal={payments:[sale,{...sale,ref:'B',status:'Failed'},{...sale,ref:'C',date:'2025-01-01'}],refunds:[]};
const rows=slug=>paymentSheet(slug,journal,date,date).rows;
test('split payments roll up to a single sale and exclude failed and past rows',()=>{
  assert.deepEqual(rows('payment-summary'),[['Cash',1,40],['Card',1,60],['Total',1,100]]);
  assert.equal(rows('cash-payments')[0][4],40);
  assert.equal(rows('card-payments')[0][4],60);
  assert.equal(rows('split-payments').length,2);
  assert.equal(rows('failed-payments')[0][1],'B');
});
test('missing settlement stays pending and zero means a shortfall',()=>{
  const result=rows('payment-reconciliation');
  assert.deepEqual(result[0].slice(5,8),[null,null,'Pending']);
  assert.deepEqual(result[1].slice(5,8),[0,-60,'Short']);
});
test('provider and account reports isolate methods',()=>{
  for(const [slug,method] of [['mobile-money','Mobile Money'],['maestropay','MaestroPay'],['account-sales','Account']]){
    const data={payments:[sale,{...sale,ref:'B',parts:[{method,amount:90,provider:'Example'}]}],refunds:[]};
    assert.deepEqual(paymentSheet(slug,data,date,date).rows,[[date,'B',method,'Example',90,90,'Jane']]);
  }
});
test('OTP report excludes codes, unfulfilled orders and seeds',()=>{
  const sample={id:'order',order_number:'A',status:'fulfilled',fulfilled_at:date+'T12:00:00',otp_code:'secret'};
  const sheet=otpSheet([sample,{...sample,status:'pending'},{...sample,id:'otp-004'}],date,date);
  assert.equal(sheet.rows.length,1);
  assert.ok(!JSON.stringify(sheet).includes('secret'));
  assert.equal(invoicePayments([{id:'pay-001'}]).payments.length,0);
});
test('refunds require approval details and cannot exceed the original sale',()=>{
  const memory=new Map();
  global.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
  savePayment('station',sale);
  assert.throws(()=>savePayment('station',sale));
  const refund={original:'A',amount:60,date,reason:'Return',approvedBy:'Manager',reference:'R1',operator:'Jane'};
  assert.throws(()=>saveRefund('station',{...refund,approvedBy:''}));
  saveRefund('station',refund);
  assert.throws(()=>saveRefund('station',{...refund,reference:'R2'}));
  assert.equal(paymentSheet('refunds',readJournal('station'),date,date).rows[0][4],'Manager');
  delete global.localStorage;
});
