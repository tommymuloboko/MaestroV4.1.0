import en from '../locales/en/translation.json'
import fr from '../locales/fr/translation.json'
import pt from '../locales/pt/translation.json'
import sw from '../locales/sw/translation.json'
import es from '../locales/es/translation.json'
import fields from '../locales/interface.json'
import terms from '../locales/terms.json'
import swShop from '../locales/sw/shop.json'
import swReports from '../locales/sw/reports.json'
import ptReports from '../locales/pt/reports.json'
import ptSupport from '../locales/pt/support.json'
import guideLabels from '../locales/guideLabels.json'
import reportMenu from '../locales/reportMenu.json'

export const LANGUAGE_OPTIONS = [
  {value:'en',nativeLabel:'English'}, {value:'fr',nativeLabel:'Français'},
  {value:'pt',nativeLabel:'Português'}, {value:'sw',nativeLabel:'Kiswahili'},
  {value:'bem',nativeLabel:'Icibemba'}, {value:'ny',nativeLabel:'Chinyanja'},
  {value:'ar',nativeLabel:'العربية'}, {value:'af',nativeLabel:'Afrikaans'},
  {value:'zu',nativeLabel:'isiZulu'}, {value:'sn',nativeLabel:'chiShona'},
  {value:'es',nativeLabel:'Español'},
] as const
export type SupportedLanguage = typeof LANGUAGE_OPTIONS[number]['value']
export type Catalog = Record<string,string>
export function languageCode(value?:string|null):SupportedLanguage {
  return LANGUAGE_OPTIONS.find(l=>l.value===value?.toLowerCase().split('-')[0])?.value ?? 'en'
}

function flatten(bundle:object,prefix='',result:Catalog=Object.create(null)):Catalog {
  for (const [key,value] of Object.entries(bundle)) {
    if(typeof value==='string') result[prefix+key]=value
    else if(value) flatten(value,prefix+key+'.',result)
  }
  return result
}
const tokens=(s:string)=>s.match(/{{[^{}]+}}/g)?.sort().join('|')??''
export function validTranslation(source:string, text:unknown):text is string {
  return typeof text==='string' && !!text.trim() && text.length<=Math.max(2500,source.length*4)
    && !/\p{Cc}/u.test(text.replace(/[\t\r\n]/g,''))
    && !/[\u202a-\u202e\u2066-\u2069]|\$t\(|[<>]/.test(text)
    && tokens(source)===tokens(text) && !/[{}]/.test(text.replace(/{{[^{}]+}}/g,''))
}

export const english:Catalog=Object.assign(flatten(en),fields)
const glossary:Record<string,string[]>={...terms}
const supplementalLabels:Partial<Record<SupportedLanguage,Catalog>>={
  ...reportMenu,pt:{...ptReports,...ptSupport},sw:{...swReports,...swShop},
}
// Share existing interface labels with the guide without adding sample values
// (demo names, dates and transaction amounts) to the station glossary.
const interfaceLabels=new Set(Object.values(english))
for(const [label,[sw,pt]] of Object.entries(guideLabels)){
  if(!interfaceLabels.has(label))continue
  if(sw)supplementalLabels.sw![label] ||= sw
  if(pt)supplementalLabels.pt![label] ||= pt
}
for(const [code,reports] of Object.entries(supplementalLabels)){
  const index=LANGUAGE_OPTIONS.findIndex(option=>option.value===code)-1
  for(const [label,translation] of Object.entries(reports)){
    const values=[...(glossary[label]??[])]
    values[index] ||= translation
    glossary[label]=values
  }
}
const byLabel=new Map<string,string>()
for (const [key,value] of Object.entries(english)) {
  if(!byLabel.has(value)) byLabel.set(value,key)
}
for(const label of Object.keys(glossary)){
  if(byLabel.has(label)) continue
  const key='term.'+label.replace(/[^A-Za-z0-9]+/g,'_').replace(/_$/,'')
  if(!Object.hasOwn(english,key)){ english[key]=label; byLabel.set(label,key) }
}
export function labelKey(value:string){return byLabel.get(value)??byLabel.get(variants.get(normalized(value))??value)}

const normalized=(label:string)=>label.toLowerCase().replace(/[. …:·›]+$/u,'')
const variants=new Map(Object.keys(glossary).map(label=>[normalized(label),label]))
function term(label:string,index:number){
  if(Object.hasOwn(glossary,label)) return glossary[label][index]
  const variant=variants.get(normalized(label))
  const value=variant && glossary[variant][index]
  if(!value)return undefined
  return value.replace(/[. …:·›]+$/u,'')+(label.match(/[. …:·›]+$/u)?.[0]??'')
}

function build(code:SupportedLanguage):Catalog {
  if(code==='en') return english
  const existing=flatten(({fr,pt,sw,es} as Record<string,object>)[code]??{})
  const index=LANGUAGE_OPTIONS.findIndex(option=>option.value===code)-1
  const labels=new Map<string,string>()
  const result:Catalog=Object.create(null)
  for(const [key,text] of Object.entries(existing)){
    if(english[key] && tokens(english[key])===tokens(text) && text.trim()) labels.set(english[key],text)
  }
  for(const [key,label] of Object.entries(english)){
    const text=label==='Change' && key!=='receipt.change' ? existing[key] : term(label,index) || existing[key] || labels.get(label)
    if(text?.trim() && tokens(label)===tokens(text)) result[key]=text
  }
  return result
}
export const catalogs=Object.fromEntries(LANGUAGE_OPTIONS.map(({value})=>[value,build(value)])) as Record<SupportedLanguage,Catalog>
