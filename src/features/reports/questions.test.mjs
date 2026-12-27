import test from 'node:test'
import assert from 'node:assert/strict'
import {interpret,respond,examples} from './questions.ts'

const now=new Date('2026-02-28T22:30:00Z')
const parse=q=>interpret(q,now)
test('examples resolve and Lusaka dates cross month boundaries correctly',()=>{
 for(const q of examples)assert.ok(parse(q),q)
 assert.equal(parse('sales today').dates.from,'2026-03-01')
 assert.equal(parse('sales yesterday').dates.from,'2026-02-28')
 assert.equal(parse('litres last month').dates.from,'2026-02-01')
 assert.equal(parse('litres last month').dates.to,'2026-02-28')
 assert.equal(parse('litres this week').dates.from,'2026-02-23')
 assert.equal(parse('litres last week').dates.to,'2026-02-22')
 assert.equal(parse('sales last 7 days').dates.from,'2026-02-23')
 assert.equal(parse('unpaid tickets this shift').dates.label,'current shift')
})
test('ranking includes ties, limits rows and totals every group',()=>{
 const result=respond(parse('Which pump sold the least petrol today?'),Array.from({length:17},(_,i)=>({label:'Pump '+i,value:i<2?1:2})))
 assert.match(result.answer,/tied/)
 assert.equal(result.rows.length,15)
 assert.equal(result.total,'32.00 L')
 assert.equal(result.groups,17)
})
test('unsupported questions do not silently become generic sales totals',()=>{
 for(const q of ['profit on fuel sales','sales last year','sales by customer','shop sales','sales by cashier','Which pump gave discounts?','cash sales',''])assert.equal(parse(q),null,q)
})

import {tankQuestion,tankExamples,tankAnswer} from './questions.ts'
test('tank examples use tank data and preserve zero and negative measurements',()=>{
 for(const question of tankExamples)assert.ok(tankQuestion(question),question)
 const tanks=[{number:1,grade:'Diesel',litres:0,temperature:-3,capacity:500,water:0},{number:2,grade:'Petrol',water:10}]
 assert.equal(tankAnswer(tankQuestion('Which tanks are below 30%?'),tanks).rows.length,1)
 assert.equal(tankAnswer(tankQuestion('Tank 1 temperature'),tanks).rows[0].display,'-3.00 °C')
 assert.equal(tankAnswer(tankQuestion('Show all water levels by tank'),tanks).total,'')
 assert.equal(tankAnswer(tankQuestion('Tank 1 water level'),tanks).rows[0].value,0)
 assert.equal(tankAnswer(tankQuestion('Show manual dips'),tanks).rows.length,0)
 assert.equal(tankQuestion('Shop stock'),null)
})
