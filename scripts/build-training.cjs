// Build a portable, network-disabled copy of the same training site used by Open Demo.
const fs=require('node:fs')
const path=require('node:path')
const esbuild=require('esbuild')
const root=path.resolve(__dirname,'..')
const output=path.join(root,'release','Maestro-Training.html')
const entry="import '@/features/demo/boot.js'"
async function build({capture=false}={}){
 const result=await esbuild.build({
  stdin:{contents:capture?entry+"\nimport locale from '@/lib/i18n';window.previewLanguage=code=>locale.changeLanguage(code).then(()=>true)":entry,loader:'tsx',resolveDir:root},bundle:true,write:false,minify:true,jsx:'automatic',
  define:{'import.meta.env':'{"PROD":true,"DEV":false}', 'process.env.NODE_ENV':'"production"'},
  loader:{'.png':'dataurl','.jpg':'dataurl','.pdf':'dataurl','.svg':'dataurl','.webp':'dataurl','.woff2':'dataurl','.woff':'dataurl','.ttf':'dataurl','.gif':'dataurl','.ico':'dataurl'},
  alias:{'@':path.join(root,'src')},outfile:path.join(root,'training.js'),
  plugins:[{name:'offline-files',setup(build){
   build.onLoad({filter:/src[\\/]main\.tsx$/},args=>({contents:"import {DemoTools} from './features/demo/DemoTools.jsx'\n"+fs.readFileSync(args.path,'utf8').replace('<RouterProvider','<DemoTools/><RouterProvider'),loader:'tsx'}))
   build.onLoad({filter:/routes[\\/]index\.tsx$/},args=>({contents:fs.readFileSync(args.path,'utf8').replaceAll('createHashRouter','createMemoryRouter'),loader:'tsx'}))
   build.onLoad({filter:/DemoModeScreen\.tsx$/},()=>({contents:'export default function Demo(){return null}',loader:'tsx'}))
   build.onResolve({filter:/^\/(shift-)?station\.png$/},args=>({path:path.join(root,'public',args.path)}))
   build.onResolve({filter:/\.css\?inline$/},args=>({path:path.resolve(args.resolveDir,args.path.split('?')[0]),namespace:'inline'}))
   build.onLoad({filter:/.*/,namespace:'inline'},args=>({contents:fs.readFileSync(args.path,'utf8'),loader:'text'}))
  }}]
 })
 const contents=extension=>result.outputFiles.find(f=>f.path.endsWith(extension)).text
 // The Demo toolbar takes the bottom 30px. Only CSS values and quoted sizes match, never base64 data.
 const style=contents('.css').replace(/(?<=[\s:(,*])(\d*\.?\d+)d?vh\b/g,'calc($1*var(--demo-vh,1vh))').replace(/<\/style/gi,'<\\/style')
 const script=contents('.js').replace(/(?<=["'`(])(\d+)d?vh\b/g,'calc($1*var(--demo-vh,1vh))').replace(/<\/script/gi,'<\\/script')
 const csp="default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'"
 const head='<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><title>Maestro Demo Station · Training only</title>'
 
 return '<!doctype html><html lang="en"><head>'+head+'<style>'+style+'</style></head><body><div id="root"></div><script>'+script+'</script></body></html>'

}
module.exports=build
if(require.main===module)build().then(html=>{fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,html);console.log(output)}).catch(error=>{console.error(error.message);process.exitCode=1})
