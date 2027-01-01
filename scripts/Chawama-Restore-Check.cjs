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
function main() {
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
      sql('postgres','CREATE TABLE stations(id int); INSERT INTO stations VALUES (1); CREATE TABLE shifts(id int); CREATE TABLE attendants(id int)')
      pg('pg_dump','-w','-Fc','-f',archive,'postgres')
    }
    pg('createdb','-w','-T','template0','MAESTRO_TEST')
    pg('pg_restore','-w','--no-owner','--no-privileges','--no-tablespaces','--no-subscriptions','--single-transaction','-d','MAESTRO_TEST',archive)
    const tables=sql('MAESTRO_TEST',"SELECT count(*) FROM pg_tables WHERE schemaname='public'")
    const stations=sql('MAESTRO_TEST','SELECT count(*) FROM public.stations')
    if(!Number(stations)||sql('MAESTRO_TEST',"SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('shifts','attendants')")!=='2') throw Error('Station data checks failed')
    console.log('Public tables:',tables,'Station records:',stations)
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
  console.log(selfTest?'SAMPLE TEST PASSED':'CHAWAMA RESTORE TEST PASSED')
}
try{main()}catch(e){
 console.error('CHECK FAILED at',step, e.status==null?e.message:'exit '+e.status)
 if(e.stderr)console.error(String(e.stderr).split(/\r?\n/)[0].slice(0,180))
 process.exitCode=1
}
