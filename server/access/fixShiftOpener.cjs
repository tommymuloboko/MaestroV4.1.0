'use strict';
const fs=require('node:fs');
const path=require('node:path');
const original='[company_id, station_id, attendant_mode, req.user?.id || null]';
const corrected='[company_id, station_id, attendant_mode, req.user?.userId || req.user?.id || null]';
function fixShiftOpener(source){
  if(source.includes(corrected))return source;
  if(source.split(original).length!==2||!source.includes('INSERT INTO shifts (company_id, station_id, start_datetime, status, attendant_mode, created_by,'))
    throw Error('Unrecognized shift opening route. No changes made.');
  return source.replace(original,corrected);
}
if(require.main===module){
  if(!process.argv[2])throw Error('Specify the station-server-3001 directory');
  const file=path.resolve(process.argv[2],'routes/shifts.routes.js');
  const source=fs.readFileSync(file,'utf8');
  const patched=fixShiftOpener(source);
  if(source!==patched){
    fs.copyFileSync(file,file+'.before-opener-fix',fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(file,patched);
  }
  console.log('Shift opening route ready. Restart the station API to load the change.');
}
module.exports={fixShiftOpener};
