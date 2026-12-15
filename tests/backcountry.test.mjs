import test from 'node:test'
import assert from 'node:assert/strict'
import {sites,completed,sealCode,prices,byPrice,finishStop,records,stopAt} from '../backend/paused-play/ascent/backcountry.js'
import {start,landing,clearing,onTrail,recover,walkBounds} from '../backend/paused-play/ascent/climb.js?v=peak10'
import {landmark,atSite} from '../backend/paused-play/ascent/landmarks.js'
import {snapshot,restore} from '../backend/paused-play/ascent/trail.js'
import {newFind,found} from '../backend/paused-play/ascent/collection.js'
import {expedition} from '../backend/expedition.js'
import {checkpoint} from '../backend/ascent-save.js'
import {memory} from './memory-db.js'
import {nearest} from '../backend/paused-play/ascent/survival.js'
function arrive(n){
 const s=landmark(n),p=start(n)
 p.x=s.x;p.z=s.z
 return p
}
test('84 distinct trailheads can be walked to from the wall without a jump or a competing supply prompt',()=>{
 const visited=new Set()
 for(const {n} of sites.flat()){
  const s=landmark(n),p=arrive(n)
  assert.equal(clearing(n),true)
  assert.ok(!visited.has(n));visited.add(n)
  assert.equal(atSite(p),true)
  assert.ok(!nearest(p,s.d))
  assert.equal(onTrail(n,p.x,p.z),true)
  for(let j=0;j<=80;j++){
   const x=p.x*j/80,z=landing(n)+s.d
   assert.ok(onTrail(n,x,z),'ledge '+n+' x '+x+' '+JSON.stringify(walkBounds(n,x)))
  }
  assert.equal(atSite({...p,air:.3}),false)
  assert.equal(atSite({...p,mode:'cling'}),false)
  assert.equal(atSite({...p,x:0}),false)
 }
 assert.equal(visited.size,84)
 assert.equal(stopAt(1050),undefined)
})
test('each region has its own three seals and unambiguous price order',()=>{
 assert.equal(new Set(sites.map((_,stage)=>sealCode(stage).join())).size,21)
 for(let i=0;i<21;i++){
  assert.equal(new Set(sealCode(i)).size,3)
  assert.ok(sealCode(i).every(x=>x>=0&&x<4))
  assert.notDeepEqual(prices(i),byPrice(i))
  assert.equal(new Set(prices(i)).size,3)
 }
})
test('finds and one-time rewards survive a fall, reload and account transfer',async()=>{
 const db=memory()
 let revision=0,last={}
 for(const s of sites.flat()){
  const p=Object.assign(arrive(s.n),last)
  const before={...p}
  assert.ok(finishStop(p,s))
  if(!s.stage)assert.ok(newFind(before,p))
  assert.ok(p.pack.heat<=100&&p.pack.food<=100&&p.tea<=2)
  assert.equal(finishStop(p,s),false)
  recover(p)
  assert.ok(completed(p,s))
  const save={...snapshot(p,{n:s.n,tier:2,color:0,relic:7}),skin:0}
  const r=await checkpoint(db,9,{action:'save',revision,save})
  revision=r.revision
  const copy=restore((await checkpoint(db,9,{action:'load'})).save)
  assert.equal(finishStop(copy,s),false)
  last=Object.fromEntries(records.map(k=>[k,copy[k]||0]))
 }
 assert.equal(found(last),6)
 for(const k of records)assert.equal(last[k],2097151)
})
test('legacy saves have empty discoveries and invalid masks are refused',async()=>{
 const db=memory(),p=start()
 const s={...snapshot(p,{n:-1,color:0}),skin:0}
 assert.equal(found(restore(s)),0)
 for(const k of records)for(const bad of [-1,1.5,2097152,'1']){
  const save={...s,[k]:bad}
  assert.ok(!restore(save))
  await assert.rejects(checkpoint(db,8,{action:'save',revision:0,save}))
 }
 assert.equal(finishStop(p,sites[0][1]),false)
})
test('a vault must be in reach before its key can be displayed, and visits hide the route log',async()=>{
 const db=memory()
 db.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,is_public INTEGER,status TEXT);
 INSERT INTO employees VALUES (1,'Guest',1,'ACTIVE'),(2,'Host',1,'ACTIVE');
 CREATE TABLE world_social(player INTEGER,peer INTEGER,state TEXT);
 CREATE TABLE mf_timeouts(target INTEGER,until INTEGER);`)
 const s=sites[0][3],camp={n:0,color:0,tier:2,relic:10}
 const owner=arrive(s.n)
 const save=()=>({...snapshot(owner,camp),skin:0})
 const store=payload=>checkpoint(db,2,{action:'save',revision:0,save:payload})
 await assert.rejects(store(save()))
 await assert.rejects(store({...save(),n:8,vaults:1}))
 await assert.rejects(store({...save(),vaults:2}))
 finishStop(owner,s)
 await store(save())
 const base={action:'sync',x:0,skin:0,color:0}
 await expedition(db,2,{...base,camp:0,tier:2,y:180,display:{relic:10}},1000)
 await expedition(db,1,{...base,camp:-1,y:0},61000)
 const {host}=await expedition(db,1,{action:'visit',peer:2,camp:0},61000)
 assert.equal(host.online,false)
 assert.equal(host.relic,10)
 for(const k of records)assert.ok(!(k in host))
})
test('all six new finds can occupy the cabin shelf, including on final-stage replay',async()=>{
 const db=memory(),p=start(1000)
 for(const k of records)p[k]=2097151
 for(let relic=7;relic<=12;relic++){
  const save={...snapshot(p,{n:1000,tier:2,color:2,relic}),skin:1}
  await checkpoint(db,1,{action:'save',revision:relic-7,save})
  const loaded=(await checkpoint(db,1,{action:'load'})).save
  assert.equal(loaded.camp.relic,relic)
  assert.equal(restore(loaded).vaults,2097151)
 }
})
