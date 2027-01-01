'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const bin = 'C:/Program Files/PostgreSQL/18/bin'
const port = '55432'
const selfTest = process.argv[2] === '--self-test'
const tools = ['initdb','pg_ctl','createdb','psql','pg_restore']
if(selfTest) tools.push('pg_dump')
let step = 'checking PostgreSQL tools'
const expected={
  "index.js": "ef7f2d730d38b4b38044c80a107929a74c985fd52d0410f4af743a257573518a",
  "access\\calibration-engine.cjs": "764863247d02aabcb2f849891a800cf8415e2b152e5283aad463d4b85c680952",
  "access\\calibration.cjs": "07b06e78dbe28dd01d6548d4ee3c20f55708f609eacea5b83eadbd729b3c9e91",
  "access\\countryProfiles.json": "bb2d8e82e95ebecd9ee0cbb274872295a44e1bf3146550d39f751cbac033e060",
  "access\\customer-engine.cjs": "91dd32a874b706ddf2b7156c59876d836416152bfffe46abbf1ccefd35cb4198",
  "access\\customers.cjs": "b18230ea3ce75569068f1bfe4067662adce1922180dbc615ebf322a916e28f78",
  "access\\deliveries.cjs": "4dff62c467ed5abac316b447362e24ba47f1d5bae7f194f024192638a647386f",
  "access\\delivery-engine.cjs": "7d6a5ad9ecb343faaf479a6b549c3bb60ac515f15781c919338f83bf04d3a77e",
  "access\\guard.cjs": "3023bf6a9d444c2bb03c58cd79ee21a88a8944d67cf27fd27e3a6b8ccb06391d",
  "access\\handover.cjs": "c30fb94975cbdf07d1d815ec246dae4ed0e8c08501d284720a5d3c61fac1ea5b",
  "access\\nozzle-engine.cjs": "22d910d98eea06acd1629a8debcb128e2609ed2a77d738859c161aeca28a06cf",
  "access\\nozzles.cjs": "d0092a822c6b629355c9e9df9e48c387519ed0827a396444d72e72f940ae4ac5",
  "access\\policy.cjs": "58014a83fdfc8a3482dc1d56c4db281cd56aec9df70cbdd57c19687f00ad3592",
  "access\\pos.cjs": "2931cded065d275c6f875733d518fac66c7eade25c8d52585cf9d77ec9bec8ac",
  "access\\postgres.cjs": "cdd0514cdb584b62e97e0bf6b269bd4ffcece29c1eaa28f8f77973077ad90bfb",
  "access\\postgres.sql": "0663ea164987cdf94a18f49cdce8ea4c1cb37cdc91b0b735295694e7e078d11b",
  "access\\pumps.cjs": "a67dac016aa6452fd79f42ada16fb18ced582b730b373512c206a2799bcf2347",
  "access\\stock-engine.cjs": "9ca536afc062f852b1289741018432bc161ddbc5d3cf33af2f12709d36f28f4d",
  "access\\stockroom.cjs": "a48dc8c2c651e713dcfde93eb08d36ac3144f869c48652815d87524ed27ea17a",
  "access\\vat.cjs": "53ecfe09f7828bfc750d669545fc64ea30865bc9a24f57fbb94c7e0c5de66607",
  "middleware\\auth.js": "360a9a50cebe8d3c13816f9081794426feb1b0d3cafaab4be6536b6a00e7efc9",
  "routes\\attendants.routes.js": "e5ec6d8c5be15a56ee6f4e568ca92d1f071046f45eba9d9e6ce9277adc9d0808",
  "routes\\auth.routes.js": "dfb0caf2137e1d92d51c5d0708320596ddd06256299076337c81d850f15dda20",
  "routes\\pts.routes.js": "d02d3edf4486c1e5820ff7493b49e77a3e85938765fe95f51bdb8dad8aa52352",
  "routes\\shifts.routes.js": "b1dce8b42b2928386a2012158c9f9a1d5b08f661f046f90b5e3de559ccfba398"
}
async function testPatch(cluster,pass){
  const assert=require('node:assert/strict')
  const {EventEmitter}=require('node:events')
  const {createHash}=require('node:crypto')
  step='finding staged files'
  const desktop=path.dirname(process.argv[1])
  const candidates=selfTest?[path.resolve('release/chawama-stage/patch')]:fs.readdirSync(desktop).filter(x=>/^Maestro-Review-[a-f0-9]{12}$/i.test(x)).map(x=>path.join(desktop,x))
  const patch=candidates.find(root=>Object.entries(expected).every(([file,hash])=>{
    const name=path.join(root,file)
    return fs.existsSync(name)&&createHash('sha256').update(fs.readFileSync(name)).digest('hex')===hash
  }))
  if(!patch)throw Error('No matching staged folder beside this file')
  console.log('Verified all staged files')
  const root=selfTest?process.env.MAESTRO_SERVER:path.join(desktop,'maestro-chawama')
  const {Client}=require(path.join(root,'node_modules','pg'))
  const db=new Client({host:'127.0.0.1',port:55432,user:'restorecheck',database:'MAESTRO_TEST',password:pass,ssl:false,connectionTimeoutMillis:5000})
  await db.connect()
  try{
    const one=async q=>(await db.query(q)).rows[0]
    const target=await one("SELECT current_setting('data_directory') AS dir, current_database() AS name, inet_server_port() AS port")
    assert.equal(target.name,'MAESTRO_TEST')
    assert.equal(target.port,55432)
    assert.equal(fs.realpathSync.native(target.dir),fs.realpathSync.native(cluster))
    step='checking restored records'
    const counts=()=>one('SELECT (SELECT count(*) FROM stations) stations,(SELECT count(*) FROM shifts) shifts,(SELECT count(*) FROM attendants) attendants,(SELECT count(*) FROM rfid_tags) tags,(SELECT count(*) FROM fuel_transactions_raw) sales')
    const before=await counts()
    const {id:stationId,company_id:companyId}=await one('SELECT id,company_id FROM stations LIMIT 1')
    assert.ok(companyId && stationId)
    step='testing schema migration'
    const schema=fs.readFileSync(path.join(patch,'access/postgres.sql'),'utf8').trim()
    await db.query('BEGIN')
    await db.query(schema)
    await db.query(schema)
    assert.deepEqual(await counts(),before)
    console.log('Schema applied twice. Five record counts unchanged.')
    step='simulating pump events'
    const monitor=require(path.join(patch,'access/nozzles.cjs'))
    const {normalizePump}=require(path.join(patch,'access/pumps.cjs'))
    const fuelService=new EventEmitter(),commands=[]
    const pts={fuelService,stopPump:async n=>commands.push(['stop',n]),closeTransaction:async(n,id)=>commands.push(['close',n,id]),authorizePumpRfid:async()=>{commands.push(['unexpected'])}}
    const service=await monitor.start(db,pts,{stationId,companyId})
    try{
      const data={Pump:5,Transaction:321,Nozzle:1,Volume:10,Amount:350}
      const packet={Type:'PumpFillingStatus',Data:data}
      const emit=(Type,Data)=>fuelService.emit('statusUpdate',{pump:5,status:{Type,Data}})
      const now=Date.now(),limit=service.watch.rules.stop
      assert.ok(limit>=120&&limit<=86400)
      for(let i=limit+1;i>0;i--)service.watch.observe(normalizePump(packet),now-i*1000)
      assert.equal(commands.length,0)
      emit(packet.Type,data)
      assert.deepEqual(commands,[['stop',5]])
      emit('PumpEndOfTransactionStatus',data)
      await assert.rejects(pts.authorizePumpRfid(5),e=>e.status===409)
      emit('PumpIdleStatus',{Pump:5,LastTransaction:321,NozzleUp:0})
      assert.deepEqual(commands,[['stop',5],['close',5,321]])
    }finally{await service.stop()}
    assert.ok(service.events.some(e=>e.kind==='closed'&&Number(e.pump)===5&&Number(e.transaction)===321),JSON.stringify(service.events.slice(0,5).map(e=>[e.kind,e.pump,e.transaction])))
    assert.ok((await one("SELECT count(*)::int AS n FROM maestro_nozzle_incidents WHERE incident->>'kind'='closed' AND incident->>'transaction'='321'")).n)
    assert.deepEqual(await counts(),before)
    await db.query('ROLLBACK')
    console.log('Simulated stop, close, RFID block and idle confirmation passed')
  }finally{await db.end()}
}
async function main() {
  for(const tool of tools) fs.accessSync(path.join(bin,tool+'.exe'))
  const local = process.env.LOCALAPPDATA
  const folder = path.join(local,'Maestro-Backups','Chawama_2026-12-31_02-44-05','Database')
  let archive
  if(!selfTest){
    step='locating the Chawama backup'
    const names=fs.readdirSync(folder).filter(n=>/^MAESTRO-LITE-\d+\.backup$/i.test(n))
    if(names.length!==1) throw Error('Expected one archive, found '+names.length)
    archive=path.join(folder,names[0])
    console.log('Archive:',names[0])
  }
  step='checking free space'
  const disk=fs.statfsSync(local)
  if(disk.bavail*disk.bsize<2*1024**3) throw Error('Less than 2 GiB available')
  const dir=fs.mkdtempSync(path.join(local,'MaestroRestore-'))
  const cluster=path.join(dir,'pg'), pw=path.join(dir,'pw')
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG/i.test(k)))
  Object.assign(env,{PGHOST:'127.0.0.1',PGHOSTADDR:'127.0.0.1',PGPORT:port,PGCONNECT_TIMEOUT:'5',PGUSER:'restorecheck',PGDATABASE:'postgres'})
  const pass=randomUUID()
  function pg(tool,...args){
    step=tool
    const service=tool==='pg_ctl'||tool==='initdb'
    return execFileSync(path.join(bin,tool+'.exe'),args,{cwd:dir,env:service?env:{...env,PGPASSWORD:pass},windowsHide:true,encoding:'utf8',stdio:tool==='pg_ctl'?'ignore':'pipe'})
  }
  const sql=(db,q)=>pg('psql','-X','-w','-At','-v','ON_ERROR_STOP=1','-d',db,'-c',q).trim()
  let started=false, attempted=false
  try {
    fs.writeFileSync(pw,pass+'\n',{flag:'wx'})
    pg('initdb','-D',cluster,'--locale=C','--encoding=UTF8','-U',env.PGUSER,'-A','scram-sha-256','--pwfile='+pw)
    fs.unlinkSync(pw)
    attempted=true
    pg('pg_ctl','-D',cluster,'-l',path.join(dir,'start.log'),'-o','-h 127.0.0.1 -p '+port,'start','-w')
    started=true
    const actual=sql('postgres','SHOW data_directory')
    if(fs.realpathSync.native(actual)!==fs.realpathSync.native(cluster)||sql('postgres','SHOW port')!==port) throw Error('Isolation check failed')
    console.log('Verified temporary instance on 127.0.0.1:'+port)
    if(selfTest){
      archive=path.join(dir,'example.backup')
      sql('postgres','CREATE TABLE stations(id uuid, company_id uuid); INSERT INTO stations VALUES (gen_random_uuid(),gen_random_uuid()); CREATE TABLE shifts(id uuid,station_id uuid,status text); CREATE TABLE attendants(id uuid); CREATE TABLE users(id uuid primary key); CREATE TABLE rfid_tags(id uuid); CREATE TABLE fuel_transactions_raw(id int)')
      pg('pg_dump','-w','-Fc','-f',archive,'postgres')
    }
    pg('createdb','-w','-T','template0','MAESTRO_TEST')
    pg('pg_restore','-w','--no-owner','--no-privileges','--no-tablespaces','--no-subscriptions','--single-transaction','-d','MAESTRO_TEST',archive)
    const tables=sql('MAESTRO_TEST',"SELECT count(*) FROM pg_tables WHERE schemaname='public'")
    const stations=sql('MAESTRO_TEST','SELECT count(*) FROM public.stations')
    if(!Number(stations)||sql('MAESTRO_TEST',"SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('shifts','attendants')")!=='2') throw Error('Station data checks failed')
    console.log('Public tables:',tables,'Station records:',stations)
    await testPatch(cluster,pass)
  } finally {
    const failedStep=step
    if(started||fs.existsSync(path.join(cluster,'postmaster.pid'))){
      step='stopping temporary instance in '+dir
      pg('pg_ctl','-D',cluster,'stop','-m','fast','-w')
      console.log('Temporary database stopped')
    } else if(attempted) console.log('Temporary startup failed')
    step='cleaning temporary files in '+dir
    if(!fs.existsSync(path.join(cluster,'postmaster.pid'))) fs.rmSync(dir,{recursive:true,maxRetries:3})
    step=failedStep
  }
  console.log(selfTest?'SAMPLE TEST PASSED':'CHAWAMA UPDATE SIMULATION PASSED')
}
main().catch(e=>{
 console.error('CHECK FAILED at',step, e.status==null?e.message:'exit '+e.status)
 if(e.stderr)console.error(String(e.stderr).split(/\r?\n/)[0].slice(0,180))
 process.exitCode=1
})
