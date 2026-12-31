import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
import {bucks} from '../backend/bucks.js'

// Exercise the authenticated shift route with its real SQL in the in-memory D1 adapter.
async function setup(t){
 const {DB,call,state}=fixture(),db=DB.db
 t.after(()=>db.close())
 state.owner=null
 db.exec(`ALTER TABLE employees ADD COLUMN app_username TEXT;
  UPDATE employees SET app_username='user'||id,is_public=1;
  CREATE TABLE maxi_conversations(id INTEGER PRIMARY KEY,member_one INTEGER NOT NULL,member_two INTEGER NOT NULL,
   updated_at TEXT NOT NULL DEFAULT '2020-01-01');
  CREATE TABLE maxi_messages(id INTEGER PRIMARY KEY AUTOINCREMENT,conversation_id INTEGER NOT NULL,
   sender_employee_id INTEGER NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  INSERT INTO maxi_conversations(id,member_one,member_two) VALUES(7,1,2),(8,1,3),(9,2,3),(10,1,2);`)
 const wallet=id=>call(id,'bucks')
 await wallet(1)
 db.prepare("INSERT INTO shift_ledger VALUES(1,'punch/budget',100,?,0)").run(state.day)
 const send=(overrides={},id=1)=>call(id,'bucks',{action:'chatGift',conversationId:7,recipient:2,
  handle:'user2',amount:40,note:'Thanks for the edit!',confirm:true,requestId:crypto.randomUUID(),...overrides})
 const balances=()=>[1,2,3].map(id=>db.prepare('SELECT coalesce(sum(amount),0) total FROM shift_ledger WHERE owner=?').get(id).total)
 const count=table=>db.prepare('SELECT count(*) n FROM '+table).get().n
 function unchanged(){
  assert.deepEqual(balances(),[100,0,0])
  assert.equal(count('shift_ledger'),1)
  assert.equal(count('mf_buck_transfers'),0)
  assert.equal(count('mf_buck_messages'),0)
  assert.equal(count('maxi_messages'),0)
  assert.equal(db.prepare('SELECT updated_at FROM maxi_conversations WHERE id=7').get().updated_at,'2020-01-01')
 }
 return {DB,db,call,send,wallet,balances,count,unchanged,day:state.day}
}
const clientError=e=>e.status>=400&&e.status<500

test('a confirmed chat gift moves existing Bucks once, including on simultaneous and later retries',async t=>{
 const {db,call,send,wallet,balances,count}=await setup(t)
 const {requestId,person}=await call(1,'bucks',{action:'lookup',handle:'user2'})
 assert.equal(person.id,2)
 const first=await Promise.all([send({requestId}),send({requestId})])
 assert.deepEqual(first.map(result=>result.sent),[40,40])
 assert.equal((await send({requestId})).sent,40)
 for(const change of [{amount:41},{conversationId:10},{note:'Another note'},{conversationId:8,recipient:3,handle:'user3'}])
  await assert.rejects(send({requestId,...change}),clientError)
 assert.deepEqual(balances(),[60,40,0])
 assert.equal(count('mf_buck_transfers'),1)
 assert.equal(count('mf_buck_messages'),1)
 assert.equal(count('maxi_messages'),1)
 const {receipt}=db.prepare('SELECT receipt FROM mf_buck_transfers').get()
 const entries=db.prepare("SELECT owner,entry,amount FROM shift_ledger WHERE entry LIKE 'gift/%' ORDER BY owner").all()
 assert.deepEqual(entries.map(row=>[row.owner,row.entry,row.amount]),[[1,'gift/out/'+receipt,-40],[2,'gift/in/'+receipt,40]])
 const message=db.prepare('SELECT * FROM maxi_messages').get()
 assert.equal(message.conversation_id,7)
 assert.equal(message.sender_employee_id,1)
 assert.equal(message.body,'Thanks for the edit!')
 assert.equal(db.prepare('SELECT message_id FROM mf_buck_messages WHERE receipt=?').get(receipt).message_id,message.id)
 assert.notEqual(db.prepare('SELECT updated_at FROM maxi_conversations WHERE id=7').get().updated_at,'2020-01-01')
 assert.equal((await wallet(1)).history[0].direction,'out')
 assert.equal((await wallet(2)).history[0].direction,'in')
 assert.deepEqual((await wallet(3)).history,[])
})

test('only a receipt linked to a transfer makes a chat gift, even if a user copies its message',async t=>{
 const {db,send}=await setup(t)
 const post=db.prepare('INSERT INTO maxi_messages(conversation_id,sender_employee_id,body) VALUES(7,1,?)')
 const note='Sent 50 MAXI Bucks'
 post.run(note)
 await send({amount:50,note})
 post.run(note)
 const rows=db.prepare(`SELECT m.body,t.amount FROM maxi_messages m
  LEFT JOIN mf_buck_messages g ON g.message_id=m.id
  LEFT JOIN mf_buck_transfers t ON t.receipt=g.receipt ORDER BY m.id`).all()
 assert.deepEqual(rows.map(r=>r.body),[note,note,note])
 assert.deepEqual(rows.map(r=>r.amount),[null,50,null])
})

test('the chat balance is private and minimal, and only the first successful gift triggers a discreet notification',async t=>{
 const {DB,call,day,balances}=await setup(t)
 const summary=()=>call(1,'bucks?view=balance')
 assert.deepEqual(await summary(),{success:true,day,canShare:true,balance:100})
 await assert.rejects(call(0,'bucks?view=balance'))
 const notices=[],note='Private note',requestId=crypto.randomUUID()
 async function notifyEmployees(env,recipients,kind,title,text){
  notices.push({recipients,kind,title,text})
  throw Error('Delivery unavailable')
 }
 const submit=()=>bucks({db:DB,q:(sql,...args)=>DB.prepare(sql).bind(...args),id:1,day,h:{notifyEmployees},
  body:{action:'chatGift',requestId,handle:'user2',recipient:2,amount:87,confirm:true,conversationId:7,note}})
 assert.equal((await submit()).sent,87)
 assert.equal((await submit()).sent,87)
 assert.equal(notices.length,1)
 assert.deepEqual(notices[0].recipients,[2])
 assert.equal(notices[0].kind,'message')
 assert.doesNotMatch(notices[0].title+notices[0].text,/Private note|87|user1|user2/)
 assert.deepEqual(balances(),[13,87,0])
 assert.deepEqual(await summary(),{success:true,day,canShare:true,balance:13})
 DB.db.exec('UPDATE employees SET is_public=0 WHERE id=1')
 assert.deepEqual(await summary(),{success:true,day,canShare:false,balance:13})
})

test('whole amounts up to the balance work repeatedly for either member, with or without a note',async t=>{
 const {send,balances,count}=await setup(t)
 await send({amount:1,note:''})
 await send({amount:99})
 await send({amount:100,recipient:1,handle:'user1'},2)
 assert.deepEqual(balances(),[100,0,0])
 assert.equal(count('maxi_messages'),3)
 assert.equal(count('mf_buck_transfers'),3)
})

test('invalid input, missing confirmation and unrelated threads cannot move Bucks or write messages',async t=>{
 const {send,unchanged}=await setup(t)
 for(const bad of [{conversationId:8},{conversationId:9},{conversationId:999},{conversationId:null},
  {recipient:3},{recipient:3,handle:'user3'},{recipient:1,handle:'user1'},{confirm:false},{requestId:'invalid'},
  {amount:0},{amount:-1},{amount:2.3},{amount:'5'},{amount:101},{note:10},{note:'a\0b'},{note:'x'.repeat(601)}])
  await assert.rejects(send(bad),clientError)
 unchanged()
})

test('blocks in either direction, hidden profiles and timeouts prevent chat gifts',async t=>{
 const {db,send,unchanged}=await setup(t)
 for(const [a,b] of [[1,2],[2,1]]){
  db.prepare("INSERT INTO world_social VALUES(?,?,'block')").run(a,b)
  await assert.rejects(send(),clientError)
  db.exec('DELETE FROM world_social')
  db.prepare('UPDATE employees SET is_public=0 WHERE id=?').run(a)
  await assert.rejects(send(),clientError)
  db.exec('UPDATE employees SET is_public=1')
  db.prepare('INSERT INTO mf_timeouts VALUES(?,9999999999999)').run(a)
  await assert.rejects(send(),clientError)
  db.exec('DELETE FROM mf_timeouts')
 }
 unchanged()
})

test('a block placed after lookup is checked again at the moment of transfer',async t=>{
 const {DB,db,send,unchanged}=await setup(t)
 const batch=DB.batch
 DB.batch=ops=>{
  db.exec("INSERT OR REPLACE INTO world_social VALUES(2,1,'block')")
  return batch(ops)
 }
 await assert.rejects(send(),clientError)
 unchanged()
})

test('a failed message rolls back the entire gift, and two competing gifts cannot overdraw',async t=>{
 const {db,send,unchanged,balances,count}=await setup(t)
 db.exec("CREATE TRIGGER stop BEFORE INSERT ON maxi_messages BEGIN SELECT RAISE(ABORT,'chat unavailable'); END")
 await assert.rejects(send(),/chat unavailable/)
 unchanged()
 db.exec('DROP TRIGGER stop')
 db.exec("CREATE TRIGGER stop BEFORE INSERT ON mf_buck_messages BEGIN SELECT RAISE(ABORT,'receipt unavailable'); END")
 await assert.rejects(send(),/receipt unavailable/)
 unchanged()
 db.exec('DROP TRIGGER stop')
 const results=await Promise.allSettled([send({amount:70}),send({amount:70})])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 assert.deepEqual(balances(),[30,70,0])
 assert.equal(count('mf_buck_transfers'),1)
 assert.equal(count('mf_buck_messages'),1)
 assert.equal(count('maxi_messages'),1)
})

test('marketplace gifts still work without publishing to a conversation',async t=>{
 const {send,balances,count}=await setup(t)
 const requestId=crypto.randomUUID()
 assert.equal((await send({action:'give',requestId})).sent,40)
 await assert.rejects(send({requestId}),clientError)
 assert.deepEqual(balances(),[60,40,0])
 assert.equal(count('maxi_messages'),0)
 assert.equal(count('mf_buck_messages'),0)
})
