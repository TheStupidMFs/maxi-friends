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
 const send=(override={})=>call(1,'bucks',{action:'give',day:state.day,amount:25,confirm:true,handle:'@TWO',recipient:2,...override})
 const spot=(override={})=>call(1,'bucks',{action:'promote',day:state.day,cost:75,handle:'one',confirm:true,...override})
 return {db,call,send,spot,state}
}
test('MAXI Bucks gifts debit and credit once per pair per Pacific day, without manufacturing earned points',async t=>{
 const {call,send,state,db}=setup(t)
 await assert.rejects(call(0,'bucks'))
 assert.equal((await call(1,'bucks',{action:'lookup',handle:'@two'})).person.id,2)
 const results=await Promise.allSettled([send(),send()])
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 const a=await call(1,'bucks'),b=await call(2,'bucks')
 assert.equal(a.balance,125);assert.equal(a.available,75);assert.equal(b.balance,25);assert.equal(b.available,0)
 assert.equal(a.history[0].handle,'two');assert.equal(b.history[0].handle,'one')
 assert.equal((await call(2,'state')).ledger[0].entry,'gift/in')
 assert.equal(db.prepare('SELECT sum(amount) n FROM shift_ledger').get().n,150)
 await assert.rejects(call(2,'bucks',{action:'give',recipient:1,handle:'one',amount:5,day:state.day,confirm:true}),{status:409})
 db.exec('UPDATE employees SET is_public=1 WHERE id=3')
 await assert.rejects(send({recipient:3,handle:'third',amount:100}),{status:409})
 state.day='2026-12-15'
 await send({amount:100})
 assert.equal((await call(1,'bucks')).available,0)
})
test('no gifts on stale identities, fabricated amounts, hidden profiles, self, block, timeouts or insufficient balance',async t=>{
 const {call,send,db}=setup(t,5)
 for(const data of [{},{amount:0},{amount:-25},{amount:'5'},{amount:2.5},{amount:5,handle:'third',recipient:3},{amount:5,handle:'one',recipient:1},{amount:5,recipient:1},{amount:5,confirm:false},{amount:5,day:'2001-01-01'}])await assert.rejects(send(data))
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
