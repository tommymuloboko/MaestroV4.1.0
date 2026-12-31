import {curveIssue,type Vessel} from './engine'
export const headings=['Dip height (mm)','Fuel volume (L)','Tank reference']
export type Pair=[string,string]
export async function template(t:Vessel){
  const x=await import('@e965/xlsx')
  const book=x.utils.book_new()
  const sheet=x.utils.aoa_to_sheet([headings,['','',t.id]])
  sheet['!cols']=[{wch:22},{wch:22},{wch:42}]
  x.utils.book_append_sheet(book,sheet,'Calibration')
  x.writeFile(book,'Tank-'+t.number+'-strapping.xlsx')
}
export async function parse(file:File,t:Vessel):Promise<Pair[]>{
  if(!/\.(xls|xlsx|csv)$/i.test(file.name)||file.size>5000000)throw Error('Select an XLS, XLSX or CSV file up to 5 MB.')
  const x=await import('@e965/xlsx')
  const book=x.read(await file.arrayBuffer(),{type:'array',raw:true,sheetRows:50002,sheets:0,codepage:65001})
  const sheet=book.Sheets[book.SheetNames[0]]
  if(!sheet?.['!ref'])throw Error('No calibration data in the first worksheet.')
  const range=x.utils.decode_range(sheet['!fullref']||sheet['!ref'])
  if(range.e.r>50000||range.e.c>2)throw Error('Use the template columns and at most 50,000 points.')
  if(Object.values(sheet).some(cell=>cell?.f))throw Error('Import approved numeric values without formulas.')
  const [head,...rows]=x.utils.sheet_to_json<unknown[]>(sheet,{header:1,blankrows:false,defval:''})
  const unit=(value:unknown)=>String(value).toLowerCase().replace(/[^a-z]/g,'')
  if(!head||!['mm','dipmm','dipheightmm','heightmm'].includes(unit(head[0]))||
    !['l','litres','liters','volumel','fuelvolumel','volumelitres','fuelvolumelitres'].includes(unit(head[1]))||
    head[2]&&!['tankreference','tankid'].includes(unit(head[2])))throw Error('Use “Dip height (mm)” and “Fuel volume (L)” headers. Download the template for an example.')
  if(!rows.length)throw Error('Add calibration points below the headings.')
  return rows.map(([mm,l,ref])=>{
    if(ref&&String(ref).trim()!==t.id)throw Error('This chart references a different tank.')
    return [String(mm??'').trim(),String(l??'').trim()]
  })
}
export const numeric=(s:string)=>/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s.trim())?Number(s):NaN
export const capacityLitres=(s:string)=>numeric(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s.trim())?s.replaceAll(',',''):s)
// A chart's upper endpoint is a candidate only. Partial charts are common.
export function chartEndpoint(rows:Pair[]){
  const curve=rows.map(([mm,l])=>[numeric(mm),numeric(l)])
  const last=curve.at(-1)
  if(!last||curveIssue(curve,last[1]))return
  return {mm:last[0],litres:last[1]}
}
export function download(href:string,name:string){
  const a=document.createElement('a')
  a.href=href;a.download=name;a.click()
}
export function csv(headers:string[],rows:(string|number|null)[][]){
  const line=(cells:(string|number|null)[])=>cells.map(v=>{
    const s=typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'"+v:String(v??'')
    return '"'+s.replaceAll('"','""')+'"'
  }).join(',')
  const url=URL.createObjectURL(new Blob(['\ufeff'+[headers,...rows].map(line).join('\r\n')],{type:'text/csv;charset=utf-8'}))
  download(url,'tank-report.csv')
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
