import type {Pump} from '@/types/pumps'

// Shared by the station process and the read-only desktop fallback. Times are seconds.
export const minimumNoFlow=120
export const defaults={warning:15,suspicious:30,stop:minimumNoFlow,resume:30,gap:4,interruptions:3,lifted:120,communication:12}
export type Rules=typeof defaults
// Apply the longer grace period to saved settings without replacing other station rules.
export function restoreRules(input:Rules):Rules{
 return validateRules(Number.isSafeInteger(input?.stop)&&input.stop>0&&input.stop<minimumNoFlow?
   {...input,stop:minimumNoFlow}:input)
}
export function validateRules(input:Rules):Rules{
 const rules={...defaults}
 for(const k of Object.keys(defaults) as (keyof Rules)[]){
  const value=input?.[k]
  if(!Number.isSafeInteger(value)||value<1||value>86400)throw Error('Enter whole numbers from 1 to 86,400.')
  rules[k]=value
 }
 if(rules.stop<minimumNoFlow)throw Error('The no-flow limit must be at least '+minimumNoFlow+' seconds.')
 if(!(rules.warning<rules.suspicious&&rules.suspicious<rules.stop))
  throw Error('Warning must come before suspicion, and suspicion before stop.')
 return rules
}

export const titles={
 warning:'No fuel flow',suspicious:'Suspicious inactivity',stop:'No flow · stop threshold reached',
 resumed:'Flow resumed after prolonged inactivity',interruptions:'Possible transaction manipulation',
 lifted:'Manager review · nozzle lifted too long',communication:'Controller communication lost',
 unfinished:'Previous transaction incomplete',nonzero:'Nonzero start · dispensing must be blocked',
 requested:'Controller stop request sent',failed:'Stop unconfirmed · operator action required',
 stopping:'Stopping after no flow',closing:'Closing transaction',closed:'Transaction closed after no flow',
 closeFailed:'Closure unconfirmed · check pump',
}
export type Kind=keyof typeof titles
export type Incident={
 id:string,at:number,pump:number,kind:Kind,transaction?:string,attendant?:string,
 litres?:number,amount?:number,idle:number,interruptions:number,nozzle?:number,duration?:number
}
export type Reading={
 pump:number,nozzle?:number,position:'Up'|'Down'|'Unknown',authorization:'Authorised'|'Not authorised'|'Unknown',
 flow:'Flowing'|'No flow'|'Unknown',lastFlow?:number,seen:number,since?:number,started?:number,ended?:number,quiet?:number,
 transaction?:string,attendant?:string,litres?:number,amount?:number,interruptions:number,
 offline:boolean,blocked:boolean,alert?:Kind,flowRate?:number,safetyBlock?:boolean,
 closure?:'stopping'|'closing'|'closeFailed'
}
// History stays available for review. Only the current outage belongs in live alerts.
export function activeCommunicationAlerts(events:Incident[],rows:Reading[],feedLost=false){
 const active=new Set<string>()
 for(const row of rows){
  if(!row.offline)continue
  const event=events.find(e=>e.kind==='communication'&&e.pump===row.pump&&e.at>=row.seen)
  if(event)active.add(event.id)
 }
 if(feedLost&&!rows.length){
  const startup=events.find(e=>e.kind==='communication'&&!e.pump)
  if(startup)active.add(startup.id)
 }
 return active
}

type State=Reading & {
 unverified?:boolean,lastPositiveRate?:number,
 startedKey?:string,flowSeen:boolean,interrupted:boolean,delivering:boolean,fueling?:boolean,
 flags:Set<Kind>,pendingStop?:'stop'|'nonzero',stopSent:boolean
}
function empty(pump:number,now:number):State{
 return {pump,seen:now,flow:'Unknown',position:'Unknown',authorization:'Unknown',offline:false,blocked:false,
  interruptions:0,interrupted:false,flowSeen:false,delivering:false,flags:new Set(),stopSent:false}
}
export const seconds=(now:number,start:number)=>Math.max(0,Math.floor((now-start)/1000))
function startTime(text:string|undefined,now:number){
 if(!text)return now
 const value=Date.parse(text.replace(' ','T')+(/(Z|[+-]\d\d:?\d\d)$/i.test(text)?'':'+02:00'))
 return Number.isFinite(value)&&value<=now?value:now
}
export class NozzleWatch{
 private states=new Map<number,State>()
 private serial=0
 rules:Rules
 private emit:(event:Incident)=>void
 constructor(rules:Rules,emit:(event:Incident)=>void){
  this.rules=validateRules(rules)
  this.emit=emit
 }
 private flag(s:State,kind:Kind,now:number){
  if(s.flags.has(kind))return
  s.flags.add(kind)
  s.alert=kind
  if(kind==='stop'||kind==='nonzero'){
   s.blocked=true
   if(!s.stopSent)s.pendingStop=kind
  }
  this.emit({id:[s.pump,now,++this.serial,kind].join('-'),kind,at:now,pump:s.pump,nozzle:s.nozzle,transaction:s.transaction,
   duration:s.started===undefined?undefined:seconds(s.ended??now,s.started),
   litres:s.litres,amount:s.amount,attendant:s.attendant,interruptions:s.interruptions,
   idle:s.quiet===undefined?0:seconds(now,s.quiet)})
 }
 private lost(s:State,now:number){
  s.offline=true
  s.authorization='Unknown'
  s.flow='Unknown'
  s.quiet=undefined
  s.pendingStop=undefined
  s.flowSeen=false
  this.flag(s,'communication',now)
 }
 private resetPause(s:State){
  s.interrupted=false
  if(s.pendingStop==='stop')s.pendingStop=undefined
  for(const k of ['warning','suspicious','stop','resumed'] as const)s.flags.delete(k)
  if(s.alert==='warning'||s.alert==='suspicious'||s.alert==='stop')s.alert=undefined
 }
 private countPause(s:State,now:number){
  if(s.quiet===undefined||!s.flowSeen||s.interrupted||seconds(now,s.quiet)<this.rules.gap)return
  s.interrupted=true
  s.interruptions++
  if(s.interruptions>=this.rules.interruptions)this.flag(s,'interruptions',now)
 }
 private stopDue(s:State,now:number){
  // A stale rate can coexist with stalled meters. Continue the inactivity alerts,
  // but only stop when both the meters and the flow signal have been quiet.
  return s.flow==='No flow'&&s.quiet!==undefined&&
   now-Math.max(s.quiet,s.lastPositiveRate??s.quiet)>this.rules.stop*1000
 }
 private check(s:State,now:number){
  if(s.offline||seconds(now,s.seen)>=this.rules.communication){this.lost(s,now);return}
  if(s.unverified)return
  if(s.since!==undefined&&s.position==='Up'&&seconds(now,s.since)>=this.rules.lifted)this.flag(s,'lifted',now)
  if(s.quiet===undefined||s.flow!=='No flow')return
  const idle=seconds(now,s.quiet)
  this.countPause(s,now)
  for(const kind of ['warning','suspicious'] as const){
   if(idle>=this.rules[kind])this.flag(s,kind,now)
  }
  if(this.stopDue(s,now))this.flag(s,'stop',now)
 }
 tick(now:number){
  for(const s of this.states.values())this.check(s,now)
 }
 // Only a new, valid controller packet can release a request to the station driver.
 observe(p:Pump,now:number):'stop'|'nonzero'|undefined{
  let s=this.states.get(p.number)??empty(p.number,now)
  this.states.set(p.number,s)
  s.flowRate=undefined
  // Totals and incomplete status packets can arrive between a sale and idle.
  // They neither prove a disconnect nor permit a new authorisation or stop.
  if(p.statusUnknown&&p.nozzleLifted!==false){
   s.unverified=true
   s.quiet=undefined
   s.pendingStop=undefined
   s.flow=s.position==='Down'?'No flow':'Unknown'
   this.check(s,now)
   return
  }
  if(!p.statusUnknown&&p.status==='offline'){
   this.lost(s,now)
   return
  }
  if(seconds(now,s.seen)>=this.rules.communication)this.lost(s,now)
  if(s.offline){
   s.flags.delete('communication')
   s.alert=undefined
   s.offline=false
   s.since=undefined
   this.resetPause(s)
  }
  s.seen=now
  s.unverified=p.statusUnknown||p.status==='error'
  if(s.unverified){
   // A return signal or a fault proves connectivity, but does not confirm idle.
   s.authorization='Unknown'
   s.pendingStop=undefined
   s.quiet=undefined
   if(p.nozzleLifted===false){s.position='Down';s.since=undefined}
   s.flow=p.statusUnknown?'No flow':'Unknown'
   return
  }
  const delivering=p.status==='fueling'
  const up=p.nozzleLifted??(p.status==='calling'||delivering)
  const authorized=p.authorized??(p.status==='authorized'?true:undefined)
  if(p.status==='idle'&&!up&&!authorized&&!p.deliveryFinished){
   const closed=empty(p.number,now)
   closed.nozzle=p.nozzleNumber??s.nozzle
   closed.position='Down'
   closed.authorization=authorized===false?'Not authorised':'Unknown'
   closed.flow='No flow'
   closed.lastFlow=s.lastFlow
   this.states.set(p.number,closed)
   return
  }
  const tx=delivering?p.currentTransaction:undefined
  const changed=!!tx&&s.delivering&&(
   (tx.transactionNumber&&s.transaction&&tx.transactionNumber!==s.transaction)||
   (tx.startTime&&s.startedKey&&tx.startTime!==s.startedKey)||
   (tx.nozzle&&s.nozzle&&tx.nozzle!==s.nozzle))
  if(changed||(delivering&&s.ended!==undefined)){
   if(changed)this.flag(s,'unfinished',now)
   s=empty(p.number,now)
   this.states.set(p.number,s)
  }
  if(up&&s.since===undefined){
   s.since=now
   if(!s.delivering)s.lastFlow=undefined
  }
  if(!up)s.since=undefined
  s.fueling=delivering
  s.position=up?'Up':p.nozzleLifted===false||p.deliveryFinished||p.status==='idle'?'Down':'Unknown'
  s.nozzle=p.nozzleNumber??tx?.nozzle??s.nozzle
  // PTS can omit the flag on later readings of a paused delivery. Only keep
  // previously reported evidence for the same sale, after the change check above.
  const sameSale=delivering&&s.delivering&&up&&(
   (tx?.transactionNumber&&tx.transactionNumber===s.transaction)||
   (tx?.startTime&&tx.startTime===s.startedKey))
  s.authorization=authorized===true?'Authorised':authorized===false?'Not authorised':
    sameSale?s.authorization:'Unknown'
  if(delivering||authorized||p.deliveryFinished)s.blocked=true
  if(p.deliveryFinished){
   s.ended??=now
   s.delivering=false
   s.flow='No flow'
   s.quiet=undefined
   s.pendingStop=undefined
   s.amount=p.currentTransaction?.amount??s.amount
   s.litres=p.currentTransaction?.volume??s.litres
   return
  }
  if(delivering){
   // A newly opened delivery must not inherit a timeout from waiting for authorisation.
   if(!s.delivering&&tx?.volume===0&&tx.amount===0){
    this.resetPause(s)
    s.quiet=undefined
   }
   s.started??=startTime(tx?.startTime,now)
   s.startedKey=tx?.startTime||s.startedKey
   s.transaction=tx?.transactionNumber||s.transaction
   s.attendant=tx?.attendant||tx?.attendantId||s.attendant
   s.delivering=true
  }
  // The first polled reading may be mid-sale. Only explicit opening counters are evidence.
  if((p.initialAmount??0)!==0||(p.initialVolume??0)!==0)this.flag(s,'nonzero',now)
  const valid=!!tx&&!p.meterIncomplete&&Number.isFinite(tx.volume)&&Number.isFinite(tx.amount)&&tx.volume>=0&&tx.amount>=0
  if(delivering&&!valid){
   s.flow='Unknown'
   s.quiet=undefined
   this.resetPause(s)
  }else{
   const moved=valid&&((s.litres!==undefined&&tx.volume>s.litres)||(s.amount!==undefined&&tx.amount>s.amount))
   if(valid&&!tx.suspended&&(tx.flowRate??0)>0){
    s.lastPositiveRate=now
    if(s.pendingStop==='stop'){
     s.pendingStop=undefined
     s.flags.delete('stop')
     if(s.alert==='stop')s.alert=undefined
    }
   }
   // Positive litres after waiting for a new delivery invalidate any queued pre-flow stop.
   const firstReading=valid&&s.litres===undefined&&tx.volume>0
   const firstFlow=firstReading&&!tx.suspended&&((tx.flowRate??0)>0||s.quiet!==undefined)
   if(firstReading&&!firstFlow){
    this.resetPause(s)
    s.quiet=undefined
   }
   if(moved||firstFlow){
    if(s.quiet!==undefined){
     const pause=seconds(now,s.quiet)
     this.countPause(s,now)
     if(s.flowSeen&&pause>=this.rules.resume)this.flag(s,'resumed',now)
    }
    s.flow='Flowing'
    if(tx.flowRate!==undefined&&tx.flowRate>0)s.flowRate=tx.flowRate
    s.lastFlow=now
    s.flowSeen=true
    this.resetPause(s)
    if(!s.flags.has('nonzero'))s.stopSent=false
    s.quiet=now
   }else{
    s.flow='No flow'
    s.quiet??=now
   }
   if(valid){s.litres=tx.volume;s.amount=tx.amount}
  }
  this.check(s,now)
  if(s.pendingStop&&(s.pendingStop==='nonzero'||this.stopDue(s,now))){
   const request=s.pendingStop
   s.stopSent=true
   s.pendingStop=undefined
   return request
  }
 }
 canAuthorize(pump:number,now:number){
  return !this.refusal(pump,now)
 }
 // Why a new authorisation is refused, for the station log. Undefined means it is allowed.
 // stale: a fresh controller reading could clear it, so ask before turning the attendant away.
 refusal(pump:number,now:number):{reason:string,stale:boolean}|undefined{
  const s=this.states.get(pump)
  if(!s)return {reason:'no reading from the controller yet',stale:true}
  const age=seconds(now,s.seen)
  if(s.offline||age>=this.rules.communication)return {reason:'pump offline or no controller reading for '+age+' s',stale:true}
  if(s.unverified)return {reason:'the controller has not confirmed the pump status',stale:true}
  if(!s.blocked)return
  if(s.flags.has('nonzero'))return {reason:'stopped after a nonzero start, hang up the nozzle',stale:true}
  if(s.flags.has('stop'))return {reason:'stopped after no fuel flow, hang up the nozzle',stale:true}
  if(s.fueling)return {reason:'the pump is dispensing',stale:age>=1}
  return {reason:s.position==='Up'?'the last sale is not closed, hang up the nozzle':'the last sale is not closed yet',stale:true}
 }
 snapshot():Reading[]{
  return [...this.states.values()].map(s=>({
   pump:s.pump,nozzle:s.nozzle,position:s.position,authorization:s.authorization,
   flow:s.flow,lastFlow:s.lastFlow,seen:s.seen,since:s.since,started:s.started,ended:s.ended,quiet:s.quiet,
   transaction:s.transaction,attendant:s.attendant,litres:s.litres,amount:s.amount,
   interruptions:s.interruptions,offline:s.offline,blocked:s.blocked||!!s.unverified,alert:s.alert,
   flowRate:s.flow==='Flowing'?s.flowRate:undefined,
   safetyBlock:s.flags.has('nonzero')||s.flags.has('stop')
  })).sort((a,b)=>a.pump-b.pump)
 }
}
