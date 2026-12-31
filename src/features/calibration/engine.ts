// Pure rules shared by the station API, offline training station and forms.
export type Chart = {
  tankId:string; grade:string; capacity:number; height?:number; curve:number[][]; interpolate:boolean
  units:'mm/L'; tolerance:number; initial?:number; settling:number
  date:string; effective:string; company:string; reference:string; method:'Manual'|'CSV'|'Excel'
  pdf?:string; filename?:string
}
export type Version=Chart & {
  version:number; status:'Draft'|'Approved'|'Active'|'Archived'|'Superseded'
  created:string; author:string; approved?:string; activated?:string; archived?:string
}
export type Probe={mm:number;litres:number;at:number;measured?:number;water?:number}
export type Vessel={
  detected?:boolean; measured?:string; volume?:number|null
  id:string;number:number;grade:string;capacity:number;shape?:string;height?:number;length?:number;reference?:string
  gauge?:Probe; versions:Version[]
}
export type Calibrated={id:string;capacity:number;curve?:number[][];version?:number;interpolate?:boolean;tolerance?:number;settling?:number}
export const roundL=(n:number)=>Math.round(n*1000)/1000
export const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0
function check(ok:unknown,message:string):asserts ok{
  if(!ok)throw Object.assign(Error(message),{status:409})
}
export function curveIssue(curve:number[][],capacity:number,height?:number){
  if(!(capacity>0&&Number.isFinite(capacity)))return 'Enter a tank capacity greater than zero in litres.'
  if(!Array.isArray(curve)||curve.length<2||curve.length>50000)return 'Enter 2 to 50,000 calibration points.'
  for(const [i,p] of curve.entries()){
    const prefix='Row '+(i+1)+' · '
    if(!Array.isArray(p)||p.length!==2||!valid(p[0])||!valid(p[1]))return prefix+'Use non-negative numbers in mm and litres.'
    if(p[1]>capacity)return prefix+'Fuel volume exceeds the entered capacity of '+capacity+' L.'
    if(height&&p[0]>height)return prefix+'Dip exceeds the tank height of '+height+' mm.'
    if(i&&p[0]<=curve[i-1][0])return prefix+'Dip heights must increase without duplicates.'
    if(i&&p[1]<=curve[i-1][1])return prefix+'Volume must increase with dip height.'
  }
  return ''
}
// No extrapolation. Callers must supply the chart bound to the selected tank.
export function lookup(t:Calibrated,mm?:number){
  const c=t.curve
  if(!valid(mm)||!c||curveIssue(c,t.capacity)||mm<c[0][0]||mm>c[c.length-1][0])return
  const i=c.findIndex(p=>p[0]>=mm)
  const upper=c[i]
  if(upper[0]===mm)return {litres:upper[1],lower:upper,upper,exact:true}
  if(t.interpolate!==true)return
  const lower=c[i-1]
  return {litres:roundL(lower[1]+(mm-lower[0])*(upper[1]-lower[1])/(upper[0]-lower[0])),lower,upper,exact:false}
}
export function active(t:Vessel){
  return t.versions.find(v=>v.status==='Active'&&v.tankId===t.id&&v.grade===t.grade&&v.capacity===t.capacity&&
    (!t.height||v.curve.at(-1)![0]<=t.height))
}
export function calibrated(t:Vessel){
  const v=active(t)
  const {versions,...tank}=t
  return {...tank,curve:v?.curve,interpolate:v?.interpolate,version:v?.version,tolerance:v?.tolerance,initial:v?.initial,settling:v?.settling}
}
export function legacy(t:Pick<Vessel,'id'|'capacity'|'grade'>,curve:number[][],initial?:number):Version{
  return {tankId:t.id,grade:t.grade,capacity:t.capacity,curve,initial,interpolate:true,units:'mm/L',tolerance:0,settling:0,
    date:'',effective:'',company:'',reference:'Existing chart',method:'Manual',version:1,status:'Active',author:'Station',created:''}
}
const day=(s:string)=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
export function validate(t:Vessel,c:Chart){
  check(c&&c.tankId===t.id&&c.grade===t.grade&&t.grade,'Tank or product changed. Reload the chart.')
  check(c.units==='mm/L'&&typeof c.interpolate==='boolean','Confirm millimetres and litres.')
  const issue=curveIssue(c.curve,c.capacity,t.height)
  check(!issue,issue)
  check(valid(c.tolerance)&&c.tolerance<=c.capacity&&valid(c.settling)&&c.settling<=1440,'Check variance tolerance and settling minutes.')
  check(day(c.date)&&day(c.effective)&&c.date<=c.effective,'Check calibration and effective dates.')
  check([c.company,c.reference].every(s=>typeof s==='string'&&s.length<=160)&&['Manual','CSV','Excel'].includes(c.method),'Check calibration details.')
  check(!c.pdf||typeof c.pdf==='string'&&c.pdf.length<=2800000&&/^data:application\/pdf;base64,JVBERi0[A-Za-z0-9+/=]+$/.test(c.pdf)&&
    typeof c.filename==='string'&&c.filename.length<=180,'Choose a PDF certificate up to 2 MB.')
  if(c.initial!=null)check(lookup({...c,id:t.id},c.initial),'Initial opening dip is outside the permitted chart points.')
}
export type Change={id:string;version?:number;chart?:Chart;activate?:boolean;revision:number;registeredCapacity?:number|null}
export function revise(t:Vessel,action:string,b:Change,by:string,time:string,today:string,can:(key:string)=>boolean){
  const allow=(key:string)=>{
    if(!can('tanks.'+key))throw Object.assign(Error('Permission required: '+key),{status:403})
  }
  check(t.id===b.id&&b.revision===t.versions.length,'Chart changed. Refresh and try again.')
  check(b.registeredCapacity===undefined||b.registeredCapacity===t.capacity,'Tank capacity changed. Refresh and try again.')
  let v=t.versions.find(x=>x.version===b.version)
  const stamp=by+' · '+time
  if(action==='save'){
    allow(b.version?'editChart':'createChart')
    const c=b.chart!
    validate(t,c)
    if(c.method!=='Manual')allow('importChart')
    if(b.version){
      check(v?.status==='Draft','Only drafts can be edited.')
      v.status='Superseded'
    }
    v={tankId:t.id,capacity:c.capacity,grade:t.grade,height:t.height,date:c.date,effective:c.effective,
      company:c.company,reference:c.reference,filename:c.pdf?c.filename:undefined,pdf:c.pdf,method:c.method,
      curve:c.curve,units:c.units,initial:c.initial,tolerance:c.tolerance,settling:c.settling,interpolate:c.interpolate,
      version:t.versions.length+1,status:'Draft',created:time,author:by}
    t.versions.unshift(v)
    if(!b.activate)return v
  }
  check(v,'Select a chart version.')
  if(action==='archive'){
    allow('archiveChart')
    check(['Active','Approved','Draft'].includes(v.status),'Chart already retired.')
    v.status='Archived';v.archived=stamp
    return v
  }
  validate(t,v)
  if(action==='approve'||action==='save'){
    allow('approveChart')
    check(v.status==='Draft'&&v.date<=today,'Only calibrated drafts can be approved.')
    v.status='Approved';v.approved=stamp
    if(action==='approve')return v
  }
  allow('activateChart')
  check(v.status==='Approved'&&v.effective<=today,'Approve this chart and wait for its effective date.')
  if(v.capacity!==t.capacity)allow('changeCapacity')
  const prior=t.versions.find(x=>x.status==='Active')
  if(prior){allow('archiveChart');prior.status='Archived';prior.archived=stamp}
  t.capacity=v.capacity
  v.status='Active';v.activated=stamp
  return v
}
export type DipInput={id:string;version:number;mm:number;water?:number;reason:string;remarks:string;atgAt?:number}
export type DipRecord=DipInput & {ref:string;number:number;grade:string;litres:number;by:string;time:string;atg?:number;variance?:number;tolerance:number;approval?:string}
export function recordDip(t:Vessel,b:DipInput,by:string,time:string,ref:string):DipRecord{
  const c=calibrated(t),result=lookup(c,b.mm)
  check(result&&t.id===b.id&&c.version===b.version,'Missing or changed chart, or dip outside permitted points.')
  check(b.water==null||valid(b.water)&&b.water<=b.mm,'Check water height.')
  check(['Routine','Shift','Delivery','Investigation'].includes(b.reason)&&typeof b.remarks==='string'&&b.remarks.length<=500,'Check reason and remarks.')
  const atg=t.gauge?.litres,tolerance=c.tolerance!
  const variance=atg==null?undefined:roundL(result.litres-atg)
  check(variance!=null&&Math.abs(variance)<=tolerance||b.remarks.trim(),'Explain the variance or missing ATG reading.')
  return {id:t.id,number:t.number,grade:t.grade,mm:b.mm,water:b.water,reason:b.reason,remarks:b.remarks,
    version:c.version!,litres:result.litres,ref,by,time,atg,atgAt:t.gauge?.measured??t.gauge?.at,variance,tolerance}
}
export function closing(t:Calibrated,r:{source:string;dip?:number;manualDip?:number;atgLitres?:number;remarks:string}){
  const mm=r.source==='ATG'?r.manualDip:r.dip
  const value=lookup(t,mm)
  check(value&&t.version,'Enter a valid manual closing dip for every tank.')
  const atg=r.source==='ATG'?r.atgLitres:undefined
  if(r.source==='ATG')check(valid(atg)&&atg<=t.capacity,'Check observed ATG litres.')
  const variance=atg==null?undefined:roundL(value.litres-atg)
  check(variance!=null&&Math.abs(variance)<=(t.tolerance??0)||r.remarks.trim(),'Explain the variance or missing ATG reading.')
  return {manualDip:mm,manualLitres:value.litres,litres:value.litres,atgLitres:atg,variance}
}
