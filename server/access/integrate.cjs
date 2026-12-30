'use strict';
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

function prepare(root){
  const read=file=>fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n');
  let index=read('index.js'),auth=read('routes/auth.routes.js'),middleware=read('middleware/auth.js');
  if(index.includes('maestro-checkout/checkout.cjs'))throw Error('Stage from a station source without the standalone checkout adapter. The full integration already includes checkout.');
  if(!index.includes('const stationAccess =')){
    for(const marker of ["app.use('/api/auth', authRoutes);","await initializeServices();","const database = require('./utils/database');"]){
      if(!index.includes(marker))throw Error('Unrecognized station server: '+marker);
    }
    index=index.replace("app.use('/api/auth', authRoutes);",`const stationAccess = require('./access/postgres.cjs')({
  db:database, bcrypt:require('bcrypt'), jwt:require('jsonwebtoken'), policy:require('./access/policy.cjs'),
  secret:process.env.JWT_SECRET, expiry:process.env.JWT_EXPIRY||'24h',
});
app.use('/api/access',stationAccess.handle);
app.use('/api',stationAccess.guard);
app.use('/api/auth', authRoutes);`)
      .replace('await initializeServices();',"await initializeServices();\n    if (!process.env.JWT_SECRET) throw Error('Set JWT_SECRET before starting the station API');\n    await stationAccess.migrate();")
      .replace("Accept, Authorization'","Accept, Authorization, X-Supervisor, X-Supervisor-Pin'");
    auth=auth.replace('        u.is_active\n','        u.access_version, u.is_active\n')
      .replace('full_name, email, is_active\n      FROM users','full_name, email, is_active, access_version\n      FROM users')
      .replaceAll('      userId: user.id,','      userId: user.id, accessVersion: user.access_version,')
      .replace('    // Get current roles',`    if (user.access_version !== (decoded.accessVersion ?? 0)) return res.status(401).json({message:'Sign in again'});
    user.station_id = decoded.stationId || user.station_id;
    // Get current roles`)
      .replace(/await db.query\(\s*'UPDATE users SET password_hash/,"const passwordUpdate = await db.query(\n      'UPDATE users SET password_hash")
      .replace('    // Mirror to Supabase (best-effort)',"    if (!passwordUpdate.rowCount) return res.status(401).json({message:'Sign in again'});\n    // Mirror to Supabase (best-effort)")
      .replace('UPDATE users SET password_hash = $1 WHERE id = $2','UPDATE users SET password_hash = $1, access_version = access_version + 1 WHERE id = $2 AND access_version = $3')
      .replace('[new_password_hash, decoded.userId]', '[new_password_hash, decoded.userId, decoded.accessVersion ?? 0]');
    if(!auth.includes('decoded.accessVersion ?? 0]') || !auth.includes('u.access_version') || !auth.includes('is_active, access_version') ||
       !auth.includes('user.access_version !==') || auth.split('accessVersion: user.access_version').length!==3)throw Error('Unknown station authentication format');
    middleware=middleware.replace('stationId: user.station_id,\n        roles: roles','stationId: req.accessStation || user.station_id,\n        roles: roles');
  }
  if(!index.includes("require('./access/nozzles.cjs')")&&index.includes('ptsPollingService')){
    if(!index.includes('await stationAccess.migrate();')||!index.includes('await initializeServices();'))throw Error('Unknown station startup sequence');
    index=index.replace('await initializeServices();',`const nozzleGuard = require('./access/nozzles.cjs');
    if (PTS_POLLING_ENABLED) nozzleGuard.protect(ptsPollingService);
    await initializeServices();`).replace('await stationAccess.migrate();',`await stationAccess.migrate();
    if (PTS_POLLING_ENABLED) await nozzleGuard.start(database, ptsPollingService, syncService.getStationConfig());`);
    index=index.replaceAll('server.close(() => {','server.close(async () => {')
      .replaceAll('          ptsPollingService.stop();','          await nozzleGuard.stop(database);\n          ptsPollingService.stop();');
  }
  if(!index.includes("app.use('/api/handover/calibration/save'"))
    index=index.replace("app.use(express.json());","app.use('/api/handover/calibration/save',express.json({limit:'6mb'}));\napp.use(express.json());");
  if(!index.includes("app.use('/api/handover/customers'"))
    index=index.replace("app.use(express.json());","app.use('/api/handover/customers',express.json({limit:'2mb'}));\napp.use(express.json());");
  const compile=file=>ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../src/features/',file),'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const generated=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../src/features/access/policy.ts'),'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  const shifts='routes/shifts.routes.js';
  const routes={};
  const attendants='routes/attendants.routes.js';
  if(fs.existsSync(path.join(root,attendants))){
    const source=read(attendants);
    if(!source.includes('profile_notes')){
      const updated=source.replace('nrc, country, created_at`;', 'nrc, country, created_at, tag_number, start_date, profile_notes`;')
        .replace('country, created_at, synced)', 'country, created_at, synced, start_date, profile_notes)')
        .replace('$7, now(), FALSE)', '$7, now(), FALSE, $8, $9)')
        .replace('nrc || null, country]', 'nrc || null, country, req.body.start_date || null, req.body.profile_notes || null]')
        .replace('    if (updates.length === 0)', ()=>`    for (const field of ['start_date','profile_notes']) {
      if (req.body[field] !== undefined) {
        updates.push(field + ' = $' + paramCount++);
        params.push(req.body[field] || null);
      }
    }
    if (updates.length === 0)`);
      if(!updated.includes('tag_number, start_date, profile_notes')||!updated.includes('synced, start_date, profile_notes')||
        !updated.includes('FALSE, $8, $9')||!updated.includes('req.body.profile_notes')||!updated.includes("['start_date','profile_notes']"))
        throw Error('Unknown station attendant profile format');
      routes[attendants]=updated;
    }
  }
  const pts='routes/pts.routes.js';
  if(fs.existsSync(path.join(root,pts))){
    const source=read(pts);
    const marker='    ptsPollingService.setAuthorizationContext({';
    if(!source.includes('ptsPollingService.canStartDelivery?.(pumpNumber)')){
      if(!source.includes(marker))throw Error('Unknown pump authorisation route');
      routes[pts]=source.replace(marker,`    if (!ptsPollingService.canStartDelivery?.(pumpNumber)) {
      return res.status(409).json({message:'Wait for a fresh pump reading and completion of the previous transaction.'});
    }
${marker}`);
    }else routes[pts]=source;
  }
  if(fs.existsSync(path.join(root,shifts))){
    const source=read(shifts);
    if(source.includes('d.company_name as debtor_name'))
      routes[shifts]=require('./fixCashup.cjs').fixCashupQuery(source);
    if(source.includes('[company_id, station_id, attendant_mode, req.user?.id || null]'))
      routes[shifts]=require('./fixShiftOpener.cjs').fixShiftOpener(routes[shifts]??source);
  }
  return {...routes,'index.js':index,'routes/auth.routes.js':auth,'middleware/auth.js':middleware,
    'access/nozzle-engine.cjs':compile('security/nozzleWatch.ts'),
    'access/calibration-engine.cjs':compile('calibration/engine.ts'),
    'access/calibration.cjs':fs.readFileSync(path.join(__dirname,'calibration.cjs'),'utf8'),
    'access/delivery-engine.cjs':compile('fuelDeliveries/delivery.ts').replace('../calibration/engine','./calibration-engine.cjs'),
    'access/customer-engine.cjs':compile('customers/model.ts'),
    'access/vat.cjs':compile('inventory/vat.ts'),
    'access/deliveries.cjs':fs.readFileSync(path.join(__dirname,'deliveries.cjs'),'utf8'),
    'access/pumps.cjs':compile('pumps/api/pumps.normalizers.ts'),
    'access/policy.cjs':generated,'access/postgres.cjs':fs.readFileSync(path.join(__dirname,'postgres.cjs'),'utf8'),
    'access/handover.cjs':fs.readFileSync(path.join(__dirname,'handover.cjs'),'utf8'),
    'access/stock-engine.cjs':ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../src/features/inventory/stockroom.ts'),'utf8'),
      {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
    ...Object.fromEntries(['pos.cjs','customers.cjs','stockroom.cjs','nozzles.cjs','countryProfiles.json'].map(file=>['access/'+file,fs.readFileSync(path.join(__dirname,file),'utf8')])),
    'access/guard.cjs':fs.readFileSync(path.join(__dirname,'guard.cjs'),'utf8'),
    'access/postgres.sql':fs.readFileSync(path.join(__dirname,'postgres.sql'),'utf8')};
}
function install(root,out){
  const changes=prepare(root);
  for(const [file,source] of Object.entries(changes)){
    const target=path.join(out,file);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    if(!fs.existsSync(target)||fs.readFileSync(target,'utf8').replaceAll('\r\n','\n')!==source)
      fs.writeFileSync(target,source);
  }
}
if(require.main===module){
  if(!process.argv[2])throw Error('Specify the station-server-3001 directory');
  const root=path.resolve(process.argv[2]);
  install(root,process.argv[3]?path.resolve(process.argv[3]):root);
}
module.exports={install,prepare};
