import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {expedition} from '../backend/expedition.js'
import {snapshot,restore,forecast} from '../backend/paused-play/ascent/trail.js'
import {start,tick,clip} from '../backend/paused-play/ascent/climb.js?v=peak10'
const sync={action:'sync',skin:0,x:1,y:60,camp:3,color:2}
const note={action:'note',peer:2,msg:1}
function setup(){
 const db=memory()
 db.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,is_public INTEGER,status TEXT);
 INSERT INTO employees VALUES (1,'Bean',1,'ACTIVE'),(2,'Secret',0,'ACTIVE');
 CREATE TABLE world_social(player INTEGER,peer INTEGER,state TEXT);
 CREATE TABLE mf_timeouts(target INTEGER,until INTEGER);`)
 return db
}
test('shared mountain keeps tents while offline, expires live positions and filters private names',async()=>{
 const db=setup()
 await expedition(db,2,sync,100000)
 const a=await expedition(db,1,sync,101000)
 assert.equal(a.people[0].skin,0)
 assert.equal(a.people[0].name,'Climber')
 const b=await expedition(db,1,sync,121000)
 assert.equal(b.people[0].camp,3)
 assert.ok(!('x' in b.people[0]))
 await expedition(db,1,note,121500)
 assert.deepEqual((await expedition(db,2,sync,122000)).notes,[{name:'Bean',msg:1}])
 assert.deepEqual((await expedition(db,1,sync,123000+7*86400000)).people,[])
})
test('block works both ways, rejects notes and prevents exposure',async()=>{
 const db=setup()
 await expedition(db,1,sync);await expedition(db,2,sync)
 await expedition(db,1,note)
 db.db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 for(const id of [1,2])assert.deepEqual(await expedition(db,id,sync),{people:[],notes:[]})
 await assert.rejects(expedition(db,1,note))
})
test('withdrawal removes tent and messages, moderation and malformed data enforced',async()=>{
 const db=setup()
 await expedition(db,2,sync);await expedition(db,1,sync)
 await expedition(db,1,note)
 await expedition(db,1,{action:'hide'})
 assert.deepEqual(await expedition(db,2,sync),{people:[],notes:[]})
 for(const input of [{...sync,y:21001},{...sync,x:NaN},{...sync,skin:26},{...sync,camp:1050},{...note,msg:'text'}])await assert.rejects(expedition(db,1,input))
 db.db.exec("INSERT INTO mf_timeouts VALUES(2,9999999999999)")
 await assert.rejects(expedition(db,2,sync))
})
test('resume at stable rock with anchor across reloads',()=>{
 const p=start(8)
 for(let i=0;i<500&&!(p.mode==='cling'&&p.hold.row===3);i++)tick(p,.016,{up:1,x:p.mode==='cling'?-1:0,hand:p.hand===1?-1:1})
 assert.ok(clip(p))
 const s=snapshot(p,{n:2,color:3})
 const restored=restore(JSON.parse(JSON.stringify(s)))
 assert.equal(restored.anchor,p.anchor)
 assert.equal(restored.hold,p.hold)
 assert.equal(restored.grip,p.grip)
 assert.equal(restored.bolts,1)
 assert.equal(restore({...s,n:1051}),undefined)
 assert.equal(restore({...s,hold:[89,1]}),undefined)
 tick(p,.016,{action:true})
 assert.equal(restore(snapshot(p,{})).hold,restored.hold)
})
test('weather respects stale and unavailable market readings',()=>{
 const data={updatedAt:new Date().toISOString(),assets:[{symbol:'BTC',change24h:-3}]}
 assert.equal(forecast(data).level,-1)
 assert.equal(forecast(data,Date.now()+3600000).level,0)
 data.assets[0].change24h=4
 assert.equal(forecast(data).level,1)
 assert.equal(forecast(null).level,0)
})
test('walking off the main line finds a lookout and preserves it on reload',()=>{
 const p=start(6)
 for(let i=0;i<54;i++)tick(p,1/60,{x:-1})
 assert.equal(p.stamps,2)
 assert.equal(restore(snapshot(p,{})).stamps,2)
})

test('shared trails upgrade existing camps and only send walking depth for active players',async()=>{
 const db=setup()
 db.db.exec('CREATE TABLE peak_people(player INTEGER PRIMARY KEY,seen INTEGER,x REAL,y REAL,skin INTEGER,camp INTEGER,color INTEGER);INSERT INTO peak_people VALUES(2,80000,0,0,1,0,1)')
 const base={...sync,x:0,y:0,camp:0}
 const old=await expedition(db,1,base,100000)
 assert.equal(old.people[0].camp,0)
 const east={...base,x:22,walkZ:12}
 await expedition(db,2,east,101000)
 const other=(await expedition(db,1,base,102000)).people[0]
 assert.deepEqual([other.x,other.walkZ],[22,12])
 for(const s of [{x:48},{walkZ:5000},{walkZ:-25},{y:19},{walkZ:NaN}])await assert.rejects(expedition(db,2,{...east,...s},103000))
 const away=(await expedition(db,1,base,123000)).people[0]
 assert.ok(!('walkZ' in away))
 assert.equal(away.camp,0)
})
