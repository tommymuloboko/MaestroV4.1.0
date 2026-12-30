'use strict'
// Run from a trusted PostgreSQL admin terminal. No station passwords go into the renderer.
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function pg(tool, args, output='inherit') {
  const exe=process.env.PG_BIN ? path.join(process.env.PG_BIN,tool) : tool
  const result=spawnSync(exe,args,{stdio:['inherit',output,'inherit'],windowsHide:true})
  if (result.error?.code==='ENOENT') throw Error('Set PG_BIN to the PostgreSQL bin folder or add it to PATH.')
  if (result.error) throw result.error
  if (result.status!==0) throw Error(tool+' failed. Check the PostgreSQL messages above.')
}

function database(name) {
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,62}$/.test(name)) throw Error('Enter a plain PostgreSQL database name.')
  if (!process.env.PGHOST || !process.env.PGUSER) throw Error('Set PGHOST and PGUSER for the intended station server first.')
  return name
}

function verify(file) {
  if (!fs.statSync(file).isFile()) throw Error('Select a PostgreSQL archive file.')
  pg('pg_restore',['--format=custom','--list',file],'ignore')
  // Read and decompress the data stream without executing any SQL.
  pg('pg_restore',['--format=custom','--file=-',file],'ignore')
}

function main([action,first,second,...extra]) {
  if (!extra.length && action==='backup' && first && second) {
    const db=database(first)
    const file=path.resolve(second)
    const fd=fs.openSync(file,'wx',0o600)
    try {
      pg('pg_dump',['--format=custom','--no-owner','--no-acl','--dbname',db],fd)
      fs.fsyncSync(fd)
    } finally { fs.closeSync(fd) }
    verify(file)
    console.log('Backup created and read back successfully.',file)
  } else if (action==='verify' && first && !second) {
    verify(path.resolve(first))
    console.log('PostgreSQL archive is readable.')
  } else if (!extra.length && action==='restore' && first && second) {
    const file=path.resolve(first)
    const db=database(second)
    verify(file)
    // Deliberately no --clean, DROP DATABASE, or retry into a pre-existing database.
    pg('createdb',['--template=template0',db])
    pg('pg_restore',['--format=custom','--no-owner','--no-privileges','--exit-on-error','--single-transaction','--dbname',db,file])
    console.log('Restored into new database',db,'Review it before changing the station connection.')
  } else {
    throw Error('Usage: node scripts/station-backup.cjs backup DATABASE FILE | verify FILE | restore FILE NEW_DATABASE')
  }
}
try { main(process.argv.slice(2)) }
catch (error) { console.error(error.message);process.exitCode=1 }
