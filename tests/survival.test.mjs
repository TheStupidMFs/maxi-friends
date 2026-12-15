import test from 'node:test'
import assert from 'node:assert/strict'
import {effort,recovery,available,supplySites,collect,usePack,capacity,weight,readPack} from '../backend/paused-play/ascent/survival.js'
import {start,landing,levels,onTrail,tick,recover,routes} from '../backend/paused-play/ascent/climb.js?v=peak10'
import {snapshot,restore} from '../backend/paused-play/ascent/trail.js'
import {checkpoint} from '../backend/ascent-save.js'
import {memory} from './memory-db.js'

function find(p,id){
 const s=supplySites(p.n).find(site=>site.id===id)
 p.x=s.x;p.z=landing(p.n)+s.d
 return collect(p,p.z-landing(p.n),id)
}
const save=p=>({...snapshot(p,{n:-1,color:0}),skin:0})

test('all resource locations are reachable and a site only pays once per ledge, including after a reload',()=>{
 for(let n=0;n<levels;n++){
  const p=start(n),sites=supplySites(n)
  assert.ok(sites.length)
  for(const s of sites){
   assert.ok(onTrail(n,s.x,landing(n)+s.d))
   assert.ok(find(p,s.id))
   assert.equal(find(p,s.id),false)
   assert.ok(weight(p.pack)<=capacity)
  }
  assert.deepEqual(available(restore(save(p))),[])
 }
 assert.deepEqual(supplySites(levels),[])
})
test('on the mountain, walking or reaching spends supplies, idle time and falls do not reset them',()=>{
 const p=start(50)
 assert.ok(find(p,0))
 const b={...p.pack}
 for(let i=0;i<600;i++)tick(p,.016)
 assert.deepEqual(p.pack,b)
 tick(p,.016,{x:1})
 assert.ok(p.pack.food<b.food)
 recover(p)
 assert.equal(find(p,0),false)
 assert.equal(p.pack.wood,2)
 assert.equal(collect(start(),19,0),false)
 const old={...p.pack}
 Object.assign(p,{mode:'cling',hold:routes[50][0],wait:0})
 tick(p,.01,{hand:-1})
 assert.ok(p.pack.food<old.food)
 assert.equal(usePack(p,'fire',false),false)
})
test('the forecast and elevation affect cooling, reserves affect grip and empty packs do not trap climbers',()=>{
 const cold=start().pack,calm=start().pack,high=start().pack
 effort(cold,0,-1,100);effort(calm,0,0,100);effort(high,1000,0,100)
 assert.ok(cold.heat<calm.heat&&high.heat<calm.heat)
 assert.equal(calm.food,cold.food)
 assert.equal(recovery({...calm,food:80,heat:80}),1.18)
 const p=start()
 Object.assign(p,{mode:'cling',grip:2,hold:routes[0][0]})
 p.pack.food=p.pack.heat=0
 tick(p,.1)
 assert.ok(p.grip>2&&p.grip<6)
})
test('no free cooking, duplicate tea or overfilled packs, and a new ledge needs a new fire',()=>{
 const p=start(6)
 assert.equal(usePack(p,'fire',false),false)
 for(const id of [0,1,2,3])assert.ok(find(p,id))
 assert.equal(usePack(p,'cook',false),false)
 assert.ok(usePack(p,'fire',false))
 assert.equal(p.pack.wood,0)
 assert.ok(usePack(p,'brew',false))
 assert.equal(p.tea,1)
 assert.equal(usePack(p,'brew',false),false)
 assert.ok(usePack(p,'cook',false))
 assert.deepEqual([p.pack.meals,p.pack.raw],[1,1])
 assert.ok(usePack(p,'eat',false))
 assert.equal(p.pack.food,100)
 assert.equal(p.pack.meals,0)
 Object.assign(p,{mode:'mantle',clock:0,duration:.25,from:{x:0,y:139,z:0},to:{x:0,y:140,z:landing(7)+2}})
 tick(p,.26)
 assert.equal(p.n,7)
 assert.deepEqual([p.pack.raw,p.pack.lit,p.pack.taken],[1,false,0])
 p.pack.wood=8
 const id=available(p)[0].id
 assert.equal(find(p,id),false)
 assert.equal(p.pack.taken,0)
 assert.ok(usePack(p,'wood',false))
 assert.ok(find(p,id))
 assert.equal(weight(p.pack),capacity)
})
test('private checkpoints validate inventory, preserve a snapshot across devices and load legacy saves',async()=>{
 const db=memory(),p=start(6)
 find(p,0);find(p,3)
 usePack(p,'fire',false)
 const s=save(p)
 usePack(p,'cook',false)
 assert.equal(s.pack.raw,1)
 await checkpoint(db,1,{action:'save',revision:0,save:s})
 const r=await checkpoint(db,1,{action:'load'})
 assert.deepEqual(restore(r.save).pack,s.pack)
 assert.deepEqual(available(restore(r.save)).map(s=>s.id),[1,2])
 for(const change of [{wood:11},{food:Infinity},{berries:-1},{heat:101},{taken:16},{lit:'yes'},{raw:.1}]){
  const pack={...s.pack,...change}
  assert.equal(readPack(pack),null)
  await assert.rejects(checkpoint(db,1,{action:'save',revision:1,save:{...s,pack}}))
 }
 delete s.pack
 assert.deepEqual(restore(s).pack,start().pack)
 await checkpoint(db,2,{action:'save',revision:0,save:s})
 assert.deepEqual((await checkpoint(db,2,{action:'load'})).save.pack,start().pack)
})
