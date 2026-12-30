import {types,validate,type AccountBook,type Line} from './chartBook'

const headings=['Code','Account Name','Type','Account Group','Status']
export async function workbook(lines?:Line[],balance?:(a:Line)=>number|null,currency?:string){
  const x=await import('@e965/xlsx')
  const book=x.utils.book_new()
  const sheet=x.utils.aoa_to_sheet([
    balance?[...headings,'Balance ('+currency+')']:headings,
    ...(lines??[]).map(a=>[a.code,a.name,a.type,a.group,a.active?'Active':'Inactive',balance?.(a)])
  ])
  sheet['!cols']=[14,42,18,30,15,24].map(wch=>({wch}))
  x.utils.book_append_sheet(book,sheet,'Chart of Accounts')
  x.writeFile(book,lines?'Chart of Accounts.xlsx':'New accounts template.xlsx')
}
export function importLines(book:AccountBook,rows:string[][]){
  const [head,...body]=rows
  if(!head||headings.some((h,i)=>h.toLowerCase()!==head[i]?.toLowerCase())||head.length!==headings.length)
    throw Error('Use the five columns in the template. Enter balances separately under Opening Balances.')
  if(!body.length)throw Error('Add accounts below the headings.')
  const lines=body.map(([code,name,kind,group,status],i):Line=>{
    const type=types.find(t=>t.toLowerCase()===kind?.toLowerCase())
    const category=book.groups.find(g=>g.type===type&&g.name.toLowerCase()===group?.toLowerCase())
    if(!category||!type)throw Error('Row '+(i+2)+' needs a valid type and matching account group.')
    if(status&&!/^(active|inactive)$/i.test(status))throw Error('Row '+(i+2)+' needs Active or Inactive.')
    return {id:`custom:${crypto.randomUUID()}`,code,name,type,group:category.name,active:status?.toLowerCase()!=='inactive'}
  })
  return validate({...book,lines:[...book.lines,...lines]})
}
export async function parseAccounts(file:File,book:AccountBook){
  if(!/\.(xlsx|csv)$/i.test(file.name)||file.size>5000000)throw Error('Choose an XLSX or CSV file up to 5 MB.')
  const x=await import('@e965/xlsx')
  const csv=/\.csv$/i.test(file.name)
  const source=x.read(csv?await file.text():await file.arrayBuffer(),{type:csv?'string':'array',raw:true,sheetRows:5002,sheets:0})
  const sheet=source.Sheets[source.SheetNames[0]]
  if(!sheet?.['!ref'])throw Error('No accounts on the first worksheet.')
  const range=x.utils.decode_range(sheet['!fullref']||sheet['!ref'])
  if(range.e.r>5000||range.e.c>4)throw Error('Use the five template columns and up to 5,000 accounts.')
  if(Object.values(sheet).some(cell=>cell?.f))throw Error('Replace formulas with values before importing.')
  const rows=x.utils.sheet_to_json<string[]>(sheet,{header:1,blankrows:false,defval:'',raw:false})
  return importLines(book,rows.map(row=>row.map(value=>String(value).trim())))
}
