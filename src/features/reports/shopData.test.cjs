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


const imports={'@/lib/utils/dayKey':load('../../lib/utils/dayKey.ts')};
const inventoryData=load('../inventory/inventoryData.ts',imports);
const {shopSheet}=load('shopData.ts',{...imports,'../inventory/inventoryData':inventoryData});
const {moveInventory}=inventoryData;
const date='2026-12-20';
const product={sku:'A',name:'Oil',category:'Shop',stock:0,reorderAt:3,supplier:'S'};
const start={products:[product,{...product,sku:'B',name:'Water'}],batches:[],movements:[]};
const move=(inventory,direction,quantity,fields={})=>moveInventory(inventory,{direction,quantity,sku:'A',price:10,unitCost:5,expiry:'',reference:'R',...fields},date+'T10:00:00','m'+inventory.movements.length);
const rows=(slug,inventory)=>shopSheet(slug,inventory,date,date,date,30).rows;
const lots=move(move(start,'Stock in',3,{expiry:'2027-03-01'}),'Stock in',2,{unitCost:3,expiry:'2026-12-22'});
test('earliest expiry first and historical profit from the actual batches',()=>{
  assert.equal(rows('expired-products',lots)[0].at(-1),'Near expiry');
  const sold=move(lots,'Sale',3);
  assert.equal(rows('expired-products',sold).length,0);
  assert.deepEqual(rows('product-profitability',sold)[0].slice(3),[3,30,11,19,63.33]);
  assert.equal(rows('stock-on-hand',sold)[0][4],2);
  assert.equal(rows('low-stock',sold)[0][8],'Low');
  assert.throws(()=>move(sold,'Transfer out',3));
});
test('sales summary and category count receipt references once across products',()=>{
  const stock=move(lots,'Transfer in',3,{sku:'B'});
  const sold=move(move(stock,'Sale',1),'Sale',2,{sku:'B'});
  assert.deepEqual(rows('shop-sales-summary',sold)[0],[date,1,3,30,30]);
  assert.deepEqual(rows('category-sales',sold)[0],['Shop',1,3,30]);
  assert.equal(rows('product-sales',sold).length,3);
  assert.equal(shopSheet('product-sales',sold,'2025-01-01','2025-12-31',date,30).rows.length,0);
});
test('untracked services count towards shop sales without triggering a stock warning',()=>{
 const engine=load('../inventory/stockroom.ts')
 const {asInventory}=load('../inventory/stockReport.ts',{'./stockroom':engine})
 const book=engine.emptyBook(),at=date+'T12:00:00Z'
 engine.post(book,'productEntry',{name:'Wash',unit:'Each',category:'Services',newCategory:'1',price:'100',service:'1',min:'0'},'Operator',at)
 engine.sell(book,engine.shopItems(book,at),0,'receipt','Cashier',at)
 const data=asInventory(book)
 assert.equal(rows('shop-sales-summary',data)[0][3],100)
 for(const report of ['low-stock','stock-on-hand','stock-movement'])assert.deepEqual(rows(report,data),[])
})

test('count snapshot survives adjustment and does not change system stock',()=>{
  const counted=move(lots,'Stocktake',0);
  assert.equal(counted.products[0].stock,5);
  const stock=move(counted,'Adjustment out',1);
  assert.deepEqual(rows('stocktake-variance',stock)[0].slice(3,7),[5,0,-5,'Shortage']);
  assert.deepEqual(rows('stock-movement',stock)[0].slice(4,7),[5,-1,4]);
});
test('expired inventory and missing cost do not give fabricated margins',()=>{
  const stock=move(start,'Stock in',5,{expiry:'2026-12-01',unitCost:''});
  assert.equal(rows('expired-products',stock)[0].at(-1),'Expired');
  assert.deepEqual(rows('low-stock',stock)[0].slice(4,7),[5,5,0]);
  assert.throws(()=>move(stock,'Sale',1));
  const unknown=move(move(start,'Stock in',1,{unitCost:''}),'Sale',1);
  assert.deepEqual(rows('product-profitability',unknown)[0].slice(-3),[null,null,null]);
});

test('cashier stock reports reconcile net cents, batch cost and profit after discount',()=>{
 const engine=load('../inventory/stockroom.ts')
 const {asInventory}=load('../inventory/stockReport.ts',{'./stockroom':engine})
 const b=engine.emptyBook(),at=date+'T12:00:00Z'
 b.products.push({...product,unit:'Each',price:1000,min:3})
 engine.post(b,'adjust',{sku:'A',location:'Shop',qty:'8',direction:'Add',cost:'5',ref:'Opening'},'Manager',at)
 engine.sell(b,[{id:'A',qty:3,price:1000,shop:true}],101,'receipt','Till',at)
 const data=asInventory(b)
 assert.equal(data.products[0].stock,5)
 assert.deepEqual(rows('product-profitability',data)[0].slice(3,7),[3,28.99,15,13.99])
 assert.equal(rows('shop-sales-summary',data)[0][3],28.99)
})
