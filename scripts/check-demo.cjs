const {app,BrowserWindow}=require('electron')
const path=require('node:path')
const fs=require('node:fs')
const log=path.resolve('release/demo-check.log')
fs.writeFileSync(log,'')
console.error=console.log=(...args)=>fs.appendFileSync(log,args.join(' ')+'\n')
const wait=ms=>new Promise(done=>setTimeout(done,ms))
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1500,height:960,webPreferences:{offscreen:['--delivery-report','--languages','--legacy-debtors','--holders','--data-backup','--expenses','--rfid-tags','--tag-enrollment','--ask','--account-reports','--chart','--banking','--supplier','--sidebar','--pump-fit','--date-range','--header','--tank-readings','--document-design','--accounting','--customers'].some(flag=>process.argv.includes(flag)),backgroundThrottling:false,sandbox:true,contextIsolation:true,partition:'demo-test'}})
 const wc=win.webContents
 const seen=new Set()
 wc.on('console-message',(_,level,msg)=>{if(level>1&&!seen.has(msg)){seen.add(msg);console.log(msg.slice(0,190))}})
 const run=code=>(wc.mainFrame.frames[0]||wc.mainFrame).executeJavaScript(code)
 wc.on('render-process-gone',(_,details)=>console.log(details.reason))
 if(process.argv.includes('--embedded')){
  await win.loadURL('http://localhost:5173/#/demo')
  for(let i=0;i<120;i++){
   if(wc.mainFrame.frames[0]?.url.endsWith('/station-demo.html')&&await run("!!document.querySelector('#root')"))break
   await wait(500)
  }
 }
 else await win.loadFile(path.resolve('release/Maestro-Training.html'))
 for(let i=0;i<80;i++){
  if(await run("document.body.innerText.includes('Total Fuel Sales')"))break
  await wait(250)
 }
 console.log(await run("document.body.innerText.slice(0,530)"))
 if(process.argv.includes('--ask')){
  await run("location.hash='/smart-questions'")
  for(let i=0;i<50&&!await run("!!document.querySelector('.mq-ask')");i++)await wait(200)
  for(const [w,h] of [[1366,725],[1672,890],[920,700],[390,790]]){
   win.setContentSize(w,h)
   await wait(550)
   const ok=await run(`(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect()
    const field=rect('#mq-input'),ask=rect('.mq-ask form button'),reports=rect('.mq-prompt button')
    const gaps=[ask.left-field.right,reports.left-ask.right]
    return ask.height===reports.height&&ask.height===field.height&&ask.top===reports.top&&gaps[1]>=8&&
     (field.top===ask.top?Math.abs(gaps[0]-gaps[1])<1:field.bottom<ask.top&&Math.abs(ask.width-reports.width)<1)&&
     reports.right<=rect('.mq-ask').right
   })()`)
   if(!ok)throw Error('Ask layout at '+w)
   wc.invalidate();await wait(300)
   fs.writeFileSync(path.resolve('release','ask-'+w+'.png'),(await wc.capturePage()).toPNG())
  }
  await run("document.querySelector('.mq-prompt button').click()")
  await wait(400)
  if(!await run("!!document.querySelector('.mq-library')"))throw Error('All Reports did not open')
  await run("document.querySelector('.mq-ask form button').click()")
  await wait(800)
  if(!await run("!document.querySelector('.mq-library')&&!!document.querySelector('.mq-result')"))throw Error('Ask did not show results')
  console.log('Completed Ask')
  app.quit();return
 }
 if(process.argv.includes('--delivery-report')||process.argv.includes('--languages')||process.argv.includes('--legacy-debtors')||process.argv.includes('--holders')||process.argv.includes('--data-backup')||process.argv.includes('--expenses')||process.argv.includes('--rfid-tags')||process.argv.includes('--tag-enrollment')||process.argv.includes('--account-reports')||process.argv.includes('--banking')||process.argv.includes('--chart')){
  const check=async expression=>{
   for(let i=0;i<50;i++){if(await run(expression))return;await wait(150)}
   throw Error('Check failed '+expression+' '+await run('document.body.innerText.slice(-710)'))
  }
  const el=selector=>'document.querySelector('+JSON.stringify(selector)+')'
  const click=async selector=>{
   await check('!!'+el(selector));await run(el(selector)+'.click()');await wait(440)
  }
  const fill=async(selector,value)=>{
   await check('!!'+el(selector))
   await run("(()=>{const x="+el(selector)+";Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x),'value').set.call(x,"+JSON.stringify(value)+");x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}))})()")
   await wait(170)
  }
  const snap=async name=>{wc.invalidate();await wait(490);fs.writeFileSync(path.resolve('release',name+'.png'),(await wc.capturePage()).toPNG())}
  if(process.argv.includes('--delivery-report')){
   await check("document.documentElement.dataset.training==='true'")
   win.setContentSize(1366,720)
   await run(`(()=>{
    const state=JSON.parse(localStorage.getItem('practice-station'))
    const time=offset=>new Date(Date.now()-offset*60000).toISOString()
    state.drops=[{Tank:1,DateTime:time(75),Volume:1250},
     {Tank:2,StartDateTime:time(55),EndDateTime:time(45),VolumeStart:8900,VolumeEnd:11300,VolumeDelivered:2400},
     {Tank:2,DateTime:time(40*1440),Volume:2000},{Tank:1,Volume:550}]
    localStorage.setItem('practice-station',JSON.stringify(state))
    location.hash='/monitoring/tanks'
   })()`)
   await click('.tm-header nav button:nth-of-type(2)')
   await check("document.querySelectorAll('.delivery-rows tbody tr').length===2 && document.querySelector('.delivery-totals')?.innerText.includes('3,650 L')")
   await check("document.querySelector('.delivery-rows tbody tr')?.innerText.includes('2,400') && !/localeCompare|NaN|Invalid Date/.test(document.body.innerText)")
   await snap('delivery-report')
   await click('.delivery-report button:has(.tabler-icon-eye)')
   await check("document.querySelector('.mantine-Modal-body')?.innerText.includes('3,650') && !/undefined|NaN|Invalid Date/.test(document.querySelector('.mantine-Modal-body').innerText)")
   await click('.mantine-Modal-close')
   await run("URL.createObjectURL=(blob)=>{blob.text().then(text=>window.deliveryCsv=text);return 'blob:test'};HTMLAnchorElement.prototype.click=()=>{}")
   await click('.delivery-report button:has(.tabler-icon-download)')
   await check("window.deliveryCsv?.includes('1250') && window.deliveryCsv.includes('2400') && !/NaN|undefined|2000,|550,/.test(window.deliveryCsv)")
   await click('.delivery-filters input')
   await click('[role=listbox] [role=option]')
   await click('.delivery-filters button:has(.tabler-icon-search)')
   await check("document.querySelectorAll('.delivery-rows tbody tr').length===1 && document.querySelector('.delivery-totals')?.innerText.includes('1,250 L')")
   console.log('Completed delivery report')
   app.quit();return
  }
  if(process.argv.includes('--languages')){
   win.setContentSize(1420,820)
   await check("document.documentElement.dataset.training==='true' && document.documentElement.lang==='en'")
   const changeLanguage=async code=>{
    await click('.station-header button:has(.tabler-icon-language)')
    await click('[data-lang="'+code+'"]')
    await check('document.documentElement.lang==='+JSON.stringify(code))
   }
   await run("window.originalMetric=document.querySelector('.bo-caption h2');window.originalStation=localStorage.getItem('maestro_station_id')")
   for(const [code,title] of Object.entries({fr:'Vue d’ensemble',pt:'Visão geral',sw:'Muhtasari wa biashara',bem:'Ifyo amakwebo yali',ny:'Chidule cha bizinesi',ar:'نظرة عامة على الأعمال',af:'Besigheidsoorsig',zu:'Ukubuka ibhizinisi',sn:'Pfupiso yebhizinesi',en:'Business overview'})){
    await changeLanguage(code)
    await check("document.querySelector('h1')?.innerText==="+JSON.stringify(title))
    await check("window.originalMetric?.isConnected && localStorage.getItem('maestro_station_id')===window.originalStation")
    await check("document.documentElement.dir==='"+(code==='ar'?'rtl':'ltr')+"'")
    if(code==='ar'||code==='fr')await snap('lang-'+code)
   }
   await click('.end-shift-button')
   await check("!!document.querySelector('.es-steps') && document.querySelector('.es-next').disabled")
   await run("window.openShift=document.querySelector('.es-main');window.pumpState=localStorage.getItem('practice-station')")
   await changeLanguage('pt')
   await check("window.openShift.isConnected && document.querySelector('.es-steps').innerText.includes('Leituras das bombas') && document.querySelector('.es-next').disabled && window.pumpState===localStorage.getItem('practice-station')")
   await click('.es-shell .mantine-Modal-close')
   await run("location.hash='/settings/translations'")
   await check("!!document.querySelector('.translation-grid')")
   await changeLanguage('fr')
   await fill('.translation-page select','fr')
   await fill('.translation-page input','ui.Business_overview')
   await click('.translation-row')
   await fill('.translation-page textarea','Mon tableau de bord')
   await click('.translation-grid button.mantine-Button-root:last-child')
   await check("document.body.innerText.includes('Traduction enregistrée')")
   await snap('lang-editor')
   await run("location.hash='/dashboard'")
   await check("document.querySelector('h1')?.innerText==='Mon tableau de bord'")
   await run("location.hash='/pos-terminal'")
   await click('.cp-ticket')
   await run("window.cart=document.querySelector('.cp-sale .cp-scroll .cp-row');window.amount=window.cart.textContent;window.operator=localStorage.getItem('maestro_user')")
   await changeLanguage('ar')
   await check("window.cart.isConnected && window.cart.textContent===window.amount && window.operator===localStorage.getItem('maestro_user')")
   await click('.cp-pay>div button:nth-child(2)')
   await click('.cp-pay>.cp-primary')
   await fill('.cc-window fieldset label input','DEMO123')
   await click('.cc-buttons .cp-primary')
   await check("document.querySelector('.sr-paper')?.dir==='rtl' && document.querySelector('.sr-heading')?.innerText==='إيصال البيع'")
   await snap('lang-receipt')
   console.log('Completed Languages')
   app.quit();return
  }
  if(process.argv.includes('--legacy-debtors')){
   await check("document.documentElement.dataset.training==='true'")
   win.setContentSize(1672,896)
   await click('[data-nav-group=accounts] .station-toggle')
   await click('[data-nav-group=accounts] a[href$="/debtors"]')
   const rows="document.querySelectorAll('.ld-register tbody tr').length"
   const collection="JSON.parse(localStorage.getItem('practice-station')).collections.debtors"
   const record=collection+".find(d=>d.account_no==='LD-013')"
   await check(rows+"===10&&"+el('[name=accountNumber]')+".value==='LD-013'")
   await check(el('.ld-page .fh-metrics')+".innerText.includes('1,130,200.00')")
   for(const [w,h] of [[1672,896],[1366,710],[1280,720]]){
    win.setContentSize(w,h);await wait(700);await snap('legacy-'+w)
    const layout=await run("['.ld-page','.ld-scroll','.fh-fields','.fh-form'].map(s=>{const e=document.querySelector(s);return [e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight,Math.round(e.getBoundingClientRect().bottom)]})")
    console.log('Legacy layout',w,JSON.stringify(layout))
    if(layout.some(item=>item[0]>1||item[1]>1)||layout[3][2]>h-28)throw Error('Legacy layout '+w)
   }
   await click('.fh-paging [aria-label="Next page"]')
   await check(rows+'===2')
   await click('.fh-types button:last-child')
   await check(rows+'===2')
   await click('.fh-types button:first-child')
   await click('.fh-filter')
   await click('[role=menuitem]:last-child')
   await check(rows+'===0')
   await click('.fh-empty button')
   await click('.ld-account')
   await check("document.querySelectorAll('[role=dialog] [role=tab]').length===6")
   await click('[role=dialog] [role=tab]:last-child')
   await check("document.querySelector('[role=dialog]')?.innerText.includes('Fuel transaction history')")
   await click('[role=dialog] .mantine-Modal-close')
   await fill('.fh-form [name=accountNumber]',' ld-001 ')
   await fill('.fh-form [name=companyName]','Test credit customer')
   await click('.fh-form [type=submit]')
   await check("document.querySelector('.fh-error')?.textContent.includes('already in use')")
   await fill('[name=accountNumber]','LD-013')
   await fill('[name=status]','suspended')
   await fill('[name=openingBalance]','215.21')
   await fill('[name=creditLimit]','2000')
   await fill('[name=cycle]','weekly')
   await fill('.fh-form [name=name]','Demo contact')
   await fill('.fh-form [name=phone]','000000')
   await click('.fh-form [type=submit]')
   await check(record+"?.current_balance===215.21&&"+record+".status==='suspended'&&"+record+".statement_type==='weekly'")
   await click('[aria-label="Edit LD-013"]')
   await check(el('[name=openingBalance]')+".readOnly&&"+el('[name=cycle]')+".value==='weekly'")
   await fill('[name=creditLimit]','2500.74')
   await fill('[name=status]','enabled')
   await fill('.fh-form [name=phone]','')
   await click('.fh-form [type=submit]')
   await check(record+".credit_limit===2500.74&&"+record+".phone===''&&"+record+".current_balance===215.21")
   await fill('.fh-search input','Demo contact')
   await check(rows+'===1')
   await run("const makeUrl=URL.createObjectURL;URL.createObjectURL=blob=>{blob.text().then(text=>window.exportedDebtors=text);return makeUrl(blob)};HTMLAnchorElement.prototype.click=function(){if(this.download)window.debtorsFile=this.download}")
   await click('.fh-tools .ml-grid-tools button')
   await click('[role=menuitem]:last-child')
   await check("window.debtorsFile==='legacy-debtors.csv'&&window.exportedDebtors?.includes('Test credit customer')&&!window.exportedDebtors.includes('LD-001')")
   await click('[aria-label="Close LD-013"]')
   await click('[role=dialog] button:last-child.mantine-Button-root')
   await check(record+".status==='closed'&&"+record+".current_balance===215.21")
   await run("location.hash='/dashboard'");await wait(700)
   await run("location.hash='/debtors'");await check(rows+'===10')
   console.log('Legacy workflow passed')
   for(const [w,h] of [[1024,720],[390,780]]){
    win.setContentSize(w,h);await wait(900)
    await snap('legacy-'+w)
    await click('.fh-form footer button')
    await check(rows+'===10')
    await snap('legacy-list-'+w)
    await check("document.querySelector('.ld-scroll').scrollWidth<=document.querySelector('.ld-scroll').clientWidth+1")
    await click('.fh-heading button')
   }
   console.log('Completed Legacy')
   app.quit();return
  }
  if(process.argv.includes('--holders')){
   win.setContentSize(1672,896)
   await check("document.documentElement.dataset.training==='true'")
   await click('[data-nav-group=accounts] .station-toggle')
   await click('[data-nav-group=accounts] a[href$="/fuel-pos"]')
   const rows="document.querySelectorAll('.fh-list tbody tr').length"
   const records="JSON.parse(localStorage.getItem('fuelpos_accounts'))"
   await check(rows+'===4')
   await check(el('.fh-metrics')+".innerText.includes('678,200.00')")
   await check(el('.fh-form input[name=account_number]')+".value==='FP-005'")
   for(const [w,h] of [[1672,896],[1366,710]]){
    win.setContentSize(w,h);await wait(720);await snap('holders-'+w)
    const layout=await run("['.fh-page','.fh-scroll','.fh-fields','.fh-form'].map(s=>{const e=document.querySelector(s);return [e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight,Math.round(e.getBoundingClientRect().bottom)]})")
    console.log('Holders layout',w,JSON.stringify(layout))
    if(layout.some(item=>item[0]>1||item[1]>1)||layout[3][2]>h-28)throw Error('Account layout '+w)
   }
   win.setContentSize(1366,710);await wait(700)
   await fill('[name=account_name]','Test Fleet')
   await fill('[name=account_number]',' fp-001 ')
   await click('.fh-form [type=submit]')
   await check("document.querySelector('.fh-error')?.textContent.includes('already in use')")
   await fill('[name=account_number]','FP-005')
   await fill('[name=current_balance]','321.25')
   await fill('[name=contact_person]','Test operator')
   await click('.fh-form [type=submit]')
   await check(rows+'===5&&'+records+'[0].current_balance===321.25')
   await snap('holders-closed')
   await click('.fh-types button:nth-child(2)')
   await check(rows+'===2')
   await fill('.fh-search input','operator')
   await check(rows+'===1')
   await run("const makeUrl=URL.createObjectURL;URL.createObjectURL=blob=>{blob.text().then(text=>window.exportedHolders=text);return makeUrl(blob)};HTMLAnchorElement.prototype.click=function(){if(this.download)window.holdersFile=this.download}")
   await click('.fh-tools .ml-grid-tools button')
   await click('[role=menuitem]:last-child')
   await check("window.holdersFile==='fuel-pos-accounts.csv'&&window.exportedHolders?.includes('Test Fleet')&&!window.exportedHolders.includes('DHL')")
   await click('.fh-actions button')
   await fill('[name=status]','suspended')
   await click('.fh-form [type=submit]')
   await check(records+"[0].status==='suspended'&&"+records+"[0].current_balance===321.25")
   await fill('.fh-search input','')
   await click('.fh-types button:first-child')
   await click('.fh-filter')
   await click('[role=menuitem]:last-child')
   await check(rows+'===0')
   await click('.fh-empty button')
   await click('[aria-label="Edit FP-001"]')
   await snap('holders-postpaid')
   await fill('[name=credit_limit]','650000')
   await click('.fh-form [type=submit]')
   await check(records+"[1].credit_limit===650000&&"+records+"[1].current_balance===148200")
   await click('.fh-heading button')
   await fill('[name=account_type]','postpaid')
   await fill('[name=account_name]','Test Credit')
   await fill('[name=credit_limit]','25300')
   await click('.fh-form [type=submit]')
   await check(records+"[0].account_number==='FP-006'&&"+records+"[0].payment_terms_days===30&&"+records+"[0].credit_limit===25300")
   await click('[aria-label="Delete FP-006"]')
   await click('[role=dialog] button:last-child.mantine-Button-root')
   await check(rows+'===5')
   await run("location.hash='/dashboard'");await wait(600)
   await run("location.hash='/fuel-pos'")
   await check(rows+"===5&&"+el('.fh-list tbody')+".innerText.includes('Test Fleet')")
   console.log('Holders workflow passed')
   for(const [w,h] of [[1280,720],[1024,720],[390,780]]){
    win.setContentSize(w,h);await wait(850)
    await check("document.querySelector('.fh-form')?.getBoundingClientRect().bottom<="+(h-28)+"&&document.querySelector('.fh-page').scrollWidth<=document.querySelector('.fh-page').clientWidth+1")
    await snap('holders-'+w)
    await click('.fh-form footer button')
    await check(rows+'===5')
    await snap('holders-list-'+w)
    await click('.fh-heading button')
   }
   console.log('Completed Holders')
   app.quit();return
  }
  if(process.argv.includes('--data-backup')){
   win.setContentSize(1366,710)
   const attachment='ad58461f-3902-489e-a560-fc45a2340fc2'
   const db=process.argv.includes('--embedded')?'maestro-demo-attachments':'maestro-requisition-attachments'
   const documentStore=op=>wc.mainFrame.executeJavaScript(`new Promise((resolve,reject)=>{
    const db=indexedDB.open('${db}',1)
    db.onupgradeneeded=()=>db.result.createObjectStore('files')
    db.onsuccess=()=>{
     const tx=db.result.transaction('files','readwrite')
     const files=tx.objectStore('files'),id='${attachment}'
     const operation=${op}
     tx.oncomplete=()=>{db.result.close();resolve(operation.result instanceof File?operation.result.text():true)}
     tx.onabort=()=>reject(tx.error)
    }
    db.onerror=()=>reject(db.error)
   })`)
   if(!await run("document.documentElement.dataset.training==='true'"))throw Error('Expected isolated Demo')
   await documentStore("files.put(new File(['test document'],'test.pdf',{type:'application/pdf'}),id)")
   await run(`(()=>{
    if(document.documentElement.dataset.training!=='true')throw Error('Expected isolated Demo')
    const k=window.expenseKey='maestro_station_expenses_demo-lusaka'
    const demo=JSON.parse(localStorage.getItem('practice-station'))
    demo.book.events.push({id:'req1',kind:'request',date:new Date().toISOString(),attachment:'${attachment}',fileName:'test.pdf'})
    localStorage.setItem('practice-station',JSON.stringify(demo))
    localStorage.setItem(k,JSON.stringify([{reference:'EXP-12345',date:'2026-05-02',description:'Generator service',category:'Maintenance',amount:850}]))
    const url=URL.createObjectURL
    window.downloads=[]
    URL.createObjectURL=b=>{window.downloads.push(b);return url(b)}
    HTMLAnchorElement.prototype.click=function(){}
    location.hash='/settings/data-backup'
   })()`)
   await check("!!document.querySelector('.db-page')")
   await wait(800)
   await snap('backup-1366')
   const pwd='sample-recovery-123'
   const first='.db-fields > div:first-child input',second='.db-fields > div:nth-child(2) input'
   await fill(first,pwd);await fill(second,pwd)
   await click('.db-start')
   await check('window.downloads.some(b=>b.type==="application/octet-stream")')
   await documentStore('files.delete(id)')
   await run("window.savedFile=window.downloads.find(b=>b.type==='application/octet-stream');localStorage.setItem(window.expenseKey,'[]')")
   await click('[data-mode=restore]')
   const attach=async code=>run("(()=>{const d=new DataTransfer();d.items.add("+code+");const field=document.querySelector('.db-picker input');field.files=d.files;field.dispatchEvent(new Event('change',{bubbles:true}))})()")
   await attach("new File([window.savedFile],'station.maestro')")
   await fill(first,pwd)
   await click('.db-start')
   await check("!!document.querySelector('.db-preview')&&localStorage.getItem(window.expenseKey)==='[]'")
   await snap('backup-restore')
   await click('.db-safety')
   await check("!!document.querySelector('.db-confirm input')")
   await click('.db-confirm input')
   await click('.db-apply')
   await check("document.body.innerText.includes('Backup restored')&&JSON.parse(localStorage.getItem(window.expenseKey))[0].amount===850")
   if(await documentStore('files.get(id)')!=='test document')throw Error('Missing restored document')
   await click('[data-mode=migrate]')
   await click('.db-start')
   await check("document.body.innerText.includes('No changes to apply')")
   await attach("new File([JSON.stringify({station:'demo-lusaka',data:{[window.expenseKey]:[{reference:'EXP-23456',date:localStorage.getItem('maestro-locked-before-demo-lusaka')||new Date().toISOString().slice(0,10),description:'Water',category:'Utilities',amount:180}]}})],'legacy.json')")
   await click('.db-start')
   await check("!!document.querySelector('.db-safety')")
   await fill(first,pwd);await fill(second,pwd)
   await click('.db-safety')
   await click('.db-confirm input')
   await click('.db-apply')
   await check("document.body.innerText.includes('Migration complete')&&JSON.parse(localStorage.getItem(window.expenseKey)).length===2")
   await click('.db-panel button')
   await wait(2100)
   await check("document.documentElement.dataset.training==='true'&&JSON.parse(localStorage.getItem('maestro_station_expenses_demo-lusaka'))?.length===2")
   console.log('Completed Backup')
   app.quit();return
  }
  if(process.argv.includes('--expenses')){
   const key='maestro_station_expenses_demo-lusaka'
   const items=[['Generator service – monthly','Maintenance',25000],['Station electricity bill','Utilities',18400],
    ['Staff uniforms','Staff Welfare',12750],['Cleaning materials','Consumables',3200],['Water supply','Utilities',1800],
    ['Security services – weekly','Security',9600],['Office stationery','Office',2300]]
   await run(`(()=>{
    if(document.documentElement.dataset.training!=='true')throw Error('Expected isolated Demo')
    const data=${JSON.stringify(items)}.map(([description,category,amount],i)=>{
     const d=new Date()
     d.setDate(Math.max(1,d.getDate()-i*2))
     const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
     return {reference:'EXP-000'+(451-i),description,category,amount,date,recordedBy:'Demo Admin'}
    })
    localStorage.setItem('${key}',JSON.stringify(data))
    location.hash='/accounts/expenses'
   })()`)
   const rows="document.querySelectorAll('.ex-list tbody tr').length"
   const data="JSON.parse(localStorage.getItem('"+key+"'))"
   await check(rows+'===7')
   await check(el('.ex-footer strong')+".innerText.includes('73,050.00')")
   for(const [w,h] of [[1672,896],[1366,710],[1024,720],[390,780]]){
    win.setContentSize(w,h);await wait(800);await snap('expenses-'+w)
    const layout=await run("(()=>{const root=document.querySelector('.ex-page'),t=root.querySelector('.ex-scroll');return [root.scrollWidth-root.clientWidth,Math.round(root.getBoundingClientRect().bottom),t.scrollWidth-t.clientWidth,t.scrollHeight-t.clientHeight]})()")
    console.log('Expenses layout',w,JSON.stringify(layout))
    if(layout[0]>1||layout[2]>1||w>=1024&&(layout[1]>h-28||layout[3]>2))throw Error('Expense layout '+w)
   }
   win.setContentSize(1366,710);await wait(700)
   await fill('.ex-search input','utilities')
   await check(rows+"===2&&"+el('.ex-footer strong')+".innerText.includes('20,200.00')")
   await run("window.expenseFile=null;const originalUrl=URL.createObjectURL;URL.createObjectURL=blob=>{blob.text().then(text=>window.exportedExpenseRows=text);return originalUrl(blob)};HTMLAnchorElement.prototype.click=function(){if(this.download)window.expenseFile=this.download}")
   await click('.ex-tools .ml-grid-tools button')
   await click('[role=menuitem]:last-child')
   await check("window.expenseFile==='expenses.csv'")
   await check("window.exportedExpenseRows?.trim().split(String.fromCharCode(10)).length===3&&window.exportedExpenseRows.includes('Water supply')&&!window.exportedExpenseRows.includes('Generator')")
   await fill('.ex-search input','')
   await fill('.ex-footer select','5')
   await check(rows+"===5&&"+el('.ex-footer strong')+".innerText.includes('73,050.00')")
   await fill('.ex-form input','Tank service')
   await fill('.ex-form select','Maintenance')
   await fill('.ex-form input[type=number]','105.55')
   await click('.ex-submit')
   await check(data+"[0].reference==='EXP-000452'&&"+data+"[0].recordedBy==='Demo Administrator'")
   await click('[aria-label="Edit EXP-000452"]')
   await fill('.ex-form input[type=number]','206.12')
   await click('.ex-submit')
   await check(data+"[0].amount===206.12&&"+data+".length===8&&"+el('.ex-footer strong')+".innerText.includes('73,256.12')")
   await click('.ex-tabs button:nth-child(3)')
   await check(el('.ex-list')+".innerText.includes('Tank service')")
   await click('.ex-filter')
   await fill('.mantine-Popover-dropdown select','Maintenance')
   await check(rows+'===2')
   await run("location.hash='/dashboard'")
   await wait(750)
   await run("location.hash='/accounts/expenses'")
   await check(rows+'===8')
   console.log('Completed Expenses')
   app.quit();return
  }
  if(process.argv.includes('--rfid-tags')){
   win.setContentSize(1366,710)
   await run("location.hash='/management/rfid-tags'")
   const summary="Array.from(document.querySelectorAll('.rt-stat strong'),s=>s.innerText).join('/')"
   const rows="document.querySelectorAll('.rt-panel tbody tr').length"
   const commit=async()=>{await click('.rt-dialog button[type=submit]');await check("!document.querySelector('.rt-dialog')")}
   await check(summary+"==='8/8/0/5/3'")
   for(const n of ['000234','DEMO-311']){
    await click('.rt-add')
    await fill('.rt-dialog input',n)
    await fill('.rt-dialog .mantine-TextInput-root:nth-child(2) input','Spare card')
    await commit()
   }
   await check(summary+"==='10/10/0/5/5'")
   await click('[aria-label="Actions for DEMO-103"]')
   await click('[role=menuitem]:last-child')
   await fill('.rt-dialog input','Missing card')
   await commit()
   await check(summary+"==='10/9/1/5/5'")
   for(const [w,h] of [[1672,896],[1366,710],[1024,720],[390,780]]){
    win.setContentSize(w,h);await wait(800);await snap('rfid-'+w)
    const layout=await run("(()=>{const root=document.querySelector('.rt-page'),t=root.querySelector('.rt-scroll');return [root.scrollWidth-root.clientWidth,Math.round(root.getBoundingClientRect().bottom),t.scrollWidth-t.clientWidth,t.scrollHeight-t.clientHeight]})()")
    console.log('RFID layout',w,JSON.stringify(layout))
    if(layout[0]>1||layout[2]>1||w>=1024&&(layout[1]>h-28||layout[3]>2))throw Error('RFID layout '+w)
   }
   win.setContentSize(1366,710);await wait(750)
   await click('.rt-tabs button:nth-child(3)')
   await check(rows+"===1&&document.querySelector('.rt-panel tbody').innerText.includes('Oliver Tembo')")
   await click('[aria-label="Edit DEMO-103"]')
   await commit()
   await click('.rt-tabs button')
   await check(summary+"==='10/10/0/5/5'")
   await fill('.rt-search input','spare')
   await check(rows+"===2")
   await click('.rt-panel thead input')
   await check("document.querySelector('.rt-clear').innerText.includes('2 selected')")
   await click('.rt-tools .ml-grid-tools button')
   await check("document.querySelectorAll('[role=menuitem]').length===3")
   await run("document.querySelector('.rt-heading').click()")
   await fill('.rt-search input','')
   await fill('.rt-bottom select','5')
   await check(rows+"===5")
   await click('[aria-label="Edit 000234"]')
   await click('.rt-dialog input')
   await click('[role=option]')
   await commit()
   await check(summary+"==='10/10/0/6/4'")
   await fill('.rt-search input','Alex Phiri')
   await check(rows+"===1&&document.querySelector('.rt-panel td:nth-child(6)').innerText.includes(':')")
   await run("location.hash='/tag-enrollment'")
   await check("Array.from(document.querySelectorAll('.te-metric strong'),s=>s.innerText).join('/')==='1/10/6/4'")
   console.log('Completed RFID Tags')
   app.quit();return
  }
  if(process.argv.includes('--tag-enrollment')){
   await run("location.hash='/tag-enrollment'")
   const summary="Array.from(document.querySelectorAll('.te-metric strong'),s=>s.innerText).join('/')"
   const tag=el('.te-details input')+'.value'
   const rows="document.querySelectorAll('.te-register tbody .te-number').length"
   await check(summary+"==='1/8/5/3'&&"+tag+"==='DEMO-301'")
   for(const [w,h] of [[1672,896],[1366,710],[1024,720],[390,780]]){
    win.setContentSize(w,h);await wait(900)
    await snap('enrollment-'+w)
    const layout=await run("(()=>{const el=s=>document.querySelector(s),t=el('.te-register .te-scroll');return [el('.te-page').scrollWidth-el('.te-page').clientWidth,Math.round(el('.te-details').getBoundingClientRect().bottom),t.scrollWidth-t.clientWidth]})()")
    console.log('Tag Enrollment',w,JSON.stringify(layout))
    if(layout[0]>1||layout[2]>1||w>=1024&&layout[1]>h-30)throw Error('Enrollment page overflow at '+w)
   }
   win.setContentSize(1366,710);await wait(550)
   await click('.te-reader .te-outline')
   await check("document.body.innerText.includes('Demo reader responded')")
   await click('.te-reader button:last-child')
   await fill('[role=dialog] input','Station desk')
   await click('[role=dialog] button[type=submit]')
   await check(el('.te-reader dl')+".innerText.includes('Station desk')")
   await click('.te-details .te-buttons button')
   await check(tag+"===''")
   await click('.te-pending .te-green-button')
   await fill('.te-details select','operator-spare')
   await fill('.te-details label:nth-of-type(3) input','Day shift')
   await fill('.te-details textarea','Pool card')
   // Fail the first assignment after registration in the isolated practice station.
   await run(`(()=>{
     if(document.documentElement.dataset.training!=='true')throw Error('Expected Demo')
     const simulate=window.fetch
     window.fetch=async (url,options)=>{
      if(String(url).split('?')[0].endsWith('/enrollment/assign')){
       window.fetch=simulate
       return Response.json({message:'Assignment interrupted'},{status:409})
      }
      return simulate(url,options)
     }
   })()`)
   await click('.te-details .te-primary')
   await check(summary+"==='0/9/5/4'&&"+tag+"==='DEMO-301'&&"+el('.te-primary')+".innerText==='Assign Tag'&&!document.querySelector('.te-primary').disabled")
   await click('.te-details .te-primary')
   await check(summary+"==='0/9/6/3'")
   await fill('.te-search input','Alex Phiri')
   await check(rows+"===1&&"+el('.te-register tbody')+".innerText.includes('Day shift')")
   await click('.te-register .te-number')
   await check(el('.te-details textarea')+".value==='Pool card'")
   await click('.te-register .te-more')
   await click('[role=menuitem]:last-child')
   await click('[role=dialog] .mantine-Modal-body button:last-child')
   await check(summary+"==='0/9/5/4'")
   await fill('.te-search input','')
   await click('.te-tabs button:nth-child(2)')
   await check(rows+"===4")
   await click('.te-register .te-number')
   await fill('.te-details select','operator-spare')
   await click('.te-details .te-primary')
   await check(summary+"==='0/9/6/3'")
   await click('.te-pending-head button')
   await check(summary+"==='1/9/6/3'")
   await click('.te-pending .te-muted')
   await wait(2300)
   await check(summary+"==='0/9/6/3'")
   await click('.te-pending-head button')
   await fill('.te-details select','leave-unassigned')
   await click('.te-details .te-primary')
   await check(summary+"==='0/10/6/4'")
   await fill('.te-details input','demo-301')
   await check("!!document.querySelector('.te-details [role=alert]')&&document.querySelector('.te-primary').disabled")
   await click('.te-details .te-buttons button')
   await fill('.te-search input','DEMO-302')
   await check(rows+"===1")
   await click('.te-register .te-more')
   await click('[role=menuitem]:last-child')
   await click('[role=dialog] .mantine-Modal-body button:last-child')
   await check(summary+"==='0/9/6/3'")
   await click('.te-reader button:nth-child(2)')
   await click('[role=dialog] .mantine-Modal-body button:last-child')
   await check(el('.te-reader')+".innerText.includes('Register Reader')&&!document.querySelector('.te-pending-head button')")
   await click('.te-reader button')
   await fill('[role=dialog] input','Front desk')
   await click('[role=dialog] button[type=submit]')
   await check(el('.te-reader dl')+".innerText.includes('Front desk')&&!!document.querySelector('.te-pending-head button')")
   console.log('Completed Tag Enrollment')
   app.quit();return
  }
  win.setContentSize(1366,710)
  await click('.station-menu button[aria-label="Expand Accounts"]')
  if(process.argv.includes('--account-reports')){
   await click('.station-menu a[href$="/fuel-pos/accounts"]')
   await click('.acc-tabs button:last-child')
   await check("document.querySelectorAll('.ar-metrics button').length===4&&document.querySelector('.ar-trend canvas')&&document.querySelector('.ar-date').innerText.includes('Last 30 days')")
   const report=i=>click('.ar-tabs button:nth-child('+i+')')
   for(const [width,height] of [[1366,710],[1640,900],[1110,710],[390,800]]){
    win.setContentSize(width,height);await wait(600)
    await snap('report-'+width)
    const layout=await run("(()=>{const box=document.querySelector('.ar-page'),bottom=document.querySelector('.ar-bottom');return [box.scrollWidth-box.clientWidth,Math.round(bottom.getBoundingClientRect().bottom)]})()")
    console.log('Report size',width,layout)
    if(layout[0]||(width>=1110&&layout[1]>height-30))throw Error('Accounting report layout overflow at '+width)
   }
   win.setContentSize(1366,710);await wait(400)
   await click('.ar-main .ar-preview button')
   await check("document.querySelector('.ar-detail').innerText.includes('Gross Profit')")
   await snap('report-profit')
   const reportFrame=wc.mainFrame.frames[0]||wc.mainFrame
   await click('.ar-detail .ml-grid-tools button:first-of-type')
   const preview=await reportFrame.executeJavaScript("document.querySelector('dialog[open] iframe')?.srcdoc.includes('Gross Profit')")
   if(!preview)throw Error('Missing gross profit in report print preview')
   await reportFrame.executeJavaScript("document.querySelector('dialog[open]').close()")
   await wait(300)
   for(const [i,text] of [[3,'Total Equity'],[4,'Closing Cash'],[5,'Net VAT Payable'],[6,'Closing credit'],[7,'Account Activity']]){
    await report(i)
    await check("document.querySelector('.ar-detail')?.innerText.includes("+JSON.stringify(text)+")")
   }
   await check("document.querySelectorAll('.acc-reports a').length>0")
   await fill('.ar-report-filter select','Expense')
   await check("document.querySelectorAll('.ar-table tbody tr').length===1")
   await report(1)
   await click('.ar-date')
   await click('.tr-dialog nav button:first-child')
   await click('.tr-dialog footer button:last-child')
   await check("!document.querySelector('.ar-date').innerText.includes('Last 30')")
   await click('.ar-date')
   await run("Array.from(document.querySelectorAll('.tr-dialog nav button')).find(b=>b.innerText.includes('30 Days')).click()")
   await click('.tr-dialog footer button:last-child')
   await check("document.querySelector('.ar-date').innerText.includes('Last 30 days')")
   await click('.ar-metrics button:last-child')
   await check("document.querySelector('.acc-detail')?.innerText.includes('Cash & bank register')")
   console.log('Completed Accounting Reports')
   app.quit();return
  }
  if(process.argv.includes('--chart')){
   await click('.station-menu a[href$="/fuel-pos/accounts"]')
   await click('.acc-tabs button:nth-child(3)')
   await check("document.querySelectorAll('.coa-list tbody tr').length===10")
   const section=i=>click('.coa-tabs button:nth-child('+i+')')
   const submit=()=>click('.coa-form button[type=submit]')
   for(const [width,height] of [[1366,710],[1640,900],[1110,710],[390,800]]){
    win.setContentSize(width,height);await wait(500)
    await snap('chart-'+width)
    const layout=await run("(()=>{const box=document.querySelector('.coa'),grid=document.querySelector('.coa-grid');return [box.scrollWidth-box.clientWidth,grid.scrollWidth-grid.clientWidth,Math.round(document.querySelector('.coa-pager').getBoundingClientRect().bottom)]})()")
    console.log('Chart size',width,layout)
   }
   win.setContentSize(1366,710);await wait(400)
   await click('.coa-list th input')
   await check("document.querySelector('.coa-buttons').innerText.includes('Export (10)')")
   await fill('.coa-tools select','Equity')
   await check("document.querySelectorAll('.coa-list tbody tr').length===1")
   await section(2)
   await click('.coa-section .primary')
   await fill('.coa-form [name=name]','Station floats')
   await submit()
   await check("document.querySelector('.coa-grid').innerText.includes('Station floats')")
   await section(1)
   await click('.coa-buttons .primary')
   await fill('.coa-form [name=code]','1080')
   await fill('.coa-form [name=name]','Petty cash')
   await fill('.coa-form [name=group]','Station floats')
   await snap('chart-add')
   await submit()
   await check("document.querySelector('.coa-list').innerText.includes('Petty cash')")
   await section(4)
   await fill('.coa-tools input','1080')
   await click('.coa-grid tbody tr td:last-child button')
   await fill('.coa-form [name=amount]','100.00')
   await submit()
   await check("document.querySelector('.coa-grid').innerText.includes('100.00')&&document.querySelector('.coa-grid').innerText.includes('OB-')")
   await section(3)
   await click('.coa-section .primary')
   const id=await run("Array.from(document.querySelectorAll('.coa-form [name=debit] option')).find(el=>el.textContent.includes('Petty cash')).value")
   await fill('.coa-form [name=debit]','expenses')
   await fill('.coa-form [name=credit]',id)
   await fill('.coa-form [name=amount]','12.30')
   await fill('.coa-form [name=memo]','Office supplies')
   await submit()
   await check("document.querySelector('.coa-grid').innerText.includes('Office supplies')")
   await section(5)
   await fill('.coa-settings select','20')
   await click('.coa-settings button.primary')
   await click('.coa-heading div button')
   await click('.acc-tabs button:nth-child(3)')
   await check("document.querySelector('.coa-pager select').value==='20'")
   await fill('.coa-search input','petty cash')
   await check("document.querySelector('.coa-grid').innerText.includes('87.70')")
   await click('.coa-actions button')
   await fill('.coa-form [name=name]','Petty cash drawer')
   await submit()
   await check("document.querySelector('.coa-grid').innerText.includes('Petty cash drawer')")
   await click('.coa-buttons button:first-child')
   await run(`(()=>{const dt=new DataTransfer()
     dt.items.add(new File(['Code,Account Name,Type,Account Group,Status\\n1310,Furniture,Asset,Fixed Assets,Active'], 'import.csv',{type:'text/csv'}))
     const el=document.querySelector('.coa-form input[type=file]');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}))})()`)
   await check("document.querySelector('.coa-form').innerText.includes('Furniture')")
   await submit()
   await check("document.querySelector('.coa-list').innerText.includes('Furniture')")
   console.log('Completed Chart')
   app.quit();return
  }
  await click('.station-menu a[href$="/banking"]')
  await check("document.querySelectorAll('.bp-grid tbody tr').length===4")
  for(const [width,height] of [[1366,710],[1640,900],[1110,710],[390,800]]){
   win.setContentSize(width,height);await wait(490)
   await snap('banking-'+width)
   const layout=await run("(()=>{const box=document.querySelector('.bank-prep'),grid=document.querySelector('.bp-grid'),summary=document.querySelector('.bp-summary');return [box.scrollWidth-box.clientWidth,grid.scrollWidth-grid.clientWidth,Math.round(summary.getBoundingClientRect().bottom)]})()")
   console.log('Banking',width,layout)
   if(layout[0]||layout[1]||(width>=1110&&layout[2]>height-30))throw Error('Banking layout overflow at '+width)
  }
  win.setContentSize(1366,710);await wait(400)
  await check("document.querySelector('.bp-summary').innerText.includes('17,350.00')")
  await click('.bp-summary button')
  const qty=value=>'.bp-count-table input[aria-label^="'+value+' Kwacha"]'
  const countLayout=async(width,height)=>{
   win.setContentSize(width,height);await wait(500)
   const dims=await run("(()=>{const box=document.querySelector('.bank-prep'),grid=document.querySelector('.bp-count-layout');return [box.scrollWidth-box.clientWidth,grid.scrollWidth-grid.clientWidth,Math.round(grid.getBoundingClientRect().bottom)]})()")
   console.log('Count Cash',width,height,dims)
   if(dims[0]||dims[1]||(width>=1110&&dims[2]>height-30))throw Error('Cash count layout overflow at '+width)
  }
  await check("document.querySelectorAll('.bp-count-table tbody tr').length===10&&document.querySelector('.bp-reconcile .bp-primary').disabled")
  await check("document.querySelector('.bp-difference').innerText.includes('K-17,350.00')&&document.querySelector('.bp-shift-strip').innerText.includes('Tommy Banda')")
  for(const [width,height] of [[1672,893],[1366,710],[1110,710],[390,800]]){
   await countLayout(width,height)
   await snap('banking-count-'+width)
  }
  await countLayout(1366,710)
  await click('.bp-stepper button:last-child')
  await check("document.querySelector('.bp-grand b').innerText==='K0.50'&&document.querySelector('.bp-subtotal b').innerText==='0.00'")
  await countLayout(1110,710)
  await snap('banking-count-coins')
  await countLayout(1366,710)
  await click('.bp-stepper button:first-child')
  await check("document.querySelector('.bp-stepper button').disabled&&document.querySelector('.bp-grand b').innerText==='K0.00'")
  await fill(qty(500),'35')
  await check("document.querySelector('.bp-difference b').innerText==='K+150.00'")
  await fill(qty(500),'34')
  await fill(qty(50),'7')
  await check("document.querySelector('.bp-difference b').innerText==='K0.00'&&document.querySelector('.bp-reconcile').dataset.variance==='matched'")
  await snap('banking-count-matched')
  const main=process.argv.includes('--embedded')?wc.mainFrame.frames[0]:wc.mainFrame
  await click('.bp-reconcile .bp-buttons button:last-child')
  if(!await main.executeJavaScript("document.querySelector('dialog iframe')?.srcdoc.includes('17,350.00')&&document.querySelector('dialog iframe').srcdoc.includes('500 Kwacha')"))throw Error('Missing count on printout')
  await main.executeJavaScript("document.querySelector('dialog button').click()")
  await wait(450)
  await click('.bp-reconcile .bp-buttons button:first-child')
  await check("document.querySelector('.bp-grand b').innerText==='K0.00'&&document.querySelector('.bp-reconcile .bp-primary').disabled")
  await click('.bp-count-heading button')
  await check("!!document.querySelector('.bp-grid .bp-actions button:enabled')")
  await click('.bp-grid .bp-actions button:last-child')
  await click('[role=menuitem]')
  await check("!!document.querySelector('.bp-modal')")
  await click('.mantine-Modal-close')
  await fill('.bp-filters label:last-of-type select','variance')
  await click('.bp-filters button[type=submit]')
  await check("document.querySelectorAll('.bp-grid tbody tr').length===2")
  await click('.bp-grid thead input')
  await check("document.querySelector('.bp-summary').innerText.includes('+50.00')")
  await click('.bp-summary button')
  await check("!!document.querySelector('.bp-denominations')")
  await fill(qty(500),'26')
  await fill(qty(50),'5')
  await snap('banking-count')
  await click('.bp-reconcile .bp-primary')
  await fill(qty(500),'35')
  await fill(qty(100),'3')
  await click('.bp-reconcile .bp-primary')
  await check("document.querySelector('.bp-fields output')?.innerText.includes('31,050.00')")
  await fill('.bp-fields select','Zanaco')
  await fill('.bp-fields label:nth-child(3) input','Test manager')
  await snap('banking-deposit')
  await click('.bp-bottom .bp-primary')
  await check("document.querySelector('.bp-modal')?.innerText.includes('31,050.00')")
  await click('.mantine-Modal-close')
  await fill('.bp-filters label:last-of-type select','prepared')
  await click('.bp-filters button[type=submit]')
  await check("document.querySelectorAll('.bp-grid tbody input:disabled').length===2")
  console.log('Completed Banking')
  app.quit();return
 }
 if(process.argv.includes('--customers')){
  const check=async expression=>{
   for(let i=0;i<50;i++){if(await run(expression))return;await wait(150)}
   throw Error('Customers check failed '+expression+' '+await run('document.body.innerText.slice(-710)'))
  }
  const el=selector=>'document.querySelector('+JSON.stringify(selector)+')'
  const click=async selector=>{
   await check('!!'+el(selector));await run(el(selector)+'.click()');await wait(440)
  }
  const fill=async(selector,value)=>{
   await check('!!'+el(selector))
   await run("(()=>{const x="+el(selector)+";Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x),'value').set.call(x,"+JSON.stringify(value)+");x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}))})()")
   await wait(170)
  }
  const snap=async name=>{wc.invalidate();await wait(490);fs.writeFileSync(path.resolve('release',name+'.png'),(await wc.capturePage()).toPNG())}
  win.setContentSize(1366,710)
  await click('.station-menu button[aria-label="Expand Customers"]')
  await click('.station-menu a[href$="/customers/overview"]')
  await check("document.querySelectorAll('.cu-metrics button').length===9")
  await snap('customers-overview')
  await click('.cu-head .cu-primary')
  await fill('.cu-form input','Test Buyer')
  await snap('customers-create')
  await click('.cu-form button[type=submit]')
  await check("document.querySelector('.cu-detail')?.innerText.includes('Test Buyer')")
  await click('.mantine-Modal-close')
  for(const path of ['register','groups','credit','prepaid','fleet','vehicles','transactions','payments','statements','loyalty','reports']){
   await click('.station-menu a[href$="/customers/'+path+'"]')
   await check("!!document.querySelector('.cu-screen .cu-panel')")
   if(path==='register')await check("document.querySelector('.cu-table')?.innerText.includes('Test Buyer')")
   if(path==='prepaid'){
    await click('.cu-table .cu-primary')
    await fill('.cu-form input[type=number]','500')
    await fill('.cu-form .cu-wide input','test')
    await click('.cu-form button[type=submit]')
    await check("!!document.querySelector('.business-paper')")
    await snap('customers-receipt')
    await click('.mantine-Modal-close')
    await check("document.querySelector('.cu-panel')?.innerText.includes('3,000.00')")
   }
   if(path==='statements'){await click('.cu-panel .cu-primary');await check("!!document.querySelector('.business-paper')");await click('.mantine-Modal-close')}
   if(path==='reports')for(let i=0;i<16;i++){await fill('.cu-tools select',String(i));await check("!!document.querySelector('.cu-screen')")}
  }
  await click('.station-menu a[href$="/pos-terminal"]')
  await click('.cu-pos')
  await check("!!document.querySelector('.cu-results button')")
  await fill('.cu-detail input[type=search]','Grace')
  await click('.cu-results button')
  await snap('customers-pos')
  await click('.cu-detail > .cu-primary')
  await check("document.querySelector('.cu-pos')?.innerText.includes('Grace')")
  await snap('customers-cart')
  await click('.cp-ticket')
  await click('.cp-cart-switch')
  await click('.shop-product:not(:disabled)')
  await click('.cp-pay>div button:nth-child(5)')
  await click('.cp-pay>.cp-primary')
  await click('.cc-buttons .cp-primary')
  await check("document.querySelector('.sr-preview')?.innerText.includes('Grace')&&document.querySelector('.sr-preview')?.innerText.includes('Prepaid')")
  await snap('customers-sale')
  await check("(()=>{const d=JSON.parse(localStorage.getItem('practice-station')),s=d.customers.events.at(-1);return s.kind==='Sale'&&s.items.length===2&&s.balance===-300000+s.amount&&s.earned>0&&!d.events[0].selection})()")
  console.log('Completed Customers')
  app.quit();return
 }
 if(process.argv.includes('--accounting')){
  const check=async expression=>{
   for(let i=0;i<60;i++){if(await run(expression))return;await wait(200)}
   throw Error('Accounting check failed '+expression+' '+await run('document.body.innerText.slice(-720)'))
  }
  const click=async selector=>{
   const query='document.querySelector('+JSON.stringify(selector)+')'
   await check('!!'+query)
   await run(query+'.click()')
   await wait(380)
  }
  const tab=index=>click('.acc-tabs button:nth-child('+index+')')
  win.setContentSize(1366,710)
  await click('.station-menu button[aria-label="Expand Accounts"]')
  await click('.station-menu a[href$="/fuel-pos/accounts"]')
  await check("document.querySelectorAll('.acc-metric').length===4&&document.querySelectorAll('.acc-column').length===7")
  for(const [width,height] of [[1366,710],[1600,930],[1024,700],[395,800]]){
   win.setContentSize(width,height)
   await wait(600)
   wc.invalidate()
   await wait(500)
   fs.writeFileSync(path.resolve('release','accounts-'+width+'.png'),(await wc.capturePage()).toPNG())
   const size=await run("(()=>{const page=document.querySelector('.accounting');return [page.clientWidth,page.scrollWidth,document.querySelector('.acc-balances').getBoundingClientRect().bottom]})()")
   console.log('Accounting size',width,JSON.stringify(size))
   if(size[0]<size[1]-2)throw Error('Accounting overflow')
   if(width===1366&&size[2]>height)throw Error('Balance totals below the laptop viewport')
  }
  win.setContentSize(1366,710)
  await click('.acc-methods button')
  await check("document.querySelector('.acc-detail')?.innerText.includes('Sales only')&&document.querySelector('.acc-filters select')?.value==='till'")
  await tab(1)
  await click('.acc-switch button:last-child')
  await check("document.querySelectorAll('.acc-column i').length===7")
  await click('.acc-date')
  await click('.tr-dialog nav button:first-child')
  await click('.tr-dialog footer button:last-child')
  await check("document.querySelectorAll('.acc-column').length===1")
  await click('.acc-balances section:nth-child(2) button')
  await check("document.querySelector('.acc-filters select')?.value==='customers'")
  await tab(3)
  await check("document.querySelectorAll('.coa-list tbody tr').length>=10")
  await click('.coa-heading div button')
  await tab(4)
  await check("document.querySelector('.acc-detail')?.innerText.includes('Cash & bank register')")
  await tab(5)
  await check("!!document.querySelector('.acc-detail input')")
  await run(`(()=>{const input=document.querySelector('.acc-detail input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'0.01')
    input.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
  await check("!!document.querySelector('.acc-detail .acc-red')")
  await tab(6)
  await click('.ar-tabs button:last-child')
  await check("document.querySelectorAll('.acc-reports a').length>0")
  await click('.ar-home')
  await tab(3)
  await click('.coa-tabs button:last-child')
  await click('.acc-links a[href$="/fuel-pos"]')
  await check("document.body.innerText.includes('New Account')")
  console.log('Accounting overview, periods, filters, registers, reconciliation, reports and Fuel POS accounts passed')
  await run("location.hash='/dashboard'")
  await wait(500)
 }
 if(process.argv.includes('--document-design')){
  const frame=process.argv.includes('--embedded')?wc.mainFrame.frames[0]:wc.mainFrame
  const run=script=>frame.executeJavaScript(script)
  const check=async expression=>{
   for(let i=0;i<65;i++){if(await run(expression))return;await wait(200)}
   throw Error('Document Design check failed '+expression+' '+await run('document.body.innerText.slice(-550)'))
  }
  const click=async selector=>{
   const el='document.querySelector('+JSON.stringify(selector)+')'
   await check('!!'+el)
   await run(el+'.click()')
   await wait(480)
  }
  const named=async name=>{
   const btn='[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(name)+')'
   await check('!!'+btn)
   await run(btn+'.click()')
   await wait(500)
  }
  const select=async (selector,value)=>{
   await run(`(()=>{const field=document.querySelector(${JSON.stringify(selector)})
    field.value=${JSON.stringify(value)}
    field.dispatchEvent(new Event('change',{bubbles:true}))
   })()`)
   await wait(180)
  }
  const layout=name=>select('.design-selects select',name)
  const documentType=id=>select('.design-document select',id)
  const fill=async (id,value)=>{
   await run(`(()=>{const field=document.querySelectorAll('.design-fields textarea')[${id}]
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,${JSON.stringify(value)})
    field.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   await wait(200)
  }
  const shot=async name=>{
   wc.invalidate()
   await wait(1200)
   fs.writeFileSync(path.resolve('release','document-design-'+name+'.png'),(await wc.capturePage()).toPNG())
  }
  win.setContentSize(1366,710)
  await click('.station-menu button[aria-label="Expand Settings"]')
  const visibleLink=`(()=>{
   const box=document.querySelector('.station-menu').getBoundingClientRect()
   const link=document.querySelector('.station-menu a[href$="/settings/document-design"]')?.getBoundingClientRect()
   return link && link.height>0 && link.top>=box.top && link.bottom<=box.bottom
  })()`
  await check(visibleLink)
  await click('.station-menu a[href$="/settings/document-design"]')
  await check("!!document.querySelector('.design-preview .business-paper')")
  await check(visibleLink)
  await shot('a4')
  const kinds=['request','rfq','quote','order','expected','receive','invoice','return','payment','supplierStatement','customerStatement']
  await check("document.querySelector('.design-document select').options.length===12")
  for(const id of kinds){
   await documentType(id)
   await check("document.querySelector('.business-paper')?.dataset.document==="+JSON.stringify(id))
   await check("!!document.querySelector('.paper-heading h2')&&!!document.querySelector('.paper-summary')")
   if(id.endsWith('Statement'))await check("document.querySelector('.statement-lines')?.innerText.includes('Closing balance')")
  }
  await documentType('order')
  await named('Shared defaults')
  await check("document.querySelectorAll('.design-colours button').length===12&&document.querySelector('.design-selects select').options.length===7")
  const total=await run("document.querySelector('.print-totals').textContent")
  for(const name of ['Classic','Executive','Minimal','Bold','Elegant','Compact']){
   await layout(name)
   await check("document.querySelector('.business-paper')?.dataset.layout==="+JSON.stringify(name)+"&&document.querySelector('.print-totals').textContent==="+JSON.stringify(total))
   if(name==='Bold')await shot('bold')
  }
  await select('.design-selects label:last-child select','Teal')
  await check("document.querySelector('.design-colours [aria-label=Teal]')?.getAttribute('aria-pressed')==='true'")
  await select('.design-heading select','upper')
  await check("document.querySelector('.paper-heading h2').textContent==='PURCHASE ORDER'&&!!document.querySelector('.paper-sku')&&!!document.querySelector('.paper-signature')")
  await documentType('request')
  await check("document.querySelector('.paper-heading h2').textContent==='PURCHASE REQUISITION'&&document.querySelector('.paper-heading b').textContent==='PR-0001'")
  await click('.design-toggles label:first-child input')
  await click('.design-toggles label:last-child input')
  await check("!document.querySelector('.paper-sku,.paper-signature')&&document.querySelector('.business-paper').innerText.includes('Engine Oil')")
  await click('.design-colours [aria-label="Blue"]')
  await click('.design-logo input')
  await fill(0,'Sample station • Customer care')
  await fill(1,'Sample terms & conditions')
  await fill(2,'Sample purchase terms')
  await named('Save design')
  await check("!!document.querySelector('.business-paper[data-layout=Compact] .paper-details')&&!document.querySelector('.business-paper img')")
  await named('Print sample')
  await check("document.querySelector('dialog iframe')?.srcdoc.includes('Sample purchase terms')")
  await check("document.querySelector('dialog iframe').srcdoc.includes('Sample terms &amp; conditions')&&!document.querySelector('dialog iframe').srcdoc.includes('WAT-500')")
  await click('dialog button')
  await documentType('receipt')
  await fill(0,'Drive safely')
  await named('Save design')
  await check("document.querySelector('.sr-paper')?.innerText.includes('Drive safely')&&!document.querySelector('.sr-brand')")
  await named('Print sample')
  await check("document.querySelector('dialog iframe')?.srcdoc.includes('Drive safely')")
  await click('dialog button')
  await click('.design-top a')
  await check("!!document.querySelector('.station-menu a[href$=\"/settings\"][aria-current=page]')&&document.body.innerText.includes('Procurement documents, POS receipts and statements')")
  await run("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Procurement documents, POS receipts and statements')).click()")
  await check("document.querySelector('.business-paper[data-layout=Compact] .paper-footer')?.textContent==='Sample purchase terms'")
  await click('.station-menu a[href$="/dashboard"]')
  await click('[aria-label="Station settings and tools"]')
  await named('Document Design')
  await check("document.querySelector('.business-paper[data-layout=Compact] .paper-footer')?.textContent==='Sample purchase terms'")
  await check("document.querySelector('.paper-terms')?.textContent==='Sample terms & conditions'&&!document.querySelector('.paper-signature,.paper-sku')&&document.querySelector('.paper-heading h2').textContent==='PURCHASE ORDER'")
  await documentType('receipt')
  await named('Shared defaults')
  await check("document.querySelector('.sr-footer')?.textContent==='Drive safely'")
  await click('.design-logo input')
  await run(`(async()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=48
    canvas.getContext('2d').drawImage(document.querySelector('.design-logo img'),0,0,48,48)
    const data=new DataTransfer()
    data.items.add(new File([await new Promise(resolve=>canvas.toBlob(resolve))],'demo.png',{type:'image/png'}))
    const input=document.querySelector('.design-controls input[type=file]')
    input.files=data.files
    input.dispatchEvent(new Event('change',{bubbles:true}))
  })()`)
  await check("document.body.innerText.includes('Use Maestro logo')&&!!document.querySelector('.sr-brand img:only-child')")
  await shot('receipt')
  await named('Restore defaults')
  await named('Save design')
  await documentType('order')
  await check("!!document.querySelector('.business-paper[data-layout=Modern] .document-logo')&&!document.querySelector('.paper-footer')")
  await named('This document')
  await documentType('supplierStatement')
  await layout('Elegant')
  await fill(2,'Supplier statement only')
  await documentType('customerStatement')
  await check("!document.querySelector('.paper-footer')")
  await fill(2,'Customer statement only')
  await documentType('expected')
  await fill(2,'Expected delivery only')
  await documentType('receipt')
  await fill(0,'Receipt only')
  await named('Save design')
  await click('.design-top a')
  await click('.station-menu a[href$="/settings/document-design"]')
  await check("!!document.querySelector('.business-paper[data-layout=Modern]')&&!document.querySelector('.paper-footer')")
  await documentType('receipt')
  await check("document.querySelector('.sr-footer')?.textContent==='Receipt only'")
  await documentType('customerStatement')
  await check("document.querySelector('.paper-footer')?.textContent==='Customer statement only'")
  await documentType('supplierStatement')
  await check("document.querySelector('.business-paper[data-layout=Elegant] .paper-footer')?.textContent==='Supplier statement only'")
  await shot('statement')
  await named('Print sample')
  await check("document.querySelector('dialog iframe')?.srcdoc.includes('Supplier statement only')")
  await click('dialog button')
  await named('Use shared design')
  await check("!!document.querySelector('.business-paper[data-layout=Modern]')&&!document.querySelector('.paper-footer')")
  await named('Discard changes')
  await check("document.querySelector('.paper-footer')?.textContent==='Supplier statement only'")
  console.log('All 12 document types, shared settings, individual designs, both print formats and restore passed')
  if(process.argv.includes('--document-outputs')){
   await run("location.hash='/customers/statements'")
   await click('.cu-panel .cu-primary')
   await check("document.querySelector('.business-paper[data-document=customerStatement] .paper-footer')?.textContent==='Customer statement only'")
   await click('.mantine-Modal-content .cu-tools button:first-child')
   await check("document.querySelector('dialog iframe')?.srcdoc.includes('Customer statement only')")
   await click('dialog button')
   await click('.mantine-Modal-close')
   await run("location.hash='/fuel-pos/statements'")
   await check("document.querySelector('.business-paper[data-document=customerStatement] .paper-footer')?.textContent==='Customer statement only'")
   await named('Print')
   await check("document.querySelector('dialog iframe')?.srcdoc.includes('Customer statement only')")
   await click('dialog button')
   await run(`(()=>{
    const date=new Date()
    date.setMinutes(date.getMinutes()-date.getTimezoneOffset())
    localStorage.setItem('maestro_finance_demo-lusaka',JSON.stringify([{type:'Invoice',date:date.toISOString().slice(0,10),ref:'INV-DEMO',amount:10,customer:'Demo Customer'}]))
    location.hash='/reports/customer-statement'
   })()`)
   await check("!!document.querySelector('.fr-tools select[aria-label=Customer]')")
   await select('.fr-tools select[aria-label=Customer]','Demo Customer')
   await check("document.querySelector('.business-paper[data-document=customerStatement] .paper-footer')?.textContent==='Customer statement only'")
   await click('.fr-head .ml-grid-tools button')
   await check("document.querySelector('dialog iframe')?.srcdoc.includes('Customer statement only')")
   await click('dialog button')
   console.log('Customer, Fuel POS and finance register statement prints passed')
   await run("location.hash='/pos-terminal'")
   await click('.cp-ticket')
   await click('.cp-pay>div button:nth-child(2)')
   await click('.cp-pay>.cp-primary')
   await run(`(()=>{const input=document.querySelector('.cc-window fieldset label input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'DEMO123')
    input.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   await wait(300)
   await click('.cc-buttons .cp-primary')
   await check("document.querySelector('.sr-preview .sr-footer')?.textContent==='Receipt only'")
   console.log('Saved receipt design on simulated POS sale passed')
   await run("location.hash='/settings/document-design'")
   await check("!!document.querySelector('.design-document select')")
  }
  if(process.argv.includes('--request')){
   await documentType('request')
   await layout('Classic')
   await fill(1,'Procurement terms check')
   await fill(2,'Procurement footer check')
   await click('.design-toggles label:first-child input')
   await named('Save design')
  }
  await run("location.hash='/dashboard'")
  await wait(600)
 }
 if(process.argv.includes('--tank-readings')){
  const check=async expression=>{
   for(let i=0;i<50;i++){if(await run(expression))return;await wait(200)}
   throw Error('Tank readings check failed '+expression+' '+await run('document.body.innerText.slice(0,700)'))
  }
  win.setContentSize(1366,710)
  await run("location.hash='/monitoring/tanks'")
  await check("document.querySelectorAll('.tm-card').length===2")
  await run("document.querySelector('.tm-inventory .cs-toggle[aria-expanded=false]')?.click()")
  await check("document.querySelectorAll('.tm-inventory tbody tr').length===2")
  for(const [width,height] of [[1366,710],[390,760]]){
   win.setContentSize(width,height)
   await wait(950)
   const readings=await run(`[...document.querySelectorAll('.tm-card')].map((card,i)=>{
    const [h,v]=card.querySelectorAll('.tm-readings>div')
    const a=h.getBoundingClientRect(),b=v.getBoundingClientRect()
    const cells=document.querySelectorAll('.tm-inventory tbody tr')[i].cells
    const height=h.querySelector('strong').textContent,volume=v.querySelector('strong').textContent
    const match=height===cells[3].textContent+' mm'&&volume===cells[4].textContent+' L'&&card.querySelector('.tank-gauge').getAttribute('aria-label').endsWith(', '+volume)
    const paired=h.textContent.startsWith('Product Height')&&v.textContent.startsWith('Product Volume')&&a.top===b.top&&a.right<=b.left+1&&b.right<=innerWidth
    return {height,volume,match,paired}
   })`)
   console.log('Tank readings',width,JSON.stringify(readings))
   fs.writeFileSync(path.resolve('release','tank-readings-'+width+'.png'),(await wc.capturePage()).toPNG())
   if(readings.length!==2||readings.some(r=>!r.match||!r.paired))throw Error('Tank readings mismatch')
  }
  win.setContentSize(1366,710)
  await run("location.hash='/monitoring/tanks/1'")
  await check("location.hash.endsWith('/monitoring/tanks/1')&&!document.querySelector('.tm-card')&&document.body.innerText.includes('Product Volume')")
  await check(`[...document.querySelectorAll('p')].some(el=>{
    if(el.textContent!=='Product Height')return false
    const other=el.parentElement.nextElementSibling
    return other?.textContent.startsWith('Product Volume')&&el.parentElement.getBoundingClientRect().top===other.getBoundingClientRect().top
  })`)
  wc.invalidate()
  await wait(1800)
  fs.writeFileSync(path.resolve('release','tank-detail-readings.png'),(await wc.capturePage()).toPNG())
  await run("location.hash='/dashboard'")
  await wait(700)
 }
 if(process.argv.includes('--header')){
  const check=async script=>{
   for(let n=0;n<60;n++){if(await run(script))return;await wait(200)}
   throw Error('Header check failed '+script+' '+await run("document.body.innerText.slice(-330)"))
  }
  const click=async selector=>{
   const el='document.querySelector('+JSON.stringify(selector)+')'
   await check('!!'+el)
   await run(el+'.click()')
   await wait(520)
  }
  const nav=async path=>{
   await run('location.hash='+JSON.stringify(path))
   await wait(950)
   await check("document.querySelectorAll('.station-topbar').length===1")
  }
  const shot=async(name,full=false)=>{
   const stats=await run(`(()=>{
    const h=document.querySelector('.station-topbar')
    const r=h.getBoundingClientRect()
    const buttons=[...h.querySelectorAll('button')]
    const b=h.querySelector('.end-shift-button')
    const labels=buttons.map(el=>el.getAttribute('aria-label')||el.textContent)
    const clipped=buttons.some(el=>{const p=el.getBoundingClientRect();return p.x<r.left-1||p.right>r.right+1||p.y<r.top-1||p.bottom>r.bottom+1})
    const mismatch=!b||!getComputedStyle(b).backgroundImage.includes('gradient')||!h.querySelector('.station-profile')||!h.querySelector('.bo-station')||!h.querySelector('[aria-label^="Notifications"]')||!h.querySelector('[aria-label="Station settings and tools"]')||!h.querySelector('.tabler-icon-help-circle')
    return {height:r.height,width:r.width,left:r.x,labels,clipped,mismatch,scroll:document.documentElement.scrollHeight-innerHeight}
   })()`)
   console.log('Header',name,JSON.stringify(stats))
   const rect={x:Math.ceil(stats.left),y:0,width:Math.floor(stats.width),height:Math.ceil(stats.height)}
   fs.writeFileSync(path.resolve('release','header-'+name+'.png'),(await wc.capturePage(full?undefined:rect)).toPNG())
   if(stats.clipped||stats.mismatch||stats.height>65)throw Error('Header fit '+name)
  }
  win.setContentSize(1366,710)
  await wait(900)
  await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Dismiss')?.click()")
  for(const route of ['/dashboard','/inventory/product','/inventory/supplier','/monitoring/nozzles','/monitoring/tanks','/tank-stock/charts','/station-shifts','/station-shifts/manage','/attendants','/accounts/expenses','/fuel-deliveries','/reports/cash-variance','/settings/roles','/monitoring/pumps']){
   await nav(route)
   await shot(route.split('/').pop(),route==='/monitoring/pumps')
  }
  await click('.bo-station')
  await check("!!document.querySelector('.mantine-Popover-dropdown')")
  await click('.bo-station')
  await click('[aria-label="Help"]')
  await check("document.body.innerText.includes('Station help')")
  await click('[aria-label="Help"]')
  await click('[aria-label="User menu"]')
  await check("document.querySelector('.mantine-Popover-dropdown').innerText.includes('Administrator')")
  await click('[aria-label="User menu"]')
  await click('[aria-label="Station settings and tools"]')
  await check("!!document.querySelector('[aria-label=\"Search sales operations\"]')&&!!document.querySelector('[aria-label=\"Switch language\"]')&&!!document.querySelector('[title=\"Set End Shift reminder times\"]')")
  await click('.mantine-Modal-close')
  await click('.station-topbar [aria-label^="Notifications"]')
  await check("document.querySelector('.mantine-Modal-content').innerText.includes('Notifications')")
  await click('.mantine-Modal-close')
  await click('.end-shift-button')
  await check("!!document.querySelector('.es-summary')")
  await click('.es-header button')
  await click('[aria-label="Toggle navigation"]')
  await shot('collapsed')
  await click('[aria-label="Toggle navigation"]')
  for(const [width,height] of [[1672,890],[1024,680],[390,760]]){
   win.setContentSize(width,height)
   await wait(850)
   await shot('width-'+width)
  }
  win.setContentSize(1366,710)
  await nav('/pos-terminal')
  await check("!!document.querySelector('.cp.register')")
  await shot('cashier',true)
  await click('[aria-label="Toggle navigation"]')
  await check("document.querySelector('.cp-dialog').textContent.includes('Log out')")
  await click('.mantine-Modal-close')
  await click('[aria-label="User menu"]')
  await check("document.querySelector('.mantine-Popover-dropdown').innerText.includes('Cashier POS')")
  await click('[aria-label="User menu"]')
  await click('.station-topbar .end-shift-button')
  await check("document.body.innerText.includes('Settle all unpaid fuel transactions')")
  await click('.cp-ticket')
  await check("!!document.querySelector('.cp-sale .cp-scroll .cp-row')")
  await click('[aria-label="Station settings and tools"]')
  await check("document.body.innerText.includes('Hold or finish the current sale')&&!document.querySelector('[aria-label=\"Search sales operations\"]')")
  await click('.mantine-Modal-close')
  await click('.station-topbar .end-shift-button')
  await check("document.body.innerText.includes('Complete or clear the current cart first')&&!!document.querySelector('.cp-sale .cp-scroll .cp-row')")
  console.log('Cashier header protected the open sale and unpaid tickets')
  await nav('/dashboard')
 }
 if(process.argv.includes('--date-range')){
  const check=async script=>{
   for(let n=0;n<40;n++){if(await run(script))return;await wait(200)}
   throw Error('Date range check failed '+script+' '+await run("document.body.innerText.slice(-430)"))
  }
  const click=async selector=>{
   const el='document.querySelector('+JSON.stringify(selector)+')'
   await check('!!'+el)
   await run(el+'.click()')
   await wait(350)
  }
  const choose=async label=>{
   await run("[...document.querySelectorAll('.tr-grid nav button')].find(b=>b.textContent==="+JSON.stringify(label)+").click()")
   await wait(200)
  }
  const shot=async name=>{
   await wait(500)
   const box=await run(`(()=>{
    const el=document.querySelector('.tr-dialog'),r=el.getBoundingClientRect()
    return {width:r.width,height:r.height,x:r.x,y:r.y,cut:r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight,overflow:[...el.querySelectorAll('.tr-grid,.tr-calendar,.tr-grid aside,.mantine-TimePicker-input,.tr-summary,footer')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className)}
   })()`)
   console.log('Date range',name,JSON.stringify(box))
   fs.writeFileSync(path.resolve('release','date-range-'+name+'.png'),(await wc.capturePage()).toPNG())
   if(box.cut||box.width>550||box.height>340||box.overflow.length)throw Error('Date picker fit failed '+name)
  }
  win.setContentSize(1366,710)
  await run("location.hash='/reports/cash-variance'")
  await check("document.body.innerText.includes('Cash Variance Report')&&!!document.querySelector('.tr-trigger')")
  await wait(600)
  const initial=await run("document.querySelector('.tr-trigger').textContent")
  await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Dismiss')?.click()")
  await click('.tr-trigger')
  await check("document.querySelectorAll('.tr-calendar .mantine-DatePicker-month').length===1")
  await shot('initial')
  await choose('Last 7 Days')
  await click('.tr-dialog footer button:first-of-type')
  await check("!document.querySelector('.tr-dialog')&&document.querySelector('.tr-trigger').textContent==="+JSON.stringify(initial))
  await click('.tr-trigger')
  await choose('Last Month')
  await choose('Custom Range')
  const day=async number=>{
   await run("[...document.querySelectorAll('.tr-calendar .mantine-DatePicker-day:not([data-outside])')].find(b=>b.textContent==="+JSON.stringify(String(number))+").click()")
   await wait(250)
  }
  await day(12)
  await day(22)
  await shot('custom')
  await check("document.querySelectorAll('.tr-calendar [data-selected]').length===2")
  await click('.tr-dialog footer button:last-of-type')
  await check("document.querySelector('.tr-trigger').textContent.startsWith('12/')&&document.querySelector('.tr-trigger').textContent.includes('22/')")
  console.log('Applied',await run("document.querySelector('.tr-trigger').textContent"))
  await click('.tr-trigger')
  await click('.tr-grid aside input')
  await run("document.querySelector('.tr-grid aside input').focus();document.querySelector('.tr-grid aside input').dispatchEvent(new FocusEvent('focusin',{bubbles:true}))")
  await shot('time')
  console.log('Time dropdown',await run("JSON.stringify([...document.querySelectorAll('.mantine-TimePicker-dropdown')].map(el=>[el.getBoundingClientRect(),el.querySelectorAll('button').length]))"))
  await check("!!document.querySelector('.tr-dialog .mantine-TimePicker-dropdown')")
  await run(`[...document.querySelectorAll('.mantine-TimePicker-dropdown button')].find(b=>b.textContent==='08').click()`)
  await check("document.querySelector('.tr-summary').textContent.includes('08:00 AM')")
  await click('.tr-dialog footer button:last-of-type')
  await check("document.querySelector('.tr-trigger').textContent.includes('08:00 AM')")
  await click('.tr-trigger')
  await choose('Today')
  await click('.tr-dialog footer button:last-of-type')
  await check("document.querySelector('.tr-trigger').textContent==="+JSON.stringify(initial))
  await run("location.hash='/reports/payment-summary?source=local'")
  await wait(1400)
  await click('.tr-trigger')
  await check("!!document.querySelector('.tr-grid[data-dates-only=true]')&&!document.querySelector('.tr-grid aside')")
  await shot('dates')
  await click('.tr-dialog footer button:first-of-type')
  await run("location.hash='/reports/live-transactions'")
  await check("!!document.querySelector('.lt-tools')")
  await run("[...document.querySelectorAll('.lt-tools button')].find(b=>b.textContent==='Custom Range').click()")
  await check("!!document.querySelector('.tr-grid')")
  await shot('live')
  await choose('Yesterday')
  await click('.tr-dialog footer button:last-of-type')
  await check("!document.querySelector('.tr-dialog')")
 }
 if(process.argv.includes('--pump-fit')){
  const click=async selector=>{
   await run('document.querySelector('+JSON.stringify(selector)+').click()')
   await wait(450)
  }
  await click('.station-menu a[href$="/monitoring/pumps"]')
  for(let i=0;i<55;i++){
   if(await run("document.querySelectorAll('.ps-grid .ps-card').length===6"))break
   await wait(200)
  }
  const failures=[]
  const shot=async(name,width,height,count=6)=>{
   win.setContentSize(width,height)
   await wait(1400)
   const stats=await run(`(()=>{
    const page=document.querySelector('.ps-page'), doc=document.documentElement
    const rect=el=>el.getBoundingClientRect()
    const cards=page.querySelectorAll('.ps-grid .ps-card')
    const overflow=[...page.querySelectorAll('.ps-heading,.ps-actions,.ps-metric,.ps-grid,.ps-card,.ps-details,.ps-readings,.ps-board,.ps-board nav,.ps-bottom,.ps-filters,.ps-toolbar,.ps-sale')].filter(el=>el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2).map(el=>el.className)
    const end=Math.max(...[...page.children].map(el=>rect(el).bottom))
    for(const card of cards)for(const element of card.querySelectorAll('.ps-readings b,.ps-dial strong,.ps-sale span,footer,.ps-row button')){
     const r=rect(element), bounds=rect(card)
     if(r.width<1||r.height<1||r.bottom>bounds.bottom+1||r.top<bounds.top-1||r.right>bounds.right+1||r.left<bounds.left-1)
      overflow.push([element.textContent,r.x,r.y,r.width,r.height])
    }
    return {count:cards.length,x:doc.scrollWidth-innerWidth,y:doc.scrollHeight-innerHeight,space:Math.round(innerHeight-end),overflow,heights:[...page.children].map(el=>Math.round(rect(el).height))}
   })()`)
   console.log('Pump fit',name,JSON.stringify(stats))
   if(stats.x>0||stats.y>0||stats.space<30||stats.count!==count||stats.overflow.length)failures.push(name)
   fs.writeFileSync(path.resolve('release','pump-fit-'+name+'.png'),(await wc.capturePage()).toPNG())
  }
  await shot('laptop',1366,710)
  await shot('wide',1672,890)
  await shot('short',1280,640)
  await shot('narrow',1024,680)
  await click('.ps-page [aria-label="List view"]')
  await shot('list',1366,710)
  await click('.ps-page [aria-label="Grid view"]')
  for(const [section,body] of [['first','.ps-report table'],['last','.ps-report .ps-ring']]){
   await click('.ps-bottom > :'+section+'-child .ps-detail')
   if(!await run('!!document.querySelector('+JSON.stringify(body)+')'))throw Error('Missing pump detail '+body)
   await click('.mantine-Modal-close')
  }
  await click('.ps-toolbar nav button:nth-child(4)')
  if(!await run("document.querySelector('.ps-board').textContent.includes('No matching pumps')"))throw Error('Offline filter failed')
  await click('.ps-toolbar nav button:first-child')
  // Simulate dispensing on both grid rows in this isolated training window.
  await run(`(()=>{
    const demoFetch=window.fetch
    window.fetch=async(input,opts)=>{
     const response=await demoFetch(input,opts)
     if(!new URL(input.url??input,'https://demo.invalid').pathname.endsWith('/pts/pumps'))return response
     const body=await response.json()
     for(const p of body.pumps){
      if(p.number!==1&&p.number!==5)continue
      p.state='Fueling'
      p.status='fueling'
      p.currentTransaction={volume:21,amount:741.81,fuelType:p.fuelGrade,flowRate:10,attendant:'Tendai Zulu',vehicle:'ABC 1234',targetVolume:p.number===1?50:undefined,startTime:new Date(Date.now()-46000).toISOString()}
     }
     body.data=body.pumps
     return Response.json(body)
    }
   })()`)
  await click('.ps-refresh')
  for(let i=0;i<40;i++){
   if(await run("document.querySelectorAll('.ps-card.fueling').length===2"))break
   await wait(250)
  }
  if(!await run("document.querySelectorAll('.ps-card.fueling').length===2"))throw Error('Demo dispensing fixture failed')
  await shot('dispensing',1366,710)
  await shot('dispensing-wide',1672,890)
  await shot('dispensing-short',1280,640)
  await shot('dispensing-narrow',1024,680)
  await click('.ps-page [aria-label="List view"]')
  await shot('dispensing-list',1366,710)
  if(failures.length)throw Error('Pump fit failed at '+failures.join(', '))
 }
 if(process.argv.includes('--sidebar')){
  const shot=async(name,width,height)=>{
   win.setContentSize(width,height)
   await wait(1800)
   const nav=await run(`(()=>{
    const menu=document.querySelector('.station-menu')
    menu.getAnimations({subtree:true}).forEach(a=>{if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish()})
    const icons=[...menu.querySelectorAll('.station-symbol')]
    const cut=[...menu.querySelectorAll('span,h2')].filter(p=>p.clientWidth && p.scrollWidth>p.clientWidth+1).map(p=>p.textContent)
    const wrapped=[...menu.querySelectorAll('.station-row span')].filter(el=>el.clientHeight>parseFloat(getComputedStyle(el).lineHeight)+2).map(el=>el.textContent)
    const sections=[...menu.querySelectorAll('h2')].map(h=>h.textContent)
    const scroll=menu.scrollHeight-menu.clientHeight
    const expanded=!!menu.querySelector('[data-open]')
    const width=menu.closest('.fc-nav,.theme-sidebar-dark').getBoundingClientRect().right
    const selected=menu.querySelector('.nav-current,[data-nav-active]')
    const active=selected && [selected.textContent,getComputedStyle(selected).color,getComputedStyle(selected).backgroundColor]
    return {width:Math.ceil(width),cut,active,scroll,expanded,wrapped,sections,count:icons.length,invalid:icons.some(icon=>icon.getBoundingClientRect().width<20||icon.getAttribute('aria-hidden')!=='true'||!icon.querySelector('path'))}
   })()`)
   console.log('Sidebar',name,JSON.stringify(nav))
   if(nav.invalid||nav.count!==18)throw Error('Missing sidebar icons')
   if(nav.sections.join('|')!=='Operations|Stock & Procurement|Fuel Management|Finance & Reports|System')throw Error('Unexpected sidebar sections')
   if(nav.cut.length)throw Error('Clipped sidebar labels '+nav.cut.join(', '))
   wc.invalidate()
   await wait(450)
   fs.writeFileSync(path.resolve('release','sidebar-'+name+'.png'),(await wc.capturePage({x:0,y:0,width:nav.width+1,height})).toPNG())
   if(!nav.expanded&&width>768&&height>=710&&(nav.scroll>1||nav.wrapped.length))throw Error('Sidebar does not fit '+name)
  }
  const click=async selector=>{
   await run('document.querySelector('+JSON.stringify(selector)+').click()')
   await wait(750)
  }
  await shot('light',1366,710)
  await click('button[aria-label="Toggle Sidebar Theme"]')
  await shot('dark',1366,710)
  await click('button[aria-label="Toggle Sidebar Theme"]')
  await shot('large',1672,890)
  await click('.station-menu button[aria-label="Expand Reports"]')
  await shot('reports',1672,890)
  await click('.station-menu button[aria-label="Collapse Reports"]')
  await click('.station-menu button[aria-label="Expand Procurement"]')
  const procurement=await run(`[...document.querySelectorAll('.station-menu .station-child-icon')].filter(el=>el.getBoundingClientRect().height>0&&el.closest('a')?.href.includes('inventory/')).map(el=>el.innerHTML)`)
  if(new Set(procurement).size!==10)throw Error('Expected 10 distinct procurement icons, got '+new Set(procurement).size)
  await click('.station-menu a[href$="/inventory/quote"]')
  await shot('procurement',1366,830)
  await click('.station-menu a[href$="/monitoring/pumps"]')
  await shot('pumps',1366,710)
  await click('.station-menu a[href$="/monitoring/nozzles"]')
  await shot('monitoring',1366,710)
  await click('.station-menu a[href$="/settings"]')
  await shot('settings',1366,710)
  await click('.station-menu a[href$="/dashboard"]')
  await shot('compact',1160,710)
  win.setContentSize(390,760)
  await wait(800)
  await click('[aria-label="Toggle navigation"]')
  await shot('mobile',390,760)
  await click('.station-menu a[href$="/monitoring/nozzles"]')
  if(!await run("document.querySelector('.station-sidebar').getBoundingClientRect().right<=1"))throw Error('Menu did not close')
  win.setContentSize(1366,710)
  await wait(700)
  await click('.station-menu a[href$="/dashboard"]')
  await wait(800)
 }
 if(process.argv.includes('--overview')){
  const check=async script=>{
   for(let n=0;n<60;n++){if(await run(script))return;await wait(200)}
   throw Error('Dashboard check failed '+script+' '+await run("document.body.innerText.slice(-550)"))
  }
  const shot=async(width,height)=>{
   win.setContentSize(width,height)
   await wait(3200)
   const sizes=await run(`JSON.stringify([...document.querySelectorAll('.business-overview,.bo-toolbar,.bo-panel,.bo-products,.bo-legend,.bo-actions,.bo-actions button,.bo-alerts,.bo-list,.station-menu,.bo-ring b,.bo-totals strong,.bo-pumps')].map(el=>[el.className||el.tagName,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]).filter(e=>e[1]>1||e[2]>1))`)
   console.log('Dashboard fit',width,height,sizes)
   fs.writeFileSync(path.resolve('release','overview-'+width+'.png'),(await wc.capturePage()).toPNG())
  }
  const click=async selector=>{
   await check('!!document.querySelector('+JSON.stringify(selector)+')')
   await run('document.querySelector('+JSON.stringify(selector)+').click()')
   await wait(420)
  }
  await check("document.querySelectorAll('.bo-pumps>div').length===6&&document.querySelectorAll('.bo-activity-panel .bo-list>div').length===4")
  await shot(1672,890)
  await shot(1366,710)
  await shot(390,760)
  win.setContentSize(1366,710)
  await wait(1000)
  await click('.bo-presets button:first-child')
  await check("document.querySelector('.bo-presets button:first-child').getAttribute('aria-pressed')==='true'")
  await click('.bo-presets button:last-child')
  await check("document.querySelector('.bo-presets button:last-child').getAttribute('aria-pressed')==='true'")
  await click('.bo-date')
  await check("document.querySelectorAll('.bo-date-form input').length===2")
  for(const index of [0,1]){
   await run(`(()=>{const field=document.querySelectorAll('.bo-date-form input')[${index}]
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'2020-05-01')
    field.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   await wait(320)
  }
  await check("[...document.querySelectorAll('.bo-date-form input')].every(field=>field.value==='2020-05-01'&&field.validity.valid)")
  await click('.bo-date-form button')
  await check("document.querySelector('.bo-date').innerText.includes('2020')")
  await check("!document.querySelector('.bo-date-form')&&document.querySelector('.bo-products-panel').innerText.includes('No sales')")
  await click('.bo-presets button:nth-child(2)')
  await check("!!document.querySelector('.bo-products table')")
  await click('.bo-customize')
  await click('.mantine-Modal-content .mantine-Checkbox-input')
  await check("!document.querySelector('.bo-trend')")
  await click('.mantine-Modal-content .mantine-Checkbox-input')
  await click('.mantine-Modal-content .mantine-Button-root:last-child')
  await click('.bo-view')
  await check("document.querySelectorAll('.bo-expanded time').length>4")
  await click('.mantine-Modal-close')
  await check("document.querySelector('.station-menu').innerText.includes('Cashier POS')")
  await click('[aria-label="Station settings and tools"]')
  await check("!!document.querySelector('input[aria-label=\"Search sales operations\"]')")
  await click('.mantine-Modal-close')
  await click('.bo-actions button:nth-child(2)')
  await check("!!document.querySelector('.sh-modal .sh-layout')")
  await click('.sh-modal .mantine-Modal-close')
  await click('.end-shift-button')
  await check("!!document.querySelector('.es-summary')")
  await click('.es-header button')
  await click('.bo-actions button:last-child')
  await check("!!document.querySelector('.cal-result')")
  console.log('Dashboard workflow passed')
 }
 if(process.argv.includes('--end-shift')){
  const check=async expression=>{
   for(let i=0;i<55;i++){if(await run(expression))return;await wait(240)}
   throw Error('End shift check failed '+expression+' '+await run("document.querySelector('.es-shell')?.innerText||document.body.innerText.slice(0,400)"))
  }
  const click=async selector=>{
   await check('!!document.querySelector('+JSON.stringify(selector+':enabled')+')')
   await run('document.querySelector('+JSON.stringify(selector)+').click()')
   await wait(400)
  }
  const enter=async(label,value)=>run(`(()=>{
    const field=document.querySelector('.es-dips [aria-label="${label}"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,${JSON.stringify(value)})
    field.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
  const shot=async stage=>{
   await wait(1300)
   const fit=await run(`(()=>{
    const body=document.querySelector('.es-main'), footer=document.querySelector('.es-footer')
    const table=document.querySelector('.es-table-wrap')
    return [body.scrollHeight-body.clientHeight,body.scrollWidth-body.clientWidth,
      table?table.scrollWidth-table.clientWidth:0,Math.round(innerHeight-footer.getBoundingClientRect().bottom)]
   })()`)
   console.log('End shift',stage,fit)
   fs.writeFileSync(path.resolve('release','end-shift-'+stage+'.png'),(await wc.capturePage()).toPNG())
   if(fit.some((n,i)=>i===3?n<0:n>1))throw Error('End shift overflow '+stage+' '+fit)
  }
  win.setContentSize(1366,720)
  await click('.end-shift-button')
  await check("document.querySelector('.es-main')?.innerText.includes('unpaid fuel tickets')&&document.querySelector('.es-next').disabled")
  await run("(()=>{const d=JSON.parse(localStorage.getItem('practice-station'));d.fuel.forEach(f=>f.paid=true);localStorage.setItem('practice-station',JSON.stringify(d))})()")
  await click('.es-refresh')
  await check("!!document.querySelector('.es-next:enabled')")
  await shot('summary')
  await click('.es-next')
  await check("document.querySelectorAll('.es-pumps input[readonly]').length===6")
  await shot('pumps')
  await click('.es-next')
  await check("document.querySelectorAll('.es-dips tbody tr').length===2&&document.querySelector('.es-next').disabled")
  await check("document.querySelector('.es-atg-title').colSpan===2&&document.querySelectorAll('.es-dips tbody tr:first-child>*').length===10")
  await check(`(()=>{
   const columns=document.querySelector('.es-dips tbody tr').cells
   const litres=JSON.parse(localStorage.getItem('practice-station')).tanks.Diesel
   const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
   return columns[1].innerText.includes('13,200.00')&&columns[2].innerText==='1,650'
      &&columns[5].innerText===fmt(litres/8)&&columns[6].innerText===fmt(litres)
  })()`)
  win.setContentSize(1672,894)
  await enter('Tank 1 dip','1530')
  await enter('Tank 1 remarks','Dip checked')
  await check("document.querySelector('.es-dips tbody tr').cells[4].innerText==='12,240.00'&&document.querySelector('.es-note').innerText.includes('Tank 2')")
  await run("document.querySelector('.es-dips [aria-label=\"Tank 1 dip\"]').focus()")
  await shot('tank-readings')
  win.setContentSize(1366,720)
  await enter('Tank 1 remarks','')
  await enter('Tank 1 dip','1420')
  await enter('Tank 2 dip','1190')
  await check("document.querySelector('.es-dips').innerText.includes('11,360.00')&&document.querySelector('.es-next').disabled")
  await shot('dips')
  await enter('Tank 1 remarks','Dip checked')
  await enter('Tank 2 remarks','Stock verified')
  await click('.es-next')
  await check("document.querySelector('.es-review')?.innerText.includes('11,360.00 L')&&document.querySelector('.es-review').innerText.includes('9,520.00 L')")
  await check("document.querySelector('.es-stats').innerText.includes('0.00 L')")
  console.log('Review stats',await run("document.querySelector('.es-stats').innerText"))
  await shot('review')
  await click('.es-back')
  await click('.es-refresh')
  await check("document.querySelector('.es-dips [aria-label=\"Tank 1 dip\"]')?.value==='1,420'&&!!document.querySelector('.es-next:enabled')")
  await click('.es-next')
  await check("!!document.querySelector('.es-review')")
  await check("document.documentElement.dataset.training==='true'&&JSON.parse(localStorage.getItem('practice-station')).shifts.length===1")
  await click('.es-next')
  await check(`(()=>{
   const d=JSON.parse(localStorage.getItem('practice-station'))
   const tanks=d.history?.[0]?.snapshot.tanks
   return d.shifts.length===2&&d.shifts[0].id==='002'&&!d.shifts[0].closed&&d.shifts[1].closed===d.shifts[0].start_datetime
     &&tanks?.[0].litres===11360&&tanks[1].litres===9520&&tanks[0].remarks==='Dip checked'
  })()`)
  console.log('End shift checks passed')
 }
 if(process.argv.includes('--attendant-report')){
  const check=async script=>{
   for(let n=0;n<60;n++){if(await run(script))return;await wait(230)}
   throw Error('Report check failed '+script+' '+await run('document.body.innerText.slice(-420)'))
  }
  const shot=async(width,height)=>{
   win.setContentSize(width,height)
   await wait(2700)
   console.log('Report fit',width,await run("JSON.stringify([document.querySelector('.as-table').scrollWidth-document.querySelector('.as-table').clientWidth,innerHeight-document.querySelector('.att-sales footer').getBoundingClientRect().bottom])"))
   fs.writeFileSync(path.resolve('release','attendant-report-'+width+'.png'),(await wc.capturePage()).resize({width:1100}).toPNG())
  }
  const click=async selector=>{await run('document.querySelector('+JSON.stringify(selector)+').click()');await wait(420)}
  await run("location.hash='/management/rfid-transactions'")
  await check("!!document.querySelector('.att-sales footer')")
  await check("Array.from(document.links).some(a=>a.getAttribute('href').includes('/reports/attendant-transactions'))&&!Array.from(document.links).some(a=>a.getAttribute('href').includes('/management/rfid-transactions'))")
  await shot(1672,900)
  await shot(1366,720)
  const first=await run("document.querySelector('.as-table tbody td').textContent")
  await click('.as-tools div:nth-child(2) button:nth-child(2)')
  await check("document.querySelector('.as-table tbody td').textContent!=="+JSON.stringify(first))
  await click('.att-sales footer button:nth-child(4)')
  await check("document.querySelector('.att-sales footer').innerText.includes('7 –')")
  await click('.as-tools div:first-child button:nth-child(2)')
  await check("document.querySelector('.att-sales footer').innerText.includes('1 –')&&document.querySelectorAll('.as-tag').length===6")
  await run("(()=>{const el=document.querySelector('.as-search input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'DEMO-101');el.dispatchEvent(new Event('input',{bubbles:true}))})()")
  await check("document.querySelectorAll('.as-tag').length>0&&[...document.querySelectorAll('.as-tag')].every(el=>el.textContent==='DEMO-101')")
  await click('.att-sales .ml-grid-tools button')
  await check("document.body.innerText.includes('Excel')&&document.body.innerText.includes('CSV')&&document.body.innerText.includes('PDF')")
  console.log('Attendant report checks passed')
 }
 if(process.argv.includes('--calibration')){
  const check=async script=>{
   for(let n=0;n<50;n++){if(await run(script))return;await wait(220)}
   throw Error('Calibration check failed '+script+' '+await run('document.body.innerText.slice(-460)'))
  }
  const capture=async file=>{
   await wait(1700)
   fs.writeFileSync(path.resolve('release',file),(await wc.capturePage()).resize({width:1000}).toPNG())
  }
  const route=async page=>{await run("location.hash='/tank-stock/"+page+"'");await wait(800)}
  const click=async name=>{
   const el="[...document.querySelectorAll('.cal button')].find(b=>b.innerText.trim()==="+JSON.stringify(name)+"&&!b.disabled)"
   await check('!!'+el)
   await run(el+'.click()')
   await wait(450)
  }
  await route('charts')
  await check("!!document.querySelector('.cal-stats')")
  await capture('strapping.png')
  await click('Add Strapping Table')
  await check("!!document.querySelector('.cal-editor')")
  await check("!!document.querySelector('.cal-editor input[aria-label=\"Capacity (L)\"]:read-write')")
  await capture('add-strapping.png')
  console.log('Chart form vertical overflow',await run("document.querySelector('.cal-editor main').scrollHeight-document.querySelector('.cal-editor main').clientHeight"))
  const enter=async(selector,value)=>run(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  for(const [key,value] of Object.entries({'Dip 1':'500','Volume 1':'4650','Dip 2':'600','Volume 2':'6100'}))await enter('.cal-editor input[aria-label="'+key+'"]',value)
  const capacity='.cal-editor input[aria-label="Capacity (L)"]'
  await enter(capacity,'6000')
  await click('Validate Table')
  await check("document.querySelector('.cal-editor .cal-error')?.innerText.includes('capacity')")
  await enter(capacity,'25,000')
  await run("document.querySelector('.cal-check input').click()")
  await click('Validate Table')
  await check("document.querySelector('.cal-editor .cal-ok')?.innerText.includes('25,000 L')")
  await capture('manual-capacity.png')
  await click('Save Draft')
  await check("!document.querySelector('.cal-editor')&&document.body.innerText.includes('Draft')")
  await check("document.querySelector('.cal table').innerText.includes('20,000.00 L')")
  await click('Edit draft')
  await check("document.querySelector('.cal-editor input[aria-label=\"Capacity (L)\"]')?.value==='25000'")
  await click('Cancel')
  await run("window.confirm=()=>true")
  await click('Approve')
  await click('Activate')
  await check("document.querySelector('.cal table').innerText.includes('25,000.00 L')")
  await route('manual')
  await check("!!document.querySelector('.cal-result')")
  await enter('.cal-fields input[type=number]','550')
  await enter('.cal-fields textarea','Verified')
  await check("document.querySelector('.cal-result').innerText.includes('5,375')")
  await capture('manual-dip.png')
  await click('Save Dip')
  await route('history')
  await check("document.querySelector('.cal table')?.innerText.includes('5375')")
  await click('Approve variance')
  await route('reconciliation')
  await check("document.querySelectorAll('.cal select[aria-label=Report] option').length===7")
  console.log('Calibration workflow passed')
 }
 if(process.argv.includes('--attendants')){
  await run("location.hash='/attendants'")
  const click=async selector=>{
   for(let i=0;i<45;i++){
    if(await run(`!!document.querySelector('${selector}')`)){
     await run(`document.querySelector('${selector}').click()`)
     await wait(450)
     return
    }
    await wait(250)
   }
   throw Error('Missing '+selector)
  }
  const enter=(name,value)=>run(`(()=>{
   const el=document.querySelector('.at-form [name="${name}"]')
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'${value}')
   el.dispatchEvent(new Event('input',{bubbles:true}))
  })()`)
  const capture=async file=>fs.writeFileSync(path.resolve('release',file),(await wc.capturePage()).resize({width:1000}).toPNG())
  await click('.at-new')
  await enter('full_name','Tommy K')
  await enter('profile_notes','Morning team')
  await click('.at-modes input[value="scan"]')
  await wait(800)
  await run("(()=>{const s=document.querySelector('.at-form select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
  for(const [width,height] of [[1366,720],[1536,1024]]){
   win.setContentSize(width,height)
   await wait(600)
   console.log('Attendant fit',width,await run("JSON.stringify([...document.querySelectorAll('.at-modal,.at-form')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
   await capture(width===1366?'attendant-laptop.png':'attendant-create.png')
  }
  await click('.at-form button[type=submit]')
  await wait(1000)
  console.log('Scan',await run("document.body.innerText.slice(-480)"))
  if(!await run("document.body.innerText.includes('Tommy K')&&!document.querySelector('.at-form')&&!document.body.innerText.includes('Invalid Date')"))throw Error('Scan failed')
  await click('.at-new')
  await enter('full_name','Second Test')
  await click('.at-form .mantine-Select-input')
  await click('.mantine-Select-option')
  await click('.at-form button[type=submit]')
  await wait(800)
  console.log('Existing tag',await run("document.body.innerText.slice(-320)"))
  if(!await run("document.body.innerText.includes('Second Test')&&!document.querySelector('.at-form')"))throw Error('Existing tag assignment failed')
  await click('[aria-label="Edit Tommy K"]')
  if(!await run("document.querySelector('.at-form [name=profile_notes]').value==='Morning team'"))throw Error('Missing notes')
  await click('.at-switch input')
  await click('.at-form button[type=submit]')
  await wait(800)
  if(!await run("!document.querySelector('.at-form') && /inactive/i.test([...document.querySelectorAll('.at-person')].find(el=>el.textContent.includes('Tommy K')).closest('tr').innerText)"))throw Error('Tag deactivation failed')
  await click('.at-new')
  await enter('full_name','Manual Test')
  await click('.at-modes input[value="manual"]')
  await enter('tag_number','00FA333')
  await click('.at-form button[type=submit]')
  await wait(800)
  if(!await run("document.body.innerText.includes('00FA333')&&!document.querySelector('.at-form')"))throw Error('Manual tag failed')
  console.log('Edit, deactivation and manual enrollment passed')
  win.setContentSize(1366,720)
  await wait(600)
  console.log('Roster',await run("document.querySelector('.at-stats').innerText+' overflow '+(document.querySelector('.at-results').scrollWidth-document.querySelector('.at-results').clientWidth)"))
  await capture('attendant-list.png')
  await click('.at-footer button[aria-label="2"] , .at-footer button:nth-child(4)')
  await run("const statusFilter=document.querySelector('.at-filters select[aria-label=\"All Statuses\"]');statusFilter.value='Inactive';statusFilter.dispatchEvent(new Event('change',{bubbles:true}))")
  await wait(450)
  if(!await run("document.querySelector('.at-results').innerText.includes('Tommy K')&&!document.querySelector('.at-results').innerText.includes('Manual Test')"))throw Error('Access filter failed')
 }
 if(process.argv.includes('--supplier')){
  await run("location.hash='/inventory/supplier'")
  async function click(selector){
   for(let i=0;i<60;i++){
    if(await run(`!!document.querySelector('${selector}')`)){
     await run(`document.querySelector('${selector}').click()`)
     await wait(550)
     return
    }
    await wait(200)
   }
   throw Error('Missing '+selector)
  }
  await click('.ic-add')
  await wait(1200)
  const capture=async file=>fs.writeFileSync(path.resolve('release',file),(await wc.capturePage()).resize({width:file.includes('mobile')?390:1000}).toPNG())
  await capture('supplier-check.png')
  for(const [width,height] of [[1366,768],[1280,720],[1024,600],[820,700]]){
   win.setContentSize(width,height)
   await wait(400)
   console.log('Supplier fit',width,height,await run(`JSON.stringify([...document.querySelectorAll('.sp-modal,.supplier-form,.sp-fields')].map(e=>[e.clientWidth,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]))`))
   if(width===1280)await capture('supplier-laptop.png')
  }
  win.setContentSize(1366,768)
  await wait(500)
  const values={name:'Test Fuels',code:'SUP-008',category:'Fuel Supplier',contact:'Demo Buyer',phone:'01000',
   address:'Test Street',email:'test@example.com',terms:'30 Days',tpin:'00123',bank:'Zanaco',accountNumber:'001002',accountName:'Test Fuels'}
  await run(`Object.entries(${JSON.stringify(values)}).forEach(([key,value])=>document.querySelector('.sp-form').elements.namedItem(key).value=value)`)
  await click('.sp-form [type=submit]')
  await click('.records article button')
  const saved=await run("Object.fromEntries(new FormData(document.querySelector('.sp-form')))")
  require('node:assert/strict').deepEqual(saved,values)
  await click('.sp-switch input')
  await click('.sp-form [type=submit]')
  await click('.ic-bar button:last-child')
  await click('.sp-name')
  if(await run("document.querySelector('.sp-switch input').checked"))throw Error('Inactive status was not saved')
  win.setContentSize(390,760)
  await wait(650)
  console.log('Supplier saved, reopened and deactivated. Mobile overflow',await run("JSON.stringify([...document.querySelectorAll('.sp-modal,.supplier-form,.sp-fields')].map(e=>[e.clientWidth,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]))"))
  await capture('supplier-mobile.png')
  if(process.argv.includes('--request')){
   if(process.argv.includes('--rfq')){
    await click('.sp-switch input')
    await click('.sp-form [type=submit]')
   }else await click('.sp-close')
   win.setContentSize(1500,990)
   await run("location.hash='/inventory/request'")
   await wait(1200)
   await click('.ic-add')
   await click('.pr-items h3 button:last-child')
   await run(`(()=>{
    const form=document.querySelector('.pr-form')
    form.elements.namedItem('ref').value='Shop stock refill'
    const transfer=new DataTransfer()
    transfer.items.add(new File(['%PDF-1.4'],'order.pdf',{type:'application/pdf'}))
    const picker=form.querySelector('[type=file]')
    picker.files=transfer.files
    picker.dispatchEvent(new Event('change',{bubbles:true}))
    document.querySelectorAll('.pr-line:not(.pr-labels)').forEach((row,i)=>{
     const select=row.querySelector('select')
     select.selectedIndex=i+1
     select.dispatchEvent(new Event('change',{bubbles:true}))
     const qty=row.querySelector('input')
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(qty,String(10+i))
     qty.dispatchEvent(new Event('input',{bubbles:true}))
    })
   })()`)
   await wait(700)
   await capture('supplier-request.png')
   await click('.pr-form button[type=submit]')
   await wait(1100)
   console.log('Request',await run("document.body.innerText.slice(-230)"))
   await click('.pr-list td button')
   if(!await run("document.querySelectorAll('.pr-paper tbody tr').length===2 && document.querySelector('.pr-form').innerText.includes('Print PR')"))throw Error('Missing PR document or print action')
   if(!await run("document.querySelector('.pr-paper .print-footer').innerText.includes('Demo document.')"))throw Error('Missing Demo document label')
   if(process.argv.includes('--document-design')&&!await run("document.querySelector('.pr-paper[data-layout=Classic] .paper-footer')?.textContent==='Procurement footer check'"))throw Error('Saved design missing on requisition')
   if(process.argv.includes('--document-design')&&!await run("document.querySelector('.pr-paper .paper-terms')?.textContent==='Procurement terms check'&&!document.querySelector('.pr-paper .paper-sku')&&!!document.querySelector('.pr-paper .paper-signature')"))throw Error('Missing ERP design settings on requisition')
   await capture('request-document.png')
   console.log('Details',await run("document.querySelector('.pr-form').innerText.slice(-260)"))
   await click('.pr-approve')
   await wait(700)
   console.log('Approved',await run("document.querySelector('.pr-list').innerText"))
   if(process.argv.includes('--rfq')){
    await run("location.hash='/inventory/rfq'")
    await wait(1100)
    await click('.ic-add')
    await run("(()=>{const s=document.querySelector('.rfq-select select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
    if(!await run("document.querySelector('.rfq-form [name=due]').value.endsWith('T17:00')"))throw Error('Missing combined deadline')
    await click('.rfq-select button')
    if(!await run("document.querySelector('.pr-paper')!==null"))throw Error('Missing PR preview')
    await click('.pr-form footer button')
    for(const [width,height] of [[1366,720],[1672,940]]){
     win.setContentSize(width,height)
     await wait(500)
     console.log('RFQ fit',width,await run("JSON.stringify([...document.querySelectorAll('.rfq-modal,.rfq-form,.rfq-grid')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
     await capture(width===1366?'rfq-laptop.png':'rfq-create.png')
    }
    await click('.rfq-row label:last-child input')
    await click('.rfq-form button[type=submit]')
    await wait(900)
    console.log('RFQ list',await run("document.body.innerText.slice(-400)"))
    await click('.rfq-list td button')
    if(!await run("document.querySelectorAll('.rfq-form .business-paper tbody tr').length===2"))throw Error('Missing RFQ items')
    await capture('rfq-document.png')
    if(process.argv.includes('--order')){
     await click('.rfq-form footer button')
     if(process.argv.includes('--quote')){
      await run("location.hash='/inventory/quote'")
      await wait(1100)
      await click('.ic-add')
      await run("(()=>{const s=document.querySelector('.sq-fields select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
      await wait(500)
      await run(`(()=>{
       document.querySelectorAll('.sq-grid input').forEach((el,i)=>{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(5+i))
        el.dispatchEvent(new Event('input',{bubbles:true}))
       })
       document.querySelector('.sq-form [name=terms]').value='30 Days'
       document.querySelector('.sq-form [name=lead]').value='5 Days'
       document.querySelector('.sq-form [name=notes]').value='Deliver before noon'
      })()`)
      for(const [width,height] of [[1366,720],[1536,940]]){
       win.setContentSize(width,height)
       await wait(600)
       console.log('Quote fit',width,await run("JSON.stringify([...document.querySelectorAll('.sq-modal,.sq-form,.sq-grid')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
       await capture(width===1366?'sq-laptop.png':'sq-create.png')
      }
      await click('.sq-form [type=submit]')
      await wait(900)
      console.log('Quotation',await run("document.body.innerText.slice(-430)"))
      await click('.pr-tabs button:nth-child(2)')
      if(!await run("document.querySelector('.sq-list').innerText.includes('Lowest')"))throw Error('Missing quote comparison')
      await click('.sq-list td button')
      if(!await run("document.querySelectorAll('.sq-form .business-paper tbody tr').length===2"))throw Error('Missing quotation lines')
      await capture('sq-document.png')
      await click('.sq-form footer button:nth-child(2)')
     }
     await run("location.hash='/inventory/order'")
     await wait(1000)
     await click('.ic-add')
     if(process.argv.includes('--quote')){
      const pickQuote=async index=>run(`(()=>{const s=document.querySelector('.po-form [aria-label="Supplier Quotation"]');s.selectedIndex=${index};s.dispatchEvent(new Event('change',{bubbles:true}))})()`)
      await run("document.querySelector('.po-form [name=notes]').value='Manual draft'")
      await pickQuote(1)
      await wait(400)
      const populated=await run(`(()=>{
       const form=document.querySelector('.po-form')
       const fields=Object.fromEntries(new FormData(form))
       const date=new Date(form.querySelector('input[type=date]').value)
       date.setUTCDate(date.getUTCDate()+5)
       return fields.notes==='Deliver before noon'&&fields.ref.startsWith('SQ-')&&fields.due===date.toISOString().slice(0,10)&&
        form.querySelector('[aria-label="Supplier"]').value==='Test Fuels'&&form.querySelector('.po-summary').innerText.includes('30 Days')&&
        form.querySelector('.po-summary').innerText.includes('134.56')
      })()`)
      if(!populated)throw Error('Missing quotation fields')
      await pickQuote(0)
      await wait(300)
      if(!await run("document.querySelector('.po-form [name=notes]').value==='Manual draft'"))throw Error('Manual draft was lost')
      await pickQuote(1)
      console.log('Supplier quotation selection and manual draft restoration passed')
     }else{
      await click('.po-form .rfq-row button:last-child')
      await run("(()=>{const s=document.querySelector('.po-import select');s.selectedIndex=2;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
     }
     await wait(500)
     if(process.argv.includes('--quote')&&!await run("document.querySelector('.po-row input[aria-label^=\"Unit cost\"]').readOnly"))throw Error('Quotation not imported')
     if(!process.argv.includes('--quote'))await run(`(()=>{
      const due=document.querySelector('.po-form [name=due]')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(due,'2030-01-01')
      due.dispatchEvent(new Event('input',{bubbles:true}))
      document.querySelectorAll('.po-row input[aria-label^="Unit cost"]').forEach((el,i)=>{
       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(5+i))
       el.dispatchEvent(new Event('input',{bubbles:true}))
      })
     })()`)
     for(const [width,height] of [[1366,720],[1536,1024]]){
      win.setContentSize(width,height)
      await wait(550)
      console.log('Order fit',width,await run("JSON.stringify([...document.querySelectorAll('.po-modal,.po-form,.po-lines')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
      await capture(width===1366?'po-laptop.png':'po-create.png')
     }
     await click('.po-form [type=submit]')
     await wait(900)
     console.log('Order',await run("document.body.innerText.slice(-400)"))
     await click('.pr-list td button')
     if(!await run("document.querySelectorAll('.po-form .business-paper tbody tr').length===2"))throw Error('Missing order items')
     await capture('po-document.png')
     if(process.argv.includes('--receive')){
      await click('.po-form footer button')
      await run("location.hash='/inventory/expected'")
      await wait(1100)
      if(process.argv.includes('--document-design')){
       await click('.gr-actions button:first-child')
       if(!await run("document.querySelector('.business-paper[data-document=expected] .paper-footer')?.textContent==='Expected delivery only'&&document.querySelector('.business-paper').innerText.includes('Outstanding')"))throw Error('Missing expected delivery design')
       await click('.po-form footer button')
      }
      await click('.gr-actions button:last-child')
      await run(`(()=>{
       const form=document.querySelector('.gr-form')
       form.elements.namedItem('ref').value='DN-TEST'
       form.elements.namedItem('batch').value='BN-21'
       form.elements.namedItem('notes').value='Balance to follow'
       const transfer=new DataTransfer()
       transfer.items.add(new File(['%PDF-1.4'],'delivery.pdf',{type:'application/pdf'}))
       const picker=form.querySelector('[type=file]')
       picker.files=transfer.files
       picker.dispatchEvent(new Event('change',{bubbles:true}))
       const qty=form.querySelector('.gr-grid input')
       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(qty,'5')
       qty.dispatchEvent(new Event('input',{bubbles:true}))
      })()`)
      for(const [width,height] of [[1366,720],[1536,1024]]){
       win.setContentSize(width,height)
       await wait(550)
       console.log('Receipt fit',width,await run("JSON.stringify([...document.querySelectorAll('.gr-modal,.gr-form,.gr-grid')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
       await capture(width===1366?'gr-laptop.png':'gr-create.png')
      }
      if(!await run("document.querySelector('.gr-form .po-summary').innerText.includes('105.56')"))throw Error('Incorrect receipt total')
      await click('.gr-form button[type=submit]')
      await wait(950)
      console.log('Received',await run("document.body.innerText.slice(-390)"))
      await click('.gr-actions button:last-child')
      if(!await run("document.querySelectorAll('.gr-grid input').length===1&&document.querySelector('.gr-grid input').value==='5'"))throw Error('Incorrect remaining items')
      await click('.gr-form footer button')
      await run("location.hash='/inventory/receive'")
      await wait(950)
      await click('.gr-list td button')
      if(!await run("document.querySelectorAll('.gr-form .business-paper tbody tr').length===2&&document.querySelector('.gr-form').innerText.includes('DN-TEST')"))throw Error('Missing GRN details')
      await capture('gr-document.png')
      if(process.argv.includes('--invoice')){
       await click('.gr-form footer button')
       await run("location.hash='/inventory/invoice'")
       await wait(950)
       await click('.ic-add')
       await run("(()=>{const s=document.querySelector('.inv-pair select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
       await wait(450)
       await run(`(()=>{
        const form=document.querySelector('.inv-form')
        form.elements.namedItem('ref').value='INV-DEMO-158'
        form.elements.namedItem('notes').value='Checked against delivery note'
        const transfer=new DataTransfer()
        transfer.items.add(new File(['%PDF-1.4'],'invoice.pdf',{type:'application/pdf'}))
        form.elements.namedItem('file').files=transfer.files
       })()`)
       await click('.inv-info button')
       if(!await run("document.querySelector('.gr-form').innerText.includes('DN-TEST')"))throw Error('Missing GRN preview')
       await click('.gr-form footer button')
       for(const [width,height] of [[1366,720],[1536,1024]]){
        win.setContentSize(width,height)
        await wait(550)
        console.log('Invoice fit',width,await run("JSON.stringify([...document.querySelectorAll('.inv-modal,.inv-form,.inv-grid')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
        await capture(width===1366?'invoice-laptop.png':'invoice-create.png')
       }
       if(!await run("document.querySelector('.inv-form .po-summary').innerText.includes('105.56')&&document.querySelector('.inv-form [name=due]').value!==''"))throw Error('Missing invoice total or date')
       await click('.inv-form [type=submit]')
       await wait(900)
       console.log('Invoice',await run("document.body.innerText.slice(-400)"))
       await click('.inv-list td button')
       if(!await run("document.querySelectorAll('.inv-form .business-paper tbody tr').length===2&&document.querySelector('.inv-form').innerText.includes('INV-DEMO-158')&&document.querySelector('.inv-form').innerText.includes('Attachment')"))throw Error('Missing invoice details')
       await capture('invoice-document.png')
       if(process.argv.includes('--return')){
        await click('.inv-form footer button')
        await run("location.hash='/inventory/return'")
        await wait(950)
        await click('.ic-add')
        await run("(()=>{const s=document.querySelector('.inv-pair select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
        await wait(450)
        await click('.inv-info button')
        if(!await run("document.querySelector('.gr-form').innerText.includes('DN-TEST')"))throw Error('Missing GRN on return')
        await click('.gr-form footer button')
        await run(`(()=>{
         const form=document.querySelector('.rt-form')
         form.elements.namedItem('ref').value='Damaged Goods'
         form.elements.namedItem('notes').value='Broken seals'
         form.querySelectorAll('.rt-grid input').forEach((el,i)=>{
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(i+1))
          el.dispatchEvent(new Event('input',{bubbles:true}))
         })
        })()`)
        for(const [width,height] of [[1366,720],[1536,940]]){
         win.setContentSize(width,height)
         await wait(550)
         console.log('Return fit',width,await run("JSON.stringify([...document.querySelectorAll('.rt-modal,.rt-form,.rt-grid')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
         await capture(width===1366?'return-laptop.png':'return-create.png')
        }
        if(!await run("document.querySelector('.rt-form .po-summary').innerText.includes('19.72')"))throw Error('Bad return total')
        await click('.rt-form [type=submit]')
        await wait(900)
        console.log('Return',await run("document.body.innerText.slice(-400)"))
        await click('.rt-list td button')
        if(!await run("document.querySelectorAll('.rt-form .business-paper tbody tr').length===2"))throw Error('Missing return items')
        await capture('return-document.png')
        await click('.rt-form footer button')
        await run("location.hash='/inventory/invoice'")
        await wait(950)
        if(!await run("document.querySelector('.inv-list').innerText.includes('85.84')"))throw Error('Invoice credit mismatch')
        if(process.argv.includes('--payment')){
         await run("location.hash='/inventory/payment'")
         await wait(1100)
         await click('.ic-add')
         await run("(()=>{const s=document.querySelector('.pay-form select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()")
         await wait(500)
         if(!await run("document.querySelector('.pay-amount input').value==='85.84'"))throw Error('Missing outstanding amount')
         await run(`(()=>{
          const form=document.querySelector('.pay-form')
          form.elements.namedItem('ref').value='TX-101'
          form.elements.namedItem('notes').value='Part payment'
          const el=form.querySelector('.pay-amount input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'25.00')
          el.dispatchEvent(new Event('input',{bubbles:true}))
         })()`)
         await click('.pay-methods label:nth-child(3) input')
         for(const [width,height] of [[1366,720],[1536,1024]]){
          win.setContentSize(width,height)
          await wait(550)
          console.log('Payment fit',width,await run("JSON.stringify([...document.querySelectorAll('.pay-modal,.pay-form')].map(e=>[e.clientHeight,e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]))"))
          await capture(width===1366?'payment-laptop.png':'payment-create.png')
         }
         if(!await run("document.querySelector('.pay-totals').innerText.includes('60.84')"))throw Error('Bad payment balance')
         await click('.pay-form [type=submit]')
         await wait(950)
         console.log('Payment',await run("document.body.innerText.slice(-420)"))
         await click('.pay-list td button')
         if(!await run("document.querySelector('.pay-form article').innerText.includes('Mobile Money')"))throw Error('Missing payment method')
         await capture('payment-document.png')
         await click('.pay-form footer button')
         await click('.pr-tabs button:nth-child(2)')
         await click('.pay-list td button')
         if(!await run("document.querySelector('.pay-amount input').value==='60.84'"))throw Error('Missing pending invoice balance')
         await run("document.querySelector('.pay-form [name=ref]').value='TX-102'")
         await click('.pay-form [type=submit]')
         await wait(950)
         await run("location.hash='/inventory/invoice'")
         await wait(950)
         if(!await run("document.querySelector('.inv-list').innerText.includes('Paid')&&!document.querySelector('.inv-list').innerText.includes('Partially')"))throw Error('Invoice was not settled')
         if(process.argv.includes('--document-design')){
          await run("location.hash='/inventory/supplier'")
          await click('.ic-banner button.ic-add + button')
          await run("(()=>{const el=document.querySelector('.mantine-Modal-content select');el.value='Test Fuels';el.dispatchEvent(new Event('change',{bubbles:true}))})()")
          await wait(450)
          if(!await run("document.querySelector('.business-paper[data-document=supplierStatement] .paper-footer')?.textContent==='Supplier statement only'&&document.querySelector('.statement-lines').innerText.includes('60.84')&&document.querySelector('.statement-lines tbody tr:last-child td:last-child').innerText==='0.00'"))throw Error('Supplier statement design or balance mismatch')
          await capture('supplier-statement.png')
          await click('.mantine-Modal-close')
          console.log('Supplier statement matches posted invoice, return and payments')
         }
        }
       }
      }
     }
    }
   }
  }
 }
 if(process.argv.includes('--product')){
  await run("location.hash='/inventory/product'")
  for(let i=0;i<60&&!await run("!!document.querySelector('.ic-add')");i++)await wait(200)
  await wait(1200)
  console.log('Add buttons',await run("Array.from(document.querySelectorAll('.ic-add')).map(e=>e.textContent)"))
  await run("document.querySelector('.ic-add').click()")
  for(let i=0;i<40&&!await run("!!document.querySelector('.pe-form')");i++)await wait(200)
  console.log('Form',await run("document.body.innerText.slice(-350)"))
  const product=async()=>run("fetch('/handover/pos').then(r=>r.json()).then(s=>s.stock.find(p=>p.name==='Demo save check'))")
  await run(`(()=>{
   const set=(selector,value)=>{
    const input=document.querySelector('.pe-form '+selector)
    if(!input)throw Error('No input for '+selector)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value)
    input.dispatchEvent(new Event('input',{bubbles:true}))
   }
   set('[name=name]','Demo save check')
   set('[list=pe-categories]','Beverages')
   set('input[placeholder="0.00"]','10')
   set('#pe-price','15')
   set('input[placeholder="0"]','8')
  })()`)
  await wait(300)
  console.log(await run("JSON.stringify([...document.querySelectorAll('.pe-form :invalid')].map(e=>e.outerHTML.slice(0,100)))"))
  await run("document.querySelector('.pe-save').click()")
  await wait(900)
  console.log('Save result',await run("document.body.innerText.slice(-260)"),JSON.stringify(await product()))
  if((await product())?.stock!==8)throw Error('Product missing from checkout')
  wc.reload()
  await wait(1500)
  for(let i=0;i<90;i++){
   if(await run("!!document.querySelector('.ic-add')||document.body?.innerText.includes('Total Fuel Sales')").catch(()=>false))break
   await wait(250)
  }
  if((await product())?.stock!==8)throw Error('Product not retained after reload')
  console.log('Product persisted after reload')
 }
 console.log(await run("Array.from(document.querySelectorAll('a')).map(a=>a.getAttribute('href')).slice(0,25)"))
 const links=process.argv.includes('--all')?await run("Array.from(document.querySelectorAll('a')).map(a=>a.getAttribute('href')).filter(h=>h?.startsWith('/')&&h!='/login')"):[]
 const routes=[...new Set([...process.argv.slice(2).filter(p=>p.startsWith('/')),...links])]
 for(const route of routes.slice(Math.max(0,routes.indexOf(process.env.START_ROUTE)))){
  await run("location.hash="+JSON.stringify(route))
  await wait(650)
  if(await run("document.body.innerText.includes('Something went wrong')"))console.log('FAILED',route,await run("document.body.innerText.slice(0,300)"))
  console.log(route,await run("document.body.innerText.slice(-175).replaceAll('\\n',' ')"))
 }
 console.log('Completed')
}).catch(console.error).finally(()=>app.quit())
