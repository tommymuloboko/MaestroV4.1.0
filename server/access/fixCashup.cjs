'use strict';
const fs=require('node:fs');
const path=require('node:path');

// Support both station schema versions without changing any database columns.
const debtorName="COALESCE(NULLIF(to_jsonb(d)->>'customer_name', ''), to_jsonb(d)->>'company_name') as debtor_name";
function fixCashupQuery(source){
  if(source.includes(debtorName))return source;
  const before='d.company_name as debtor_name';
  if(source.split(before).length!==2||!source.includes('LEFT JOIN debtors d ON c.debtor_id = d.id'))
    throw Error('Unrecognized station cash-up query. No changes made.');
  return source.replace(before,debtorName);
}
if(require.main===module){
  if(!process.argv[2])throw Error('Specify the station-server-3001 directory');
  const file=path.resolve(process.argv[2],'routes/shifts.routes.js');
  const source=fs.readFileSync(file,'utf8');
  const patched=fixCashupQuery(source);
  if(patched!==source){
    fs.copyFileSync(file,file+'.before-cashup-fix',fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(file,patched);
  }
  console.log('Cash-up query ready. Restart the station API to load the change.');
}
module.exports={fixCashupQuery,debtorName};
