import {mockMail} from './mock-mail.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {memory} from './memory-db.js'
import worker from '../backend/worker.js'

function fixture(t,env={}){
  const DB=memory()
  const db=DB.db
  t.after(()=>db.close())
  db.exec(`CREATE TABLE api_rate_limits(bucket,key_hash,window_start,hits,updated_at,PRIMARY KEY(bucket,key_hash));
    CREATE TABLE employees(id INTEGER PRIMARY KEY,status,primary_nft_name,account_type,display_name,app_username,is_public);
    CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id,wallet_address,expires_at,last_seen_at,token_hash);
    CREATE TABLE maxi_notifications(id INTEGER PRIMARY KEY, employee_id,notification_type,title,body,target_type,target_id,read_at,created_at);
    CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY,body TEXT,status TEXT,employee_id INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO employees VALUES(1,'ACTIVE','Stupid MF #0','nft_holder','Maxi','maxi',1),
    (2,'ACTIVE','Stupid MF #123','nft_holder','Creator','creator',1),
    (3,'ACTIVE','','builder','Designer','designer',1),
    (4,'ACTIVE','','builder','Hidden','hidden',0)`)
  db.exec('ALTER TABLE employees ADD COLUMN wallet_address TEXT')
  for(const id of [1,2,3,4]){
    db.prepare("INSERT INTO employee_sessions VALUES(?,?,?,datetime('now','+1 day'),NULL,?)")
      .run(id,id,'wallet-'+id,createHash('sha256').update('sample-'+id).digest('hex'))
  }
  const call=async(path,body,id,status=200)=>{
    const headers={'Content-Type':'application/json',Origin:'https://maxifriends.com'}
    if(id)headers.Authorization='Bearer sample-'+id
    const request=new Request('https://test/help/'+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
    const res=await worker.fetch(request,{DB,...env})
    const data=await res.json()
    assert.equal(res.status,status,JSON.stringify(data))
    assert.equal(res.headers.get('Cache-Control'),'no-store')
    assert.equal(res.headers.get('Access-Control-Allow-Origin'),headers.Origin)
    return data
  }
  return {call,db}
}
const issue={topic:'Billing',subject:'Refund request',message:'Please check this order'}
test('Guests keep the only access code and staff can respond without exposing it',async t=>{
 const {call,db}=fixture(t)
 const {ref,key}=await call('create',issue)
 assert.equal(db.prepare('SELECT guest_hash FROM mf_tickets').get().guest_hash,createHash('sha256').update(key).digest('hex'))
 await call('read',{ref},2,404)
 await call('read',{ref,key:ref},null,404)
 await call('staff/read',{ref},2,403)
 await call('staff/count',undefined,2,403)
 assert.equal((await call('staff/count',undefined,1)).open,1)
 const desk=await call('staff/list',{status:'Open'},1)
 assert.equal(desk.tickets.length,1)
 assert.ok(!JSON.stringify(desk).includes(key))
 await call('staff/reply',{ref,message:'Checking',version:1},1)
 assert.equal((await call('staff/count',undefined,1)).open,0)
 const thread=await call('read',{ref,key})
 assert.equal(thread.messages[1].message,'Checking')
 assert.equal(thread.ticket.status,'Answered')
 await call('reply',{ref,key,message:'OK',version:1},null,409)
 await call('close',{ref,key,version:2})
 await call('reply',{ref,key,message:'Another question',version:3})
 assert.equal((await call('staff/read',{ref},1)).ticket.status,'Open')
})
test('Member inbox, access control, staff reply and private notification',async t=>{
 const {call,db}=fixture(t)
 const {ref,key}=await call('create',issue,2)
 assert.equal(key,null)
 await call('list',{},null,401)
 await call('read',{ref},null,404)
 await call('close',{ref,version:1},3,404)
 assert.equal((await call('list',{},3)).tickets.length,0)
 assert.equal((await call('list',{},2)).tickets.length,1)
 await call('staff/reply',{ref,message:'Check your receipt',version:1},1)
 assert.equal((await call('read',{ref},2)).messages.length,2)
 assert.equal(db.prepare("SELECT employee_id FROM maxi_notifications WHERE target_type='support'").get().employee_id,2)
 await call('create',{...issue,message:'4242 4242 4242 4242'},null,400)
 await call('create',{...issue,topic:'Staff'},null,400)
})
test('Ticket alerts link to the right private conversation and clear independently per user',async t=>{
 const {call,db}=fixture(t)
 const {notificationPath}=await import('../account-data.js')
 const alerts=actor=>db.prepare('SELECT target_id AS targetId,target_type AS targetType,title,body FROM maxi_notifications WHERE employee_id=? AND read_at IS NULL').all(actor)
 const {ref,key}=await call('create',issue)
 const {ref:other}=await call('create',issue,2)
 const [guest,member]=alerts(1)
 assert.equal(alerts(3).length,0)
 assert.ok(!JSON.stringify(alerts(1)).includes(key))
 assert.ok(!JSON.stringify(alerts(1)).includes(issue.subject))
 assert.equal(notificationPath(guest),'/support/?desk=1&ticket='+guest.targetId)
 const ticketId=guest.targetId
 await call('read',{ticketId},2,404)
 await call('staff/read',{ticketId},2,403)
 assert.equal((await call('staff/read',{ticketId,seen:true},1)).ticket.ref,ref)
 assert.equal(alerts(1).length,1)
 await call('reply',{ref,key,version:1,message:'Hey again'})
 assert.equal(alerts(1).length,2)
 assert.equal((await call('staff/read',{ticketId,version:2,seen:true},1)).unchanged,true)
 assert.equal(alerts(1).length,1)
 assert.equal((await call('staff/read',{ticketId:member.targetId,seen:true},1)).ticket.ref,other)
 await call('staff/reply',{ref:other,message:'Reply to member',version:1},1)
 const [reply]=alerts(2)
 assert.equal(notificationPath(reply),'/support/?tickets=1&ticket='+member.targetId)
 await call('read',{ticketId:reply.targetId},3,404)
 const result=await call('read',{ticketId:reply.targetId,seen:true},2)
 assert.equal(result.messages[1].message,'Reply to member')
 assert.equal(alerts(2).length,0)
 assert.equal(alerts(1).length,0)
})

test('guest email alerts require explicit confirmation, omit ticket details and stop on request',async t=>{
 const {sent,env}=mockMail(t)
 const {call,db}=fixture(t,env)
 assert.deepEqual(await call('channels'),{success:true,email:true})
 await call('create',{...issue,email:'a@b.example\nBcc:other@example.org'},null,400)
 const {ref,key}=await call('create',{...issue,email:'guest@example.com'})
 assert.equal(sent.length,2)
 assert.deepEqual(sent[0].to,[env.MANAGER_EMAIL])
 assert.match(sent[0].text,/desk=1&ticket=\d+/)
 const token=sent[1].text.match(/#confirm=(\w+)/)[1]
 await call('staff/reply',{ref,message:'Personal information',version:1},1)
 assert.equal(sent.length,2)
 await call('confirm',{token})
 await call('confirm',{token},null,400)
 await call('reply',{ref,key,message:'Thanks',version:2})
 assert.deepEqual(sent[2].to,[env.MANAGER_EMAIL])
 await call('staff/close',{ref,version:3},1)
 assert.equal(sent.length,4)
 assert.deepEqual(sent[3].to,['guest@example.com'])
 assert.match(sent[3].text,/saved guest code/)
 for(const item of sent){
   assert.equal(item.url,'https://api.resend.com/emails')
   assert.equal(item.from,env.NOTIFICATION_FROM)
   assert.equal(item.reply_to,env.SUPPORT_REPLY_TO)
   for(const secret of [ref,key,issue.subject,issue.message,'Personal information'])assert.ok(!JSON.stringify(item).includes(secret))
 }
 assert.equal(new Set(sent.map(m=>m.key)).size,4)
 await call('stop',{token:sent[3].text.match(/#stop=(\w+)/)[1]})
 await call('staff/reply',{ref,message:'Reopened',version:4},1)
 assert.equal(sent.length,4)
 assert.equal(db.prepare('SELECT count(*) n FROM mf_mail_alerts').get().n,0)
})
test('expired links and rejected deliveries cannot break member tickets',async t=>{
 const {sent,env}=mockMail(t)
 const {call,db}=fixture(t,env)
 assert.deepEqual(await call('channels'),{success:true,email:true})
 const {ref}=await call('create',{...issue,email:'user@example.com'},2)
 db.exec('UPDATE mf_mail_alerts SET expires=0')
 await call('confirm',{token:sent[1].text.match(/#confirm=(\w+)/)[1]},null,400)
 await call('staff/reply',{ref,message:'Checking',version:1},1)
 assert.equal(sent.length,2)
 globalThis.fetch.mock.mockImplementation(async()=>new Response('',{status:403}))
 await call('reply',{ref,message:'Thanks',version:2},2)
 assert.equal((await call('read',{ref},2)).messages.length,3)
})
