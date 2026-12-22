'use strict';
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');

function ensure(condition,status=403,message='Access denied'){
  if(!condition)throw Object.assign(new Error(message),{status});
}
const validText=value=>typeof value==='string' && value.trim().length>0 && value.length<=100;
const subset=(values,allowed)=>Array.isArray(values)&&values.length<=allowed.length&&
  new Set(values).size===values.length&&values.every(value=>allowed.includes(value));
const schema=readFileSync(join(__dirname,'postgres.sql'),'utf8').trim();

module.exports=function stationAccess({db,bcrypt,jwt,policy,secret,expiry='24h',rounds=12}){
  const {presets,roleFor,allActions,gatedActions}=policy;
  const people=`SELECT u.id,u.username,COALESCE(u.full_name,u.username) AS name,u.is_active AS active,
    u.company_id,u.station_id,u.access_version,a.role_key,a.station_ids,
    ARRAY(SELECT r.name FROM roles r JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=u.id ORDER BY r.name) AS legacy
    FROM users u LEFT JOIN maestro_access_users a ON a.user_id=u.id`;
  function roleId(user){
    const roles=user.legacy.map(roleFor).filter(Boolean);
    if(roles.some(role=>role.id==='admin'))return 'admin';
    return user.role_key??roles[0]?.id??'unassigned';
  }
  const ids=user=>user.station_ids??(user.station_id?[user.station_id]:[]);
  function audit(client,actor,action,target,result='saved'){
    return client.query('INSERT INTO maestro_access_log(company_id,station_id,actor_id,action,target,result) VALUES($1,$2,$3,$4,$5,$6)',
      [actor.company_id,actor.current,actor.id,action,String(target).slice(0,160),result]);
  }
  async function identity(client,claims){
    const user=(await client.query(people+' WHERE u.id=$1 AND u.is_active',[claims.userId])).rows[0];
    ensure(user && user.company_id===claims.companyId && user.access_version===(claims.accessVersion??0),401,'Sign in again');
    const current=claims.stationId??user.station_id;
    const config=(await client.query('SELECT roles,rules FROM maestro_access_policy WHERE company_id=$1',[user.company_id])).rows[0]??{roles:presets,rules:[]};
    const role=config.roles.find(r=>r.id===roleId(user));
    ensure(role);
    const admin=role.id==='admin';
    const stations=(await client.query('SELECT id,name FROM stations WHERE company_id=$1 AND is_active AND ($2 OR id=ANY($3::uuid[])) ORDER BY name',
      [user.company_id,admin,ids(user)])).rows;
    ensure(stations.some(s=>s.id===current));
    return {...user,current,admin,config,stations,role};
  }
  function session(actor){
    return {role:actor.role.name,administrator:actor.admin,grants:actor.role.grants,stations:actor.stations,rules:actor.config.rules};
  }
  async function directory(client,actor){
    const can=key=>actor.role.grants.includes('settings.'+key);
    ensure(['users','permissions','access','rules','audit'].some(can));
    const staff=can('users')||can('access');
    const records=staff?(await client.query(people+' WHERE u.company_id=$1 ORDER BY u.username',[actor.company_id])).rows:[];
    const employees=records.filter(u=>actor.admin||ids(u).includes(actor.current)).map(u=>({
      id:u.id,username:u.username,name:u.name,role:roleId(u),active:u.active,
      stations:actor.admin?ids(u):[actor.current]
    }));
    const logs=can('audit')?(await client.query(`SELECT l.happened_at AS time,u.username AS actor,s.name AS station,l.action,l.target,l.result
      FROM maestro_access_log l LEFT JOIN users u ON u.id=l.actor_id LEFT JOIN stations s ON s.id=l.station_id
      WHERE l.company_id=$1 AND ($2 OR l.station_id=$3) ORDER BY l.id DESC LIMIT 500`,[actor.company_id,actor.admin,actor.current])).rows:[];
    return {employees,logs,stations:actor.stations,roles:staff||can('permissions')?actor.config.roles:[],rules:can('rules')?actor.config.rules:[]};
  }
  async function hash(password){
    ensure(typeof password==='string'&&password.trim().length>=12&&Buffer.byteLength(password,'utf8')<=72,400,'Password must be at least 12 characters and at most 72 UTF-8 bytes');
    return bcrypt.hash(password,rounds);
  }
  async function change(client,claims,input){
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[claims.companyId]);
    const actor=await identity(client,claims);
    ensure(actor.admin);
    const {company_id:company,config}=actor;
    const {kind,id}=input;
    ensure(['employee','password','stations','role','rules','delete'].includes(kind),400,'Invalid change');
    let target=id,result='saved';
    if(kind==='role'||kind==='rules'){
      if(kind==='role'){
        ensure(validText(input.name)&&subset(input.grants,allActions)&&input.grants.length,400,'Invalid role');
        const role=config.roles.find(item=>item.id===id);
        ensure(!id||role&&role.id!=='admin');
        ensure(!config.roles.some(r=>r!==role&&r.name.toLowerCase()===input.name.trim().toLowerCase()),409,'Duplicate role name');
        target=id||randomUUID();
        const edited={id:target,name:input.name.trim(),grants:input.grants};
        if(role)Object.assign(role,edited);else config.roles.push(edited);
      }else{
        ensure(subset(input.rules,gatedActions),400,'Invalid approval rules');
        config.rules=input.rules;
        target=input.rules.join(', ');
      }
      await client.query(`INSERT INTO maestro_access_policy(company_id,roles,rules) VALUES($1,$2,$3)
        ON CONFLICT(company_id) DO UPDATE SET roles=excluded.roles,rules=excluded.rules`,[company,JSON.stringify(config.roles),config.rules]);
    }else{
      const employee=id?(await client.query(people+' WHERE u.id=$1 AND u.company_id=$2 FOR UPDATE OF u',[id,company])).rows[0]:null;
      ensure(!id||employee&&employee.id!==actor.id&&roleId(employee)!=='admin');
      if(kind==='delete'){
        ensure(employee);
        // Remove the account. Employees referenced by sales, shifts or other records
        // cannot be removed without losing history, so they are disabled instead.
        await client.query('SAVEPOINT remove_employee');
        try{
          await client.query('DELETE FROM user_roles WHERE user_id=$1',[employee.id]);
          await client.query('DELETE FROM users WHERE id=$1 AND company_id=$2',[employee.id,company]);
          result='deleted';
        }catch(e){
          if(e.code!=='23503')throw e;
          await client.query('ROLLBACK TO SAVEPOINT remove_employee');
          await client.query('UPDATE users SET is_active=false,access_version=access_version+1 WHERE id=$1 AND company_id=$2',[employee.id,company]);
          await client.query('DELETE FROM user_roles WHERE user_id=$1',[employee.id]);
          result='disabled';
        }
        target=employee.username;
      }else if(kind==='password'){
        ensure(employee);
        await client.query('UPDATE users SET password_hash=$1,access_version=access_version+1 WHERE id=$2 AND company_id=$3',
          [await hash(input.password),employee.id,company]);
      }else{
        const stations=input.stations;
        ensure(subset(stations,actor.stations.map(s=>s.id))&&stations.length,400,'Choose authorized stations');
        const primary=stations.includes(employee?.station_id)?employee.station_id:stations[0];
        let role,pin=null;
        if(kind==='stations'){
          ensure(employee);
          role=roleId(employee);
          await client.query('UPDATE users SET station_id=$1,access_version=access_version+1 WHERE id=$2',[primary,id]);
        }else{
          role=input.role;
          const definition=config.roles.find(r=>r.id===role);
          ensure(definition&&role!=='admin'&&validText(input.name)&&validText(input.username)&&typeof input.active==='boolean',400,'Invalid employee');
          if(input.pin){
            ensure(definition.grants.includes('supervisor.approve')&&typeof input.pin==='string'&&/^\d{6,12}$/.test(input.pin),400,'Invalid supervisor PIN');
            pin=await bcrypt.hash(input.pin,rounds);
          }
          if(employee){
            ensure(employee.username===input.username,400,'Cannot rename another account');
            await client.query(`UPDATE users SET full_name=$1,is_active=$2,station_id=$3,access_version=access_version+1 WHERE id=$4`,
              [input.name.trim(),input.active,primary,id]);
          }else{
            const username=input.username.trim();
            ensure(!(await client.query('SELECT 1 FROM users WHERE lower(username)=lower($1) OR lower(email)=lower($1)',[username])).rowCount,409,'Username already in use');
            target=(await client.query(`INSERT INTO users(company_id,station_id,username,full_name,password_hash,is_active)
              VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[company,primary,username,input.name.trim(),await hash(input.password),input.active])).rows[0].id;
          }
          // Keep legacy authorization in sync. Custom role IDs cannot alias built-in administrators.
          const legacy=presets.some(r=>r.id===role)?role:'custom-'+role;
          await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['maestro-role:'+legacy]);
          let roleRow=(await client.query('SELECT id FROM roles WHERE lower(name)=$1 LIMIT 1',[legacy])).rows[0];
          if(!roleRow)roleRow=(await client.query('INSERT INTO roles(name) VALUES($1) RETURNING id',[legacy])).rows[0];
          await client.query('DELETE FROM user_roles WHERE user_id=$1',[target]);
          await client.query('INSERT INTO user_roles(user_id,role_id) VALUES($1,$2)',[target,roleRow.id]);
        }
        await client.query(`INSERT INTO maestro_access_users(user_id,role_key,station_ids,pin_hash) VALUES($1,$2,$3,$4)
          ON CONFLICT(user_id) DO UPDATE SET role_key=excluded.role_key,station_ids=excluded.station_ids,
          pin_hash=CASE WHEN maestro_access_users.role_key<>excluded.role_key THEN excluded.pin_hash ELSE COALESCE(excluded.pin_hash,maestro_access_users.pin_hash) END`,
          [target,role,stations,pin]);
      }
    }
    await audit(client,actor,kind==='password'?'employee.password.reset':kind==='delete'?'employee.delete':'settings.'+kind,target,result);
    return directory(client,actor);
  }
  function verify(req){
    const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    ensure(token&&secret,401,'Sign in required');
    try{return jwt.verify(token,secret,{algorithms:['HS256']});}
    catch{ensure(false,401,'Session expired');}
  }
  function error(res,e){
    if(e.code==='23505')return res.status(409).json({message:'Username already in use'});
    if(e.code==='22P02')return res.status(400).json({message:'Invalid identifier'});
    return res.status(e.status||500).json({message:e.status?e.message:'Could not complete the access request'});
  }
  async function handle(req,res){
    res.set('Cache-Control','no-store');
    try{
      const claims=verify(req);
      if(req.method==='POST'&&req.path==='/directory'){
        const updated=await db.transaction(client=>change(client,claims,req.body??{}));
        return res.json(updated);
      }
      const actor=await identity(db,claims);
      if(req.method==='GET'&&req.path==='/me')return res.json(session(actor));
      if(req.method==='GET'&&req.path==='/directory')return res.json(await directory(db,actor));
      if(req.method==='POST'&&req.path==='/station'){
        const stationId=req.body?.id;
        ensure(actor.stations.some(s=>s.id===stationId));
        const token=jwt.sign({userId:actor.id,username:actor.username,companyId:actor.company_id,stationId,
          accessVersion:actor.access_version,roles:actor.legacy,fullName:actor.name},secret,{expiresIn:expiry});
        await audit(db,actor,'station.switch',stationId);
        return res.json({user:{id:actor.id,name:actor.name,username:actor.username,role:actor.role.name,companyId:actor.company_id,stationId},
          tokens:{accessToken:token,refreshToken:token,expiresAt:jwt.decode(token).exp*1000}});
      }
      return res.status(404).json({message:'Access route unavailable'});
    }catch(e){return error(res,e);}
  }
  const guard=require('./guard.cjs')({db,identity,verify,error,bcrypt,audit});
  return {handle,guard,identity,verify,error,migrate:()=>db.query(schema)};
};
