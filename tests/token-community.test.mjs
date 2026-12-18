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
  for(const id of [1,2,3,4]){
    db.prepare("INSERT INTO employee_sessions VALUES(?,?,?,datetime('now','+1 day'),NULL,?)")
      .run(id,id,'wallet-'+id,createHash('sha256').update('sample-'+id).digest('hex'))
  }
  const call=async(path,body,id,status=200)=>{
    const headers={'Content-Type':'application/json',Origin:'https://maxifriends.com'}
    if(id)headers.Authorization='Bearer sample-'+id
    const request=new Request('https://test/token/stuck/'+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
    const res=await worker.fetch(request,{DB,...env})
    const data=await res.json()
    assert.equal(res.status,status,JSON.stringify(data))
    assert.equal(res.headers.get('Cache-Control'),'no-store')
    assert.equal(res.headers.get('Access-Control-Allow-Origin'),headers.Origin)
    return data
  }
  return {call,db,DB}
}
const proof='https://x.com/_thekonrad/status/12345678'
async function submit(call,id=2){
  const {code}=await call('start',{},id)
  await call('submit',{role:'Lead',code,proof},id)
  return (await call('profile',undefined,id)).application
}
const approve=({id,code})=>({id,checked:true,code,decision:'approved'})
const demo={bio:'Hello',announcement:'New stream',website:'https://tks.zone/stuck',jobs:[{title:'Artist',details:'Cover illustration'}]}

test('only a signed public profile can claim and only the Maxi owner can review private evidence',async t=>{
  const {call}=fixture(t)
  await call('start',{},null,401)
  await call('start',{},4,403)
  const {code}=await call('start',{},2)
  assert.equal((await call('start',{},2)).code,code)
  await call('submit',{role:'Lead',code,proof},3,409)
  for(const invalid of ['javascript:hey','https://tks.zone.evil/stuck','https://x.com/fake/status/1','https://t.me.evil/StuckTo5m/3']){
    await call('submit',{role:'Lead',code,proof:invalid},2,400)
  }
  const app=await submit(call)
  await call('queue',undefined,3,403)
  await call('review',approve(app),2,403)
  assert.ok(!JSON.stringify(await call('profile')).includes(code))
  assert.equal((await call('profile',undefined,3)).application,null)
  assert.equal((await call('queue',undefined,1)).items[0].proof,proof)
  await call('review',{...approve(app),checked:false},1,400)
  await call('review',{...approve(app),code:'x'},1,400)
  await call('withdraw',{id:app.id},3,409)
  await call('withdraw',{id:app.id},2)
  await call('review',approve(app),1,409)
})

test('draft expiry, decline, competing claims, editing, rollback and re-claim',async t=>{
  const {call,db}=fixture(t)
  const {code}=await call('start',{},2)
  db.exec('UPDATE token_claims SET created=0')
  await call('submit',{role:'Lead',code,proof},2,409)
  const declined=await submit(call)
  await call('review',{id:declined.id,decision:'declined',reason:'Code missing'},1)
  const a=await submit(call),b=await submit(call,3)
  await call('review',approve(a),1)
  await call('review',approve(b),1,409)
  await call('start',{},3,409)
  const draft={claim:a.id,revision:0,profile:demo}
  await call('publish',draft,3,403)
  for(const changes of [{x:'https://evil.com'},{website:'javascript:hello'},{banner:'data:image/svg+xml,evil'},{jobs:[{}]}]){
    await call('publish',{...draft,profile:{...demo,...changes}},2,400)
  }
  await call('publish',draft,2)
  await call('publish',draft,2,409)
  const guest=await call('profile')
  assert.equal(guest.profile.bio,demo.bio)
  assert.equal(guest.editor,null)
  assert.equal(guest.manager.handle,'creator')
  assert.equal((await call('profile',undefined,2)).editor.revision,1)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM maxi_notifications').get().n,2)
  await call('review',{id:a.id,decision:'revoked',reason:'Team changed'},1)
  assert.equal((await call('profile')).profile,null)
  await call('publish',{...draft,revision:1},2,403)
  await call('review',approve(await submit(call,3)),1)
  assert.equal((await call('profile')).manager.handle,'designer')
})
test('team listing needs consent and is separate from community management',async t=>{
  const {call,db}=fixture(t)
  const a=await submit(call)
  await call('review',approve(a),1)
  const invite={claim:a.id,handle:'@Designer',role:'Artist'}
  await call('invite',invite,3,403)
  await call('invite',{...invite,handle:'hidden'},2,404)
  await call('invite',invite,2)
  await call('invite',invite,2,409)
  assert.equal((await call('profile')).members.length,0)
  assert.equal((await call('profile',undefined,3)).members.length,1)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM maxi_notifications WHERE employee_id=3').get().n,1)
  await call('respond',{accept:true},3)
  assert.equal((await call('profile')).members[0].role,'Artist')
  await call('publish',{profile:demo,claim:a.id,revision:0},3,403)
  await call('respond',{accept:false},3)
  assert.equal((await call('profile')).members.length,0)
})

test('claim notifies manager and only sends decision to a confirmed applicant',async t=>{
  const {sent,env}=mockMail(t)
  const {call,DB}=fixture(t,env)
  const {code}=await call('start',{},2)
  const email='lead@example.com'
  await call('submit',{code,role:'Lead',proof,email},2)
  assert.deepEqual(sent[0].to,[env.MANAGER_EMAIL])
  assert.equal(sent.length,2)
  const {manageMail}=await import('../backend/mail.js')
  await manageMail(DB,'confirm',sent[1].text.match(/#confirm=(\w+)/)[1])
  const application=(await call('profile',undefined,2)).application
  await call('review',approve(application),1)
  assert.deepEqual(sent[2].to,[email])
  assert.match(sent[2].subject,/approved/)
  assert.ok(!sent[2].html.includes(proof))
})

const paidConfig={CLAIM_CHECKOUT:'paid',CLAIM_KEY:'rk_live_mock',CLAIM_WEBHOOK_SECRET:'whsec_mock',CLAIM_TAX:'off'}
test('paid reservation only activates once after a verified Stripe payment',async t=>{
 const {call,DB,db}=fixture(t,paidConfig)
 const a=await submit(call)
 const body={id:a.id}
 await call('checkout',body,2,409)
 await call('review',approve(a),1)
 await call('start',{},3,409)
 await call('checkout',body,3,403)
 await call('publish',{claim:a.id,revision:0,profile:demo},2,403)
 assert.equal((await call('profile',undefined,2)).application.state,'reserved')
 const order=db.prepare('SELECT * FROM token_orders').get()
 const session={id:'cs_live_mock',mode:'payment',client_reference_id:String(a.id),status:'open',
   metadata:{purpose:'stuck_activation',order:order.nonce},url:'https://checkout.stripe.com/test',livemode:true,currency:'usd',amount_subtotal:4999}
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   requests.push({url,init})
   return Response.json(session)
 })
 for(let i=0;i<2;i++)assert.equal((await call('checkout',{...body,price:1},2)).url,session.url)
 assert.equal(requests.filter(r=>r.init.method==='POST').length,1)
 assert.equal(requests[0].init.body.get('line_items[0][price_data][unit_amount]'),'4999')
 assert.equal(requests[0].init.body.get('mode'),'payment')
 await call('review',{...body,decision:'released',reason:'A payment could be active'},1,409)
 assert.equal((await call('status',body,2)).status,'waiting')
 Object.assign(session,{status:'complete',payment_status:'paid',amount_total:4999,amount_subtotal:50})
 await call('status',body,2,503)
 assert.equal((await call('profile')).claimed,false)
 session.amount_subtotal=4999
 const {createHmac}=await import('node:crypto')
 async function send(secret){
   const raw=JSON.stringify({type:'checkout.session.completed',livemode:true,data:{object:session}})
   const stamp=Math.floor(Date.now()/1000)
   const hash=createHmac('sha256',secret).update(stamp+'.'+raw).digest('hex')
   const req=new Request('https://test/token/stuck/webhook',{method:'POST',headers:{'Stripe-Signature':'t='+stamp+',v1='+hash},body:raw})
   return (await worker.fetch(req,{...paidConfig,DB})).status
 }
 assert.equal(await send('wrong'),400)
 for(let i=0;i<2;i++)assert.equal(await send(paidConfig.CLAIM_WEBHOOK_SECRET),204)
 assert.equal(db.prepare("SELECT COUNT(*) n FROM maxi_notifications WHERE title LIKE '%activated'").get().n,1)
 assert.equal((await call('profile',undefined,2)).editor.claim,a.id)
 assert.equal((await call('status',body,2)).status,'paid')
 await call('publish',{claim:a.id,revision:0,profile:demo},2)
})
test('unstarted reservations can be released and incomplete paid configuration blocks new claims',async t=>{
 const cfg={...paidConfig,CLAIM_KEY:''}
 const {call}=fixture(t,cfg)
 await call('start',{},2,503)
 Object.assign(cfg,paidConfig)
 const a=await submit(call)
 await call('review',approve(a),1)
 await call('review',{id:a.id,decision:'released',reason:'Requested release'},1)
 await call('checkout',{id:a.id},2,409)
 await call('start',{},3)
})
test('free pilot claims never open checkout and retain their terms if sales open later',async t=>{
 const cfg={}
 const {call}=fixture(t,cfg)
 const a=await submit(call)
 Object.assign(cfg,paidConfig)
 await call('review',approve(a),1)
 await call('checkout',{id:a.id},2,403)
 assert.ok((await call('profile',undefined,2)).editor)
})

test('only managers can recheck a reservation and expired sessions permit release',async t=>{
 const {call,db}=fixture(t,paidConfig)
 const a=await submit(call)
 await call('review',approve(a),1)
 const {nonce}=db.prepare('SELECT nonce FROM token_orders').get()
 const session={id:'cs_live_mock',mode:'payment',client_reference_id:String(a.id),status:'open',
   metadata:{purpose:'stuck_activation',order:nonce},url:'https://checkout.stripe.com/test',livemode:true,currency:'usd',amount_subtotal:4999}
 t.mock.method(globalThis,'fetch',async()=>Response.json(session))
 await call('checkout',{id:a.id},2)
 await call('reconcile',{id:a.id},2,403)
 assert.equal((await call('reconcile',{id:a.id},1)).status,'waiting')
 session.status='expired'
 assert.equal((await call('reconcile',{id:a.id},1)).status,'expired')
 await call('review',{id:a.id,decision:'released',reason:'Expired session'},1)
 await call('start',{},3)
})
