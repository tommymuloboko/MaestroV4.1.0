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
  function save(value,key) {
    if (!ticket || ticket.key !== key || now()>=ticket.expires) return false;
    ticket=undefined;
    const state=read();
    if (!state?.hash || typeof value!=='string' || !value.trim() || value.length>2048) return false;
    write({...state,address:value.trim()});
    return true;
  }
  return {address, configured:()=>!!read()?.hash, unlock:password=>authenticate(password),
    setup:(old,next)=>authenticate(old,next??''), save, lock:()=>{ticket=undefined;}};
}
module.exports={supportStore};
