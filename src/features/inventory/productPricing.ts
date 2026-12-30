import type {Product} from './stockroom'
import type {StationRegion} from '@/config/stationDefaults'

type PriceRegion=Pick<StationRegion,'registered'|'vatRate'>
export type Pricing={
 cost:string,markup:string,price:string,price2:string,inclusive:boolean,fromMarkup:boolean,
 vat:boolean,rate:string
}

const fixed=(cents:number)=>Number.isFinite(cents)&&cents>0?(Math.round(cents)/100).toFixed(2):''
export function initialPricing(product:Product|undefined,region:PriceRegion):Pricing{
 return {
  cost:fixed(product?.cost??0),markup:'',price:fixed(product?.price??0),price2:fixed(product?.price2??0),
  inclusive:!!product,fromMarkup:false,vat:product?.taxPercent!==0,
  rate:String(product?.taxPercent||region.vatRate)
 }
}

export function priceSummary(p:Pricing,region:PriceRegion){
 const taxPercent=p.vat?Number(p.rate):0
 const rate=region.registered?taxPercent:0
 const factor=1+rate/100
 const cost=Math.round(Number(p.cost)*100)
 const selling=Math.round(Number(p.price)*100)
 const base=p.fromMarkup?cost*(1+Number(p.markup)/100):p.inclusive?selling/factor:selling
 const gross=p.fromMarkup||!p.inclusive?Math.round(base*factor):selling
 const vat=Math.round(gross*rate/(100+rate))
 const net=gross-vat
 const markup=p.fromMarkup?p.markup:cost>0&&gross>0?((base/cost-1)*100).toFixed(2):''
 return {
  net,vat,gross,markup,display:p.fromMarkup?fixed(p.inclusive?gross:net):p.price,
  // Inherit the country setting unless the user deliberately sets a different rate.
  taxPercent:taxPercent===region.vatRate?'':String(taxPercent)
 }
}
