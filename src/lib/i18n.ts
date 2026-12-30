import i18n from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import type { User } from '../types/auth'
import { catalogs, english, languageCode, labelKey, validTranslation, LANGUAGE_OPTIONS, type SupportedLanguage, type Catalog } from './catalog'

export { LANGUAGE_OPTIONS, type SupportedLanguage }
type Profile=Pick<User,'id'|'companyId'|'stationId'|'username'>
let signInLanguage:SupportedLanguage|undefined
let profileKey=''
let workspace=''
let custom:Partial<Record<SupportedLanguage,Catalog>>={}

function setDirection(code:string){
  if(typeof document==='undefined') return
  document.documentElement.lang=code
  document.documentElement.dir=code==='ar'?'rtl':'ltr'
}
i18n.on('languageChanged',setDirection)
void i18n.use(initReactI18next).init({
  initAsync:false, lng:'en', fallbackLng:'en', returnEmptyString:false,
  supportedLngs: LANGUAGE_OPTIONS.map(l=>l.value),
  keySeparator:false, nsSeparator:false, interpolation:{escapeValue:false},
  resources:Object.fromEntries(LANGUAGE_OPTIONS.map(({value})=>[value,{translation:{...catalogs[value]}}])),
})

function read(key:string) {
  try{return localStorage.getItem(key)}catch{return null}
}
function updateResources(code:SupportedLanguage) {
  i18n.removeResourceBundle(code,'translation')
  i18n.addResourceBundle(code,'translation',{...catalogs[code],...custom[code]})
}
function clean(data:unknown) {
  const result:Catalog=Object.create(null)
  if(data && typeof data==='object') for(const [key,value] of Object.entries(data)){
    if(Object.hasOwn(english,key) && validTranslation(english[key],value)) result[key]=value.trim()
  }
  return result
}
export function activateLocale(user:Profile|null) {
  profileKey=user?'maestro.locale.v1:'+JSON.stringify([user.companyId??null,user.id||user.username]):''
  const next=user?'maestro.translations.v1:'+JSON.stringify([user.companyId??null,user.stationId??null]):''
  const changed=workspace!==next
  if(changed) {
    workspace=next
    custom={}
    let data:Record<string,unknown>={}
    try{data=JSON.parse(read(workspace)??'{}')??{}}catch{/* Ignore damaged local edits. */}
    for(const {value} of LANGUAGE_OPTIONS){
      if(workspace && data[value]) custom[value]=clean(data[value])
      updateResources(value)
    }
  }
  const lng=profileKey && signInLanguage ? signInLanguage : languageCode(profileKey?read(profileKey):null)
  if(profileKey && signInLanguage){
    signInLanguage=undefined
    setProfileLanguage(lng)
    return
  }
  if(changed||lng!==i18n.language) void i18n.changeLanguage(lng)
}
export function setProfileLanguage(code:SupportedLanguage) {
  const lng=languageCode(code)
  void i18n.changeLanguage(lng)
  if(!profileKey){signInLanguage=lng;return true}
  try{localStorage.setItem(profileKey,lng);return true}catch{return false}
}
export function overrides(code:SupportedLanguage):Readonly<Catalog> {return custom[code]??{}}
export function saveTranslation(code:SupportedLanguage,key:string,value:string|null){
  return saveChanges(code,{[key]:value})
}
function saveChanges(code:SupportedLanguage,changes:Record<string,string|null>){
  if(!workspace)return false
  const edited={...custom[code]}
  for(const [key,value] of Object.entries(changes)){
    if(!Object.hasOwn(english,key)|| (value!==null&&!validTranslation(english[key],value)))return false
    if(value===null) delete edited[key]
    else edited[key]=value.trim()
  }
  const next={...custom,[code]:edited}
  try{localStorage.setItem(workspace,JSON.stringify(next))}catch{return false}
  custom=next
  updateResources(code)
  void i18n.changeLanguage(i18n.language)
  return true
}

// Only translation strings travel in review files. Reject the entire import if
// the language, English source, or placeholders have changed since export.
export function reviewFile(code:SupportedLanguage,keys:string[]){
  const rows=keys.map(key=>({key,english:english[key],translation:custom[code]?.[key]??catalogs[code][key]??''}))
  return JSON.stringify({format:'maestro-translations-v1',language:code,rows},null,2)
}
export function reviewChanges(code:SupportedLanguage,file:string){
  const parsed=JSON.parse(file)
  if(parsed?.format!=='maestro-translations-v1'||parsed.language!==code||!Array.isArray(parsed.rows)
    ||parsed.rows.length>Object.keys(english).length)throw Error('format')
  const changes:Catalog=Object.create(null)
  const seen=new Set<string>()
  for(const row of parsed.rows){
    if(typeof row?.key!=='string'||seen.has(row.key)||!Object.hasOwn(english,row.key)
      ||row.english!==english[row.key]||typeof row.translation!=='string')throw Error('row')
    seen.add(row.key)
    const value=row.translation.trim()
    if(!value||value===(custom[code]?.[row.key]??catalogs[code][row.key]))continue
    if(!validTranslation(english[row.key],value))throw Error('translation')
    changes[row.key]=value
  }
  const scope=workspace
  return {count:Object.keys(changes).length,apply:()=>scope===workspace&&saveChanges(code,changes)}
}

// Only use these at the presentation boundary. Never translate IDs, names or model values.
export function uiText(key:string):string {return i18n.t(key)}
export function uiLabel(text:string):string {
  if(!text)return text
  const key=labelKey(text)
  return key?uiText(key):text
}
export function useUiLanguage(){return useTranslation().i18n.language}
export default i18n
