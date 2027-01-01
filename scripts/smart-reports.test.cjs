const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const path=require('node:path')
const cache=new Map()
function load(file){
 if(cache.has(file))return cache.get(file)
 const source=fs.readFileSync(file,'utf8')
 const output=ts.transpileModule(source,{fileName:file,compilerOptions:{esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 cache.set(file,exports)
 new Function('exports','require',output)(exports,id=>id.endsWith('.json')?require(path.resolve(id.startsWith('@/')?'src':path.dirname(file),id.replace(/^@\//,''))):id.startsWith('.')?load(path.join(path.dirname(file),id+'.ts')):id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):require(id))
 return exports
}
const dir='src/features/reports/'
const {reportCards,reportRequest}=load(dir+'SmartReports.tsx')
const {allReports}=load(dir+'reportGroups.ts')
const {findReports,reportStart}=load(dir+'smartReportSearch.ts')
const {examples,tankExamples}=load(dir+'questions.ts')
const {examples:devices}=load(dir+'deviceStatus.ts')
test('all '+reportCards.length+' reports can be found by name with distinct paths',()=>{
 const routes=new Set(reportCards.map(c=>c.path))
 assert.equal(routes.size,reportCards.length)
 for(const r of allReports)assert.ok(routes.has('/reports/'+r.slug))
 for(const card of reportCards){
   assert.ok(reportRequest(card.title,reportCards),card.title)
   assert.ok(findReports(reportCards,card.title).includes(card),card.title)
 }
})
test('normal station questions stay in the direct answer flow',()=>{
 for(const text of [...examples,...tankExamples,...devices,'How many tanks are online?'])assert.equal(reportRequest(text,reportCards),false,text)
})
test('natural report queries, topic searches and restricted lists',()=>{
 const q='Show pump performance last week'
 assert.ok(reportRequest(q,reportCards))
 assert.equal(findReports(reportCards,q)[0].path,'/reports/pump-performance')
 assert.equal(findReports(reportCards,'Show me VAT reports')[0].path,'/reports/vat-report')
 assert.ok(findReports(reportCards,'tanks').length>1)
 assert.equal(findReports([],q).length,0)
})
test('only valid dates up to the end of the period are applied',()=>{
 const date=from=>reportStart(new URLSearchParams({from}),'2026-12-26')
 assert.equal(date('2026-12-01'),'2026-12-01')
 assert.equal(date('2026-12-29'),'2026-12-26')
 assert.equal(date('2026-11-31'),'2026-12-26')
})
