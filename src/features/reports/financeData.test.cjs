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


const {registerSheet,salesFinance,addEntry,invoiceSheet}=load('financeData.ts',{'@/lib/utils/dayKey':load('../../lib/utils/dayKey.ts')});
const from='2026-12-01',to='2026-12-20';
const invoice={type:'Invoice',customer:'A',date:from,ref:'I1',taxable:100,other:20,vat:15,amount:135};
const credit={...invoice,type:'Credit note',original:'I1',ref:'C1',date:to,taxable:20,other:0,vat:3,amount:23};
const receipt={...invoice,type:'Receipt',ref:'P1',date:to,amount:12};
const discount={...invoice,type:'Discount',ref:'D1',date:to,amount:8,status:'Approved',approver:'Jane'};
const entries=[invoice,credit,receipt,discount];
const sheet=slug=>registerSheet(slug,entries,from,to,'A');
test('recorded taxes net credit notes and exclude receipts and standalone discounts',()=>{
  assert.deepEqual(sheet('vat-report').rows.at(-1).slice(4),[80,20,12,112]);
  assert.equal(sheet('discounts').rows[0][6],'Jane');
  assert.equal(sheet('credit-notes').rows[0][2],'I1');
  assert.equal(sheet('invoice-report').rows.length,1);
});
test('receivables agree with statements and carry forward balances',()=>{
  assert.deepEqual(sheet('accounts-receivable').rows[0],['A',100]);
  const statement=registerSheet('customer-statement',entries,to,to,'A');
  assert.equal(statement.rows[0].at(-1),135);
  assert.equal(statement.rows.at(-1).at(-1),100);
});
test('status only comes from recorded responses',()=>{
  assert.equal(sheet('zra-smart-invoice').rows[0][6],'Unknown');
  const accepted={...invoice,type:'Fiscal status',original:'I1',ref:'ACK',date:to,status:'Accepted'};
  assert.equal(registerSheet('zra-smart-invoice',[invoice,accepted],from,to,'A').rows[0][6],'Accepted');
});
test('credit notes cannot exceed original document components',()=>{
  const memory=new Map();
  global.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
  addEntry('s',invoice);
  addEntry('s',credit);
  assert.throws(()=>addEntry('s',{...credit,ref:'C2',vat:13}));
  assert.throws(()=>addEntry('s',{...discount,approver:''}));
  delete global.localStorage;
});
test('gross profit combines fuel and inventory sales without guessing costs',()=>{
  const fuel={totals:{total_amount:100},by_fuel_grade:[{fuel_grade:'Diesel',amount:100,volume:4}]};
  const shop={movements:[{date:to+'T12:00:00',direction:'Sale',quantity:2,price:10,cost:8}]};
  assert.deepEqual(salesFinance(fuel,shop,from,to,false,{}).rows.at(-1),['Total',120]);
  assert.deepEqual(salesFinance(fuel,shop,from,to,true,{Diesel:'18'}).rows.at(-1),['Total',120,80,40,33.33]);
  assert.equal(salesFinance(fuel,shop,from,to,true,{}).rows.at(-1)[3],null);
});
test('device invoices exclude seed records',()=>{
  const record={issued_date:to,total_amount:100,amount_paid:15};
  const result=invoiceSheet([{...record,id:'inv-001'},{...record,id:'real'}],from,to);
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0][8],85);
});
