'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

function prepare(source){
  const auth='app.use(authMiddleware);';
  const init='await initializeServices();';
  if(source.includes('stationAccess')||source.includes('maestro-checkout')||source.includes('/handover/pos'))
    throw Error('Checkout or station access already installed. Review the existing integration.');
  for(const marker of [auth,init,"const database = require('./utils/database');"]){
    if(source.split(marker).length!==2)throw Error('Unrecognised station-server-3001 entry point. No changes made.');
  }
  if(source.indexOf(auth)>source.indexOf('// 404 handler')&&source.includes('// 404 handler'))
    throw Error('Authentication must run before the final 404 handler.');
  return source.replace("app.use(express.json());","app.use('/api/handover/customers',express.json({limit:'2mb'}));\napp.use(express.json());").replace(auth,auth+`
const cashierCheckout = require('./maestro-checkout/checkout.cjs')(database,{
  secret:process.env.JWT_SECRET,bcrypt:require('bcrypt'),jwt:require('jsonwebtoken')
});
app.use('/api',cashierCheckout.handle);`).replace(init,init+'\n    await cashierCheckout.migrate();')
    .replace("Accept, Authorization'","Accept, Authorization, X-Supervisor, X-Supervisor-Pin'")
    .replace(/(app\.get\('\/api\/health',[\s\S]*?res\.json\(\{)/,'$1\n    checkout: true,');
}
function checkSyntax(file){
  const result=spawnSync(process.execPath,['--check',file],{windowsHide:true,encoding:'utf8'});
  if(result.status!==0)throw Error('Cannot verify syntax of '+path.basename(file)+'. Check the installed Node.js version.');
}
function stage(root,out){
  const updated=prepare(fs.readFileSync(path.join(root,'index.js'),'utf8'));
  fs.mkdirSync(out);
  fs.cpSync(path.join(__dirname,'maestro-checkout'),path.join(out,'maestro-checkout'),{recursive:true});
  const entry=path.join(out,'index.js');
  fs.writeFileSync(entry,updated,{flag:'wx',mode:0o600});
  checkSyntax(entry);
}

// Use only on a stopped legacy station server. No SQL or service commands run here.
function install(root){
  if(Number(process.versions.node.split('.')[0])<18)throw Error('Node.js 18 or later is required.');
  const entry=path.join(root,'index.js'),dest=path.join(root,'maestro-checkout');
  if(!fs.lstatSync(entry).isFile())throw Error('Expected a regular station index.js.');
  const source=fs.readFileSync(entry,'utf8');
  prepare(source);
  if(fs.existsSync(dest))throw Error('The checkout folder already exists. Review the existing installation.');
  if(!fs.existsSync(path.join(root,'middleware','auth.js'))||
    !/\btransaction\b/.test(fs.readFileSync(path.join(root,'utils','database.js'),'utf8')))
    throw Error('Station authentication or database transaction support is missing.');
  const files=['checkout.cjs','postgres.cjs','postgres.sql','guard.cjs','policy.cjs','pos.cjs','customers.cjs','customer-engine.cjs','stockroom.cjs','stock-engine.cjs','countryProfiles.json','vat.cjs'];
  for(const file of files){
    const target=path.join(__dirname,'maestro-checkout',file);
    if(!fs.statSync(target).isFile())throw Error('Incomplete package. Extract the entire checkout ZIP.');
    if(file.endsWith('.cjs'))checkSyntax(target);
  }
  const backup=fs.mkdtempSync(path.join(root,'.checkout-backup-'));
  const staged=path.join(backup,'staged');
  stage(root,staged);
  fs.writeFileSync(path.join(backup,'index.js.original'),source,{flag:'wx',mode:0o600});
  const next=path.join(staged,'index.js');
  fs.chmodSync(next,fs.statSync(entry).mode&0o777);
  if(fs.readFileSync(entry,'utf8')!==source||fs.readFileSync(next,'utf8')!==prepare(source)||fs.existsSync(dest))
    throw Error('Station files changed while staging. Review the installation before continuing.');
  const moduleDir=path.join(staged,'maestro-checkout');
  fs.renameSync(moduleDir,dest);
  try{fs.renameSync(next,entry)}
  catch(error){fs.renameSync(dest,moduleDir);throw error}
  return path.join(backup,'index.js.original');
}
if(require.main===module){
  try{
    if(process.argv.length!==4)throw Error('Usage: node stageCheckout.cjs <server folder> <new staging folder> OR node stageCheckout.cjs --install <stopped server folder>');
    if(process.argv[2]==='--install'){
      const backup=install(fs.realpathSync(process.argv[3]));
      console.log('Checkout files installed. Original entry point saved at '+backup);
      console.log('Start the station API normally, check its startup logs, then use Retry checkout in Maestro.');
    }else{
      stage(path.resolve(process.argv[2]),path.resolve(process.argv[3]));
      console.log('Checkout staged for review. The running station has not changed.');
    }
  }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={stage,install};
