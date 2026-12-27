import test from 'node:test'
import assert from 'node:assert/strict'
import {examples,deviceAnswer,deviceQuestion,tankDevice} from './deviceStatus.ts'
test('status questions distinguish filters from single device checks',()=>{
 for(const example of examples)assert.ok(deviceQuestion(example))
 assert.equal(deviceQuestion('Which pumps are not connected?').filter,'Offline')
 assert.equal(deviceQuestion('Which tanks are online?').filter,'Online')
 assert.equal(deviceQuestion('Is pump #3 offline?').number,3)
 assert.equal(deviceQuestion('Is pump #3 offline?').filter,null)
 assert.equal(deviceQuestion('Show online and offline devices').filter,null)
 assert.equal(deviceQuestion('Which pump sold the most diesel?'),null)
 assert.equal(deviceQuestion('ATG stock levels'),null)
 assert.equal(deviceQuestion('Were pumps offline yesterday?').historical,true)
})
test('unknown and old probe packets are distinct from reported disconnection',()=>{
 assert.equal(tankDevice({Data:{Probe:1,Status:'Disconnected'}}).state,'Offline')
 assert.equal(tankDevice({Tank:2,Status:'Normal'}).state,'Online')
 assert.equal(tankDevice({Tank:2,Status:'Normal',DateTime:'2020-01-01T00:00:00Z'}).state,'Unknown')
 assert.equal(tankDevice({Tank:3}).state,'Unknown')
 assert.equal(tankDevice({Tank:4,Status:'Error'}).state,'Unknown')
})
import {observeDevices,readerDevice} from './deviceStatus.ts'
test('records transitions once, preserves outage through missing readings and identifies gaps',()=>{
 const start=Date.now()
 const online=readerDevice({reader_id:2,connected:true})
 const offline={...online,state:'Offline'}
 let log=observeDevices({last:{},changes:[]},[online],start)
 assert.equal(log.changes.length,0)
 log=observeDevices(log,[offline],start+15000)
 log=observeDevices(log,[offline],start+30000)
 log=observeDevices(log,[{...online,state:'Unknown'}],start+45000)
 log=observeDevices(log,[online],start+100000)
 assert.deepEqual(log.changes.map(x=>[x.state,x.at,x.source]),[['Online',start+100000,'After gap'],['Offline',start+15000,'Observed']])
 const request=deviceQuestion('When did tag reader 2 come back online?')
 assert.deepEqual(request.kinds,['Tag reader'])
 assert.equal(request.eventState,'Online')
 assert.equal(request.number,2)
 assert.equal(request.historical,true)
})
test('accepts a valid controller outage time, never invents a startup event',()=>{
 const now=Date.now(),pump={kind:'Pump',number:1,state:'Offline',offlineSince:new Date(now-60000).toISOString()}
 const log=observeDevices({last:{},changes:[]},[pump],now)
 assert.equal(log.changes[0].at,now-60000)
 assert.equal(observeDevices(log,[pump],now+15000).changes.length,1)
})

import {controllerLog,controllerChanges} from './deviceStatus.ts'
test('PTS-2 distinguishes offline equipment from a failed controller connection',()=>{
 const start=Date.now()-20000
 const log=['Pump 2 status: PumpOfflineStatus','Tank 1: 0L','PTS Network Error: timeout','PTS Network Error: timeout','Pump 2 status: PumpIdleStatus']
  .map((message,i)=>({message,timestamp:new Date(start+i*1000).toISOString()}))
 assert.equal(controllerLog(log.slice(0,2)).state,'Online')
 assert.equal(controllerLog(log.slice(0,3)).outages.length,0)
 assert.equal(controllerLog(log.slice(0,4)).state,'Offline')
 assert.equal(controllerLog(log).state,'Online')
 assert.equal(controllerLog(log,start+120000).state,'Unknown')
 assert.deepEqual(controllerChanges(controllerLog(log)).map(c=>c.at),[start+4000,start+2000])
 const q=deviceQuestion('What time did the controller PTS-2 go offline and come online?')
 assert.deepEqual(q.kinds,['PTS-2'])
 assert.equal(q.historical,true)
 assert.equal(q.eventState,null)
})

test('Smart Questions answers the selected device status and separates unavailable data',()=>{
 const tanks=[1,2].map(number=>({kind:'Tank',state:'Online',number,detail:'OK'}))
 const question=deviceQuestion('How many tanks are online')
 assert.equal(deviceAnswer(tanks,question,0).title,'2 of 2 tanks are online')
 assert.equal(deviceAnswer([],question,0).title,'No matching devices reported')
 tanks[0].state='Unknown'
 assert.equal(deviceAnswer(tanks,question,0).count,1)
 assert.equal(deviceAnswer(tanks,deviceQuestion('Which tanks are offline?'),0).count,0)
 assert.equal(deviceAnswer([tanks[0]],deviceQuestion('Is tank 1 online?'),0).title,'ATG tank 1 status is unknown')
 assert.equal(deviceAnswer(tanks,deviceQuestion('When did the tanks go offline?'),2).title,'2 disconnections recorded')
})
