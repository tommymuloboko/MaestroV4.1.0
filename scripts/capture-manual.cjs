// Run after build:training. Only the bundled, network-disabled station is opened.
const {app,BrowserWindow}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const folder=path.join(root,'src/features/support/screens')
const log=path.join(root,'release',localized?'manual-localized.log':'manual-capture.log')
const wait=ms=>new Promise(done=>setTimeout(done,ms))
const report=text=>fs.appendFileSync(log,text+'\n')
const localized=process.argv.includes('--localized')
const only=new Set(process.argv.slice(2).filter(arg=>arg!=='--localized'))
const trainingFile=path.join(root,'release',localized?'manual-source.html':'Maestro-Training.html')
fs.mkdirSync(folder,{recursive:true})
fs.writeFileSync(log,'')
app.commandLine.appendSwitch('force-device-scale-factor','1')
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1440,height:850,useContentSize:true,show:false,webPreferences:{
   partition:'user-manual',offscreen:true,backgroundThrottling:false,sandbox:true,contextIsolation:true}})
 const wc=win.webContents
 const run=js=>wc.executeJavaScript(js)
 const check=async expr=>{
  for(let i=0;i<80;i++){if(await run(expr))return;await wait(180)}
   throw Error('Missing '+expr+' '+await run('document.body.innerText.slice(-500)'))
 }
 const click=async s=>{
  const el='document.querySelector('+JSON.stringify(s)+')'
  await check('!!'+el)
  await run(el+'.click()')
  await wait(530)
 }
 if(localized)fs.writeFileSync(trainingFile,await require('./build-training.cjs')({capture:true}))
 await win.loadFile(trainingFile)
 await check("document.documentElement.dataset.training==='true' && document.body.innerText.includes('Total Fuel Sales')")
 const {buildSync}=require('esbuild')
 const engine=buildSync({entryPoints:[path.join(root,'src/features/inventory/stockroom.ts')],bundle:true,write:false,platform:'node'})
 const m={exports:{}}
 new Function('module',engine.outputFiles[0].text)(m)
 const {post,today,nextOrder,orderTax}=m.exports
 const seed=await run("JSON.parse(localStorage.getItem('practice-station'))")
 const book=seed.book,now=new Date().toISOString(),day=today(now),supplier='Lusaka Station Supplies'
 const add=(kind,fields)=>post(book,kind,fields,'Demo Administrator',now)
 add('supplier',{name:supplier,contact:'Mary Banda',phone:'0000000000',category:'Shop Products',terms:'30 Days',code:'SUP-001'})
 const lines=book.products.slice(0,3).map((p,i)=>({sku:p.sku,location:'Shop',qty:[24,12,6][i],cost:['4.00','6.00','9.00'][i],spec:''}))
 const total=lines.reduce((v,l,i)=>{const n=Number(l.cost)*l.qty*100;return v+n+orderTax(n,book.products[i],16).vat},0)
 const parent=nextOrder(book)
 add('order',{supplier,number:parent,issued:day,due:day,delivery:'Maestro Demo Station',rate:'16',total:String(total),lines:JSON.stringify(lines)})
 const save=()=>run("(()=>{const d=JSON.parse(localStorage.getItem('practice-station'));d.book="+JSON.stringify(book)+";localStorage.setItem('practice-station',JSON.stringify(d))})()")
 await save()
 const expenses=['Generator service','Station electricity','Cleaning materials','Water supply'].map((description,i)=>({
  description,date:day,reference:'EXP-000'+(451-i),amount:[1500,850,125,300][i],recordedBy:'Demo Administrator',
  category:['Maintenance','Utilities','Consumables','Utilities'][i]}))
 await run("localStorage.setItem('maestro_station_expenses_demo-lusaka',"+JSON.stringify(JSON.stringify(expenses))+")")
 const shot=async (name,route,action)=>{
  if(only.size&&!only.has(name))return
  if(await run("!!document.querySelector('[role=dialog],.coa-tabs')")){
   await run("location.hash='/dashboard'")
   await wait(550)
  }
  await run('location.hash='+JSON.stringify(route))
  await wait(1050)
  if (action) await action()
  await run('document.fonts.ready.then(()=>true)')
  wc.invalidate()
  await wait(400)
  const text=await run("document.querySelector('[role=dialog]')?.innerText || document.querySelector('main')?.innerText || document.body.innerText")
  report(name+' '+text.replace(/\s+/g,' ').slice(0,920))
  if(text.length<30||/Application Error|Something went wrong/.test(text))throw Error('Check '+name)
  if(localized){
   // The overview already has native captures in overview-sw.jpg and overview-pt.jpg.
   if(name!=='overview')await require('./manual-scenes.cjs')(wc,folder,name)
  }else fs.writeFileSync(path.join(folder,name+'.jpg'),(await wc.capturePage()).toJPEG(88))
 }
 const open=()=>click('.ic-add')
 await shot('overview','/dashboard')
 await shot('pumps','/monitoring/pumps')
 await shot('tanks','/monitoring/tanks')
 if(only.size===1&&only.has('tanks'))return
 await shot('charts','/tank-stock/charts')
 await shot('dips','/tank-stock/manual')
 await shot('delivery','/fuel-deliveries')
 await shot('attendants','/attendants',()=>click('.at-new'))
 await shot('enrollment','/tag-enrollment')
 await shot('tags','/management/rfid-tags')
 await shot('customers','/customers/overview')
 await shot('catalogue','/inventory/product',open)
 await shot('stock','/inventory/overview')
 await shot('suppliers','/inventory/supplier',open)
 await shot('request','/inventory/request',open)
 await shot('order','/inventory/order',open)
 await shot('receive','/inventory/expected',()=>click('.gr-actions button:last-child'))
 add('receive',{parent,ref:'DN-1042',receivedDate:day,receivedBy:'Demo Administrator',location:'Shop',
   lines:JSON.stringify(book.events.filter(e=>e.kind==='order').map(({id,qty})=>({id,qty})))})
 await save()
 await win.loadFile(trainingFile)
 await check("document.body.innerText.includes('Total Fuel Sales')")
 await shot('invoice','/inventory/invoice',async()=>{
   await wait(800)
   await open()
   await wait(600)
   if(!await run("!!document.querySelector('.inv-pair select')"))throw Error(await run("document.body.innerText.slice(-440)"))
   await run("(()=>{const s=document.querySelector('.inv-pair select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
 })
 await shot('shifts','/station-shifts')
 await shot('dayend','/run-day-end')
 await shot('holders','/fuel-pos')
 await shot('debtors','/debtors')
 await shot('accounts','/fuel-pos/accounts')
 await shot('chart','/fuel-pos/accounts',()=>click('.acc-tabs button:nth-child(3)'))
 await shot('expenses','/accounts/expenses')
 await shot('financial','/fuel-pos/accounts',()=>click('.acc-tabs button:last-child'))
 await shot('banking','/banking')
 await shot('count','/banking',()=>click('.bp-summary button'))
 await shot('reports','/reports')
 await shot('date','/reports/cash-variance',()=>click('.tr-trigger'))
 await shot('transactions','/reports/attendant-transactions')
 await shot('questions','/smart-questions')
 await shot('users','/settings/users')
 await shot('design','/settings/document-design')
 await shot('backup','/settings/data-backup')
 await shot('restore','/settings/data-backup',()=>click('[data-mode=restore]'))
 await shot('migration','/settings/data-backup',async()=>{
   await click('[data-mode=migrate]')
   await click('.db-start')
 })
 await shot('closing','/dashboard',()=>click('.end-shift-button'))
 await shot('pos','/pos-terminal')
 const select=selector=>async()=>{
  await wait(550)
  await open()
  await check('!!document.querySelector('+JSON.stringify(selector)+')')
  await run("(()=>{const s=document.querySelector("+JSON.stringify(selector)+");s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
 }
 const reload=async()=>{
  await save()
  await win.loadFile(trainingFile)
  await check("document.body.innerText.includes('Total Fuel Sales')")
 }
 const receipt=m.exports.billableReceipts(book)[0]
 add('invoice',{grn:receipt.id,ref:'INV-158',invoiceDate:day,due:day,receiptIds:JSON.stringify(receipt.lines.map(l=>l.id))})
 const number=m.exports.nextRequest(book)
 add('request',{number,ref:'Shop replenishment',requestDate:day,requestedBy:'Demo Administrator',lines:JSON.stringify(lines.map(l=>({...l,remarks:''})))})
 add('requestDecision',{parent:number,decision:'Approved'})
 await reload()
 await shot('payment','/inventory/payment',select('.pay-form select'))
 await shot('returns','/inventory/return',select('.inv-pair select'))
 await shot('rfq','/inventory/rfq',select('.rfq-select select'))
 add('rfq',{parent:number,number:m.exports.nextRfq(book),all:'1',issued:day,due:day,deadline:'17:00',ref:'Shop replenishment',delivery:'Maestro Demo Station'})
 await reload()
 await shot('quote','/inventory/quote',select('.sq-fields select'))
 report('Completed captures')
}).catch(e=>{report(String(e.stack));process.exitCode=1}).finally(()=>app.quit())
