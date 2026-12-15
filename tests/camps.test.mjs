import {selection,finds,found,newFind,cleared,earned} from '../backend/paused-play/ascent/collection.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {expedition} from '../backend/expedition.js'
import {checkpoint} from '../backend/ascent-save.js'
import {snapshot,restore} from '../backend/paused-play/ascent/trail.js'
import {start} from '../backend/paused-play/ascent/climb.js?v=peak10'
import {upgrade,rest} from '../backend/paused-play/ascent/homestead.js'
import {journal} from '../backend/paused-play/ascent/journal.js'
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

test('regional cups unlock at the ledge, including the final crown, using existing progress',()=>{
 for(let i=1;i<=21;i++){
  assert.equal(cleared(start(i*50-1)),i-1)
  assert.equal(cleared(start(i*50)),i)
  assert.deepEqual(earned(start(i*50-1),{trophy:i}),{})
  assert.deepEqual(earned(start(i*50),{trophy:i}),{trophy:i})
 }
})
test('keepsakes follow earned flags, including a returning Konrad encounter',()=>{
 const p=start(49)
 assert.equal(found(p),0)
 assert.equal(newFind(p,{...p,caves:1}),'Echo crystal')
 assert.equal(newFind({...p,caves:1},{...p,caves:3}),undefined)
 assert.equal(newFind({...p,stamps:3},{...p,stamps:7}),'Brass compass')
 assert.equal(newFind({...p,met:1},{...p,met:1|2048}),undefined)
 p.caves=1;p.met=1<<11;p.stamps=7;p.rescues=1
 assert.equal(found(p),4)
 assert.equal(finds[5][2](p),false)
 assert.equal(finds[6][2](p),false)
 p.caves=31;p.stamps=4095;p.rescues=7
 assert.equal(found(p),6)
 assert.deepEqual(selection({desk:1,trophy:21,name:'private',met:255,rogue:true,lights:0}),{desk:1,trophy:21})
})
test('furniture and trophies persist through packing, moving and a new device',async()=>{
 const {db}=setup(),p=start(50)
 p.caves=1
 const display={desk:2,lights:2,rug:1,trophy:1,relic:1}
 for(const [i,n] of [50,-1,51].entries()){
  if(n===51){p.n=51;p.best=1020}
  const camp={n,tier:2,color:0,...display}
  const save={...snapshot(p,camp),skin:1}
  await checkpoint(db,2,{action:'save',revision:i,save})
  const after=await checkpoint(db,2,{action:'load'})
  assert.deepEqual(after.save.camp,camp)
  assert.deepEqual(earned(restore(after.save),after.save.camp),display)
 }
})
test('locked or invalid cabin pieces cannot be saved or published as visitor displays',async()=>{
 const {db,send,save,sync}=setup()
 for(const change of [{trophy:1},{relic:1},{lights:3},{desk:2.5},{rug:'3'},{desk:2,tier:1},{trophy:22},{relic:-1}]){
  const s=sample(3,2);Object.assign(s.camp,change)
  await assert.rejects(checkpoint(db,2,{action:'save',revision:0,save:s}))
 }
 await save(2)
 await send(2,{action:'sync',camp:0,x:0,y:0,tier:2,color:0,skin:0,display:{trophy:21,relic:5}})
 await sync(1)
 assert.deepEqual(selection((await send(1,enter)).host),{})
})
test('offline visits show only published items, even when the owner has redecorated privately',async()=>{
 const {db,send,sync}=setup(),p=start(100)
 p.caves=7;p.rescues=2;p.pack.wood=8
 const display={desk:1,lights:2,rug:2,trophy:2,relic:1}
 const decorate=(revision,items)=>checkpoint(db,2,{action:'save',revision,save:{...snapshot(p,{n:0,tier:2,color:0,...items}),skin:1}})
 await decorate(0,display)
 const pub={action:'sync',camp:0,x:0,y:2000,tier:2,color:0,skin:1,display}
 assert.equal((await send(2,pub)).published,true)
 await send(2,{...pub,display:undefined})
 await decorate(1,{desk:2})
 const later=day+60000
 const {people}=await sync(1,0,later)
 assert.deepEqual(selection(people[0]),{})
 const {host}=await send(1,enter,later)
 assert.deepEqual(selection(host),display)
 assert.equal(host.online,false)
 assert.equal(host.name,'Climber')
 for(const k of ['pack','caves','rescues','save','y','stamps','met','steps'])assert.equal(k in host,false)
 await send(2,{...pub,display:{desk:2}},later)
 assert.deepEqual(selection((await send(1,enter,later)).host),{desk:2})
 await decorate(2,{})
 await send(2,{...pub,display:{}},later)
 assert.deepEqual(selection((await send(1,enter,later)).host),{})
})
