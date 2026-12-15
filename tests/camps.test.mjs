import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {expedition} from '../backend/expedition.js'
import {checkpoint} from '../backend/ascent-save.js'
import {snapshot,restore} from '../play/ascent/trail.js'
import {start} from '../play/ascent/climb.js?v=peak10'
import {upgrade,rest} from '../play/ascent/homestead.js'
import {journal} from '../play/ascent/journal.js'
const day=86400000
function setup(){
 const db=memory()
 db.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,is_public INTEGER,status TEXT);
 INSERT INTO employees VALUES (1,'Bean',1,'ACTIVE'),(2,'Secret',0,'ACTIVE'),(3,'Joe',1,'ACTIVE');
 CREATE TABLE world_social(player INTEGER,peer INTEGER,state TEXT);
 CREATE TABLE mf_timeouts(target INTEGER,until INTEGER);`)
 const send=(id,body,now=day)=>expedition(db,id,body,now)
 const sync=(id,n=0,now=day,tier=2)=>send(id,{action:'sync',camp:n,color:0,tier,skin:0,x:0,y:n*20},now)
 const save=(id,wood=3,tier=2)=>checkpoint(db,id,{action:'save',revision:0,save:sample(wood,tier)})
 return {db,send,sync,save}
}
function sample(wood,tier){
 const p=start()
 p.pack.wood=wood
 return {...snapshot(p,{n:0,color:1,tier}),skin:0}
}
const enter={action:'visit',peer:2,camp:0}
const give={action:'give',peer:2,camp:0,item:'wood',revision:1}
const claim={action:'claim',peer:1,item:'wood',revision:1,sent:day}
test('upgrades consume wood, keep their tier while moving and load on another device',async()=>{
 const {db}=setup(),p=start(),camp={n:0,color:3}
 p.pack.wood=6
 assert.ok(upgrade(p,camp));assert.equal(p.pack.wood,4)
 rest(p,1);assert.equal(p.pack.heat,85)
 camp.n=-1
 assert.equal(upgrade(p,camp),false)
 p.n=camp.n=1;p.best=20;p.z=-6
 assert.ok(upgrade(p,camp));assert.equal(p.pack.wood,0)
 assert.equal(upgrade(p,camp),false)
 const save={...snapshot(p,camp),skin:0}
 await checkpoint(db,1,{action:'save',revision:0,save})
 assert.deepEqual((await checkpoint(db,1,{action:'load'})).save.camp,camp)
 await assert.rejects(checkpoint(db,1,{action:'save',revision:1,save:sample(2,3)}))
})
test('visit an offline cabin on the same ledge, respect blocks, private names, moves, removal and expiry',async()=>{
 const {db,send,sync}=setup()
 await sync(2,0,day-50000)
 await sync(1,1)
 await assert.rejects(send(1,enter))
 const {people}=await sync(1)
 assert.equal(people[0].tier,2);assert.equal(people[0].x,undefined)
 const {host}=await send(1,enter)
 assert.equal(host.name,'Climber');assert.equal(host.online,false)
 await send(1,{action:'note',peer:2,msg:3})
 const book=await send(2,{action:'guestbook'})
 assert.equal(book.visits[0].msg,3)
 assert.equal(book.visits[0].name,'Bean')
 db.db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 await assert.rejects(send(1,enter))
 assert.deepEqual((await send(2,{action:'guestbook'})).visits,[])
 db.db.exec('DELETE FROM world_social')
 await sync(2,2);await assert.rejects(send(1,enter))
 await sync(2);await sync(1,0,day*9);await assert.rejects(send(1,enter,day*9))
 await sync(2,0,day*9);await send(2,{action:'hide'},day*9)
 await assert.rejects(send(1,enter,day*9))
})
test('gifts require a visit and inventory, cannot double spend or double claim, including concurrent requests',async()=>{
 const {send,sync,save,db}=setup()
 await sync(2);await sync(1);await save(1);await save(2)
 await assert.rejects(send(1,give))
 await send(1,enter)
 await assert.rejects(send(1,{...give,item:'meals'}))
 const results=await Promise.allSettled([send(1,give),send(1,give)])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 assert.equal((await checkpoint(db,1,{action:'load'})).save.pack.wood,2)
 const inbox=await send(2,{action:'guestbook'})
 assert.equal(inbox.gifts.length,1)
 await assert.rejects(send(2,{...claim,item:'meals'}))
 assert.equal((await send(2,claim)).save.pack.wood,4)
 await assert.rejects(send(2,{...claim,revision:2}))
 await assert.rejects(send(1,{...give,revision:2}))
 assert.equal((await send(2,{action:'guestbook'})).gifts.length,0)
})
test('full pack and blocked campers cannot claim, gift stays in the box until expiry',async()=>{
 const {db,send,sync,save}=setup()
 await sync(2);await sync(1);await save(1);await save(2,10)
 await send(1,enter);await send(1,give)
 await assert.rejects(send(2,claim))
 assert.equal((await send(2,{action:'guestbook'})).gifts.length,1)
 db.db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 assert.equal((await send(2,{action:'guestbook'})).gifts.length,0)
 db.db.exec('DELETE FROM world_social')
 assert.equal((await send(2,{action:'guestbook'},day*9)).gifts.length,0)
})
test('journal recovers a lost gift response by matching the saved revision',async()=>{
 const {db,send,sync,save}=setup()
 await sync(2);await sync(1);await save(1);await send(1,enter)
 const book=journal({user:'me',session:()=>'me',valid:restore,storage:()=>({setItem(){},getItem(){}}),change(){},
 send:async(action,data)=>{
  if(action==='give'){await send(1,{action,...data});throw Error('reply lost')}
  return checkpoint(db,1,{action,...data})
 }})
 await book.load()
 const next=await book.transfer('give',give)
 assert.equal(next.pack.wood,2);assert.equal(book.current.pack.wood,2)
})
test('existing public tents migrate in place and old saves still load',async()=>{
 const {db,send,sync}=setup()
 db.db.exec(`CREATE TABLE peak_people(player INTEGER PRIMARY KEY,seen INTEGER,x REAL,y REAL,skin INTEGER,camp INTEGER,color INTEGER,walk_z REAL);
  INSERT INTO peak_people VALUES(2,${day-100000},0,0,0,0,2,NULL)`)
 const {people}=await sync(1)
 assert.equal(people[0].tier,0)
 assert.equal((await send(1,enter)).host.color,2)
 const old=sample(2,0);delete old.camp.tier
 await checkpoint(db,1,{action:'save',revision:0,save:old})
 assert.deepEqual((await checkpoint(db,1,{action:'load'})).save.camp,old.camp)
})
test('an unrelated save on a second device cannot masquerade as a successful gift',async()=>{
 const {db,save}=setup()
 await save(1)
 const book=journal({user:'me',session:()=>'me',valid:restore,storage:()=>({setItem(){},getItem(){}}),change(){},
  send:async(action,data)=>{
   if(action==='give'){
    await checkpoint(db,1,{action:'save',save:sample(3,1),revision:1})
    throw Error('changed')
   }
   return checkpoint(db,1,{action,...data})
  }})
 await book.load()
 await assert.rejects(book.transfer('give',give))
 assert.equal(book.current.pack.wood,3)
 assert.equal(book.conflict.save.camp.tier,1)
})
