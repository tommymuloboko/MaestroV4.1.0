const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const bundle=require('esbuild').buildSync({
  entryPoints:[path.join(__dirname,'businessSales.ts')],alias:{'@':path.resolve(__dirname,'../../..')},
  platform:'node',bundle:true,format:'cjs',write:false,
})
const lib={exports:{}}
new Function('module','require',bundle.outputFiles[0].text)(lib,require)
const {businessSales,duration,periodEnding,periodLabel}=lib.exports
const sale=(DateTime,Pump,FuelGradeName,Amount,Volume)=>({DateTime,Pump,FuelGradeName,Amount,Volume})

test('all dashboard sales use one inclusive local period and totals agree across panels',()=>{
  const range=periodEnding('2026-12-29',7)
  assert.equal(periodLabel(range),'Dec 23 – Dec 29, 2026')
  const sales=businessSales([
    sale('2026-12-22T23:59:59',1,'Diesel',99,5),
    sale('2026-12-23T00:00:00',10,'Diesel',150,5),
    sale('2026-12-29T14:00:00',2,'Diesel',75,2.5),
    sale('2026-12-29T23:59:59',2,'Unleaded',500,16),
    sale('2026-12-30T00:00:00',2,'Unleaded',22,1),
  ],range)
  assert.equal(sales.revenue,725)
  assert.equal(sales.volume,23.5)
  assert.equal(sales.sales.length,3)
  assert.deepEqual(sales.pumps.map(g=>[g.name,g.revenue]),[['Pump 2',575],['Pump 10',150]])
  assert.deepEqual(sales.products.map(g=>g.name),['Unleaded','Diesel'])
  assert.deepEqual(sales.series[1].data,[150,0,0,0,0,0,75])
  assert.equal(sales.series[0].data[6],500)
})
test('custom periods handle leap days, different years and empty sales',()=>{
  const range=periodEnding('2024-03-01',3)
  assert.equal(range.start,'2024-02-28')
  assert.equal(duration(range),3)
  assert.deepEqual(businessSales([],range).labels,['28 Feb','29 Feb','1 Mar'])
  const long=businessSales([sale('2026-01-01T11:12:13',1,'Diesel',50,2)],{start:'2025-11-25',end:'2026-02-01'})
  assert.deepEqual(long.series[0].data,[0,0,50,0])
  assert.equal(businessSales([],periodEnding('2026-01-01',1)).revenue,0)
})
