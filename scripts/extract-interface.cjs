// One-way source migration. Only presentation literals are eligible. No model, query or option values.
const ts=require('typescript')
const fs=require('node:fs')
const write=process.argv.includes('--write')
const dictionary='src/locales/interface.json'
const fields=JSON.parse(fs.readFileSync(dictionary,'utf8'))
const byText=new Map()
function flatten(o,p=''){
 for(const [k,v] of Object.entries(o)){
   if(typeof v==='string'){if(!byText.has(v))byText.set(v,p+k)}
   else flatten(v,p+k+'.')
 }
}
flatten(require('../src/locales/en/translation.json'))
flatten(fields)
function key(text){
 if(byText.has(text))return byText.get(text)
 const slug='ui.'+text.replace(/[^a-zA-Z0-9]+/g,'_').slice(0,64).replace(/^_|_$/g,'')
 let k=slug,i=1
 while(fields[k])k=slug+'_'+(++i)
 fields[k]=text
 byText.set(text,k)
 return k
}
const decode=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,'\u00a0')
const attrs=new Set(['title','aria-label','aria-description','placeholder','label','description','alt','emptyMessage','nothingFoundMessage','error','loadingText','confirmLabel','cancelLabel'])
let total=0,files=0
for (const rel of fs.readdirSync('src',{recursive:true}).sort()){
 if(!rel.endsWith('.tsx')||/\.test\.|\.spec\./.test(rel))continue
 const file='src/'+rel,s=fs.readFileSync(file,'utf8')
 if(s.includes('uiText('))continue
 const source=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
 const changes=[],bodies=new Set()
 function mark(n){
   for(let p=n;p;p=p.parent){
     if(ts.isFunctionLike(p)&&p.body){
       const name=p.name?.getText(source)??(ts.isVariableDeclaration(p.parent)?p.parent.name.getText(source):'')
       if(/^[A-Z]|^use[A-Z]/.test(name)&&!p.modifiers?.some(m=>m.kind===ts.SyntaxKind.AsyncKeyword)){
         if(!p.body.getText(source).includes('useUiLanguage(')&&!p.body.getText(source).includes('useTranslation('))bodies.add(p.body)
         return
       }
     }
   }
 }
 function put(n,text,braces){
   const clean=text.trim().replace(/\s*\r?\n\s*/g,' ')
   if(!/[a-zA-Z]{2}/.test(clean)||/^(?:MAESTRO|Maestro|Maestro Station|Maestro Lite|ZMW|USD|ZAR|PDF|CSV|XLSX?|Excel|FTP|PTS-2|PTS|ATG|RFID|TPIN|NRC|QR|mm|kg|ml|km|AM|PM|OK|ID|IP|API|PIN|URL|https?:.*|.*&\w+;)$/.test(clean))return
   const k=key(clean)
   const value="uiText('"+k+"')"
   const piece=(/^\s/.test(text)?"' ' + ":'')+value+(/\s$/.test(text)?" + ' '":'')
   changes.push([ts.isJsxText(n)?n.pos:n.getStart(source),n.end,braces?'{'+piece+'}':piece])
   mark(n)
   total++
 }
 function literal(e){
   if(!e)return
   if(ts.isStringLiteralLike(e))put(e,e.text,false)
   else if(ts.isConditionalExpression(e)){literal(e.whenTrue);literal(e.whenFalse)}
   else if(ts.isParenthesizedExpression(e))literal(e.expression)
   else if(ts.isBinaryExpression(e)&&[ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken,ts.SyntaxKind.AmpersandAmpersandToken].includes(e.operatorToken.kind))literal(e.right)
 }
 function walk(n){
   if(ts.isJsxElement(n)){
     const tag=n.openingElement.tagName.getText(source)
     if(['style','script','code','pre','kbd'].includes(tag))return
     if(tag==='option'&&!n.openingElement.attributes.properties.some(a=>a.name?.getText(source)==='value'))return
   }
   if(ts.isJsxText(n)){
     const text=decode(n.getText(source))
     const raw=decode(s.slice(n.pos,n.end))
     if(text.trim())put(n,raw.replace(/^\s*\n\s*/,'').replace(/\s*\n\s*$/,''),true)
   }
   if(ts.isJsxAttribute(n)&&attrs.has(n.name.getText(source))&&n.initializer){
     if(ts.isStringLiteral(n.initializer))put(n.initializer,decode(n.initializer.text),true)
     else if(ts.isJsxExpression(n.initializer))literal(n.initializer.expression)
   }
   if(ts.isJsxExpression(n)&&(ts.isJsxElement(n.parent)||ts.isJsxFragment(n.parent)))literal(n.expression)
   if(ts.isCallExpression(n)&&/^(notifications\.(show|update)|showNotification)$/.test(n.expression.getText(source))){
     const arg=n.arguments[0]
     if(arg&&ts.isObjectLiteralExpression(arg))for(const p of arg.properties)if(ts.isPropertyAssignment(p)&&['title','message'].includes(p.name.getText(source)))literal(p.initializer)
   }
   ts.forEachChild(n,walk)
 }
 walk(source)
 if(!changes.length)continue
 for(const body of bodies){
   if(ts.isBlock(body))changes.push([body.getStart(source)+1,body.getStart(source)+1,'\n  useUiLanguage();'])
   else{
     changes.push([body.getStart(source),body.getStart(source),'{ useUiLanguage(); return '])
     changes.push([body.end,body.end,'; }'])
   }
 }
 let out=s
 for(const [a,b,value] of changes.sort((a,b)=>b[0]-a[0]))out=out.slice(0,a)+value+out.slice(b)
 const imports=['uiText']
 if(bodies.size&&!s.includes('useUiLanguage'))imports.push('useUiLanguage')
 const prefix="import { "+imports.join(', ')+" } from '@/lib/i18n';\n"
 out=out.replace(/^(?:\uFEFF)?(?:['"]use client['"];?\r?\n)?/,m=>m+prefix)
 const checked=ts.createSourceFile(file,out,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
 if(checked.parseDiagnostics.length)throw Error(file+' '+checked.parseDiagnostics[0].messageText)
 if(write)fs.writeFileSync(file,out)
 files++
}
if(write)fs.writeFileSync(dictionary,JSON.stringify(fields,null,2)+'\n')
console.log({total,files,keys:Object.keys(fields).length})
