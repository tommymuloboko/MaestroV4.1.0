// Hidden, isolated checks for the offline and embedded versions of the illustrated manual.
const {app,BrowserWindow}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const filename='Maestro-Station-User-Manual.pdf'
const guideCount=42
const artifact=name=>path.join(root,'release',name)
const log=artifact('manual-test.log')
fs.writeFileSync(log,'')
const report=msg=>fs.appendFileSync(log,msg+'\n')
const wait=ms=>new Promise(done=>setTimeout(done,ms))
const embedded=process.argv.includes('--embedded')
app.commandLine.appendSwitch('force-device-scale-factor','1')
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1366,height:768,useContentSize:true,webPreferences:{
   partition:'manual-check',contextIsolation:true,offscreen:true,backgroundThrottling:false,sandbox:true}})
 const wc=win.webContents
 const run=js=>(embedded?wc.mainFrame.frames[0]:wc.mainFrame).executeJavaScript(js)
 const check=async expr=>{
  for(let i=0;i<75;i++){if(await run(expr))return;await wait(200)}
  throw Error('Missing '+expr+' '+await run('document.body.innerText.slice(-280)'))
 }
 const click=async s=>{
  const el='document.querySelector('+JSON.stringify(s)+')'
  await check('!!'+el);await run(el+'.click()');await wait(320)
 }
 const shot=async name=>{
  wc.invalidate();await wait(500)
  fs.writeFileSync(artifact(name+'.png'),(await wc.capturePage()).toPNG())
 }
 if(embedded){
  await win.loadURL('http://localhost:5173/#/demo')
  for(let i=0;i<100 && !wc.mainFrame.frames[0]?.url.endsWith('station-demo.html');i++)await wait(500)
 }else await win.loadFile(artifact('Maestro-Training.html'))
 await check("document.documentElement.dataset.training==='true'&&document.body.innerText.includes('Total Fuel Sales')")
 await click('.station-menu a[href$="/support"]')
 await check("document.querySelector('.um-photo img')?.naturalWidth>1000")
 await shot('manual-screen')
 report('Sidebar navigation and opening screenshot passed')
 const search=async value=>{
  await run("(()=>{const el=document.querySelector('.um-search input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,"+JSON.stringify(value)+");el.dispatchEvent(new Event('input',{bubbles:true}))})()")
  await wait(220)
 }
 await search('rfid')
 await click('.um-group a[href$="topic=enrollment"]')
 await check("document.querySelector('.um-article h2').innerText.includes('Enroll')")
 await click('.um-photo')
 await check("!!document.querySelector('.um-page dialog[open]')")
 await click('.um-image-controls button:first-of-type')
 await check('document.querySelector(".um-view").scrollWidth>innerWidth')
 await click('.um-image-controls button:last-of-type')
 await click('.um-top [aria-label="Next guide"]')
 await check("document.querySelector('.um-article h2').innerText.includes('assigned tags')")
 await search('missing-xyz')
 await check("!!document.querySelector('.um-empty')")
 await click('.um-empty button')
 await search('Read the dashboard')
 await click('.um-group a[href$="topic=overview"]')
 await check("document.querySelector('.um-article h2').innerText.includes('Read the dashboard')")
 await check("getComputedStyle(document.querySelector('.um-toggle')).display==='none'")
 await click('.um-jump')
 await check("document.activeElement===document.querySelector('.um-article ol')")
 await run("document.querySelector('.um-banner').scrollIntoView({block:'start'})")
 report('Search, zoom, navigation and reset passed')
 const file=artifact('checked-manual.pdf')
 let downloaded=false
 wc.session.once('will-download',(_,item)=>{
   item.setSavePath(file)
   item.once('done',(_,state)=>{report('Download '+state);downloaded=state==='completed'})
 })
 await click('.um-download')
 for(let i=0;i<50&&!downloaded;i++)await wait(200)
 assert.ok(downloaded,'No PDF download')
 const source=path.join(root,'docs',filename)
 const pdf=fs.readFileSync(file)
 assert.ok(pdf.equals(fs.readFileSync(source)),'Downloaded PDF does not match')
 const objects=pdf.toString('latin1')
 assert.equal(objects.match(/\/Type \/Page\b/g).length,guideCount+2)
 assert.equal(objects.match(/\/Subtype \/Link\b/g).length,guideCount*2+1)
 assert.equal(objects.match(/\/Subtype \/Image\b/g).length,guideCount)
 for(const width of [1024,390]){
   win.setContentSize(width,740);await wait(620)
   await shot('manual-'+width)
   const excess=await run("Math.max(document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.um-page,.um-article,.um-banner')].map(el=>el.scrollWidth-el.clientWidth))")
   assert.ok(excess<3,'Overflow '+width+' by '+excess)
 }
 report('Download and responsive layouts passed')
 const result=await run(`(async()=>{
  const unique=new Set()
  for(let i=0;i<${guideCount};i++){
   const expected='Guide '+String(i+1).padStart(2,'0')+' of ${guideCount}'
   const arrived=()=>document.querySelector('.um-top span')?.textContent.includes(expected)
   for(let wait=0;wait<100&&!arrived();wait++)await new Promise(done=>setTimeout(done,40))
   if(!arrived()) throw Error('Navigation did not reach '+expected)
   const img=document.querySelector('.um-photo img')
   await img.decode()
   if(!img.naturalWidth||document.querySelectorAll('.um-article li').length!==4) throw Error('Missing steps or image')
   if(unique.has(img.src)) throw Error('Duplicate screenshot on '+expected)
   unique.add(img.src)
   const next=document.querySelector('.um-top [aria-label="Next guide"]')
   if(!next)break
   next.click()
  }
  return unique.size
 })()`)
 assert.equal(result,guideCount)
 report('All '+result+' screenshots and guides passed')
 report('Completed manual')
}).catch(e=>{report('FAIL '+e.stack);process.exitCode=1}).finally(()=>app.quit())
