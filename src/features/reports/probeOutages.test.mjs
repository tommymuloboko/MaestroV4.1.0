import test from 'node:test'
import assert from 'node:assert/strict'
import {probeOutages,timeText,dateText,elapsed} from './probeOutages.ts'
const sample=(time,Status,ProductVolume=0,Tank=1)=>({DateTime:'2026-12-26T'+time+'Z',Status,ProductVolume,Tank})
const log=[sample('05:31:32','Offline'),sample('05:31:15','OK',24695),sample('05:37:00','Offline'),sample('05:42:00','OK',9000,2)]
test('PTS offline zeros and other probes do not overwrite the last valid volume',()=>{
 const now=Date.parse('2026-12-26T08:02:44Z')
 const [e]=probeOutages(log,1,now)
 assert.equal(timeText(e.online),'07:31:15 AM')
 assert.equal(timeText(e.start),'07:31:32 AM')
 assert.equal(dateText(e.start),'26 December 2026')
 assert.equal(e.stock,24695)
 assert.equal(e.end,undefined)
 assert.equal(elapsed(e.start,now),'2h 31m')
})
test('the first confirmed recovery stops the timer and a new incident is separate',()=>{
 const events=probeOutages([...log,sample('06:00:00','Normal',0),sample('06:04:00','Offline')],1,Infinity)
 assert.equal(events.length,2)
 assert.equal(events[0].stock,0)
 assert.equal(timeText(events[1].end),'08:00:00 AM')
 assert.equal(elapsed(events[1].start,events[1].end),'0h 28m')
})
