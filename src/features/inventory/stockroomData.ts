import {api} from '@/lib/api/client'
import {ApiError} from '@/lib/api/errors'
import {emptyBook,post,shopItems,type Book,type Fields} from './stockroom'

export type Station={id:string,name:string}
type StationData={station:string,stations:Station[],book:Book}
export type StockroomData=StationData & {localKey?:string}
const endpoint='/handover/stock'

export function deviceKey(server:string,company:string|undefined,station:string){
 return 'maestro.stockroom.v1:'+JSON.stringify([server,company,station])
}

function readDevice(key:string){
 const raw=localStorage.getItem(key)
 if(raw===null)return emptyBook()
 const book:Book=JSON.parse(raw)
 if(!Number.isSafeInteger(book?.revision)||book.revision<0||
   Object.keys(emptyBook()).some(k=>k!=='revision'&&!Array.isArray(book[k as keyof Book])))
  throw Error('Cannot read inventory on this device.')
 return book
}

// The device register can prepare drafts from its own shop inventory only.
export function deviceShopItems(key:string,date:string){
 if(localStorage.getItem(key+':connected'))throw Error('Connect to station checkout to load shared shop items.')
 return shopItems(readDevice(key),date)
}

function checkStation(data:StationData,station:string){
 if(!data?.book||data.station!==station||!Array.isArray(data.stations))
  throw Error('Check the station and sign in again.')
 return {station,stations:data.stations,book:data.book}
}

export async function loadStockroom(station:string,key:string,legacy:boolean):Promise<StockroomData>{
 try{
  const data=checkStation(await api.get<StationData>(endpoint),station)
  localStorage.setItem(key+':connected','1')
  return data
 }catch(error){
  // An outage, access denial or missing route on an upgraded server must never
  // redirect station operations into a separate device inventory.
  if(!legacy||!ApiError.isNotFound(error)||localStorage.getItem(key+':connected'))throw error
  return {station,stations:[],book:readDevice(key),localKey:key}
 }
}

export function downloadDeviceBook(key:string,station:string){
 const book=readDevice(key)
 const url=URL.createObjectURL(new Blob([JSON.stringify({station,book},null,2)],{type:'application/json'}))
 const link=document.createElement('a')
 link.href=url
 link.download='inventory-'+station+'-device-'+book.revision+'.json'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export async function saveStockroom(data:StockroomData,kind:string,input:Fields,actor:string,date:string):Promise<StockroomData>{
 const {station,localKey,book:{revision}}=data
 if(!localKey){
  const result=await api.post<StationData>(endpoint+(kind==='payment'?'/payment':''),{input,station,kind,revision})
  return checkStation(result,station)
 }
 if(kind==='payment'||input.destination)throw Error('This action requires the station stockroom service.')
 return navigator.locks.request(localKey,()=>{
  const book=readDevice(localKey)
  if(book.revision!==revision||localStorage.getItem(localKey+':connected'))
   throw Error('Stock changed. Refresh and check your entry before saving.')
  post(book,kind,input,actor,date)
  localStorage.setItem(localKey,JSON.stringify(book))
  return {...data,book}
 })
}
