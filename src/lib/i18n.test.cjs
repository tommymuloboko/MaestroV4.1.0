const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {buildSync}=require('esbuild')
const source=buildSync({
  stdin:{contents:"export * from './i18n';export * from '../features/reports/reportLanguage';export * from './catalog';export {default as i18n} from './i18n';export {noticeText} from '../features/notifications/noticeText';export {routeAllowed} from '../features/access/policy'",resolveDir:__dirname},
  alias:{'@':path.join(__dirname,'..')},bundle:true,platform:'node',write:false,
})
const values=new Map(),writes=[]
const localStorage={
  getItem:key=>values.get(key)??null,
  setItem:(key,value)=>{values.set(key,value);writes.push(key)},
}
const bundle={exports:{}}
new Function('module','exports','require','localStorage',source.outputFiles[0].text)(bundle,bundle.exports,require,localStorage)
const {i18n,english,LANGUAGE_OPTIONS,catalogs,languageCode,activateLocale,setProfileLanguage,uiText,uiLabel,validTranslation,saveTranslation,noticeText,routeAllowed}=bundle.exports
const a={companyId:'c1',stationId:'s1',id:'1',username:'operator'}
const b={...a,id:'2'}
test('English default and fallback, independent profiles and no operational writes',()=>{
  values.set('maestro_language','fr')
  activateLocale(a)
  assert.equal(i18n.language,'en')
  assert.equal(languageCode('bem-ZM'),'bem')
  assert.equal(languageCode('unknown'),'en')
  assert.equal(setProfileLanguage('bem'),true)
  activateLocale(null)
  assert.equal(i18n.language,'en')
  activateLocale(b)
  assert.equal(i18n.language,'en')
  setProfileLanguage('pt')
  activateLocale(a)
  assert.equal(i18n.language,'bem')
  const missing=Object.keys(english).find(k=>!catalogs.bem[k]&&!english[k].includes('{{'))
  assert.equal(uiText(missing),english[missing])
  activateLocale({...a,companyId:'other'})
  assert.equal(i18n.language,'en')
  activateLocale(b)
  assert.equal(i18n.language,'pt')
  assert.ok(writes.every(k=>k.startsWith('maestro.locale.v1:')))
})
test('offline languages share key terms and protect operational strings',()=>{
  activateLocale(a)
  for(const {value} of LANGUAGE_OPTIONS){
    setProfileLanguage(value)
    assert.equal(i18n.language,value)
    assert.equal(i18n.dir(),value==='ar'?'rtl':'ltr')
    if(value==='sw'){
      assert.equal(uiLabel('Diesel'),'Dizeli')
      assert.equal(uiLabel('Unleaded'),'Petroli isiyo na risasi')
      assert.equal(uiLabel('Diesel X50'),'Diesel X50')
    }
    if(value!=='en'){
      for(const label of ['Start date','End date','Yesterday','Last 7 Days','Rows per page','Next page','System Online']){
        assert.notEqual(uiLabel(label),label,value+' '+label)
      }
    }
    if(value==='es'){
      assert.equal(uiLabel('Business overview'),'Resumen del negocio')
      assert.equal(uiLabel('Switch language'),'Cambiar idioma')
    }
    if(value!=='en'&&value!=='es'){
      for(const k of ['Dashboard','Sales Receipt','Pump offline','High volume','This field is required.','Payment Method','End Shift']){
        assert.notEqual(uiLabel(k),k,value+' '+k)
      }
    }
    assert.equal(uiLabel('TX-00071'), 'TX-00071')
    assert.equal(noticeText({id:'exception1',title:'Tank exception',message:'Cash'}),'Cash')
  }
  setProfileLanguage('fr')
  assert.match(noticeText({id:'start1',reminder:true,message:'Check that the 07:30 shift is open.'}),/Vérifiez.*07:30/)
  assert.equal(uiLabel('High amount'),'Montant élevé')
})
test('translation settings are permission gated, station specific, and support reset',()=>{
  assert.equal(routeAllowed('/settings/translations',()=>false),false)
  assert.equal(routeAllowed('/settings/translations',p=>p==='settings.stations'),true)
  assert.equal(validTranslation('Pump {{id}}','Pompe {{id}}'),true)
  assert.equal(validTranslation('Pump {{id}}','Pompe {{other}}'),false)
  assert.equal(validTranslation('Pump','<b>Pompe</b>'),false)
  activateLocale(a)
  setProfileLanguage('fr')
  assert.equal(saveTranslation('fr','nav.dashboard','Accueil'),true)
  assert.equal(uiText('nav.dashboard'),'Accueil')
  activateLocale({...a,stationId:'s2'})
  assert.equal(uiText('nav.dashboard'),'Tableau de bord')
  activateLocale(a)
  assert.equal(uiText('nav.dashboard'),'Accueil')
  assert.equal(saveTranslation('fr','nav.dashboard',null),true)
  assert.equal(uiText('nav.dashboard'),'Tableau de bord')
})
test('all extracted interface keys exist in English',()=>{
  const dir=path.resolve(__dirname,'..')
  for(const file of fs.readdirSync(dir,{recursive:true}).filter(p=>p.endsWith('.tsx'))){
    for(const [,key] of fs.readFileSync(path.join(dir,file),'utf8').matchAll(/uiText\('([^']+)'\)/g)){
      assert.ok(english[key],file+' '+key)
    }
  }
  console.log('Offline catalog keys',Object.fromEntries(Object.entries(catalogs).map(([code,pack])=>[code,Object.keys(pack).length])))
})
test('sign-in choice and reviewed offline files persist, but cannot cross station or language',()=>{
  const {reviewFile,reviewChanges}=bundle.exports
  activateLocale(null)
  setProfileLanguage('sw')
  activateLocale(a)
  assert.equal(i18n.language,'sw')
  activateLocale(null)
  activateLocale(a)
  assert.equal(i18n.language,'sw')
  const file=JSON.parse(reviewFile('sw',['nav.dashboard','nav.settings']))
  assert.equal(reviewChanges('sw',JSON.stringify(file)).count,0)
  file.rows[0].translation='Ubao'
  const raw=JSON.stringify(file)
  const pending=reviewChanges('sw',raw)
  assert.equal(pending.count,1)
  activateLocale({...a,stationId:'s2'})
  assert.equal(pending.apply(),false)
  activateLocale(a)
  assert.throws(()=>reviewChanges('pt',raw))
  file.rows[1].translation='<script>'
  assert.throws(()=>reviewChanges('sw',JSON.stringify(file)))
  assert.equal(uiText('nav.dashboard'),'Dashibodi')
  assert.equal(reviewChanges('sw',raw).apply(),true)
  assert.equal(uiText('nav.dashboard'),'Ubao')
})

test('Kiswahili covers every report category, title, description and main report screen label',()=>{
  const root=path.join(__dirname,'../features/reports')
  const code=buildSync({entryPoints:[path.join(root,'reportGroups.ts')],bundle:true,platform:'node',packages:'external',write:false})
  const reports={exports:{}}
  new Function('module','require',code.outputFiles[0].text)(reports,require)
  activateLocale(a)
  setProfileLanguage('sw')
  for(const group of reports.exports.reportGroups){
    assert.notEqual(uiLabel(group.label),group.label)
    for(const {title,description} of group.reports){
      assert.notEqual(uiLabel(title),title)
      assert.notEqual(uiLabel(description),description)
    }
  }
  for(const file of fs.readdirSync(root,{recursive:true}).filter(name=>name.endsWith('.tsx'))){
    for(const [,key] of fs.readFileSync(path.join(root,file),'utf8').matchAll(/uiText\('([^']+)'/g)){
      assert.ok(catalogs.sw[key],file+' '+key)
    }
  }
})

test('Swahili report notes and CSV totals preserve amounts, identifiers and custom names',()=>{
  const {reportNote,reportCell,appendReportTotals}=bundle.exports
  activateLocale(a)
  setProfileLanguage('sw')
  assert.equal(reportCell('Customer','Diesel'),'Diesel')
  assert.equal(reportCell('Fuel grade','Diesel'),'Dizeli')
  assert.equal(reportCell('Fuel grade','Premium X50'),'Premium X50')
  assert.equal(reportCell('Amount',123.45),123.45)
  assert.match(reportNote('Read-only snapshot of open shifts. Refreshes every 30 seconds.'),/sekunde 30/)
  assert.match(reportNote('PTS transactions · 42 checked.'),/42 imekaguliwa/)
  assert.match(reportNote('Tank A has no usable volume readings.'),/^Tank A halina/)
  const summary={title:'Totals per grade',grades:[{grade:'Diesel',litres:44,amount:88}],total:{grade:'Grand total',litres:44,amount:88}}
  const csv=appendReportTotals('detail',summary)
  assert.match(csv,/Jumla kwa aina ya mafuta/)
  assert.match(csv,/"Dizeli",44.000,88.00/)
  assert.match(csv,/"Jumla kuu",44.000,88.00$/)
  setProfileLanguage('en')
  assert.match(appendReportTotals('detail',summary),/"Grand total",44.000,88.00$/)
})

test('expanded reports sidebar renders the overview, fuel links and nested groups in every language',()=>{
  const React=require('react')
  const {renderToStaticMarkup}=require('react-dom/server')
  const sidebar=fs.readFileSync(path.join(__dirname,'../layouts/SideNav.tsx'),'utf8')
  const component=sidebar.slice(sidebar.indexOf('function SidebarGroup('),sidebar.indexOf('export default function SideNav'))
  const js=require('esbuild').transformSync(component,{loader:'tsx',jsx:'transform'}).code
  const library={exports:{}}
  const code=buildSync({entryPoints:[path.join(__dirname,'../features/reports/reportGroups.ts')],bundle:true,platform:'node',packages:'external',write:false})
  new Function('module','require',code.outputFiles[0].text)(library,require)
  const {reportGroups}=library.exports
  const paths={reports:'/reports'}
  const reportUrl=slug=>'/reports/'+slug
  const dropdownSource=sidebar.slice(sidebar.indexOf('const reportsDropdown:'),sidebar.indexOf('const managementDropdown:'))
  const dropdownJS=require('esbuild').transformSync(dropdownSource,{loader:'ts'}).code
  const reportsDropdown=new Function('paths','sidebarIcons','IconReportAnalytics','fuelMenu','reportUrl',dropdownJS+';return reportsDropdown')(
    paths,{reports:()=>null},()=>null,library.exports.fuelMenu,reportUrl)
  const dependencies={React,reportGroups,uiLabel,reportsDropdown,paths,dropdowns:{reports:reportsDropdown},
    useTranslation:()=>({t:i18n.t.bind(i18n)}),forecourtDropdown:null,IconChevronRight:()=>null,
    Collapse:({children})=>children,Link:({to,children})=>React.createElement('a',{href:to},children),
    reportUrl}
  const Group=new Function(...Object.keys(dependencies),js+';return SidebarGroup')(...Object.values(dependencies))
  const render=()=>renderToStaticMarkup(React.createElement(Group,{groupKey:'reports',pathname:'/',visible:reportsDropdown.children,allows:()=>true,opened:true}))
  activateLocale(a)
  for(const {value:language} of LANGUAGE_OPTIONS){
    setProfileLanguage(language)
    const html=render()
    for(const group of reportGroups){
      if(language!=='en')assert.notEqual(uiLabel(group.label),group.label)
      for(const label of [group.key==='fuel'?'Reports Overview':group.label,...group.reports.map(r=>r.title)]){
        const text=uiLabel(label)
        if(language!=='en')assert.notEqual(text,label)
        else assert.equal(text,label)
        assert.ok(html.includes(renderToStaticMarkup(React.createElement('span',null,text))),language+' '+label+' → '+text)
      }
    }
  }
})

test('Portuguese support controls, chapters, guides and PDF are localized',()=>{
  activateLocale(a)
  setProfileLanguage('pt')
  const root=path.join(__dirname,'../features/support')
  const screen=fs.readFileSync(path.join(root,'SupportScreen.tsx'),'utf8')
  for(const [,key] of screen.matchAll(/uiText\('([^']+)'/g)){
    assert.ok(catalogs.pt[key],key)
    assert.notEqual(uiText(key),english[key],key)
  }
  const compiled=buildSync({stdin:{contents:"export * from './topics';export * from './manualPdf'",resolveDir:root},
    bundle:true,platform:'node',packages:'external',write:false})
  const guides={exports:{}}
  new Function('module','require',compiled.outputFiles[0].text)(guides,require)
  const manual=require('../locales/pt/manual.json')
  const topics=guides.exports.topics.map(topic=>{
    const entry=manual[topic.id]
    assert.ok(entry,topic.id)
    assert.notEqual(uiLabel(topic.group),topic.group)
    for(const key of ['title','menu','intro','tip']){
      assert.ok(entry[key].trim())
      assert.notEqual(entry[key],topic[key],topic.id+' '+key)
    }
    assert.equal(entry.steps.length,topic.steps.length)
    assert.ok(entry.steps.every((s,i)=>s.trim()&&s!==topic.steps[i]))
    return {...topic,...entry}
  })
  const pdf=guides.exports.createManual(topics,'pt')
  assert.equal(pdf.getNumberOfPages(),topics.length)
  assert.ok(pdf.output('arraybuffer').byteLength>0)
})

test('Kiswahili shop, inventory and support labels and all guide steps are available',()=>{
  activateLocale(a)
  setProfileLanguage('sw')
  for(const file of ['fuelPos/screens/Shop','inventory/screens/Catalogue','support/SupportScreen']){
    const source=fs.readFileSync(path.join(__dirname,'../features',file+'.tsx'),'utf8')
    for(const [,key] of source.matchAll(/uiText\('([^']+)'/g))assert.ok(catalogs.sw[key],key)
  }
  for(const label of ['Shop Inventory','Shop Items','All Items','Lubricants','Accessories','Beverages','Snacks','Auto Care','Mineral Water 500 ml','In Stock','Open Orders','Getting started']){
    assert.notEqual(uiLabel(label),label)
  }
  const manual=require('../locales/sw/manual.json')
  const compiled=buildSync({entryPoints:[path.join(__dirname,'../features/support/topics.ts')],bundle:true,platform:'node',write:false})
  const guides={exports:{}}
  new Function('module',compiled.outputFiles[0].text)(guides)
  for(const topic of guides.exports.topics){
    const entry=manual[topic.id]
    assert.ok(entry,topic.id)
    assert.equal(entry.steps.length,topic.steps.length)
    assert.notEqual(entry.title,topic.title)
    assert.ok(entry.steps.every((s,i)=>s.trim()&&s!==topic.steps[i]))
  }
})

test('every manual page has separate Kiswahili and Portuguese screenshots',()=>{
  const root=path.join(__dirname,'../features/support')
  const code=buildSync({stdin:{contents:"export * from './localizedImages'; export * from './images'; export * from './topics'",resolveDir:root},
    bundle:true,platform:'node',loader:{'.jpg':'file'},outdir:'manual-test',write:false})
  const result={exports:{}}
  new Function('module',code.outputFiles.find(f=>f.path.endsWith('.js')).text)(result)
  const {topics,screenshots,ptScreens,swScreens}=result.exports
  const assets=new Set()
  for(const {id} of topics){
    for(const files of [screenshots,ptScreens,swScreens]){
      assert.ok(files[id],id)
      assert.ok(!assets.has(files[id]),files[id])
      assets.add(files[id])
    }
  }
})
