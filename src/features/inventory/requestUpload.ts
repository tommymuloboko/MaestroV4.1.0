import type {Book} from './stockroom'

const headers=['SKU','Stock Location','Quantity','Remarks']
async function workbook(){
 const {default:Excel}=await import('exceljs')
 return new Excel.Workbook()
}

export async function requestTemplate(book:Book){
 const file=await workbook()
 const items=file.addWorksheet('Items')
 items.addRow(headers)
 const catalog=file.addWorksheet('Products')
 catalog.addRow(['SKU','Product','Unit'])
 for(const p of book.products)if(p.trackStock!==false)catalog.addRow([p.sku,p.name,p.unit])
 const locations=file.addWorksheet('Locations')
 locations.addRow(['Stock Location'])
 for(const l of book.locations)locations.addRow([l])
 for(const sheet of file.worksheets){
  sheet.views=[{state:'frozen',ySplit:1}]
  sheet.columns.forEach((column,i)=>{column.width=[26,40,16,48][i]})
  sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}}
  sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFAA0044'}}
  sheet.getColumn(1).numFmt='@'
 }
 for(let i=2;i<=501;i++){
  items.getCell('B'+i).dataValidation={type:'list',allowBlank:true,formulae:['Locations!$A$2:$A$'+Math.max(2,locations.rowCount)]}
 }
 return new Blob([await file.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}

export async function readRequest(file:File,book:Book){
 if(!/\.xlsx$/i.test(file.name)||file.size>5*1024*1024)throw Error('Choose an Excel .xlsx file up to 5 MB.')
 const data=await workbook()
 try{await data.xlsx.load(await file.arrayBuffer())}catch{throw Error('Unable to read this workbook. Use the Excel template.')}
 const sheet=data.getWorksheet('Items')??data.worksheets[0]
 if(!sheet||headers.some((h,i)=>sheet.getRow(1).getCell(i+1).text.trim().toLowerCase()!==h.toLowerCase()))
  throw Error('Use the template headings in order — SKU, Stock Location, Quantity, Remarks.')
 const result:{sku:string,location:string,qty:string,remarks:string}[]=[]
 const errors:string[]=[]
 const skus=new Set(book.products.filter(p=>p.trackStock!==false).map(p=>p.sku))
 sheet.eachRow((row,i)=>{
  if(i===1)return
  const [sku,location,qty,remarks]=headers.map((_,j)=>row.getCell(j+1).text.trim())
  if(!sku&&!location&&!qty&&!remarks)return
  const reason=!skus.has(sku)?'unknown or untracked SKU':
   !book.locations.includes(location)?'unknown stock location':
   !/^\d+$/.test(qty)||Number(qty)<1||Number(qty)>9999999?'enter a whole quantity from 1 to 9,999,999':
   remarks.length>120?'limit remarks to 120 characters':''
  if(reason)errors.push('Row '+i+' — '+reason)
  else result.push({sku,location,qty,remarks})
 })
 if(errors.length)throw Error('No items imported. '+errors.slice(0,5).join('. ')+(errors.length>5?' and '+(errors.length-5)+' more errors.':''))
 if(!result.length)throw Error('Add items below the template headings first.')
 return result
}
