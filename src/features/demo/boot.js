import i18n,{uiLabel} from '../../lib/i18n'
import {simulate,loadDemo} from './station.js'
import {station,company} from './training'
import {practiceHistory} from './accounting'
import {env} from '../../config/env'

// Only bundled into the offline document. No live tokens, storage or IPC.
const key='maestro.offline.demo.v2'
const embedded=parent!==window
function boot(raw){
 document.documentElement.dataset.training='true'
 let values={}
 try{values=JSON.parse(raw)||{}}catch{}
 function persist(){
  const data=JSON.stringify(values)
  if(embedded)parent.postMessage({type:'demo-save',data},'*')
  else try{disk?.setItem(key,data)}catch{document.title='Demo - session only'}
 }
 function storage(map,save){
  return {get length(){return Object.keys(map).length},key:i=>Object.keys(map)[i]??null,
   getItem:k=>Object.hasOwn(map,k)?map[k]:null,setItem(k,v){map[k]=String(v);save()},
   removeItem(k){delete map[k];save()},clear(){for(const k of Object.keys(map))delete map[k];save()}}
 }
 Object.defineProperty(window,'localStorage',{value:storage(values,persist)})
 // A restore must report quota failures, including in the sandboxed training frame.
 Object.defineProperty(window,'saveDemoBackupChanges',{value:async changes=>{
  const merged={...values,...changes}
  for(const key in changes)if(changes[key]===null)delete merged[key]
  const next=JSON.stringify(merged)
  if(embedded){
   await new Promise((resolve,reject)=>{
    const pair=new MessageChannel()
    const timeout=setTimeout(()=>{pair.port1.close();reject(Error('Unable to confirm Demo storage. Reopen Demo to check.'))},10000)
    pair.port1.onmessage=({data})=>{
     clearTimeout(timeout)
     pair.port1.close()
     if(data.error)reject(Error(data.error))
     else resolve()
    }
    parent.postMessage({type:'demo-restore',data:next},'*',[pair.port2])
   })
  }else disk.setItem(key,next)
  Object.assign(values,changes)
  for(const key in changes)if(changes[key]===null)delete values[key]
 }})
 Object.defineProperty(window,'sessionStorage',{value:storage({},()=>{})})
 values['pts-pump-configuration-'+station]??='[1,2,3,4,5,6]'
 const data=loadDemo()
 values['practice-accounting']??=JSON.stringify(practiceHistory(data.shifts.at(-1).start_datetime))
 const user=data.staff.find(e=>e.id===data.operator&&e.active&&e.stations.includes(station))||data.staff[0]
 if(data.operator!==user.id){data.operator=user.id;localStorage.setItem('practice-station',JSON.stringify(data))}
 Object.assign(values,{maestro_server_ip:'127.0.0.1',maestro_access_token:'demo',maestro_refresh_token:'demo',
  maestro_token_expires:String(Date.now()+86400000),maestro_station_id:station,
  maestro_user:JSON.stringify({id:user.id,name:user.name,username:user.username,role:user.role,stationId:station,companyId:company})})
 window.fetch=async(input,opt={})=>{
  const url=new URL(input.url??input,'https://demo.invalid')
  const path=url.pathname.replace(/^\/api(?=\/)/,'')
  try{
   const result=simulate(path,opt.method||'GET',opt.body?JSON.parse(opt.body):{},url.searchParams)
   return Response.json(result)
  }catch(e){
   console.warn('Demo',path,e.message)
   return Response.json({success:false,message:e.message,error:e.message},{status:e.status||400})
  }
 }
 // Show print jobs inside Demo without contacting the operating system or a printer.
 function preview(html){
  const dialog=document.createElement('dialog')
  dialog.style.cssText='width:min(92vw,900px);height:90vh;border:0;border-radius:10px'
  const close=document.createElement('button')
  close.textContent='Close demo print preview'
  close.onclick=()=>dialog.close()
  const page=document.createElement('iframe')
  page.setAttribute('sandbox','')
  page.style.cssText='border:none;width:100%;height:94%'
  page.srcdoc=html
  dialog.append(close,page)
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
 }
 window.print=()=>preview([...document.querySelectorAll('style')].map(style=>style.outerHTML).join('')+document.getElementById('root').outerHTML)
 window.electronAPI={printHtml:async html=>preview(html)}
 const bar=document.createElement('div')
 // build-training.cjs turns vh and dvh units into --demo-vh (lvh stays as is), so screens end above this strip.
 const layout=document.createElement('style')
 layout.textContent=':root{--demo-bar:30px;--demo-vh:calc((100lvh - 30px)/100)}html,body,#root{height:auto!important}body{padding-bottom:30px}.mantine-Modal-inner{bottom:30px}'
 document.head.append(layout)
 bar.className='no-print'
 bar.style.cssText='position:fixed;bottom:0;left:0;right:0;height:30px;box-sizing:border-box;z-index:9999;background:#19243d;color:white;padding:0 14px;font:12px system-ui;display:flex;align-items:center;justify-content:flex-end;gap:12px'
 bar.textContent='DEMO'
 function action(text,run){
  const b=document.createElement('button')
  b.style.cssText='cursor:pointer;color:white;font:inherit;background:none;border:none;padding:3px'
  const translate=()=>{b.textContent=uiLabel(text)}
  i18n.on('languageChanged',translate)
  translate();b.onclick=run;bar.append(b)
 }
 action('Simulate pump',()=>window.dispatchEvent(new Event('demo-pump')))
 action('Switch user',()=>{
  const dialog=document.createElement('dialog')
  dialog.textContent=uiLabel('Choose a practice login')
  const current=loadDemo()
  for(const account of current.staff.filter(e=>e.active&&e.stations.includes(station))){
   const button=document.createElement('button')
   button.style.cssText='display:block;width:100%;margin-top:8px;padding:8px;cursor:pointer'
   button.textContent=account.name+' · '+(current.roles.find(r=>r.id===account.role)?.name||account.role)
   button.onclick=()=>{
    const fresh=loadDemo()
    fresh.operator=account.id
    localStorage.setItem('practice-station',JSON.stringify(fresh))
    dialog.close()
    restart()
   }
   dialog.append(button)
  }
  const cancel=document.createElement('button')
  cancel.textContent=uiLabel('Cancel')
  cancel.onclick=()=>dialog.close()
  dialog.append(cancel)
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
 })
 action('Reset',()=>{
  const dialog=document.createElement('dialog')
  dialog.textContent=uiLabel('Clear all practice changes and reset this demo station?')+' '
  for(const label of ['Cancel','Reset demo']){
   const button=document.createElement('button')
   button.textContent=uiLabel(label)
   button.onclick=()=>{
    dialog.close()
    if(label==='Reset demo'){localStorage.clear();restart()}
   }
   dialog.append(button)
  }
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
 })
 function restart(){if(embedded)parent.postMessage({type:'demo-restart'},'*');else location.reload()}
 if(embedded)action('Exit demo',()=>parent.postMessage({type:'demo-exit'},'*'))
 document.body.append(bar)
 Object.defineProperty(env,'wsUrl',{value:''})
 import('../../main.tsx').then(async()=>{
  const {router}=await import('../../routes')
  const followHash=()=>{if(location.hash.startsWith('#/'))router.navigate(location.hash.slice(1))}
  addEventListener('hashchange',followHash)
  followHash()
  router.subscribe(state=>{
   if(state.location.pathname==='/login'){
    if(embedded)parent.postMessage({type:'demo-exit'},'*')
    else restart()
   }
  })
 })
}
let disk
if(embedded){
 function init(e){
  if(e.source!==parent||e.data?.type!=='demo-init')return
  removeEventListener('message',init)
  boot(e.data.data)
 }
 addEventListener('message',init)
 parent.postMessage({type:'demo-ready'},'*')
}else{
 try{disk=window.localStorage}catch{}
 boot(disk?.getItem(key))
}
