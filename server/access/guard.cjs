'use strict';
const operations=[
  ['GET',/^\/handover\/customers$/,'customers.view'],
  ['POST',/^\/handover\/customers$/,'customers.view'],
  ['GET',/^\/handover\/region$/,'station.region.read'],
  ['POST',/^\/handover\/region$/,'settings.stations'],
  ['GET',/^\/handover\/deliveries$/,'deliveries.receive|deliveries.reconcile|deliveries.approve'],
  ['POST',/^\/handover\/deliveries\/start$/,'deliveries.approve'],
  ['POST',/^\/handover\/deliveries\/(finish|capture|close)$/,'deliveries.reconcile'],
  ['GET',/^\/handover\/nozzles$/,'security.view|pumps.configure|pumps.view|pos.sell'],
  ['POST',/^\/handover\/nozzles$/,'pumps.configure'],
  ['GET',/^\/handover\/pos$/,'pos.sell'],
  ['POST',/^\/handover\/pos\/(sell|cart)$/,'pos.sell'],
  ['POST',/^\/handover\/pos\/discount$/,'pos.discount'],
  ['POST',/^\/handover\/pos\/cash$/,'accounts.post'],
  ['POST',/^\/handover\/pos\/void$/,'pos.void'],
  ['GET',/^\/handover\/stock$/,'inventory.view|inventory.manage|accounts.post'],
  ['POST',/^\/handover\/stock$/,'inventory.manage'],
  ['POST',/^\/handover\/stock\/payment$/,'accounts.post'],
  ['GET',/^\/handover\/history$/,'shifts.reconcile'],
  ['GET',/^\/handover\/charts$/,'settings.stations|pumps.configure'],
  ['POST',/^\/handover\/chart-test$/,'settings.stations|pumps.configure'],
  ['GET',/^\/handover$/,'shifts.close'],
  ['GET',/^\/handover\/calibration$/,'tanks.charts|tanks.recordDip|tanks.approveVariance|shifts.open|shifts.close|shifts.reconcile'],
  ['POST',/^\/handover\/calibration\/save$/,'tanks.createChart|tanks.editChart'],
  ['POST',/^\/handover\/calibration\/approve$/,'tanks.approveChart'],
  ['POST',/^\/handover\/calibration\/activate$/,'tanks.activateChart'],
  ['POST',/^\/handover\/calibration\/archive$/,'tanks.archiveChart'],
  ['POST',/^\/handover\/calibration\/dip$/,'tanks.recordDip'],
  ['POST',/^\/handover\/calibration\/variance$/,'tanks.approveVariance'],
  ['POST',/^\/handover\/calibration\/certificate$/,'tanks.charts'],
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
module.exports=function createGuard({db,identity,verify,error,bcrypt,audit,policy}){
  function deny(res){return res.status(403).json({message:'Access denied'});}
  async function supervisor(req,res,actor,action,forced=false){
    if(!forced&&!actor.config.rules.includes(action))return true;
    const pin=req.headers['x-supervisor-pin'];
    if(!pin){await audit(db,actor,action,'approval','requested');res.status(428).json({code:'SUPERVISOR_REQUIRED',action});return false;}
    const station=actor.current;
    const attempt=await db.query(`INSERT INTO maestro_access_attempts(station_id,failures,expires_at) VALUES($1,1,now()+interval '5 minutes')
      ON CONFLICT(station_id) DO UPDATE SET failures=CASE WHEN maestro_access_attempts.expires_at<=now() THEN 1 ELSE maestro_access_attempts.failures+1 END,
      expires_at=CASE WHEN maestro_access_attempts.expires_at<=now() THEN excluded.expires_at ELSE maestro_access_attempts.expires_at END RETURNING failures`,[station]);
    if(attempt.rows[0].failures>5){res.status(429).json({message:'Approval locked temporarily'});return false;}
    const username=decodeURIComponent(req.headers['x-supervisor']||'');
    const boss=(await db.query(`SELECT u.id,a.role_key,a.pin_hash,a.overrides FROM users u JOIN maestro_access_users a ON a.user_id=u.id
      WHERE u.id<>$1 AND u.company_id=$2 AND u.username=$3 AND u.is_active AND $4=ANY(a.station_ids)`,[actor.id,actor.company_id,username,station])).rows[0];
    const role=actor.config.roles.find(r=>r.id===boss?.role_key);
    const access=role&&policy.resolveAccess(role,boss.overrides??{});
    if(!boss?.pin_hash||!access?.grants.includes('supervisor.approve')||!access.grants.includes(action)||
      policy.accessIssue(access.conditions,station,String(req.query._maestroTill??''))||!/^\d{6,12}$/.test(pin)||!await bcrypt.compare(pin,boss.pin_hash)){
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
      if(req.method==='OPTIONS'||/^\/(health|status)\/?$/.test(path))return next();
      if(/^\/auth\/login\/?$/.test(path)){
        // Match the login router. Only a known account can identify the company
        // and station for an audit event. Do not persist attempted credentials.
        const identifier=req.body?.identifier||req.body?.username||req.body?.email;
        if(req.method==='POST'&&typeof identifier==='string'&&identifier.trim()&&identifier.length<=254){
          res.once('finish',()=>db.query(
            'SELECT id,company_id,station_id AS current FROM users WHERE username=$1 OR lower(email)=lower($1) LIMIT 1',
            [identifier.trim()]).then(({rows:[user]})=>user&&audit(db,user,'auth.login','Sign in',
              res.statusCode<300?'completed':res.statusCode===401?'denied':'failed'))
            .catch(()=>console.error('Could not record sign-in event')));
        }
        return next();
      }
      const adminOnly=/^\/auth\/register\/?$/.test(path)||/^\/roles(\/|$)/.test(path);
      let action=operations.find(([methods,re])=>methods.split('|').includes(req.method)&&re.test(path))?.[2];
      if(path==='/handover/customers'&&req.method==='POST'){
        const {commands}=require('./customer-engine.cjs')
        if(!Object.hasOwn(commands,req.body?.kind))return deny(res)
        action=req.body.kind==='Preset'?'pumps.authorize':'customers.'+commands[req.body.kind]
      }
      const isPos=path.startsWith('/handover/pos/');
      if(isPos&&req.method==='POST'&&path!=='/handover/pos/cart'&&action&&Object.hasOwn(policy.posAction,req.body?.action))
        action=policy.posAction[req.body.action];
      if(path==='/handover/stock'&&req.method==='GET')action+='|'+policy.stockActions.join('|');
      if(path==='/handover/stock'&&req.method==='POST'&&Object.hasOwn(policy.stockAction,req.body?.kind))
        action=policy.stockAction[req.body.kind];
      const token=req.headers.authorization?.split(' ')[1];
      if(req.method==='POST'&&/^\/(transactions|(?:pts|pump-simulator)\/transaction)\/?$/.test(path)){
        const station=path.startsWith('/transactions')?req.body?.station_id:process.env.OFFLINE_STATION_ID||process.env.STATION_ID;
        if(station&&(await db.query('SELECT 1 FROM maestro_fuel_deliveries WHERE station=$1 AND closed IS NULL',[station])).rowCount)
          return res.status(409).json({message:'Sales paused for fuel offloading.'});
      }
      const handover=path==='/handover'||path.startsWith('/handover/');
      if(handover&&(!action||!token||token===process.env.SERVICE_TOKEN))return deny(res);
      if(process.env.SERVICE_TOKEN&&token===process.env.SERVICE_TOKEN&&!adminOnly)return next();
      if(!token&&!adminOnly&&!action)return next();
      const actor=await identity(db,verify(req));
      const issue=policy.accessIssue(actor.role.conditions,actor.current,String(req.query._maestroTill??''));
      if(issue&&action!=='pumps.stop'&&path!=='/auth/logout'){
        await audit(db,actor,'access.conditions',path,'denied');
        return res.status(403).json({message:issue});
      }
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
        if(path==='/handover/deliveries/start'&&!actor.role.grants.includes('deliveries.receive'))return deny(res);
        // Currency and VAT labels are shared by every signed-in station user.
        const readRegion=req.method==='GET'&&path==='/handover/region';
        if((!readRegion&&!action.split('|').some(id=>actor.role.grants.includes(id)))||(isPos&&!actor.role.grants.includes('pos.sell'))){
          await audit(db,actor,action,path,'denied');return deny(res);
        }
        const extra=path==='/handover/stock'&&req.method==='POST'&&req.body?.kind==='productEntry'
          ?policy.productEntryActions(req.body.input??{}):[];
        if(extra.some(id=>!actor.role.grants.includes(id)))return deny(res);
        const limitAction=action==='pos.discount'||action==='inventory.price';
        const requiresApproval=actor.config.rules.includes(action)||
          (['pos.payIn','pos.payOut','pos.safeDrop'].includes(action)&&actor.config.rules.includes('accounts.post'));
        const priceEdit=extra.includes('inventory.price');
        const approval=requiresApproval||(limitAction&&!!req.headers['x-supervisor-pin']);
        if(path!=='/handover'&&approval&&!await supervisor(req,res,actor,action,true))return;
        const priceApproved=priceEdit&&(actor.config.rules.includes('inventory.price')||!!req.headers['x-supervisor-pin']);
        for(const id of extra){
          if((actor.config.rules.includes(id)||(id==='inventory.price'&&priceApproved))&&!await supervisor(req,res,actor,id,true))return;
        }
        actor.checkLimit=(key,value,base)=>{
          const decision=policy.limitDecision(actor.role.conditions,key,value,base);
          if(decision==='DENY')throw Object.assign(Error('This exceeds your permitted limit.'),{status:403});
          if(decision==='APPROVAL'&&!(priceEdit?priceApproved:approval))throw Object.assign(Error('Approval required'),{challenge:priceEdit?'inventory.price':action});
        };
        const detail=path.startsWith('/handover/calibration/')?path+' · '+String(req.body?.id||req.body?.ref||'').slice(0,40)+' V'+(Number(req.body?.version)||Number(req.body?.revision)+1||'-')+(req.body?.activate?' approved & activated':''):isPos&&/^[a-z0-9_-]{1,64}$/i.test(req.body?.id??'')?path+' · '+req.body.id:path;
        if(req.method!=='GET'&&path!=='/handover/pos/cart')res.once('finish',()=>audit(db,actor,action,detail,res.statusCode===428?'requested':res.statusCode===403?'denied':res.statusCode<400?'completed':'failed')
          .catch(()=>console.error('Could not record station action')));
      }
      if(req.method==='POST'&&/^\/pts\/pump\/[^/]+\/authorize\/?$/.test(path)){
        require('./nozzles.cjs').checkStation(db,actor);
      }
      if(req.method==='GET'&&item&&path==='/shifts/'+item[2]+'/pts-sales-records'&&
          actor.role.grants.some(k=>k==='shifts.view'||k==='shifts.reconcile')){
        const saved=(await db.query(`SELECT s.id,s.start_datetime,s.end_datetime,s.status,
          h.snapshot->'cashupSales' records FROM shifts s JOIN maestro_handovers h ON h.shift_id=s.id
          WHERE s.id=$1 AND s.station_id=$2 AND s.company_id=$3 AND s.end_datetime IS NOT NULL`,
          [item[2],actor.current,actor.company_id])).rows[0];
        if(saved?.records){
          const {records,...shift}=saved;
          const totals=new Map();
          for(const {pump,amount,volume} of records){
            const row=totals.get(pump)??{pump,txn_count:0,total_amount:0,total_volume:0};
            row.txn_count++;
            row.total_amount+=amount;
            row.total_volume+=volume;
            totals.set(pump,row);
          }
          res.set('Cache-Control','no-store');
          return res.json({success:true,shift,records,count:records.length,pump_totals:[...totals.values()]});
        }
      }
      if(handover){
        res.set('Cache-Control','no-store');
        if(path==='/handover/customers')return res.json(await require('./customers.cjs').handle(db,actor,req.method,req.body??{}));
        if(path==='/handover/region'){
          const {region}=require('./pos.cjs');
          return res.json(await db.transaction(c=>region(c,actor,req.method==='POST'?req.body??{}:undefined)));
        }
        if(path.startsWith('/handover/calibration'))return res.json(await require('./calibration.cjs').handle(db,actor,path.split('/')[3],req.body??{}));
        if(path.startsWith('/handover/deliveries'))return res.json(await require('./deliveries.cjs').handle(db,actor,path,req.body??{}));
        if(path==='/handover/nozzles')return res.json(await require('./nozzles.cjs').handle(db,actor,req.method,req.body));
        if(path.startsWith('/handover/stock'))return res.json(await require('./stockroom.cjs').handle(db,actor,path,req.body??{},req.method));
        if(path.startsWith('/handover/pos'))return res.json(await require('./pos.cjs').handle(db,actor,path,req.body??{}));
        return res.json(await require('./handover.cjs').handle(db,actor,path,req.body??{}));
      }
      next();
    }catch(e){
      if(e.challenge)return res.status(428).json({code:'SUPERVISOR_REQUIRED',action:e.challenge});
      error(res,e);
    }
  };
};
