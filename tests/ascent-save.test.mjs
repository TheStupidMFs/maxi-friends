import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {checkpoint} from '../backend/ascent-save.js'
import {world} from '../backend/world.js'
import {journal} from '../backend/paused-play/ascent/journal.js'
import {start,levels,peak,clip,tick} from '../backend/paused-play/ascent/climb.js?v=peak10'
import {restore,snapshot} from '../backend/paused-play/ascent/trail.js'
const make=n=>({...snapshot(start(n),{n:n-1,color:3}),skin:25})
function browser(db,owner,cache=new Map(),transport){
 return journal({user:'s',session:()=> 's',change(){},valid:restore,
  storage:()=>({getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)}),
  send:transport||((action,body)=>checkpoint(db,owner,{action,...body}))})
}
test('world route binds saves to session and never a submitted player id',async()=>{
 const DB=memory(),url=new URL('https://local/world/expedition')
 const run=(employee_id,body)=>world(new Request(url,{method:'POST',body:JSON.stringify(body)}),url,{DB},{},{
  readJson:r=>r.json(),requireSession:()=>({employee_id}),securityRateLimit:async()=>{},json:x=>x
 })
 await run(7,{action:'save',save:make(925),revision:0,id:8})
 assert.equal((await run(8,{action:'load',id:7})).save,null)
 assert.equal((await run(7,{action:'load'})).save.n,925)
 await assert.rejects(run(0,{action:'load'}))
})
test('two devices restore a precise handhold, anchor, camp, stats and avatar',async()=>{
 const db=memory(),a=browser(db,10),b=browser(db,10),p=start(1030)
 for(let i=0;i<500&&!(p.mode==='cling'&&p.hold.row===3);i++)tick(p,.016,{up:1,x:p.mode==='cling'?-1:0,hand:p.hand===1?-1:1})
 assert.ok(clip(p))
 const s={...snapshot(p,{n:1020,color:1}),skin:0}
 await a.load();a.write(s);await a.flush();await b.load()
 assert.deepEqual(b.current,s)
 assert.equal(restore(b.current).anchor,p.anchor)
 assert.equal(b.status(),'Cloud saved')
})
test('concurrent writers resolve conflicts, including clears, with explicit choices',async()=>{
 const db=memory(),a=browser(db,7),b=browser(db,7)
 await Promise.all([a.load(),b.load()])
 a.write(make(90));b.write(make(100))
 await a.flush();await b.flush()
 assert.equal(b.conflict.save.n,90)
 b.choose(true);await b.flush()
 a.write(null);await a.flush()
 assert.equal(a.conflict.save.n,100)
 a.choose(false)
 assert.equal(a.current.n,100)
 b.write(null);await b.flush()
 a.write(make(105));await a.flush()
 assert.equal(a.conflict.save,null)
 a.choose(false)
 assert.equal(a.current,null)
})
test('pending offline checkpoint survives reload and is scoped to the same account',async()=>{
 const db=memory(),cache=new Map()
 const a=browser(db,1,cache,async(action,b)=>{
  if(action==='save')throw Error('offline')
  return checkpoint(db,1,{action,...b})
 })
 await a.load();a.write(make(806));await a.flush()
 assert.ok(a.pending)
 const stranger=browser(db,2,cache);await stranger.load()
 assert.equal(stranger.current,null)
 const b=browser(db,1,cache);await b.load()
 assert.equal(b.current.n,806)
 await b.flush()
 assert.equal((await checkpoint(db,1,{action:'load'})).save.n,806)
})
test('a lost acknowledgement can retry without conflicting with itself',async()=>{
 const db=memory()
 let fail=true
 const a=browser(db,1,new Map(),async(action,b)=>{
  const r=await checkpoint(db,1,{action,...b})
  if(action==='save'&&fail){fail=false;throw Error('timeout')}
  return r
 })
 await a.load();a.write(make(502));await a.flush();await a.flush()
 assert.ok(!a.pending&&!a.conflict)
})
test('summit is resumable and invalid checkpoints are rejected',async()=>{
 const db=memory(),s=make(levels)
 for(const change of [{n:levels+1},{skin:99},{camp:{n:levels,color:3}},{best:peak-1},{hold:[1,1]},{n:2,hold:[6,1]},{n:4,anchor:[1,-1]}]){
  await assert.rejects(checkpoint(db,8,{action:'save',revision:0,save:{...s,...change}}))
 }
 await checkpoint(db,8,{action:'save',revision:0,save:s})
 const p=restore((await checkpoint(db,8,{action:'load'})).save)
 assert.equal(p.mode,'summit')
 assert.equal(p.y,peak)
})
test('loose rock countdown and hand survive transfer, older saves start with both hands',async()=>{
 const db=memory(),a=browser(db,7),b=browser(db,7)
 const p=start(0)
 for(let i=0;i<600&&!(p.mode==='cling'&&p.hold.row===2);i++)tick(p,.016,{up:1,hand:-1})
 assert.ok(p.hold.loose)
 for(let i=0;i<130;i++)tick(p,.016)
 const save={...snapshot(p,{n:-1,color:0}),skin:0}
 await a.load();a.write(save);await a.flush();await b.load()
 const copy=restore(b.current)
 assert.equal(copy.hand,-1)
 assert.equal(copy.clock,p.clock)
 for(let i=0;i<160;i++)tick(copy,.016)
 assert.equal(copy.mode,'fall')
 delete save.hand;delete save.strain
 const old=restore(save)
 assert.equal(old.hand,0)
 assert.equal(old.clock,0)
})

test('save and restore a side trail between devices, falling back safely for invalid positions',async()=>{
 const db=memory(),p=start()
 Object.assign(p,{x:-23,z:12})
 const save={...snapshot(p,{n:-1,color:0}),skin:1}
 await checkpoint(db,2,{action:'save',revision:0,save})
 const loaded=restore((await checkpoint(db,2,{action:'load'})).save)
 assert.deepEqual([loaded.x,loaded.z],[-23,12])
 await checkpoint(db,2,{action:'save',revision:1,save:{...save,walkZ:500}})
 const fallback=restore((await checkpoint(db,2,{action:'load'})).save)
 assert.deepEqual([fallback.x,fallback.z],[start().x,start().z])
})
