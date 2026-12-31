import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'

const secret='The paid lesson is to save two distinct opening scenes and review each with the producer.'
const brief='Please write a custom script for a show about local musicians.'
const preview='An opening question plus two follow-ups'
async function setup(t,budget=100){
 const {DB,state,call}=fixture()
 const db=DB.db
 t.after(()=>db.close())
 db.exec(`ALTER TABLE employees ADD COLUMN app_username TEXT;
  UPDATE employees SET is_public=1,app_username='user'||id;`)
 const browse=(id=2,tab='discover')=>call(id,'bucks?view=shop&tab='+tab)
 const read=(id,item)=>call(id,'bucks?view=shop&item='+item)
 const post=(id,op,details)=>call(id,'bucks',{action:'shop',op,confirm:true,day:state.day,...details})
 const make=(kind='guide')=>({item:crypto.randomUUID(),seller:1,kind,title:'Plan a show',description:'A guide to writing a first episode.',price:25})
 const publish=(item,id=1)=>post(id,'publish',{content:secret,...item})
 const buy=(details,id=2)=>post(id,'buy',details)
 const balances=()=>[1,2,3].map(id=>db.prepare('SELECT coalesce(sum(amount),0) n FROM shift_ledger WHERE owner=?').get(id).n)
 await browse()
 db.prepare("INSERT INTO shift_ledger VALUES(2,'punch/budget',?,?,0)").run(budget,state.day)
 return {db,state,browse,read,post,make,publish,buy,balances,call}
}

test('guide checkout credits one seller once and preserves access to previously purchased guides',async t=>{
 const {make,browse,read,post,publish,buy,balances,db}=await setup(t)
 const guide=make()
 await publish(guide)
 const {list}=await browse()
 assert.equal(list.find(g=>g.id===guide.item).seller,1)
 assert.doesNotMatch(JSON.stringify(list),/paid lesson/)
 await assert.rejects(read(2,guide.item),{status:404})
 const purchases=await Promise.allSettled([buy(guide),buy(guide)])
 assert.equal(purchases.filter(p=>p.status==='fulfilled').length,1)
 assert.deepEqual(balances(),[25,75,0])
 assert.equal(db.prepare('SELECT count(*) n FROM mb_sales').get().n,1)
 assert.equal((await browse(1,'selling')).list[0].sold,1)
 assert.equal((await browse(2,'library')).list[0].id,guide.item)
 assert.equal((await read(2,guide.item)).content,secret)
 await assert.rejects(read(3,guide.item),{status:404})
 await post(1,'unlist',guide)
 assert.equal((await browse()).list.some(g=>g.id===guide.item),false)
 assert.equal((await read(2,guide.item)).content,secret)
})

test('shop verifies real member access, seller identity, eligible prices and confirmation',async t=>{
 const {call,db,state,make,publish,buy,balances,browse}=await setup(t)
 await assert.rejects(call(0,'bucks?view=shop'))
 const item=make()
 await assert.rejects(publish({...item,holder:true,premium:true},2),{status:403})
 state.owner=null
 await assert.rejects(publish(item),{status:403})
 state.owner='wallet-one'
 for(const bad of [{price:0},{price:11},{price:'25'},{content:'Tiny'},{content:secret+' https://example.com'},{kind:'pack'},{confirm:false}])
  await assert.rejects(publish({...item,...bad}),{status:400})
 await publish(item)
 await assert.rejects(publish(item),{status:409})
 for(const bad of [{price:10},{seller:0},{seller:2},{day:'2020-01-01'},{confirm:false}])
  await assert.rejects(buy({...item,...bad}))
 db.prepare("INSERT INTO shift_ledger VALUES(1,'punch/budget',25,?,0)").run(state.day)
 await assert.rejects(buy(item,1),{status:409})
 db.exec('UPDATE employees SET is_public=0 WHERE id=1')
 assert.ok(!(await browse()).list.some(g=>g.id===item.item))
 await assert.rejects(buy(item),{status:409})
 assert.deepEqual(balances(),[25,100,0])
})

test('service requests and previews stay between participants, payment unlocks only that buyer’s delivery',async t=>{
 const {make,browse,read,post,publish,buy,balances}=await setup(t)
 const item=make('service'),delivery={...item,buyer:2,preview,content:secret}
 await publish(item)
 await post(2,'request',{...item,brief})
 await assert.rejects(post(2,'request',{...item,brief}),{status:409})
 assert.equal((await browse(1,'requests')).list[0].brief,brief)
 assert.equal((await browse(3,'requests')).list.length,0)
 assert.doesNotMatch(JSON.stringify(await browse(3)),/local musicians/)
 await assert.rejects(buy(item),{status:409})
 await assert.rejects(post(3,'deliver',delivery),{status:409})
 await post(1,'deliver',delivery)
 await assert.rejects(post(1,'deliver',{...delivery,content:secret+' (changed)'}),{status:409})
 const request=(await browse(2,'requests')).list[0]
 assert.equal(request.preview,preview)
 assert.equal(request.state,'ready')
 assert.doesNotMatch(JSON.stringify(request),/paid lesson/)
 await assert.rejects(read(2,item.item),{status:404})
 await assert.rejects(buy({...item,preview:'Wrong preview'}),{status:409})
 assert.deepEqual(balances(),[0,100,0])
 await buy({...item,preview})
 await assert.rejects(buy({...item,preview}),{status:409})
 await assert.rejects(post(2,'closeRequest',{...item,buyer:2}),{status:409})
 assert.equal((await read(2,item.item)).content,secret)
 await assert.rejects(read(3,item.item),{status:404})
 assert.deepEqual(balances(),[25,75,0])
})

test('blocks in either direction hide listings and prevent requests, deliveries and purchases',async t=>{
 const {make,browse,post,publish,buy,balances,db}=await setup(t)
 const item=make('service'),guide=make()
 await publish(item);await publish(guide)
 for(const [a,b] of [[1,2],[2,1]]){
  db.prepare("INSERT INTO world_social VALUES(?,?,'block')").run(a,b)
  assert.ok((await browse()).list.every(g=>g.seller!==1))
  await assert.rejects(post(2,'request',{...item,brief}),{status:409})
  await assert.rejects(buy(guide),{status:409})
  db.exec('DELETE FROM world_social')
 }
 await post(2,'request',{...item,brief})
 db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 assert.equal((await browse(1,'requests')).list.length,0)
 assert.equal((await browse(2,'requests')).list.length,0)
 await assert.rejects(post(1,'deliver',{...item,buyer:2,preview,content:secret}),{status:409})
 db.exec("DELETE FROM world_social; INSERT INTO mf_timeouts VALUES(1,9999999999999)")
 await assert.rejects(buy(guide),{status:409})
 assert.deepEqual(balances(),[0,100,0])
})

test('failed seller credit rolls back the debit and receipt, two competing purchases cannot overdraw',async t=>{
 const {db,make,publish,buy,read,balances}=await setup(t,25)
 const a=make(),b=make()
 await publish(a);await publish(b)
 db.exec("CREATE TRIGGER stop BEFORE INSERT ON shift_ledger WHEN NEW.owner=1 BEGIN SELECT RAISE(ABORT,'simulated failure'); END")
 await assert.rejects(buy(a),/simulated failure/)
 assert.deepEqual(balances(),[0,25,0])
 assert.equal(db.prepare('SELECT count(*) n FROM mb_sales').get().n,0)
 await assert.rejects(read(2,a.item),{status:404})
 db.exec('DROP TRIGGER stop')
 const attempts=await Promise.allSettled([buy(a),buy(b)])
 assert.equal(attempts.filter(p=>p.status==='fulfilled').length,1)
 assert.equal(db.prepare('SELECT count(*) n FROM mb_sales').get().n,1)
 assert.deepEqual(balances(),[25,0,0])
})

test('built-in kits charge the listed rate, never credit a synthetic user, and require enough Bucks',async t=>{
 const {db,browse,buy,read,balances}=await setup(t,25)
 const {list}=await browse()
 const kit=list.find(g=>g.id==='guest')
 assert.ok(kit&&!kit.content)
 await assert.rejects(buy({item:'launch',price:35,seller:0}),{status:409})
 await buy({item:kit.id,price:kit.price,seller:0})
 assert.ok((await read(2,kit.id)).content.length>100)
 assert.deepEqual(balances(),[0,0,0])
 assert.equal(db.prepare('SELECT count(*) n FROM shift_ledger WHERE owner=0').get().n,0)
})

test('two clients on one service get separate deliveries and only participants can cancel an unpaid request',async t=>{
 const {db,state,make,browse,read,post,publish,buy,balances}=await setup(t)
 db.prepare("INSERT INTO shift_ledger VALUES(3,'punch/budget',25,?,0)").run(state.day)
 const item=make('service'),second='This alternate delivery is strictly for the second customer and concerns a different episode.'
 await publish(item)
 await post(2,'request',{...item,brief})
 await post(3,'request',{...item,brief:'Build a format for interviews with artists.'})
 await assert.rejects(post(3,'closeRequest',{...item,buyer:2}),{status:409})
 assert.equal((await browse(1,'requests')).list.length,2)
 assert.equal((await browse(2,'requests')).list.length,1)
 await post(1,'deliver',{...item,buyer:2,content:secret,preview})
 await assert.rejects(buy({...item,preview,buyer:2},3),{status:409})
 await post(1,'deliver',{...item,buyer:3,content:second,preview})
 await post(2,'closeRequest',{...item,buyer:2})
 await assert.rejects(buy({...item,preview}),{status:409})
 assert.equal((await browse(2,'requests')).list.length,0)
 assert.equal((await browse(1,'requests')).list.length,1)
 await buy({...item,preview},3)
 await assert.rejects(read(2,item.item),{status:404})
 assert.equal((await read(3,item.item)).content,second)
 assert.deepEqual(balances(),[25,100,0])
})

test('listing keys are validated and Windows text is stored with normalized line endings',async t=>{
 const {make,read,publish,buy}=await setup(t)
 const guide=make()
 await assert.rejects(publish({...guide,item:'-'.repeat(36)}),{status:400})
 await publish({...guide,content:secret+'\r\nClip credits'})
 await buy(guide)
 assert.equal((await read(2,guide.item)).content,secret+'\nClip credits')
})

test('stream clip and sponsor kits show their prices and unlock only for the buyer',async t=>{
 const {browse,buy,read,balances}=await setup(t,65)
 const {list}=await browse()
 for(const [item,title,price,section] of [
  ['clips','Stream clip kit',15,'Timestamp log'],
  ['sponsor','Sponsor pitch kit',50,'Pitch email']
 ]){
  const kit=list.find(g=>g.id===item)
  assert.ok(kit)
  assert.deepEqual([kit.kind,kit.seller,kit.title,kit.price],['pack',0,title,price])
  assert.ok(!('content' in kit))
  await assert.rejects(read(2,item),{status:404})
  await buy({item,price,seller:0})
  assert.ok((await read(2,item)).content.includes(section))
  await assert.rejects(read(3,item),{status:404})
 }
 assert.deepEqual((await browse(2,'library')).list.map(g=>g.id).sort(),['clips','sponsor'])
 assert.deepEqual(balances(),[0,0,0])
})
