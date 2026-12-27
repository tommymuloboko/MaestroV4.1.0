export type Sample={Tank:number,DateTime:string,Status:string,ProductVolume?:number|null,FuelGradeName?:string}
type Outage={start:number,online?:number,stock?:number,grade?:string,end?:number}
export function probeOutages(rows:Sample[],tank:number,now:number){
 const outages:Outage[]=[]
 let last:number|undefined,stock:number|undefined,open:Outage|undefined
 const ordered=rows.filter(r=>Number(r.Tank)===tank).map(r=>({r,time:Date.parse(r.DateTime)})).filter(x=>x.time<=now).sort((a,b)=>a.time-b.time)
 for(const {r,time} of ordered){
   const status=String(r.Status||'').trim()
   if(/^(offline|disconnected|no communication|not connected)$/i.test(status)){
     if(!open){
       open={start:time,online:last,stock,grade:r.FuelGradeName}
       outages.unshift(open)
     }
   }else if(/^(online|ok|normal|connected|active|idle|low|critical|overfill|water_detected|delivery|alarm|ready)$/i.test(status)){
     if(open){open.end=time;open=undefined}
     last=time
     if(r.ProductVolume!=null&&Number.isFinite(r.ProductVolume)&&r.ProductVolume>=0)stock=r.ProductVolume
   }
 }
 return outages
}
const zone={timeZone:'Africa/Lusaka'}
export const dateText=(time:number)=>new Date(time).toLocaleDateString('en-GB',{...zone,day:'numeric',month:'long',year:'numeric'})
export const timeText=(time:number,seconds=true)=>new Date(time).toLocaleTimeString('en-US',{...zone,hour:'2-digit',minute:'2-digit',second:seconds?'2-digit':undefined,hour12:true})
export function elapsed(start:number,end:number){
 const minutes=Math.floor((end-start)/60000)
 return minutes<1?'Under a minute':Math.floor(minutes/60)+'h '+minutes%60+'m'
}
