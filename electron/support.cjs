const {verifyAdmin}=require('./admin-recovery.cjs');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);

function supportStore(folder, now = Date.now) {
  const file = path.join(folder, 'station-connection.json');
  let ticket, busy = false;
  function read() {
    try {
      const value = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (value.version !== 1) throw Error('Invalid station configuration');
      return value;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return null;
    }
  }
  function write(state) {
    fs.writeFileSync(file+'.tmp', JSON.stringify(state), {mode:0o600});
    fs.renameSync(file+'.tmp', file);
  }
  function address(previous) {
    const current = read();
    if (current) return current.address;
    const address = typeof previous === 'string' ? previous : null;
    write({version:1,address});
    return address;
  }
  async function digest(password, salt) {
    return derive(password, salt, 32, {N:131072,r:8,p:1,maxmem:192*1024*1024});
  }
  async function verify(state, password) {
    if (!state?.hash) return 'Support must set a password using support setup on this PC.';
    if (state.retryAt > now()) return 'Too many attempts. Try again in a minute.';
    if (typeof password !== 'string' || !password || password.length > 256) return 'Enter the support password.';
    const result = await digest(password, state.salt);
    if (!timingSafeEqual(result,Buffer.from(state.hash,'hex'))) {
      state.failures = (state.failures || 0)+1;
      if (state.failures >= 5) {
        state.retryAt = now()+60000;
        state.failures = 0;
      }
      write(state);
      return 'Incorrect support password.';
    }
    state.failures = 0;
    state.retryAt = 0;
    write(state);
  }
  async function authenticate(password, replacement) {
    if (busy) return {error:'Please wait for verification.'};
    busy = true;
    ticket = undefined;
    try {
      const state = read();
      if (!state) return {error:'Open Maestro before setting a support password.'};
      if (state.hash || replacement === undefined) {
        const error = await verify(state,password);
        if (error) return {error};
      }
      if (replacement !== undefined) {
        if (typeof replacement !== 'string' || replacement.trim().length < 12 || replacement.length > 256)
          return {error:'Choose a password of 12 to 256 characters.'};
        const salt = randomBytes(32).toString('hex');
        const hash = (await digest(replacement,salt)).toString('hex');
        write({...state,salt,hash});
        return {saved:true};
      }
      ticket = {key:randomBytes(32).toString('hex'),expires:now()+120000};
      return {key:ticket.key};
    } finally {busy=false;}
  }
  function recoveryTarget(state,session){
    const prior=state?.resets?.[0];
    if(session?.fromLogin && ['https://suryaenergyzm.uk','https://mumbward@suryaenergyzm.uk'].includes(state?.address) &&
       prior?.result==='completed' && prior.station){
      return {address:'https://mumbward.suryaenergyzm.uk',station:prior.station};
    }
    return null;
  }
  async function recover(session,username,password,next,stillOpen){
    if(busy)return {error:'Please wait for verification.'};
    if(typeof next!=='string'||next.trim().length<12||next.length>256)
      return {error:'Choose a password of 12 to 256 characters.'};
    if(typeof username!=='string'||typeof password!=='string'||!password||password.length>1024||!username.trim()||username.length>256)
      return {error:'Enter your administrator username and password.'};
    if(password===next)return {error:'Choose a support password different from your sign-in password.'};
    busy=true;
    ticket=undefined;
    try{
      const state=read();
      if(!state?.hash||!state.address)return {error:'No configured station or support password found.'};
      if(state.recoveryRetryAt>now())return {error:'Too many attempts. Try again in a minute.'};
      const target=recoveryTarget(state,session);
      if((target?.address??null)!==(session.recoveryAddress??null))
        return {error:'Reopen password settings to confirm the verification server.'};
      const admin=await verifyAdmin(target?.address??state.address,session,username.trim(),password,fetch,target?.station);
      if(!admin){
        state.recoveryFailures=(state.recoveryFailures||0)+1;
        if(state.recoveryFailures>=5){state.recoveryRetryAt=now()+60000;state.recoveryFailures=0;}
        write(state);
        return {error:'Verification failed. Check your station administrator username and password.'};
      }
      const salt=randomBytes(32).toString('hex');
      const hash=(await digest(next,salt)).toString('hex');
      if(!stillOpen())return {error:'Reopen password settings and try again.'};
      const entry={...admin,time:new Date(now()).toISOString(),action:'Reset',target:'Server support password',result:'completed'};
      write({...state,salt,hash,failures:0,retryAt:0,recoveryFailures:0,recoveryRetryAt:0,
        resets:[entry,...(state.resets||[]).slice(0,99)]});
      return {saved:true};
    }catch{return {error:'Could not verify the station or save the reset. Check the station connection and retry.'};}
    finally{busy=false;}
  }
  function save(value,key) {
    if (!ticket || ticket.key !== key || now()>=ticket.expires) return false;
    ticket=undefined;
    const state=read();
    if (!state?.hash || typeof value!=='string' || !value.trim() || value.includes('@') || value.length>2048) return false;
    write({...state,address:value.trim()});
    return true;
  }
  return {address, recoveryAddress:session=>recoveryTarget(read(),session)?.address??null, recover, configured:()=>!!read()?.hash, unlock:password=>authenticate(password),
    setup:(old,next)=>authenticate(old,next??''), save, lock:()=>{ticket=undefined;}};
}
module.exports={supportStore};
