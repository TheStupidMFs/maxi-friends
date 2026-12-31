import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
let instance=0
import {memory} from './memory-db.js'

export async function fixture(){
 const {default:worker}=await import('../backend/worker.js?dmFixture='+ ++instance)
 const DB=memory(),db=DB.db
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,account_type TEXT,status TEXT,wallet_address TEXT,display_name TEXT,app_username TEXT,is_public INTEGER,primary_nft_name TEXT,primary_nft_image TEXT,employee_number TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id INTEGER,wallet_address TEXT,token_hash TEXT,expires_at TEXT,last_seen_at TEXT);
 CREATE TABLE maxi_profile_avatars(employee_id INTEGER PRIMARY KEY,mime_type,data_base64);CREATE TABLE maxi_teams(id INTEGER PRIMARY KEY,name TEXT,bio TEXT);CREATE TABLE api_rate_limits(bucket,key_hash,window_start,hits,updated_at,primary key(bucket,key_hash))`)
 for(const id of [1,2,3]){
  db.prepare("INSERT INTO employees(id,account_type,status,wallet_address,display_name,app_username,is_public) VALUES(?,'builder','ACTIVE',?,?,?,1)").run(id,'member:'+id,'Member '+id,'member'+id)
  db.prepare("INSERT INTO employee_sessions VALUES(?,?,?,?, '2099-01-01',NULL)").run(id,id,'member:'+id,createHash('sha256').update('test'+id).digest('hex'))
 }
 async function call(id,path,body){
  const req=new Request('https://example.test'+path,{method:body?'POST':'GET',headers:{Origin:'https://maxifriends.com','CF-Connecting-IP':'192.0.2.'+id,'Content-Type':'application/json',Authorization:'Bearer test'+id},body:body?JSON.stringify(body):undefined})
  const res=await worker.fetch(req,{DB,HELIUS_API_KEY:'offline'},{waitUntil(){}})
  const json=await res.json()
  assert.ok(res.status<500,json.error)
  return {code:res.status,...json}
 }
 assert.equal((await call(1,'/messages')).code,200)
 db.exec("INSERT INTO maxi_conversations(id,member_one,member_two) VALUES(1,1,2),(2,1,3)")
 const add=db.prepare('INSERT INTO maxi_messages(conversation_id,sender_employee_id,body) VALUES(?,1,?)')
 function seed(n){for(let i=1;i<=n;i++){add.run(1,'Message '+i);add.run(2,'Elsewhere '+i)}}
 return {db,call,seed}
}
const route='/messages/thread?conversationId=1'
test('Cursor uses thread IDs, deals with gaps, new messages, empty and exact page boundaries',async t=>{
 const {db,call,seed}=await fixture()
 t.after(()=>db.close())
 const get=(cursor='')=>call(1,route+cursor)
 assert.deepEqual((await get()).items,[])
 seed(250)
 assert.equal((await get()).nextBefore,null)
 seed(251)
 const latest=await get()
 assert.equal(latest.items.length,250)
 assert.equal(latest.items.at(-1).body,'Message 251')
 assert.equal(latest.nextBefore,latest.items[0].id)
 await call(2,'/messages',{conversationId:1,body:'New arrival'})
 const earlier=await get('&before='+latest.nextBefore)
 const first=await get('&before='+earlier.nextBefore)
 assert.equal(first.nextBefore,null)
 const full=[...first.items,...earlier.items,...latest.items]
 assert.deepEqual(full.map(m=>m.id),Array.from({length:501},(_,i)=>2*i+1))
 assert.equal((await get()).items.at(-1).body,'New arrival')
 for(const cursor of ['-1','0','x','1.5','','9007199254740992'])assert.equal((await get('&before='+cursor)).code,400)
 assert.equal((await call(3,route+'&before=70')).code,404)
})
test('Either direction of a block prevents new DMs and alerts while retaining history',async t=>{
 const {db,call,seed}=await fixture()
 t.after(()=>db.close())
 seed(1)
 const send=id=>call(id,'/messages',{conversationId:1,body:'Follow up'})
 for(const id of [1,2]){
  const block=blocked=>call(id,'/floor/blocks',{peer:3-id,blocked})
  assert.equal((await block(true)).code,200)
  const previous=(await call(id,route)).items
  const before=(await call(id,'/notifications')).items.length
  for(const who of [1,2]){
   assert.equal((await call(who,route)).canSend,false)
   assert.equal((await send(who)).code,403)
  }
  assert.deepEqual((await call(id,route)).items,previous)
  assert.equal((await call(id,'/notifications')).items.length,before)
  assert.equal((await block(false)).code,200)
  assert.equal((await call(id,route)).canSend,true)
  assert.equal((await send(id)).code,201)
 }
})

test('Removing one side of a mutual block keeps existing threads read-only until both lift it',async t=>{
 const {db,call,seed}=await fixture()
 t.after(()=>db.close())
 seed(2)
 const block=(id,blocked)=>call(id,'/floor/blocks',{peer:3-id,blocked})
 const send=id=>call(id,'/messages',{conversationId:1,body:'Message after unblock'})
 const original=(await call(1,route)).items
 for(const id of [1,2])assert.equal((await block(id,true)).code,200)
 assert.equal((await block(1,false)).code,200)
 for(const id of [1,2]){
  const thread=await call(id,route)
  assert.equal(thread.canSend,false)
  assert.equal((await send(id)).code,403)
  assert.deepEqual(thread.items,original.map(m=>({...m,sentByMe:id===1})))
  assert.equal((await call(id,'/notifications')).unreadCount,0)
 }
 assert.equal((await block(2,false)).code,200)
 assert.equal((await send(1)).code,201)
 assert.equal((await call(2,'/notifications')).unreadCount,1)
 assert.equal((await call(2,route)).items.length,original.length+1)
})

test('worker routes every in-chat gift once, handles private typed notes and prevents a receipt from text',async t=>{
 t.mock.method(globalThis,'fetch',async()=>assert.fail('Unexpected fetch'))
 const {db,call}=await fixture()
 t.after(()=>db.close())
 const route='/messages/thread?conversationId=1'
 const transfer='/shift/bucks'
 const info=await call(1,route)
 assert.equal(info.otherId,2)
 assert.equal(info.chatGifts,true)
 assert.equal((await call(1,transfer+'?view=balance')).balance,0)
 db.exec("INSERT INTO shift_ledger VALUES(1,'punch/fixture',50,'2026-12-20',234)")
 const review=await call(1,transfer,{action:'lookup',handle:'member2'})
 const note='50 MAXI Bucks'
 const req={action:'chatGift',requestId:review.requestId,handle:review.person.handle,recipient:review.person.id,amount:50,note,confirm:true,conversationId:1}
 assert.equal((await call(1,transfer,req)).sent,50)
 assert.equal((await call(1,transfer,req)).sent,50)
 assert.equal((await call(2,transfer+'?view=balance')).balance,50)
 assert.equal((await call(1,transfer+'?view=balance')).balance,0)
 const inbox=await call(2,'/messages')
 assert.match(inbox.items.find(i=>i.id===1).lastBody,/50 MAXI Bucks/)
 assert.equal((await call(2,'/notifications')).unreadCount,1)
 assert.equal((await call(1,'/messages',{conversationId:1,body:note,giftAmount:250})).code,201)
 for(const who of [1,2]){
   const page=await call(who,route)
   assert.equal(page.otherId,3-who)
   assert.deepEqual(page.items.map(i=>[i.giftAmount,i.sentByMe,i.body]),[[50,who===1,note],[undefined,who===1,note]])
 }
 assert.equal((await call(3,route)).code,404)
})
