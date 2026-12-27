'use strict';
const operations=[
  ['GET',/^\/handover\/history$/,'shifts.reconcile'],
  ['GET',/^\/handover\/charts$/,'settings.stations|pumps.configure'],
  ['POST',/^\/handover\/chart-test$/,'settings.stations|pumps.configure'],
  ['GET',/^\/handover$/,'shifts.close'],
  ['POST',/^\/handover\/chart$/,'settings.stations|pumps.configure'],
  ['POST',/^\/handover\/opening$/,'shifts.open'],
  ['POST',/^\/handover\/close$/,'shifts.close'],
  ['POST',/^\/handover\/reconcile$/,'shifts.reconcile'],
  ['POST',/^\/(?:rfid-)?shifts\/?$/,'shifts.open'],
  ['POST',/^\/(?:rfid-)?shifts\/[^/]+\/close\/?$/,'shifts.close'],
  ['POST',/^\/shifts\/[^/]+\/attendants\/?$/,'attendants.assign'],
  ['POST',/^\/(?:rfid-)?shifts\/[^/]+\/(?:enhanced-)?cashup\/?$/,'shifts.reconcile'],
  ['POST',/^\/attendant-shifts\/open\/?$/,'shifts.open'],
  ['POST',/^\/attendant-shifts\/[^/]+\/end\/?$/,'shifts.close'],
  ['POST',/^\/attendant-shifts\/[^/]+\/verify\/?$/,'shifts.approve'],
  ['POST',/^\/attendants\/?$/,'attendants.register'],
  ['PUT|DELETE|PATCH',/^\/attendants\//,'attendants.manage'],
  ['POST|PUT|DELETE|PATCH',/^\/debtor(s|-transactions)(\/|$)/,'accounts.post'],
  ['POST',/^\/banking\/deposits\/?$/,'accounts.approve'],
  ['POST',/^\/banking\/shifts\//,'accounts.post'],
  ['POST|PUT|PATCH|DELETE',/^\/fuel-grades(\/|$)/,'forecourt.prices'],
  ['POST',/^\/(?:pts|pump-simulator)\/(?:pump\/[^/]+\/)?(?:authorize|resume|unlock)\/?$/,'pumps.authorize'],
  ['POST',/^\/(?:pts|pump-simulator)\/(?:pump\/[^/]+\/)?(?:emergency-stop-all|stop|suspend|emergency-stop|lock)\/?$/,'pumps.stop'],
  ['GET',/^\/pts\/reports\/tank-deliveries/,'tanks.deliveries'],
  ['GET',/^\/pts\/reports\/tank-measurements/,'tanks.trends|tanks.deliveries|reports.view'],
  ['GET',/^\/reports\//,'reports.view|reports.finance'],
  ['GET',/^\/debtors(\/|$)/,'accounts.view|pos.sell'],
];
module.exports=function createGuard({db,identity,verify,error,bcrypt,audit}){
  function deny(res){return res.status(403).json({message:'Access denied'});}
  async function supervisor(req,res,actor,action){
    if(!actor.config.rules.includes(action))return true;
    const pin=req.headers['x-supervisor-pin'];
    if(!pin){res.status(428).json({code:'SUPERVISOR_REQUIRED',action});return false;}
    const station=actor.current;
    const attempt=await db.query(`INSERT INTO maestro_access_attempts(station_id,failures,expires_at) VALUES($1,1,now()+interval '5 minutes')
      ON CONFLICT(station_id) DO UPDATE SET failures=CASE WHEN maestro_access_attempts.expires_at<=now() THEN 1 ELSE maestro_access_attempts.failures+1 END,
      expires_at=CASE WHEN maestro_access_attempts.expires_at<=now() THEN excluded.expires_at ELSE maestro_access_attempts.expires_at END RETURNING failures`,[station]);
    if(attempt.rows[0].failures>5){res.status(429).json({message:'Approval locked temporarily'});return false;}
    const username=decodeURIComponent(req.headers['x-supervisor']||'');
    const boss=(await db.query(`SELECT u.id,a.role_key,a.pin_hash FROM users u JOIN maestro_access_users a ON a.user_id=u.id
      WHERE u.id<>$1 AND u.company_id=$2 AND u.username=$3 AND u.is_active AND $4=ANY(a.station_ids)`,[actor.id,actor.company_id,username,station])).rows[0];
    const grants=actor.config.roles.find(r=>r.id===boss?.role_key)?.grants??[];
    if(!boss?.pin_hash||!grants.includes('supervisor.approve')||!grants.includes(action)||!/^\d{6,12}$/.test(pin)||!await bcrypt.compare(pin,boss.pin_hash)){
      await audit(db,actor,action,'approval','denied');
      deny(res);return false;
    }
    await db.query('DELETE FROM maestro_access_attempts WHERE station_id=$1',[station]);
    await audit(db,actor,action,boss.id,'approved');
    return true;
  }
  return async function guard(req,res,next){
    try{
      const path=req.path.toLowerCase();
      if(req.method==='OPTIONS'||/^\/(health|status|auth\/login)\/?$/.test(path))return next();
      const adminOnly=/^\/auth\/register\/?$/.test(path)||/^\/roles(\/|$)/.test(path);
      const action=operations.find(([methods,re])=>methods.split('|').includes(req.method)&&re.test(path))?.[2];
      const token=req.headers.authorization?.split(' ')[1];
      const handover=path==='/handover'||path.startsWith('/handover/');
      if(handover&&(!action||!token||token===process.env.SERVICE_TOKEN))return deny(res);
      if(process.env.SERVICE_TOKEN&&token===process.env.SERVICE_TOKEN&&!adminOnly)return next();
      if(!token&&!adminOnly&&!action)return next();
      const actor=await identity(db,verify(req));
      req.accessStation=actor.current;
      if(req.method==='PUT'&&/^\/auth\/password\/?$/.test(path)){
        const password=req.body?.new_password;
        if(typeof password!=='string'||password.trim().length<12||Buffer.byteLength(password,'utf8')>72)
          return res.status(400).json({message:'Use at least 12 characters and at most 72 UTF-8 bytes'});
        res.once('finish',()=>audit(db,actor,'employee.password.change',actor.id,res.statusCode===200?'saved':'failed')
          .catch(()=>console.error('Could not record password change')));
      }
      if(adminOnly&&!actor.admin)return deny(res);
      for(const source of [req.query,req.body]){
        const station=source?.station_id??source?.stationId;
        const company=source?.company_id??source?.companyId;
        if((station&&station!==actor.current)||(company&&company!==actor.company_id))return deny(res);
      }
      const item=/^\/(rfid-shifts|shifts|attendant-shifts|attendants|debtors)\/([a-f0-9-]{36})(\/|$)/.exec(path);
      if(item){
        const table=item[1].replaceAll('-','_');
        const result=await db.query('SELECT 1 FROM '+table+' WHERE id=$1 AND station_id=$2 AND company_id=$3',[item[2],actor.current,actor.company_id]);
        if(!result.rowCount)return deny(res);
      }
      if(action){
        if(!action.split('|').some(id=>actor.role.grants.includes(id))){
          await audit(db,actor,action,path,'denied');return deny(res);
        }
        if(path!=='/handover'&&!await supervisor(req,res,actor,action))return;
        if(req.method!=='GET')res.once('finish',()=>audit(db,actor,action,path,res.statusCode<400?'completed':'failed')
          .catch(()=>console.error('Could not record station action')));
      }
      if(handover){
        res.set('Cache-Control','no-store');
        return res.json(await require('./handover.cjs').handle(db,actor,path,req.body??{}));
      }
      next();
    }catch(e){error(res,e);}
  };
};
