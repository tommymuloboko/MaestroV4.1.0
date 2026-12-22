import { randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { allActions, gatedActions, presets } from '../../src/features/access/policy.ts';

function check(ok, status=403, message='Access denied') {
  if (!ok) throw Object.assign(new Error(message), {status});
}
const text = v => typeof v==='string' && v.trim().length>0 && v.length<=100;
const subset = (items,allowed) => Array.isArray(items) && items.length<=allowed.length &&
  new Set(items).size===items.length && items.every(i=>allowed.includes(i));
const hash = (pin,salt) => scryptSync(pin,salt,32);
const pinFormat = pin => typeof pin==='string' && /^\d{6,12}$/.test(pin);

// Trusted principal = {company, id, station}. Always populated by the host's authentication middleware.
export function accessService(db, host) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS access_policy(company TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS access_events(seq INTEGER PRIMARY KEY, company TEXT, station TEXT,
      time TEXT, actor TEXT, action TEXT, target TEXT, result TEXT);
    CREATE INDEX IF NOT EXISTS access_history ON access_events(company,seq);
    CREATE TABLE IF NOT EXISTS access_limits(company TEXT, subject TEXT, failures INTEGER, until_ms INTEGER,
      PRIMARY KEY(company,subject));
  `);
  const read = company => JSON.parse(db.prepare('SELECT data FROM access_policy WHERE company=?').get(company)?.data ?? 'null');
  function audit(p,action,target,result) {
    db.prepare('INSERT INTO access_events(company,station,time,actor,action,target,result) VALUES(?,?,?,?,?,?,?)')
      .run(p.company,p.station,new Date().toISOString(),p.id,action,String(target).slice(0,200),result);
  }
  function initialize(company,stations,owner) {
    check(text(company)&&stations.length&&stations.every(s=>text(s.id)&&text(s.name))&&text(owner.id),400);
    const data={roles:presets,stations,employees:[{id:owner.id,username:owner.username,name:owner.name,
      role:'admin',stations:stations.map(s=>s.id),active:true}],rules:[]};
    db.prepare('INSERT INTO access_policy VALUES(?,?)').run(company,JSON.stringify(data));
  }
  function session(p,data=read(p.company)) {
    const user=data?.employees.find(e=>e.id===p.id && e.active);
    const role=data?.roles.find(r=>r.id===user?.role);
    check(role && user && user.stations.includes(p.station));
    return {administrator:role.id==='admin',role:role.name, grants:role.grants,stations:data.stations.filter(s=>user.stations.includes(s.id)),rules:data.rules};
  }
  function authorize(p,action,station=p.station,approval) {
    try {
      const data=read(p.company);
      const current=session(p,data);
      check(station===p.station && current.grants.includes(action) && allActions.includes(action));
      if (!data.rules.includes(action)) return;
      check(approval,428,'Supervisor approval required');
      const now=Date.now();
      const subjects=['actor:'+p.id,'station:'+p.station];
      const attempts=subjects.map(subject=>db.prepare('SELECT * FROM access_limits WHERE company=? AND subject=?').get(p.company,subject));
      check(!attempts.some((r,i)=>r && r.until_ms>now && r.failures>=(i?20:5)),429,'Approval locked. Retry later.');
      const boss=data.employees.find(e=>e.username===approval.username && e.active && e.id!==p.id && e.stations.includes(station));
      const grants=data.roles.find(r=>r.id===boss?.role)?.grants ?? [];
      if (!(boss?.pin && grants.includes('supervisor.approve') && grants.includes(action) && pinFormat(approval.pin) &&
        timingSafeEqual(hash(approval.pin,boss.pin.salt),Buffer.from(boss.pin.digest,'hex')))) {
        attempts.forEach((r,i)=>db.prepare('INSERT OR REPLACE INTO access_limits VALUES(?,?,?,?)')
          .run(p.company,subjects[i],r?.until_ms>now?r.failures+1:1,r?.until_ms>now?r.until_ms:now+300000));
        check(false,403,'Supervisor approval denied');
      }
      audit(p,action,boss.id,'approved');
    } catch(error) {
      audit(p,action,station,error.status===428?'requested':'denied');
      throw error;
    }
  }
  function directory(p) {
    const data=read(p.company);
    const {grants}=session(p,data);
    const has=k=>grants.includes('settings.'+k);
    check(['users','access','permissions','rules','audit'].some(has));
    const staff=has('users')||has('access');
    return {stations:staff?data.stations:[],roles:staff||has('permissions')?data.roles:[],
      employees:staff?data.employees.map(({pin,...safe})=>safe):[],rules:has('rules')?data.rules:[],
      logs:has('audit')?db.prepare('SELECT time,actor,action,target,result,station FROM access_events WHERE company=? ORDER BY seq DESC LIMIT 500').all(p.company):[]};
  }
  function setPassword(company,id,password) {
    check(typeof password==='string' && password.trim().length>=12 && password.length<=256,400,'Use 12 to 256 characters for the password');
    check(typeof host.setPassword==='function',503,'Password service unavailable');
    let saved=false;
    try { saved=host.setPassword(company,id,password)===true; }
    catch { throw Object.assign(new Error('Password update failed'),{status:503}); }
    check(saved,503,'Password update failed');
  }
  function change(p,input) {
    const action=({role:'settings.permissions',employee:'settings.users',password:'settings.users',delete:'settings.users',stations:'settings.access',rules:'settings.rules'})[input.kind];
    check(typeof action==='string',400);
    db.exec('BEGIN IMMEDIATE');
    try {
      authorize(p,action);
      const data=read(p.company);
      const actor=data.employees.find(e=>e.id===p.id);
      // Directory writers are company administrators. A station-scoped role cannot delegate company access.
      check(actor.role==='admin');
      let target=input.id;
      if(input.kind==='role') {
        check(text(input.name)&&subset(input.grants,allActions)&&input.grants.length,400,'Choose a name and permissions');
        const role=data.roles.find(r=>r.id===target);
        check(!target||role && role.id!=='admin');
        check(!data.roles.some(r=>r!==role && r.name.toLowerCase()===input.name.trim().toLowerCase()),409,'Role already exists');
        if(!role) target=randomUUID();
        const entry={id:target,name:input.name.trim(),grants:input.grants};
        if(role) Object.assign(role,entry); else data.roles.push(entry);
      } else if(input.kind==='rules') {
        check(subset(input.rules,gatedActions),400);
        data.rules=input.rules;
        target=input.rules.join(', ');
      } else if(input.kind==='delete'){
        const account=data.employees.find(e=>e.id===target);
        check(account && account.id!==p.id && account.role!=='admin');
        data.employees=data.employees.filter(e=>e!==account);
      } else if(input.kind==='password'){
        const account=data.employees.find(e=>e.id===target);
        check(account && account.id!==p.id && account.role!=='admin');
        setPassword(p.company,account.id,input.password);
      } else {
        const employee=data.employees.find(e=>e.id===target);
        check(!target||employee && employee.id!==p.id && employee.role!=='admin');
        check(subset(input.stations,data.stations.map(s=>s.id)) && input.stations.length,400,'Choose valid stations');
        if(input.kind==='stations') {
          check(employee,404);
          employee.stations=input.stations;
        } else {
          check(text(input.name)&&text(input.username)&&typeof input.active==='boolean' &&
            data.roles.some(r=>r.id===input.role && r.id!=='admin'),400,'Invalid employee');
          check(!employee || employee.username===input.username,400);
          check(!data.employees.some(e=>e!==employee && e.username.toLowerCase()===input.username.trim().toLowerCase()),409,'Username already exists');
          const entry={username:input.username.trim(),name:input.name.trim(),active:input.active,stations:input.stations,role:input.role};
          if(input.pin) {
            check(pinFormat(input.pin),400,'Enter 6 to 12 digits');
            const salt=randomBytes(16).toString('hex');
            entry.pin={salt,digest:hash(input.pin,salt).toString('hex')};
          }
          if(employee) Object.assign(employee,entry);
          else {
            check(typeof input.password==='string' && input.password.trim().length>=12 && input.password.length<=256,400,'Use 12 to 256 characters for the password');
            target=host.provision(p.company,entry.username,entry.name);
            check(text(target)&&!data.employees.some(e=>e.id===target),409,'Account provisioning failed');
            setPassword(p.company,target,input.password);
            data.employees.push({...entry,id:target});
          }
        }
      }
      db.prepare('UPDATE access_policy SET data=? WHERE company=?').run(JSON.stringify(data),p.company);
      audit(p,input.kind==='password'?'employee.password.reset':action,target,'saved');
      db.exec('COMMIT');
    } catch(error) {
      db.exec('ROLLBACK');
      audit(p,action,input.id??input.kind,'denied');
      throw error;
    }
    return directory(p);
  }
  // Wrap each operation with its server-defined action and resolved resource station.
  async function execute(p,action,station,target,approval,operation) {
    authorize(p,action,station,approval);
    try {
      const result=await operation();
      audit(p,action,target,'completed');
      return result;
    } catch(error) { audit(p,action,target,'failed'); throw error; }
  }
  async function handle(p,method,path,body={}) {
    if(method==='GET' && path==='/me') return session(p);
    if(method==='GET' && path==='/directory') return directory(p);
    if(method==='POST' && path==='/directory') return change(p,body);
    if(method==='POST' && path==='/station') {
      check(session(p).stations.some(s=>s.id===body.id));
      const result=await host.switchStation(p,body.id);
      audit(p,'station.switch',body.id,'completed');
      return result;
    }
    const match=/^\/self\/(sales|shift|pumps)$/.exec(path);
    if(method==='GET' && match) return execute(p,'self.'+match[1],p.station,p.id,null,()=>host.personal(p,match[1]));
    check(false,404);
  }
  return {initialize,session,authorize,execute,handle};
}
