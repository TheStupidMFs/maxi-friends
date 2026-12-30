import assert from 'node:assert/strict'
import test from 'node:test'
import {day} from '../community/rules.js'
import {maintenance} from '../backend/seasons.js'
import {seasonFixture} from './season-fixture.js'

async function setup(t){
 const {db,run,env}=await seasonFixture()
 t.after(()=>db.close())
 db.exec(`INSERT INTO employees(id,display_name,is_public,status) VALUES
  (4,'Producer',1,'ACTIVE'),(5,'Designer',1,'ACTIVE'),(6,'Newcomer',1,'ACTIVE');
  INSERT INTO shift_ledger VALUES
  (2,'punch/example',30,'2026-12-01',0),(3,'punch/example',10,'2026-12-01',0),
  (4,'punch/example',10,'2026-12-01',0),(5,'punch/example',15,'2026-12-01',0);`)
 const post=(id,action,task,extra)=>run(id,'tasks',{task,action,...extra})
 const create=async(extra={})=>(await run(1,'tasks',{action:'create',title:'New design',brief:'Share your concept.',pool:'on',reward:40,days:1,...extra})).task
 const back=(id,task,extra)=>post(id,'back',task,{confirm:true,amount:10,...extra})
 const submit=(id,task)=>post(id,'submit',task,{body:'Design proposal'})
 const balances=()=>[1,2,4,5].map(id=>db.prepare('SELECT sum(amount) n FROM shift_ledger WHERE owner=?').get(id).n)
 const state=task=>db.prepare('SELECT * FROM sx_task WHERE id=?').get(task)
 return {db,run,post,create,back,submit,balances,state,env}
}

test('Community contributions require explicit host opt-in, confirmed amount, funds, visibility and an open deadline',async t=>{
 const {db,create,back,balances}=await setup(t)
 const ordinary=await create({pool:'off'}),task=await create()
 await assert.rejects(back(2,ordinary),{status:409})
 await assert.rejects(back(1,task),{status:400})
 await assert.rejects(back(0,task))
 await assert.rejects(back(3,task),{status:403})
 await assert.rejects(back(6,task),{status:409})
 for(const extra of [{confirm:false},{amount:11},{amount:'10'},{amount:-10}])await assert.rejects(back(2,task,extra),{status:400})
 for(const pair of ['1,2','2,1']){
  db.exec('INSERT INTO world_social VALUES('+pair+",'block')")
  await assert.rejects(back(2,task),{status:404})
  db.exec('DELETE FROM world_social')
 }
 db.prepare('UPDATE sx_task SET due=? WHERE id=?').run(Date.now()-1,task)
 await assert.rejects(back(2,task),{status:409})
 assert.deepEqual(balances(),[40,30,10,15])
})

test('Competing backers cannot exceed 500 Bucks or contribute twice',async t=>{
 const {db,run,create,back,balances}=await setup(t)
 db.exec('UPDATE shift_ledger SET amount=500 WHERE owner=1')
 const task=await create({reward:490})
 const attempts=await Promise.allSettled([back(2,task),back(4,task)])
 assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1)
 const seen=(await run(1,'tasks')).tasks[0]
 assert.equal(seen.bonus+seen.reward,500)
 assert.equal(seen.backed,0)
 assert.equal(balances().reduce((sum,a)=>sum+a),55)
})

test('Backers and entrants are disjoint. Winner receives the exact pot once, with atomic payment on retry',async t=>{
 const {db,run,env,create,post,back,submit,balances,state}=await setup(t)
 const task=await create()
 const attempts=await Promise.allSettled([back(2,task),back(2,task)])
 assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1)
 await back(4,task)
 const row=(await run(2,'tasks')).tasks[0]
 assert.equal(row.backed,1)
 assert.equal(row.bonus,20)
 assert.equal((await run(0,'tasks')).tasks[0].backed,0)
 await assert.rejects(submit(2,task),{status:409})
 await submit(5,task)
 await assert.rejects(back(5,task),{status:409})
 await assert.rejects(post(1,'cancel',task),{status:409})
 await assert.rejects(post(2,'award',task,{peer:5}),{status:403})
 await assert.rejects(post(1,'award',task,{peer:2}),{status:409})
 const award=()=>post(1,'award',task,{peer:5})
 db.exec("CREATE TRIGGER fail_payout BEFORE INSERT ON shift_ledger WHEN NEW.entry LIKE 'award/%' BEGIN SELECT RAISE(ABORT,'payout failed'); END")
 await assert.rejects(award(),/payout failed/)
 assert.equal(state(task).state,'open')
 assert.deepEqual(balances(),[80,20,0,15])
 db.exec('DROP TRIGGER fail_payout')
 await award()
 await assert.rejects(award())
 await assert.rejects(post(1,'cancel',task))
 await maintenance(env,{},Date.now()+5*day)
 assert.equal(state(task).winner,5)
 assert.deepEqual(balances(),[80,20,0,75])
})

test('Failed charges and refunds roll back. Cancellation returns each contribution exactly once',async t=>{
 const {db,post,create,back,balances,state}=await setup(t)
 const task=await create()
 db.exec("CREATE TRIGGER fail_charge BEFORE INSERT ON shift_ledger WHEN NEW.entry LIKE 'back/%' BEGIN SELECT RAISE(ABORT,'charge failed'); END")
 await assert.rejects(back(2,task),/charge failed/)
 assert.equal(db.prepare('SELECT count(*) n FROM sx_boost WHERE amount>0').get().n,0)
 db.exec('DROP TRIGGER fail_charge')
 await back(2,task)
 await back(4,task)
 await assert.rejects(post(2,'cancel',task),{status:403})
 db.exec("CREATE TRIGGER fail_refund BEFORE INSERT ON shift_ledger WHEN NEW.entry LIKE 'refund/back/%' BEGIN SELECT RAISE(ABORT,'refund failed'); END")
 await assert.rejects(post(1,'cancel',task),/refund failed/)
 assert.equal(state(task).state,'open')
 assert.deepEqual(balances(),[80,20,0,15])
 db.exec('DROP TRIGGER fail_refund')
 await post(1,'cancel',task)
 await assert.rejects(post(1,'cancel',task))
 await assert.rejects(back(5,task))
 assert.deepEqual(balances(),[120,30,10,15])
})

test('Expiry observes the judging window and refunds host and supporters once even with an entry',async t=>{
 const {env,create,back,submit,state,balances,post}=await setup(t)
 const task=await create()
 await back(2,task)
 await back(4,task)
 await submit(5,task)
 const deadline=state(task).due+3*day
 await maintenance(env,{},deadline-1)
 assert.equal(state(task).state,'open')
 assert.deepEqual(balances(),[80,20,0,15])
 await maintenance(env,{},deadline)
 await maintenance(env,{},deadline)
 await maintenance(env,{},deadline+1)
 await assert.rejects(post(1,'award',task,{peer:5}))
 assert.equal(state(task).state,'refunded')
 assert.deepEqual(balances(),[120,30,10,15])
})
