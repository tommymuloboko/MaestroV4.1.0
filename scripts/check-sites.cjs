const {app,BrowserWindow}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const folder=fs.mkdtempSync(path.join(app.getPath('temp'),'maestro-test-sites-'))
app.setPath('userData',folder)
Object.defineProperty(app,'isPackaged',{value:true})
BrowserWindow.prototype.show=function(){}
const config={version:1,address:'http://127.0.0.1:39871',defaultId:'primary',
 sites:[{name:'North',id:'primary',address:'http://127.0.0.1:39871'},
 {name:'South',id:'secondary',address:'http://127.0.0.1:39872'}]}
fs.writeFileSync(path.join(folder,'station-connection.json'),JSON.stringify(config))
const log=path.resolve('release/sites-check.log')
fs.writeFileSync(log,'')
const report=msg=>fs.appendFileSync(log,msg+'\n')
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function office(wc){
 const run=code=>wc.executeJavaScript(code)
 const waitFor=async text=>{
   for(let i=0;i<100;i++){
     if(await run('document.body.innerText.includes('+JSON.stringify(text)+')'))return
     await pause(200)
   }
   report(await run('document.body.innerText.slice(-550)'))
   throw Error('Missing '+text)
 }
 const click=label=>run("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==="+JSON.stringify(label)+").click();true")
 for(const [index,s] of config.sites.entries()){
   const server=require('node:http').createServer((req,res)=>{
     const url=new URL(req.url,s.address)
     const user={id:'test',username:'test',full_name:'Test user',company_id:'co',station_id:s.id,roles:['admin']}
     const data={
       '/api/auth/login':{success:true,user,token:'token-'+s.id,expiresIn:'8h'},
       '/api/auth/me':{success:true,user},
       '/api/access/me':{administrator:true,role:'Administrator',granular:true,grants:['dashboard.view','settings.stations','reports.view','shifts.close','shifts.view'],stations:[{id:s.id,name:s.name}]},
       '/api/handover':{shift:{id:'shift'},total:100+index,transactions:1,unpaid:0},
       '/api/shifts/shift/pts-sales':{transactions:[{amount:100+index,volume:4}]},
       '/api/handover/region':{station:s.id,currency:{code:'ZMW'}},
       '/api/health':{status:'ok'}
     }[url.pathname]
     if(req.headers.authorization&&req.headers.authorization!=='Bearer token-'+s.id){report('Incorrect site token');app.exit(1)}
     res.setHeader('Content-Type','application/json')
     res.statusCode=data||req.method==='OPTIONS'?200:404
     res.end(JSON.stringify(data||{}))
   })
   await new Promise((resolve,reject)=>server.once('error',reject).listen(Number(new URL(s.address).port),'127.0.0.1',resolve))
 }
 await run(`Object.assign(localStorage,{maestro_access_token:'token-primary',maestro_refresh_token:'token-primary',maestro_token_expires:Date.now()+3600000,maestro_station_id:'primary',maestro_user:JSON.stringify({id:'test',companyId:'co',stationId:'primary',role:'admin',name:'Test user'})});location.hash='/settings';true`)
 wc.reload()
 await pause(1200)
 await waitFor('Site Management')
 await run("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Site Management')).click();true")
 await waitFor('Add site')
 await click('Sites')
 await waitFor('Head Office')
 await click('Head Office · All sites')
 await waitFor('1 of 2 sites reporting')
 await run("const f=document.querySelector('input[name=username]').form;f.elements.username.value='test';f.elements.password.value='dummy';f.requestSubmit();true")
 await waitFor('2 of 2 sites reporting')
 await waitFor('ZMW 201.00')
 report('Verified Head Office for two servers')
}
async function check(win,index){
 const wc=win.webContents
 const run=script=>wc.executeJavaScript(script)
 for(let i=0;i<100&&!await run("!!document.querySelector('#station-user')");i++)await pause(200)
 const site=config.sites[index%2]
 const body=await run('document.body.innerText')
 report(body.slice(0,210))
 assert.ok(body.includes(site.name))
 assert.equal(await run('window.electronAPI.stationAddress(null)'),site.address)
 assert.equal(await run('localStorage.getItem("maestro_access_token")'),null)
 assert.equal(await run('localStorage.getItem("testSite")'),index===2?'North':null)
 report('Verified '+site.name)
 if(index===2){await office(wc);app.exit(0);return}
 await run('localStorage.setItem("testSite","'+site.name+'");localStorage.setItem("maestro_access_token","test");document.querySelector(".login-fields button").click()')
 await pause(500)
 assert.ok(await run("document.body.innerText.includes('Switch site')"))
 await run("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Switch').click();true")
}
let count=0
app.on('browser-window-created',(_,win)=>{
 const index=count++
 win.webContents.on('preload-error',(_,file,error)=>report(error.message))
 win.webContents.once('did-finish-load',()=>check(win,index).catch(e=>{report(e.stack);app.exit(1)}))
})
setTimeout(()=>{report('Timed out');app.exit(1)},90000)
require('../electron/main.cjs')
