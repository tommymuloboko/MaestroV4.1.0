import {createAttendant,getAttendant} from '../attendants/api/attendants.api'
import {getRfidTag,getRfidTags,registerRfidTag,type RfidTagDto} from '../rfidTags/api/rfidTags.api'
import {assignTag,getEnrollmentAttendants,getPendingTags,registerTag,type PendingTagDto} from '../enrollment/api/enrollment.api'
import {supportsAttendantCard,type Employee,type Role} from './policy'

export type CardSetup={
 startDate?:string,profileNotes?:string,
 station:string,company:string,attendantId:string,attendantName:string,
 phone:string,email:string,nrc:string,country:string,
 source:'registered'|'scan'|'manual',number:string,tagId:string,label:string,notes:string
}
export type SetupProgress={
 employee?:Employee,attendantId?:string,tagId?:string,warning?:string,
 creatingProfile?:boolean,registering?:boolean,assigning?:boolean
}
export const numberOf=(value:string)=>value.trim().toUpperCase()
export const usable=(tag:RfidTagDto)=>tag.is_active===true&&!tag.attendant_id&&!tag.deactivated_at
export const sameStation=(record:{station_id?:string,company_id?:string},plan:CardSetup)=>
 (!record.station_id||record.station_id===plan.station)&&(!record.company_id||record.company_id===plan.company)
export const scannedHere=(scan:PendingTagDto,plan:CardSetup)=>scan.station_id===plan.station&&scan.company_id===plan.company

export function cardIssue(plan:CardSetup){
 if(!plan.company||!plan.station)return 'Choose the current station to enroll a card.'
 if(!plan.attendantId&&plan.email.trim()&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(plan.email.trim()))return 'Enter a valid email address.'
 if(!numberOf(plan.number))return plan.source==='scan'?'Select a pending scan.':plan.source==='registered'?'Select an available RFID card.':'Enter a card number.'
 if(plan.source==='registered'&&!plan.tagId)return 'Select an available RFID card.'
 if(plan.number.length>100||Array.from(plan.number).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127))return 'Check the card number.'
 return ''
}

export function checkEmployee(plan:CardSetup,employee:Employee,role:Role|undefined,station:string|undefined,company:string|undefined){
 if(!employee.active||!supportsAttendantCard(role)||!employee.stations.includes(plan.station)||
   station!==plan.station||company!==plan.company)throw Error('Confirm the active employee, role and signed-in station before enrollment.')
 const problem=cardIssue(plan)
 if(problem)throw Error(problem)
}

async function checkAttendant(plan:CardSetup,id:string){
 const profile=await getAttendant(id)
 if(profile?.id!==id||profile.station_id!==plan.station||profile.company_id!==plan.company||profile.blocked||profile.is_active===false)
  throw Error('This attendant is not active at the current station.')
 return profile
}

// Re-read station records before creating an account and again before linking a card.
// Never use the general tag reassignment route, which can replace another card.
export async function inspectCard(plan:CardSetup,progress:SetupProgress={}){
 const id=progress.attendantId||plan.attendantId
 const [tags,roster,profile]=await Promise.all([getRfidTags(),getEnrollmentAttendants(),id?checkAttendant(plan,id):undefined])
 if(!roster.success||!Array.isArray(roster.attendants))throw Error('Cannot verify the station attendant list.')
 const number=numberOf(plan.number)
 const matches=tags.filter(t=>numberOf(t.tag_number)===number)
 let tag=matches[0]
 if(matches.length>1||tag&&!sameStation(tag,plan))throw Error('Card details do not match this station.')
 // Older list responses omit the station and company. Verify the full card before assignment.
 if(tag&&(!tag.station_id||!tag.company_id)){
  const detail=await getRfidTag(String(tag.id))
  if(!detail||String(detail.id)!==String(tag.id)||detail.station_id!==plan.station||detail.company_id!==plan.company||
    numberOf(detail.tag_number)!==number)throw Error('Card details do not match this station.')
  tag=detail
 }
 const person=roster.attendants.find(a=>a.id===id)
 if(id&&(!person||!profile||plan.attendantId&&profile.full_name!==plan.attendantName))throw Error('Check the selected attendant in Attendants.')
 const alreadyLinked=!!progress.assigning&&!!id&&tag?.attendant_id===id&&tag.is_active&&!tag.deactivated_at
 if(tag&&!alreadyLinked&&!usable(tag))throw Error('This card is already assigned or inactive. Choose an available card.')
 if(id&&!alreadyLinked&&(person?.rfid_tag||person?.tag_number||tags.some(t=>t.attendant_id===id&&t.is_active)))
  throw Error('This attendant has a card. Review it in RFID Tags before assigning another.')
 if(roster.attendants.some(a=>a.id!==id&&[a.rfid_tag,a.tag_number].some(n=>n&&numberOf(n)===number)))
  throw Error('This card is already linked to another attendant.')
 if(plan.source==='registered'&&String(tag?.id)!==plan.tagId)throw Error('The registered card changed. Select it again.')
 if(progress.tagId&&String(tag?.id)!==progress.tagId)throw Error('The registered card changed. Check RFID Tags.')
 if(!progress.registering&&plan.source!=='registered'&&tag)throw Error('This card is already registered. Choose it under Available cards.')
 if(plan.source==='scan'&&!tag){
  const pending=await getPendingTags()
  if(!pending.success||!pending.pending.some(s=>scannedHere(s,plan)&&numberOf(s.tag_number)===number))
   throw Error('This scan is no longer pending. Scan the card again.')
 }
 return {tag,alreadyLinked}
}

// Older servers expose separate authenticated endpoints. Keep successful IDs across retries.
export async function finishCard(plan:CardSetup,progress:SetupProgress){
 if(!progress.employee)throw Error('Save the employee account first.')
 return assignAttendantCard(plan,progress,progress.employee.name)
}

export async function registerCard(plan:CardSetup){
 const tag_number=numberOf(plan.number)
 const label=plan.label.trim()||undefined,notes=plan.notes.trim()||undefined
 // The enrollment endpoint only accepts the number. The RFID endpoint also stores metadata.
 const registered=plan.source==='scan'&&!label&&!notes?(await registerTag({tag_number})).tag:
  await registerRfidTag({tag_number,label,notes})
 if(!registered?.id||numberOf(registered.tag_number)!==tag_number)throw Error('The station did not confirm this card.')
 return registered
}

export async function assignAttendantCard(plan:CardSetup,progress:SetupProgress,name:string){
 const issue=cardIssue(plan)
 if(issue)throw Error(issue)
 if(!plan.attendantId&&!name.trim())throw Error('Enter the fuel attendant’s name.')
 const number=numberOf(plan.number)
 let {tag}=await inspectCard(plan,progress)
 if(!tag){
  progress.registering=true
  const registered=await registerCard(plan)
  progress.tagId=String(registered.id)
  tag=(await inspectCard(plan,progress)).tag
 }
 if(!tag)throw Error('Check the registered card before retrying.')
 if(!progress.attendantId){
  if(plan.attendantId)progress.attendantId=plan.attendantId
  else {
   if(progress.creatingProfile)throw Error('Check Attendants before continuing. The station did not confirm whether the profile was created.')
   progress.creatingProfile=true
   const created=await createAttendant({company_id:plan.company,station_id:plan.station,full_name:name.trim(),
    start_date:plan.startDate,profile_notes:plan.profileNotes,
    phone:plan.phone.trim()||undefined,email:plan.email.trim()||undefined,nrc:plan.nrc.trim()||undefined,country:plan.country.trim()||undefined})
   if(!created?.id||created.station_id!==plan.station||created.company_id!==plan.company)throw Error('Check the new profile in Attendants.')
   progress.attendantId=created.id
   progress.creatingProfile=false
  }
 }
 const id=progress.attendantId
 const checked=await inspectCard(plan,progress)
 if(checked.alreadyLinked)return id
 progress.assigning=true
 const result=await assignTag({tag_id:String(tag.id),attendant_id:id})
 if(!result.success||result.tag?.attendant_id!==id||numberOf(result.tag.tag_number)!==number){
  throw Error('The station did not confirm the card assignment.')
 }
 const verified=await inspectCard(plan,progress)
 if(!verified.alreadyLinked)throw Error('Check the card assignment in RFID Tags.')
 return id
}

export const employeeLinkKey=(server:string,company:string,station:string,employee:string)=>
 'maestro.employee-attendant:'+JSON.stringify([server,company,station,employee])
