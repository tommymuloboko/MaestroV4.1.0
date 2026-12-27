export const examples=[
 'Show all online and offline devices',
 'When did the PTS-2 controller go offline and come back online?',
 'When did the pumps go offline?',
 'When did probe 1 go offline?',
 'When did the ATG tanks come back online?',
 'Show tag reader connection history',
 'Which pumps are offline?',
 'Which ATG tanks are online?',
 'Is the LAN connected?',
 'Is the station server online?',
 'Show devices with unknown status'
]
export type Kind='PTS-2'|'Tag reader'|'Pump'|'Tank'|'LAN'|'Server'
export type State='Online'|'Offline'|'Unknown'
export type Device={kind:Kind,number?:number,state:State,detail:string,offlineSince?:string}
export function deviceQuestion(text:string){
 const q=text.toLowerCase().replace(/\b(off|on)[ -]line\b/g,'$1line')
 const controller=/\b(pts[ -]?2|controllers?)\b/.test(q)
 if(!controller&&!/\b(devices?|history|timestamps?|stopped reporting|downtime|reconnected|offline|online|connect\w*|disconnected|unreachable|reachable|status|health|unknown|lan|networks?|servers?)\b/.test(q))return null
 const all=/\bdevices?\b/.test(q)
 const kinds:Kind[]=[]
 if(controller)kinds.push('PTS-2')
 if(/\bpumps?\b/.test(q))kinds.push('Pump')
 if(/\b(tanks?|atg|probes?)\b/.test(q))kinds.push('Tank')
 if(/\b(lan|networks?|ethernet)\b/.test(q))kinds.push('LAN')
 if(/\bservers?\b/.test(q))kinds.push('Server')
 if(/\b(readers?|rfid)\b/.test(q))kinds.push('Tag reader')
 if(!all&&!kinds.length)return null
 const online=!/not connected|not online/.test(q)&&/\b(online|connected|reachable|reconnected)\b/.test(q)
 const offline=/\b(offline|downtime|disconnected|unreachable|not connected|not online)\b/.test(q)
 const number=Number(q.match(/(?:pump|tank|probe|reader)\s*#?\s*(\d+)/)?.[1])
 const specific=Number.isInteger(number)||kinds.length===1&&['LAN','Server','PTS-2'].includes(kinds[0])
 const filter:State|null=specific?null:/\bunknown\b/.test(q)?'Unknown':online===offline?null:offline?'Offline':'Online'
 return {text:q,kinds,number,filter,eventState:online===offline?null:offline?'Offline':'Online',historical:/\b(when|timestamps?|stopped reporting|how long|what time|times?|went|came|go|back|downtime|reconnected|yesterday|last|ago|history|earlier|were|since|week|month|today)\b/.test(q)}
}
export function tankDevice(value:unknown,now=Date.now()){
 if(!value||typeof value!=='object')return null
 const raw=value as Record<string,unknown>
 const data=raw.Data&&typeof raw.Data==='object'?{...raw,...raw.Data}:raw
 const number=Number(data.Tank??data.tank??data.Probe??data.number??data.Id??data.id)
 if(!Number.isInteger(number)||number<1)return null
 const status=String(data.Status??data.status??data.State??'').trim()
 const stamp=Date.parse(String(data.DateTime??data.lastUpdated??''))
 const stale=Number.isFinite(stamp)&&now-stamp>15*60000
 const state:State=stale?'Unknown':data.IsOffline===true||/offline|disconnected|no communication|not connected/i.test(status)?'Offline':
  /^(normal|ok|online|connected|active|idle|low|critical|overfill|water_detected|delivery|alarm|ready)$/i.test(status)?'Online':'Unknown'
 return {number,state,detail:stale?'ATG sample over 15 minutes old':status||'No ATG status'}
}
export type Change={kind:Kind,number?:number,state:'Offline'|'Online',at:number,source:'Controller'|'Observed'|'After gap'}
export type Timeline={last:Record<string,{state:Change['state'],at:number}>,changes:Change[]}
export const deviceId=(d:Pick<Device,'kind'|'number'>)=>d.kind+'-'+(d.number??'')
export function observeDevices(previous:Timeline,devices:Device[],now:number):Timeline{
 const last={...previous.last}
 const cutoff=now-30*86400000
 const changes=previous.changes.filter(e=>e.at>=cutoff)
 for(const d of devices){
   if(d.state==='Unknown')continue
   const id=deviceId(d),prior=last[id]
   if(prior&&prior.at>now)continue
   const reported=d.state==='Offline'?Date.parse(d.offlineSince||''):NaN
   const controller=reported>=cutoff&&reported<=now&&(!prior||reported>prior.at)
   if(controller||prior&&prior.state!==d.state){
     changes.push({kind:d.kind,number:d.number,state:d.state,at:controller?reported:now,
       source:controller?'Controller':prior&&now-prior.at>45000?'After gap':'Observed'})
   }
   last[id]={state:d.state,at:now}
 }
 return {last,changes:changes.sort((a,b)=>b.at-a.at).slice(0,3000)}
}
export function readerDevice(reader:{reader_id:number,reader_name?:string,connected?:boolean}):Device{
 return {kind:'Tag reader',number:reader.reader_id,state:reader.connected===true?'Online':reader.connected===false?'Offline':'Unknown',detail:reader.reader_name||'RFID'}
}

export type ControllerReport={state:State,lastReply:number|null,outages:{started:string,restored:string|null,last_reply:string|null}[]}
export function controllerLog(logs:{timestamp:string,message:string}[],now=Date.now()):ControllerReport{
 const result:ControllerReport={state:'Unknown',lastReply:null,outages:[]}
 let firstFailure=0,count=0,last=0
 for(const log of [...logs].sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp))){
   const at=Date.parse(log.timestamp)
   if(!Number.isFinite(at)||at>now+60000)continue
   if(/pump \d+ status:|tank \d+:|raw PTS report response/i.test(log.message)){
     if(result.state==='Offline')result.outages[0].restored=log.timestamp
     result.lastReply=last=at
     count=0
     result.state='Online'
   }else if(/PTS Network Error:|PTS request timeout\/network error/i.test(log.message)){
     last=at
     if(!count)firstFailure=at
     if(++count===2){
       result.state='Offline'
       result.outages.unshift({started:new Date(firstFailure).toISOString(),restored:null,
         last_reply:result.lastReply?new Date(result.lastReply).toISOString():null})
     }
   }
 }
 if(now-last>90000)result.state='Unknown'
 return result
}
export function controllerChanges(report:ControllerReport){
 const rows:Change[]=[]
 for(const item of report.outages){
   if(item.restored)rows.push({kind:'PTS-2',state:'Online',at:Date.parse(item.restored),source:'Controller'})
   rows.push({kind:'PTS-2',state:'Offline',at:Date.parse(item.started),source:'Controller'})
 }
 return rows
}

export const deviceLabel=(d:Device|Change)=>[d.kind==='Tank'?'ATG tank':d.kind==='Server'?'Station server':d.kind,d.number].join(' ').trim()

export function deviceAnswer(rows:Device[],request:NonNullable<ReturnType<typeof deviceQuestion>>,events:number){
 const status=request.filter??'Online'
 const count=rows.filter(d=>d.state===status).length
 const noun=({Tank:'tank',Pump:'pump','Tag reader':'tag reader'} as Partial<Record<Kind,string>>)[request.kinds[0]]
 const subject=request.kinds.length===1&&noun?noun:'device'
 let title:string
 if(request.historical){
   const change=request.eventState==='Offline'?'disconnection':request.eventState==='Online'?'reconnection':'connection change'
   title=events+' '+change+(events===1?'':'s')+' recorded'
 }else if(!rows.length)title='No matching devices reported'
 else if(rows.length===1&&!request.filter){
   title=deviceLabel(rows[0])+(rows[0].state==='Unknown'?' status is unknown':' is '+rows[0].state.toLowerCase())
 }else{
   const singular=rows.length===1
   title=count+' of '+rows.length+' '+subject+(singular?'':'s')+
     (status==='Unknown'?(count===1?' has':' have')+' unknown status':(count===1?' is ':' are ')+status.toLowerCase())
 }
 return {title,status,count}
}
