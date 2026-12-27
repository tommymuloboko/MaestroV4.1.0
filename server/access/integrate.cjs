'use strict';
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

function prepare(root){
  const read=file=>fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n');
  let index=read('index.js'),auth=read('routes/auth.routes.js'),middleware=read('middleware/auth.js');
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
  const generated=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../src/features/access/policy.ts'),'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  return {'index.js':index,'routes/auth.routes.js':auth,'middleware/auth.js':middleware,
    'access/policy.cjs':generated,'access/postgres.cjs':fs.readFileSync(path.join(__dirname,'postgres.cjs'),'utf8'),
    'access/handover.cjs':fs.readFileSync(path.join(__dirname,'handover.cjs'),'utf8'),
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
