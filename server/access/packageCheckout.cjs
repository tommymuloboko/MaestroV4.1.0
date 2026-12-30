'use strict';
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

function packageCheckout(out){
  const dest=path.join(out,'maestro-checkout');
  fs.mkdirSync(out);
  fs.mkdirSync(dest);
  for(const file of ['checkout.cjs','postgres.cjs','guard.cjs','pos.cjs','customers.cjs','stockroom.cjs','countryProfiles.json'])
    fs.copyFileSync(path.join(__dirname,file),path.join(dest,file));
  for(const [input,output] of [['customers/model.ts','customer-engine.cjs'],['access/policy.ts','policy.cjs'],['inventory/stockroom.ts','stock-engine.cjs'],['inventory/vat.ts','vat.cjs']]){
    const source=fs.readFileSync(path.join(__dirname,'../../src/features',input),'utf8');
    const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
    fs.writeFileSync(path.join(dest,output),outputText);
  }
  const schema=fs.readFileSync(path.join(__dirname,'postgres.sql'),'utf8');
  const blocks=['access','register'].map(name=>{
    const start='-- BEGIN checkout '+name,end='-- END checkout '+name;
    const sql=schema.split(start)[1];
    if(!sql?.includes(end))throw Error('Missing checkout migration for '+name);
    return sql.split(end)[0];
  });
  fs.writeFileSync(path.join(dest,'postgres.sql'),blocks.join('\n'));
  fs.copyFileSync(path.join(__dirname,'stageCheckout.cjs'),path.join(out,'stageCheckout.cjs'));
  fs.copyFileSync(path.join(__dirname,'CHECKOUT.md'),path.join(out,'START-HERE.md'));
}
if(require.main===module){
  if(process.argv.length!==3)throw Error('Specify a new output directory');
  packageCheckout(path.resolve(process.argv[2]));
}
module.exports={packageCheckout};
