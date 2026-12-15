import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {checkpoint,summitStatus} from '../backend/ascent-save.js'
import {extras} from '../backend/social.js'
import {start,levels,peak,tick,slip} from '../backend/paused-play/ascent/climb.js?v=peak10'
import {snapshot,restore} from '../backend/paused-play/ascent/trail.js'
import {visitor,stop,stock,sip,meet,inns} from '../backend/paused-play/ascent/lodge.js'
const run=n=>({...snapshot(start(n),{n:0,color:1}),time:n*21,steps:23*n,skin:21})
const put=(db,revision,save,now)=>checkpoint(db,5,{action:'save',save,revision},now)
function environment(){
 const db=memory()
 db.db.exec("CREATE TABLE employees(id INTEGER,status TEXT,is_public INTEGER);INSERT INTO employees VALUES(5,'ACTIVE',1);CREATE TABLE maxi_team_watchlist(employee_id INTEGER,team_id INTEGER,is_public INTEGER,updated_at TEXT);CREATE TABLE maxi_teams(id INTEGER,name TEXT,status TEXT)")
 return db
}
test('one visitor per stage, all Eleven Studio characters and a shelter every 200m',()=>{
 assert.equal(inns.length,21)
 assert.equal(new Set(inns.map(a=>a.story[2])).size,21)
 for(const a of inns)assert.ok(a.story[5]!==a.story[6])
 assert.equal(new Set(inns.map(a=>a.story[0])).size,11)
 for(const a of inns)assert.equal(Math.floor(a.n/50),a.stage)
 assert.equal(visitor(3).story[1],'Konrad')
 for(let n=0;n<levels;n+=10)assert.ok(stop(n))
 assert.ok(!stop(1))
})
test('a serving and a story survive reload and falls without repeated rewards',async()=>{
 const p=start(3)
 assert.ok(stock(p));assert.ok(!stock(p));assert.ok(meet(p));assert.ok(!meet(p))
 const db=memory()
 await put(db,0,{...snapshot(p,{n:-1,color:0}),skin:15})
 const a=restore((await checkpoint(db,5,{action:'load'})).save)
 assert.equal(a.met,1);assert.equal(a.tea,1);assert.ok(!stock(a))
 slip(a)
 for(let i=0;i<150;i++)tick(a,.016)
 assert.equal(a.met,1);assert.equal(a.tea,1);assert.ok(!stock(a))
 for(let i=0;i<230;i++)tick(a,.016,{up:1})
 for(let i=0;i<90&&a.mode!=='cling';i++)tick(a,.016)
 a.grip=32
 assert.ok(sip(a));assert.equal(a.grip,77);assert.ok(!sip(a))
})
test('the summit grants one permanent badge through the profile API, respecting private profiles and resets',async()=>{
 const db=environment()
 await put(db,0,run(0),100)
 const s=await put(db,1,run(levels),30000000)
 assert.ok(s.maxi)
 await put(db,2,null,30000100)
 const asyncDB={...db,prepare(sql){
  const q=db.prepare(sql)
  return {...q,bind(...args){const b=q.bind(...args);return {...b,all:async()=>b.all()}}}
 }}
 const profile=own=>extras({method:'GET'},new URL('https://local/market/identity'+(own?'':'?id=5')),{DB:asyncDB},{},{requireSession:()=>({employee_id:5}),json:v=>v})
 assert.equal((await profile(false)).maxi,true)
 db.db.exec('UPDATE employees SET is_public=0')
 assert.equal((await profile(false)).maxi,false)
 assert.equal((await profile(true)).maxi,true)
 assert.equal((await checkpoint(db,5,{action:'load'})).maxi,true)
 db.db.exec("UPDATE employees SET status='SUSPENDED'")
 assert.equal(await summitStatus(db,5,true),false)
})
test('import, rushed save, stale revision and incomplete records never directly grant MAXI',async()=>{
 const db=environment()
 assert.ok(!(await put(db,0,run(levels),1000)).maxi)
 await put(db,1,run(1000),2000)
 assert.ok(!(await put(db,2,run(levels),2100)).maxi)
 assert.ok((await put(db,2,run(levels),900000)).conflict)
 assert.ok(!await summitStatus(db,5))
 assert.ok(!(await put(db,3,{...run(levels),steps:7},900000)).maxi)
 assert.ok((await put(db,4,run(levels),900001)).maxi)
})
test('legacy completed cloud climbs are migrated once',async()=>{
 const db=environment()
 db.db.exec('CREATE TABLE ascent_saves(player INTEGER PRIMARY KEY, revision INTEGER, payload TEXT)')
 db.db.prepare('INSERT INTO ascent_saves VALUES(5,36,?)').run(JSON.stringify(run(levels)))
 assert.ok(await summitStatus(db,5))
 assert.ok(!(await checkpoint(db,6,{action:'save',save:run(levels),revision:0})).maxi)
})
