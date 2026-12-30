import { uiText, useUiLanguage } from '@/lib/i18n';
import {useNavigate} from 'react-router-dom'
import {paths} from '@/routes/paths'
import {storeRequestFile} from '@/features/inventory/requestFiles'
import {useLayoutEffect,useRef,useState} from 'react'

const key='maestro.offline.demo.v2'

export default function DemoModeScreen(){
  useUiLanguage();
 const navigate=useNavigate()
 const frame=useRef<HTMLIFrameElement>(null)
 const [loading,showLoader]=useState(true)
 const [temporary,warn]=useState(false)
 const snapshot=useRef<string|null>(null)
 const [revision,restart]=useState(0)
 useLayoutEffect(()=>{
  function receive(event:MessageEvent){
   if(!frame.current||event.source!==frame.current.contentWindow)return
   const message=event.data
   if(message?.type==='demo-requisition-file'&&event.ports[0]&&typeof message.id==='string'&&
     (!message.file||message.file instanceof File&&message.file.size<=5*1024*1024)){
    const port=event.ports[0]
    void storeRequestFile(message.id,message.file,true,!!message.onlyNew).then(file=>port.postMessage({file}),
     ()=>port.postMessage({error:'Could not access the attachment on this device.'}))
   }
   if(message?.type==='demo-restart'){showLoader(true);restart(n=>n+1)}
   if(message?.type==='demo-restore'&&event.ports[0]&&typeof message.data==='string'){
    try{
     localStorage.setItem(key,message.data)
     snapshot.current=message.data
     warn(false)
     event.ports[0].postMessage({saved:true})
    }catch{event.ports[0].postMessage({error:'Unable to save the Demo backup. Check available storage.'})}
   }
   if(message?.type==='demo-ready'){
    try{snapshot.current??=localStorage.getItem(key)}catch{warn(true)}
    frame.current.contentWindow?.postMessage({type:'demo-init',data:snapshot.current},'*')
    showLoader(false)
   }
   if(message?.type==='demo-save'&&typeof message.data==='string'){
    snapshot.current=message.data
    try{localStorage.setItem(key,message.data)}catch{warn(true)}
   }
   if(message?.type==='demo-exit')navigate(paths.login,{replace:true})
  }
  window.addEventListener('message',receive)
  return ()=>window.removeEventListener('message',receive)
 },[navigate])
 return <>
  {loading&&<div style={{position:'fixed',inset:0,display:'grid',placeContent:'center',textAlign:'center',background:'white'}}>
   <strong>{uiText('ui.Opening_Maestro_Demo')}</strong><p>{uiText('ui.Preparing_simulated_station_data')}</p>
   <button onClick={()=>navigate(paths.login,{replace:true})}>{uiText('ui.Back_to_login')}</button>
  </div>}
  {temporary&&<div role="alert">{uiText('ui.Demo_storage_unavailable_Changes_will_last_only_for_this_session')}</div>}
  <iframe key={revision} title={uiText('ui.Maestro_Demo')} ref={frame} sandbox="allow-scripts allow-forms allow-modals allow-downloads" src="./station-demo.html"
   style={{border:0,width:'100%',height:'100dvh',display:'block'}}/>
 </>
}
