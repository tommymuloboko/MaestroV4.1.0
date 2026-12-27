export type ReportEntry={title:string;description:string;group:string;path:string;range:boolean}

export function reportStart(params:URLSearchParams,end:string,fallback=end){
  const start=params.get('from')
  if(!start||!/^\d{4}-\d{2}-\d{2}$/.test(start)||start>end)return fallback
  const date=new Date(start+'T00:00:00Z')
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===start?start:fallback
}

export function reportWords(text:string){
  return text.toLowerCase().replace(/\b(?:last \d+ days?|(?:last|this) (?:week|month|year)|today|yesterday)\b/g,' ')
    .replace(/\b([xz])[\s-]*read\b/g,'$1read').replace(/\bcash[\s-]*up\b/g,'cashup')
    .replace(/\b(?:show|give|find|get|open|run|view|please|my|me|all|reports?|the|a|an|for|of|by|on|in|to|and|how|what|many|much|is|are|did|were|can|you|we|our)\b/g,' ')
    .replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean)
    .map(w=>w==='sold'?'sale':w==='staff'?'attendant':w.replace(/([^s])s$/,'$1'))
}

export function findReports<T extends ReportEntry>(items:T[],text:string){
  const terms=reportWords(text)
  if(!terms.length)return items
  return items.map(item=>{
    const title=reportWords(item.title)
    const other=reportWords(item.description+' '+item.group+' '+item.path)
    const scores=terms.map(t=>title.includes(t)?8:title.some(w=>w.startsWith(t))?5:other.includes(t)?3:other.some(w=>w.startsWith(t))?1:0)
    const score=scores.every(Boolean)?scores.reduce<number>((n,s)=>n+s,0)+(title.join(' ')===terms.join(' ')?100:0):0
    return {item,score}
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score).map(x=>x.item)
}
