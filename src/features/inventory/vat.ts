// Shared by the till and station checkout. All values are in minor currency units.
type Item={rebate?:number,id:string,name:string,qty:number,price:number,shop?:boolean,taxPercent?:number}
type Region={registered:boolean,vatRate:number,taxFuel?:boolean}
export type Vat={rate:number,amount:number,taxable:number,rates?:number[]}
export function cartVat(lines:Item[],discount:number,region:Region,noVat:string[]=[]):Vat{
 const standard=region.registered?region.vatRate:0
 if(!region.registered)return {rate:0,taxable:0,amount:0}
 const excluded=new Set(noVat)
 const shop=new Map<number,number>()
 let shopTotal=0,fuel=0
 for(const line of lines){
  const value=line.qty*line.price-(line.rebate||0)
  discount-=line.rebate||0
  if(line.shop){
   shopTotal+=value
   const rate=excluded.has('shop:'+line.id)?0:line.taxPercent??standard
   if(rate>0)shop.set(rate,(shop.get(rate)??0)+value)
  }else if(region.taxFuel!==false&&!excluded.has('fuel:'+line.name))fuel+=value
 }
 // Allocate one proportional discount across the shop groups, including exempt goods.
 // Round cumulative shares so the allocated discount never exceeds the actual amount.
 const groups=new Map<number,number>()
 let subtotal=0,allocated=0
 for(const rate of [...shop.keys()].sort((a,b)=>a-b)){
  const value=shop.get(rate)!
  subtotal+=value
  const share=shopTotal?Math.round(discount*(subtotal/shopTotal)):0
  const gross=value-(share-allocated)
  if(gross>0)groups.set(rate,gross)
  allocated=share
 }
 if(fuel&&standard)groups.set(standard,(groups.get(standard)??0)+fuel)
 let taxable=0,amount=0
 for(const [rate,gross] of groups){
  taxable+=gross
  amount+=Math.round(gross*rate/(100+rate))
 }
 const rates=[...groups.keys()].sort((a,b)=>a-b)
 return {rate:rates.length===1?rates[0]:standard,taxable,amount,...(rates.length>1?{rates}:{})}
}

export function vatLabel(vat:Vat,total:number,estimate=false){
 if(!vat.rate||(total>0&&!vat.taxable))return 'VAT not charged'
 const rates=vat.rates?.map(r=>r+'%').join(', ')??vat.rate+'%'
 return (estimate?'Est. VAT included':'VAT included')+' ('+rates+')'
}
