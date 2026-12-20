// A local convenience guard. The station database owns the authoritative lock.
const key=(station:string)=>'maestro-locked-before-'+station;
export function rememberOpenDay(station:string,day:string){
  if(!/^\d{4}-\d\d-\d\d$/.test(day))return;
  try{
    const previous=localStorage.getItem(key(station));
    if(!previous||day>previous)localStorage.setItem(key(station),day);
  }catch{ /* The station service still enforces its lock. */ }
}
export function assertOpenDay(station:string,date:string){
  const first=localStorage.getItem(key(station));
  if(first&&date.slice(0,10)<first)throw new Error('This business day is locked. Record a correction on an open day.');
}
