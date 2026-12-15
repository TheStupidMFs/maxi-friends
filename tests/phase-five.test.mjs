import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {checkpoint} from '../backend/ascent-save.js'
import {world} from '../backend/world.js'
import {start} from '../backend/paused-play/ascent/climb.js?v=peak10'
import {snapshot,restore} from '../backend/paused-play/ascent/trail.js'
import {stop} from '../backend/paused-play/ascent/lodge.js'
import {routes5,feature,front,progress,tally} from '../backend/paused-play/ascent/ridge.js'
test('every stage has a separate cave and rescue, with one reward each',()=>{
 const p=start(0)
 for(const {cave,side,call,stage} of routes5){
  for(const n of [cave,call,call+2]){
   assert.equal(Math.floor(n/50),stage)
   assert.ok(!stop(n))
  }
  p.n=cave;p.x=0
  assert.equal(feature(p),'fox')
  assert.equal(progress(p,'cave'),false)
  p.x=side*3.1
  assert.ok(progress(p,'cave'))
  assert.equal(progress(p,'cave'),false)
  p.n=call+2
  assert.equal(progress(p,'rescue'),false)
  p.n=call
  assert.ok(progress(p,'beacon'))
  p.n+=2;p.tea=0
  assert.ok(progress(p,'rescue'))
  assert.equal(p.tea,2)
  assert.equal(progress(p,'rescue'),false)
 }
 assert.equal(tally(p.caves),21)
 assert.equal(tally(p.rescues),21)
})
test('storm forecast, weather and clear window respect base and summit',()=>{
 for(const [market,period] of [[-1,142],[0,175],[1,210]]){
  const at=(time,n=1)=>front({time,n},market)
  assert.equal(at(period-43).warning,'Storm in 15s')
  assert.equal(at(period-20).force,1)
  assert.equal(at(period-20).level,-1)
  assert.equal(at(period).level,market)
  for(const n of [0,1050])assert.equal(at(period-20,n).warning,'')
 }
})
test('save transfers the cave and SOS to another device, club checks status before issuing tickets',async()=>{
 const db=memory(),tickets=[]
 db.db.exec("CREATE TABLE employees(id INTEGER,status TEXT,is_public INTEGER,display_name TEXT,app_username TEXT);INSERT INTO employees VALUES(5,'ACTIVE',0,'Member','member')")
 const p=start(5)
 p.caves=1;p.mission=0;p.steps=150;p.time=160
 const save={...snapshot(p,{n:0,color:1}),skin:21}
 await checkpoint(db,5,{action:'save',revision:0,save})
 const q=restore((await checkpoint(db,5,{action:'load'})).save)
 assert.equal(q.caves,1)
 assert.equal(q.mission,0)
 await assert.rejects(checkpoint(db,5,{action:'save',revision:1,save:{...save,caves:1<<21}}))
 const env={DB:db,WORLD:{idFromName:n=>n,get:()=>({fetch:async(_,r)=>{tickets.push(JSON.parse(r.body));return Response.json({key:'abc'})}})}}
 const call=enter=>{
  const url=new URL('https://local/world/'+(enter?'enter':'summit'))
  const req=new Request(url,enter?{method:'POST',body:JSON.stringify({mode:'plaza',space:'summit-lodge',member:true})}:{})
  return world(req,url,env,{},{requireSession:()=>({employee_id:5,expires_at:'2030-02-01'}),readJson:r=>r.json(),securityRateLimit:async()=>{},json:d=>d})
 }
 for(const enter of [false,true])await assert.rejects(call(enter),{status:403})
 assert.equal(tickets.length,0)
 db.db.exec('UPDATE summit_records SET earned=2 WHERE player=5')
 assert.ok((await call(false)).member)
 assert.equal((await call(true)).key,'abc')
 assert.equal(tickets[0].space,'summit-lodge')
 db.db.exec('INSERT INTO mf_timeouts VALUES(5,9999999999999)')
 for(const enter of [false,true])await assert.rejects(call(enter),{status:403})
 assert.equal(tickets.length,1)
})
