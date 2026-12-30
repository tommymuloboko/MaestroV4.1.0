// Localize the static training example immediately before capture. Keep the
// English controls intact while the capture script walks the demo.
const path=require('node:path')
const fs=require('node:fs')
const labels=require('../src/locales/guideLabels.json')
const catalog={exports:{}}
const built=require('esbuild').buildSync({entryPoints:[path.join(__dirname,'../src/lib/catalog.ts')],bundle:true,platform:'node',write:false})
new Function('module',built.outputFiles[0].text)(catalog)
const {english,catalogs,labelKey}=catalog.exports

function renderExample(lang,words){
 const sw=lang==='sw'
 const translate=s=>{
  const key=s.trim()
  if(!key)return s
  const word=Object.hasOwn(words,key)?words[key]:null
  const result=word||key
    .replace(/\bPump (?=\d)/g,sw?'Pampu ':'Bomba ')
    .replace(/\bTank (?=\d)/g,sw?'Tangi ':'Tanque ')
    .replace(/\bDiesel\b/g,sw?'Dizeli':'Gasóleo')
    .replace(/\bUnleaded\b/g,sw?'Petroli isiyo na risasi':'Gasolina sem chumbo')
    .replace(/\bDec\b/g,sw?'Des':'dez')
    .replace(/\bMay\b/g,sw?'Mei':'mai')
    .replace(/\bunits\b/g,sw?'vipimo':'unidades')
    .replace(/\bopen\b/g,sw?'wazi':'aberto')
    .replace(/\(Coin\)/g,sw?'(Sarafu)':'(Moeda)')
    .replace(/\(Note\)/g,sw?'(Noti)':'(Nota)')
  return s.replace(key,()=>result)
 }
 const undo=[]
 const update=(node,prop)=>{
  const old=node[prop]
  if(!old)return
  const value=translate(old)
  if(old!==value){
   node[prop]=value
   undo.push(()=>{node[prop]=old})
  }
 }
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 for(let t;t=walker.nextNode();){
  if(!t.parentElement?.closest('style,script'))update(t,'data')
 }
 for(const el of document.querySelectorAll('input,textarea')){
  update(el,'placeholder')
  if(el.type==='text'||el.tagName==='TEXTAREA')update(el,'value')
  if(el.type==='date'&&!el.value){
   el.type='text'
   el.placeholder=sw?'ss/mm/mmmm':'dd/mm/aaaa'
   undo.push(()=>{el.type='date';el.placeholder=''})
  }
 }
 window.restoreEnglishExample=()=>{undo.reverse().forEach(fn=>fn());delete window.restoreEnglishExample}
}

const languages=['sw','pt']
const translations=languages.map((lang,i)=>{
 const words={}
 for(const label of Object.values(english)){
  const value=catalogs[lang][labelKey(label)]
  if(value)words[label]=value
 }
 for(const [key,pair] of Object.entries(labels))if(pair[i])words[key]=pair[i]
 words.Station='Station'
 return JSON.stringify(words)
})
module.exports=async function captureExamples(wc,folder,name){
 for(const [i,lang] of languages.entries()){
  if(name==='tanks'){
   await wc.executeJavaScript('window.previewLanguage("'+lang+'")')
   await new Promise(done=>setTimeout(done,750))
  }
  const directory=path.join(folder,lang)
  fs.mkdirSync(directory,{recursive:true})
  await wc.executeJavaScript('('+renderExample.toString()+')("'+lang+'",'+translations[i]+')')
  try{
   wc.invalidate()
   await new Promise(done=>setTimeout(done,180))
   const image=await wc.capturePage()
   if(image.isEmpty())throw Error('Empty image for '+name)
   fs.writeFileSync(path.join(directory,name+'.jpg'),image.toJPEG(87))
  }finally{
   await wc.executeJavaScript('window.restoreEnglishExample()')
  }
 }
 if(name==='tanks')await wc.executeJavaScript('window.previewLanguage("en")')
}
