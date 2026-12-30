import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'

function setup(t,amount=150){
 const {DB,call,state}=fixture()
 const db=DB.db
 t.after(()=>db.close())
 db.exec(`ALTER TABLE employees ADD COLUMN app_username TEXT;
  UPDATE employees SET app_username=CASE id WHEN 1 THEN 'one' WHEN 2 THEN 'two' ELSE 'third' END;
  CREATE TABLE shift_ledger(owner INTEGER,entry TEXT,amount INTEGER,day TEXT,created INTEGER,PRIMARY KEY(owner,entry));`)
 db.prepare("INSERT INTO shift_ledger VALUES(1,'punch/test',?,?,0)").run(amount,state.day)
 const send=(override={})=>call(1,'bucks',{action:'give',requestId:crypto.randomUUID(),day:state.day,amount:25,confirm:true,handle:'@TWO',recipient:2,...override})
 const spot=(override={})=>call(1,'bucks',{action:'promote',day:state.day,cost:75,handle:'one',confirm:true,...override})
 return {db,call,send,spot,state}
}
test('Each review pays once. Repeated gifts can use the entire balance, including received Bucks',async t=>{
 const {call,send,state,db}=setup(t,1750)
 await assert.rejects(call(0,'bucks'))
 const lookup=()=>call(1,'bucks',{action:'lookup',handle:'@two'})
 const {requestId,person}=await lookup()
 assert.equal(person.id,2)
 assert.ok(requestId)
 assert.notEqual((await lookup()).requestId,requestId)
 const results=await Promise.allSettled([send({requestId}),send({requestId})])
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 const a=await call(1,'bucks'),b=await call(2,'bucks')
 assert.equal(a.balance,1725);assert.equal(a.available,a.balance);assert.equal(b.balance,25);assert.equal(b.available,b.balance)
 assert.equal(a.history[0].handle,'two');assert.equal(b.history[0].handle,'one')
 assert.equal((await call(2,'state')).ledger[0].entry,'gift/in')
 await send({amount:1})
 await send({amount:1724})
 await assert.rejects(send({amount:1}),{status:409})
 assert.equal((await call(1,'bucks')).balance,0)
 assert.equal((await call(2,'bucks')).available,1750)
 await call(2,'bucks',{action:'give',requestId:crypto.randomUUID(),recipient:1,handle:'one',amount:1750,day:state.day,confirm:true})
 assert.equal((await call(2,'bucks')).balance,0)
 assert.equal((await call(1,'bucks')).available,1750)
 await assert.rejects(send({requestId,amount:100}),{status:409})
 assert.equal(db.prepare('SELECT sum(amount) n FROM shift_ledger').get().n,1750)
 assert.equal(db.prepare('SELECT count(*) n FROM mf_buck_transfers').get().n,4)
})
test('Midnight neither prevents a transfer nor enables replay. The server supplies the ledger date',async t=>{
 const {call,send,state,db}=setup(t)
 const {requestId}=await call(1,'bucks',{action:'lookup',handle:'two'})
 const day=state.day
 state.day='2026-12-15'
 await send({day,requestId})
 assert.equal(db.prepare('SELECT day FROM mf_buck_transfers').get().day,state.day)
 state.day='2026-12-16'
 await assert.rejects(send({requestId}),{status:409})
 assert.equal((await call(2,'bucks')).balance,25)
})

test('Prior receipts remain visible without retaining the old same-day limit or migrating balances',async t=>{
 const {call,send,db,state}=setup(t,100)
 db.exec(`CREATE TABLE mf_buck_gifts(receipt TEXT PRIMARY KEY,sender INTEGER,recipient INTEGER,day TEXT,
   amount INTEGER,created INTEGER,UNIQUE(sender,recipient,day));
   INSERT INTO mf_buck_gifts VALUES('old',1,2,'${state.day}',5,1);
   INSERT INTO shift_ledger VALUES(1,'gift/out/old',-5,'${state.day}',1),(2,'gift/in/old',5,'${state.day}',1)`)
 await send({amount:95})
 for(const id of [1,2])assert.deepEqual((await call(id,'bucks')).history.map(g=>g.amount),[95,5])
 assert.equal((await call(1,'bucks')).balance,0)
 assert.equal((await call(2,'bucks')).balance,100)
 assert.equal(db.prepare('SELECT count(*) n FROM mf_buck_gifts').get().n,1)
})
test('Simultaneous independent reviews cannot overdraw or reuse the same receipt',async t=>{
 const {call,send}=setup(t,1001)
 const r=await Promise.allSettled([send({amount:1000}),send({amount:1000})])
 assert.equal(r.filter(x=>x.status==='fulfilled').length,1)
 assert.equal((await call(1,'bucks')).available,1)
 assert.equal((await call(2,'bucks')).available,1000)
})
test('no gifts on stale identities, fabricated amounts, hidden profiles, self, block, timeouts or insufficient balance',async t=>{
 const {call,send,db}=setup(t,5)
 for(const data of [{},{requestId:null,amount:1},{requestId:'fake',amount:1},{amount:0},{amount:Number.MAX_SAFE_INTEGER+1},{amount:-25},{amount:'5'},{amount:2.5},{amount:5,handle:'third',recipient:3},{amount:5,handle:'one',recipient:1},{amount:5,recipient:1},{amount:5,confirm:false}])await assert.rejects(send(data))
 db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 await assert.rejects(send({amount:5}),{status:404})
 db.exec("DELETE FROM world_social; INSERT INTO mf_timeouts VALUES(1,9999999999999)")
 await assert.rejects(send({amount:5}),{status:403})
 db.exec("DELETE FROM mf_timeouts; UPDATE employees SET app_username='changed' WHERE id=2")
 await assert.rejects(send({amount:5}),{status:404})
 assert.equal((await call(1,'bucks')).balance,5)
})
test('failed ledger insert rolls back receipt and balances, concurrent gift and promotion cannot overdraw',async t=>{
 const {call,send,spot,db}=setup(t,75)
 await call(1,'bucks')
 db.exec("CREATE TRIGGER stop BEFORE INSERT ON shift_ledger WHEN NEW.owner=2 BEGIN SELECT RAISE(ABORT,'fixture'); END")
 await assert.rejects(send())
 assert.equal((await call(1,'bucks')).balance,75);assert.equal((await call(1,'bucks')).history.length,0)
 db.exec('DROP TRIGGER stop')
 assert.equal((await Promise.allSettled([send(),spot()])).filter(x=>x.status==='fulfilled').length,1)
 assert.ok((await call(1,'bucks')).balance>=0)
})
test('spotlight charges once and respects expiry, visibility, owner, blocks and early removal',async t=>{
 const {call,spot,db}=setup(t)
 const find=async(id=2)=>(await call(id,'bucks?view=spotlight')).creator
 await assert.rejects(spot({cost:1}));await assert.rejects(spot({confirm:false}));await assert.rejects(spot({handle:'two'}))
 const {expires}=await spot()
 await assert.rejects(spot(),{status:409})
 assert.equal((await call(1,'bucks')).balance,75)
 assert.equal(await find(1),null)
 assert.deepEqual(Object.keys(await find()).sort(),['expires','handle','id','name'])
 db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 assert.equal(await find(),null)
 db.exec('DELETE FROM world_social; UPDATE employees SET is_public=0 WHERE id=1')
 assert.equal(await find(),null)
 db.exec('UPDATE employees SET is_public=1 WHERE id=1')
 await call(2,'bucks',{action:'hide',expires});assert.equal((await find()).id,1)
 await call(1,'bucks',{action:'hide',expires});assert.equal(await find(),null)
 await assert.rejects(spot(),{status:409})
 db.exec('UPDATE mf_buck_spots SET expires=0,hidden=0')
 assert.equal(await find(),null)
})
