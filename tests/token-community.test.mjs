import {stuck} from '../markets/stuck.js'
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
    const request=new Request('https://test/token/'+(path.startsWith('community/')?path:'stuck/'+path),{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
    const res=await worker.fetch(request,{DB,CLAIM_CHECKOUT:'free-pilot',...env})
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
  return {...(await call('profile',undefined,id)).application,handle:({1:'maxi',2:'creator',3:'designer'})[id]}
}
const approve=({id,code,handle='creator',address=stuck.tokenAddress})=>({
 id,checked:true,code,decision:'approved',evidence:'Proof ('+address+') as @'+handle+'. '+code
})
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
 const session={id:'cs_live_mock',mode:'payment',payment_intent:'pi_mock',client_reference_id:String(a.id),status:'open',
   metadata:{purpose:'stuck_activation',order:order.nonce},url:'https://checkout.stripe.com/test',livemode:true,currency:'usd',amount_subtotal:4999}
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   if(url.includes('/refunds?')||url.includes('/disputes?'))return Response.json({data:[],has_more:false})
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
 const session={id:'cs_live_mock',mode:'payment',payment_intent:'pi_mock',client_reference_id:String(a.id),status:'open',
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

const tokenA='0x'+'ab'.repeat(20),tokenB='0x'+'bc'.repeat(20)
const route=(call,key='base:'+tokenA,test=false)=>(path,...args)=>
 call('community/'+path+'?asset='+encodeURIComponent(key)+(test?'&sandbox=1':''),...args)
function simulateServices(t){
 const orders=[]
 const status={liquidity:5000}
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url.startsWith('https://api.dexscreener.com/')){
   return Response.json({pairs:[tokenA,tokenB].map(address=>({
    chainId:'base',pairAddress:'0x'+'01'.repeat(20),baseToken:{name:'Same name',symbol:'MATCH',address},
    priceUsd:'0.001',liquidity:{usd:status.liquidity},info:{socials:[{url:'https://x.com/project'}]}
   }))})
  }
  for(const type of ['refunds','disputes']){
   if(url.startsWith('https://api.stripe.com/v1/'+type+'?')){
    assert.equal(new URL(url).searchParams.get('payment_intent'),'pi_mock')
    if(status.outage)return new Response('',{status:503})
    return Response.json({data:(status[type]||[]).map(row=>({payment_intent:'pi_mock',currency:'usd',...row})),has_more:false})
   }
  }
  assert.ok(url.startsWith('https://api.stripe.com/v1/checkout/sessions'))
  const body=init.body
  if(body){
   assert.equal(init.redirect,'manual')
   assert.equal(body.has('payment_method_types[0]'),false)
   assert.equal(body.get('allowed_payment_method_types[0]'),'card')
   if(status.reject)return new Response('internal detail',{status:400,headers:{'request-id':'req_fixture'}})
   orders.push({body,auth:init.headers.Authorization})
   const live=init.headers.Authorization.startsWith('Bearer rk_live_')
   status.session={id:live?'cs_live_fixture':'cs_test_fixture',mode:'payment',payment_intent:'pi_mock',client_reference_id:body.get('client_reference_id'),
    metadata:Object.fromEntries(['purpose','asset','order'].map(k=>[k,body.get('metadata['+k+']')])),
    currency:'usd',amount_subtotal:4999,status:'open',livemode:live,url:'https://checkout.stripe.com/fixture'}
  }
  return Response.json(status.session)
 })
 return {orders,status}
}

test('contract-specific proof review, same-symbol identities, threshold, one-time payment and editor isolation',async t=>{
 const {call}=fixture(t,paidConfig)
 const {orders,status}=simulateServices(t)
 const a=route(call),b=route(call,'base:'+tokenB)
 await route(call,'solana:'+tokenA)('profile',undefined,2,422)
 await route(call,'MATCH')('profile',undefined,2,400)
 status.liquidity=4999
 await a('start',{},2,422)
 status.liquidity=5000
 const {code}=await a('start',{},2)
 assert.equal((await route(call,'base:0x'+'AB'.repeat(20))('start',{},2)).code,code)
 const request={code,role:'Lead',proof:'https://x.com/project/status/98765'}
 await a('submit',{...request,proof:''},2,400)
 await a('submit',{...request,proof:'https://x.com.example.com/project/status/98765'},2,400)
 await a('submit',{...request,proof:'https://x.com/other/status/98765'},2,400)
 await b('submit',request,2,409)
 await a('submit',request,2)
 const app={...(await a('profile',undefined,2)).application,address:tokenA}
 await a('review',approve(app),2,403)
 await b('review',approve(app),1,409)
 await a('review',approve(app),1)
 const body={id:app.id}
 await b('checkout',body,2,403)
 await a('checkout',body,2)
 await a('checkout',body,2)
 assert.equal(orders.length,1)
 assert.equal(orders[0].body.get('mode'),'payment')
 assert.equal(orders[0].body.get('line_items[0][price_data][unit_amount]'),'4999')
 assert.equal(orders[0].body.get('metadata[asset]'),'base:'+tokenA)
 assert.ok(orders[0].body.get('success_url').includes('asset=base%3A'+tokenA))
 Object.assign(status.session,{status:'complete',payment_status:'paid',amount_total:4999})
 status.session.metadata.asset='base:'+tokenB
 await a('status',body,2,503)
 assert.equal((await a('profile')).claimed,false)
 status.session.metadata.asset='base:'+tokenA
 assert.equal((await a('status',body,2)).status,'paid')
 await a('publish',{claim:app.id,revision:0,profile:demo},2)
 assert.equal((await a('profile')).profile.bio,'Hello')
 assert.equal((await b('profile')).claimed,false)
 await b('publish',{claim:app.id,revision:0,profile:demo},2,403)
})

test('private test account, strict test key and session, sandbox return and reset never grant public ownership',async t=>{
 const config={CLAIM_CHECKOUT:'preview',PLUS_CHECKOUT:'closed',PLUS_TEST_KEY:'rk_test_mock',CLAIM_KEY:'rk_live_unused'}
 const {call,db}=fixture(t,config)
 const {orders,status}=simulateServices(t)
 db.exec("CREATE TABLE mf_logins(account,kind,subject); UPDATE employee_sessions SET wallet_address='member:preview' WHERE employee_id=3")
 const source=await (await import('node:fs/promises')).readFile(new URL('../backend/monthly-preview.js',import.meta.url),'utf8')
 db.prepare("INSERT INTO mf_logins VALUES('member:preview','email',?)").run(source.match(/const tester='([^']+)'/)[1])
 const a=route(call),trial=route(call,'base:'+tokenA,true)
 await a('start',{},3,409)
 await call('start',{},3,409)
 await trial('start',{},2,403)
 await trial('profile',undefined,undefined,403)
 assert.equal((await a('profile',undefined,3)).tester,true)
 assert.equal((await a('profile',undefined,2)).tester,false)
 await a('simulate',{},3,409)
 const {code}=await trial('start',{},3)
 await trial('simulate',{code},3)
 const {id}=(await trial('profile',undefined,3)).application
 await trial('publish',{claim:id,revision:0,profile:demo},3,403)
 await trial('checkout',{id},3)
 const {body,auth}=orders[0]
 assert.equal(auth,'Bearer rk_test_mock')
 assert.equal(body.get('automatic_tax[enabled]'),'false')
 assert.ok(body.get('success_url').includes('sandbox=1&claim=1&return=paid'))
 assert.equal(body.get('line_items[0][price]'),'price_1UomYJRUQk8zDRLtoWXryKyI')
 assert.equal(body.get('mode'),'payment')
 Object.assign(status.session,{livemode:true,status:'complete',payment_status:'paid',amount_total:4999})
 await trial('status',{id},3,503)
 status.session.livemode=false
 await trial('status',{id},3)
 await trial('publish',{claim:id,revision:0,profile:demo},3)
 await trial('invite',{claim:id,handle:'creator',role:'Artist'},3,403)
 assert.equal((await trial('profile',undefined,3)).profile.bio,'Hello')
 assert.equal((await a('profile')).claimed,false)
 assert.equal(db.prepare('SELECT count(*) n FROM maxi_notifications').get().n,0)
 const privateAction=(action,values)=>trial('studio',{action,hub:id,...values},3)
 await privateAction('info',{alias:'secret-club'})
 await privateAction('demo',{role:'Designer'})
 await privateAction('demo',{accept:true})
 await privateAction('create',{kind:'News',title:'Private news'})
 await privateAction('apply',{role:'Artist',note:'Test role'})
 await privateAction('follow',{visible:true})
 assert.equal((await trial('studio',undefined,3)).demo.accepted,1)
 await trial('studio',undefined,2,403)
 for(const view of ['passport&member=3','floor'])assert.equal((await call('community/directory?view='+view,undefined,3)).items.length,0)
 await call('community/directory?view=resolve&slug=secret-club',undefined,null,404)
 await trial('reset',{},3)
 assert.equal((await trial('profile',undefined,3)).claimed,false)
 config.PLUS_TEST_KEY='rk_live_wrong'
 await trial('start',{},3,503)
 assert.equal(orders.length,1)
})

test('STUCK reserved sandbox claim retries Stripe rejection without exposing provider details',async t=>{
 const {call,db}=fixture(t,{CLAIM_CHECKOUT:'preview',PLUS_CHECKOUT:'closed',PLUS_TEST_KEY:'rk_test_mock'})
 const {orders,status}=simulateServices(t)
 db.exec("CREATE TABLE mf_logins(account,kind,subject); UPDATE employee_sessions SET wallet_address='member:preview' WHERE employee_id=3")
 const source=await (await import('node:fs/promises')).readFile(new URL('../backend/monthly-preview.js',import.meta.url),'utf8')
 db.prepare("INSERT INTO mf_logins VALUES('member:preview','email',?)").run(source.match(/const tester='([^']+)'/)[1])
 const trial=(path,body,code)=>call(path+'?sandbox=1',body,3,code)
 const {code}=await trial('start',{})
 await trial('simulate',{code})
 const {id}=(await trial('profile')).application
 status.reject=true
 const rejected=await trial('checkout',{id},409)
 assert.match(rejected.error,/Stripe rejected.*req_fixture/)
 assert.doesNotMatch(rejected.error,/internal detail/)
 status.reject=false
 assert.equal((await trial('checkout',{id})).url,status.session.url)
 assert.equal((await trial('checkout',{id})).url,status.session.url)
 assert.equal(orders.length,1)
 assert.equal(orders[0].body.get('success_url'),'https://maxifriends.com/c/stuck/?sandbox=1&claim=1&return=paid')
 assert.equal((await trial('profile')).claimed,false)
})

test('Studio manager controls, public roadmap, event, application, opt-in passport, Floor and revocation',async t=>{
 const {call}=fixture(t)
 const app=await submit(call)
 await call('review',approve(app),1)
 const hub=app.id
 const doIt=(action,values={},user=2,status=200)=>call('studio',{hub,action,...values},user,status)
 const get=(user=2)=>call('studio',undefined,user)
 const directory=(view,user)=>call('community/directory?view='+view,undefined,user)
 await call('publish',{claim:hub,revision:0,profile:demo},2)
 await doIt('info',{alias:'first-project',mission:'Build',role:'Artist'})
 await doIt('info',{alias:'other'},3,403)
 await doIt('info',{alias:'../bad'},2,400)
 assert.equal((await directory('resolve&slug=first-project')).url,'/c/stuck/')
 await doIt('create',{kind:'News',title:'Hello'},3,403)
 await doIt('create',{kind:'News',title:'News A'})
 await doIt('create',{kind:'Roadmap',title:'Version 2'})
 await doIt('create',{kind:'Event',title:'Launch',starts:Date.now()+60000,stage:'AMA'})
 const [event,road,news]=(await get()).entries
 await doIt('stage',{item:road.id,stage:'In progress'})
 assert.deepEqual((await get()).history.map(a=>a.stage),['In progress','Upcoming'])
 await doIt('rsvp',{item:event.id,enabled:true},3)
 await doIt('like',{item:news.id,enabled:true},3)
 await doIt('follow',{enabled:true},3)
 assert.equal((await directory('floor',3)).items[0].following,1)
 assert.equal((await directory('passport&member=3')).items.length,0)
 await doIt('follow',{enabled:true,visible:true},3)
 assert.equal((await directory('passport&member=3')).items[0].role,'Member')
 await doIt('apply',{role:'Artist',note:'Portfolio'},3)
 const a=(await get()).applications[0]
 assert.equal((await get(null)).applications.length,0)
 assert.equal((await get(1)).stats,null)
 await doIt('decide',{item:a.id,state:'Accepted'},3,403)
 await doIt('decide',{item:a.id,state:'Shortlisted'})
 assert.equal((await get(3)).applications[0].state,'Shortlisted')
 await doIt('visit',{},3)
 await doIt('link',{},3)
 assert.equal((await get()).contributors[0].total,2)
 await doIt('archive',{item:news.id})
 assert.equal((await directory('floor')).items.length,0)
 await call('review',{id:hub,decision:'revoked',reason:'Remove this project'},1)
 assert.equal((await directory('passport&member=3')).items.length,0)
 await call('community/directory?view=resolve&slug=first-project',undefined,null,404)
})

async function paymentFixture(t){
 const {call,DB,db}=fixture(t,paidConfig)
 const {status}=simulateServices(t)
 const app=await submit(call)
 await call('review',approve(app),1)
 const body={id:app.id}
 await call('checkout',body,2)
 Object.assign(status.session,{status:'complete',payment_status:'paid',amount_total:5199})
 const send=async(type,object={payment_intent:'pi_mock'},live=true)=>{
   const {createHmac}=await import('node:crypto')
   const raw=JSON.stringify({type,livemode:live,data:{object}})
   const stamp=Math.floor(Date.now()/1000)
   const hash=createHmac('sha256',paidConfig.CLAIM_WEBHOOK_SECRET).update(stamp+'.'+raw).digest('hex')
   const req=new Request('https://test/token/stuck/webhook',{method:'POST',headers:{'Stripe-Signature':'t='+stamp+',v1='+hash},body:raw})
   return (await worker.fetch(req,{...paidConfig,DB})).status
 }
 return {call,db,DB,status,send,body,get:()=>call('profile',undefined,2)}
}

test('partial refund, pending full refund, failed refund, full refund and delayed delivery',async t=>{
 const {call,db,status,send,body,get}=await paymentFixture(t)
 await call('status',body,2)
 await call('publish',{claim:body.id,revision:0,profile:demo},2)
 status.refunds=[{amount:4999,status:'succeeded'}]
 assert.equal(await send('charge.refunded'),204)
 assert.ok((await get()).editor)
 status.refunds.push({amount:200,status:'pending'})
 assert.equal(await send('refund.created'),204)
 assert.equal((await get()).application.billing,'pending_refund')
 await call('studio',undefined,2,409)
 assert.equal((await call('checkout',body,2)).status,'pending_refund')
 await call('start',{},3,409)
 status.refunds[1].status='failed'
 assert.equal(await send('refund.failed'),204)
 assert.equal((await get()).profile.bio,'Hello')
 status.refunds[1].status='succeeded'
 assert.equal(await send('refund.updated'),204)
 assert.equal((await get()).application.state,'refunded')
 const n=()=>db.prepare('SELECT count(*) n FROM maxi_notifications').get().n
 const before=n()
 assert.equal(await send('charge.refunded'),204)
 assert.equal(await send('checkout.session.completed',status.session),204)
 assert.equal(n(),before)
 assert.equal((await get()).editor,null)
 await call('status',body,2,409)
 await call('start',{},3)
})

test('dispute pauses, win restores only the existing owner, loss ends access',async t=>{
 const {call,status,send,body,get}=await paymentFixture(t)
 await call('status',body,2)
 status.disputes=[{status:'needs_response'}]
 assert.equal(await send('charge.dispute.created',{payment_intent:'pi_unrelated'}),204)
 assert.equal(await send('charge.dispute.created',undefined,false),400)
 assert.ok((await get()).editor)
 assert.equal(await send('charge.dispute.created'),204)
 assert.equal((await get()).application.billing,'dispute')
 await call('publish',{claim:body.id,revision:0,profile:demo},2,403)
 status.disputes[0].status='won'
 assert.equal(await send('charge.dispute.closed'),204)
 assert.equal(await send('charge.dispute.created'),204)
 assert.ok((await get()).editor)
 status.disputes[0].status='lost'
 assert.equal(await send('charge.dispute.closed'),204)
 assert.equal((await get()).application.state,'lost')
 assert.equal((await get()).claimed,false)
})

test('refund before activation and temporary outage fail closed',async t=>{
 const {call,status,send,body,get}=await paymentFixture(t)
 status.outage=true
 await call('status',body,2,503)
 assert.equal((await get()).claimed,false)
 status.outage=false
 status.refunds=[{amount:5199,status:'succeeded'}]
 assert.equal(await send('checkout.session.completed',status.session),204)
 assert.equal((await get()).application.state,'refunded')
 const b=await submit(call,3)
 await call('review',approve(b),1)
 assert.equal(await send('charge.refunded'),204)
 assert.equal((await call('profile',undefined,3)).application.state,'reserved')
})

test('private proof uses distinct applicant and reviewer with no publishing or outbound notices',async t=>{
 const {call,db}=fixture(t,{CLAIM_CHECKOUT:'preview',PLUS_CHECKOUT:'closed',PLUS_TEST_KEY:'rk_test_mock'})
 simulateServices(t)
 db.exec("CREATE TABLE mf_logins(account,kind,subject); UPDATE employee_sessions SET wallet_address='member:preview' WHERE employee_id=3")
 const source=await (await import('node:fs/promises')).readFile(new URL('../backend/monthly-preview.js',import.meta.url),'utf8')
 db.prepare("INSERT INTO mf_logins VALUES('member:preview','email',?)").run(source.match(/const tester='([^']+)'/)[1])
 const trial=route(call,'base:'+tokenA,true)
 const role='Lead',proof='https://x.com/project/status/98765'
 const run=async()=>{
  const {code}=await trial('start',{},3)
  await trial('submit',{role,code,proof:'https://x.com/unlisted/status/123'},3,400)
  await trial('submit',{role,code,proof},3)
  await trial('queue',undefined,3,403)
  await call('community/profile?asset=base:'+tokenA+'&sandbox=1&review=1',undefined,1)
  const app=(await trial('queue',undefined,1)).items.find(i=>i.code===code)
  app.address=tokenA
  assert.equal(app.proof,proof)
  await trial('review',approve({...app,address:tokenB}),1,400)
  await trial('review',approve({...app,handle:'wrong'}),1,400)
  await trial('review',{...approve(app),evidence:'no code'},1,400)
  await trial('review',approve(app),3,403)
  await trial('review',{...approve(app),checked:false},1,400)
  await trial('review',{...approve(app),code:'other'},1,400)
  return app
 }
 const a=await run()
 await trial('review',{id:a.id,decision:'declined',reason:'Missing code'},1)
 assert.equal((await trial('profile',undefined,3)).application.reason,'Missing code')
 const b=await run()
 assert.notEqual(b.code,a.code)
 await trial('review',approve(b),1)
 assert.equal((await trial('profile',undefined,3)).application.state,'reserved')
 assert.equal((await route(call)('profile')).reserved,false)
 assert.equal(db.prepare('SELECT count(*) n FROM maxi_notifications').get().n,0)
})

test('even a manager cannot approve their own STUCK request',async t=>{
 const {call}=fixture(t)
 const app=await submit(call,1)
 await call('review',approve(app),1,403)
})

test('scheduled recovery handles missed activation and refund',async t=>{
 const {refreshClaimPayments}=await import('../backend/token-community.js')
 const {call,db,DB,status,body,get}=await paymentFixture(t)
 const env={...paidConfig,DB}
 const sweep=()=>refreshClaimPayments(env,{ensureNotificationTables:async()=>{}})
 await sweep()
 assert.ok((await get()).editor)
 status.refunds=[{amount:5199,status:'succeeded'}]
 db.exec('DELETE FROM claim_checks')
 await sweep()
 assert.equal((await get()).application.state,'refunded')
 await call('publish',{claim:body.id,revision:0,profile:demo},2,403)
})

test('a delayed payment event cannot undo manual revocation',async t=>{
 const {call,status,send,body,get}=await paymentFixture(t)
 await call('status',body,2)
 await call('review',{...body,decision:'revoked',reason:'Manager removed access'},1)
 assert.equal(await send('checkout.session.completed',status.session),204)
 assert.equal((await get()).application.state,'revoked')
})

test('Google tester can rehearse a claim, but cannot review, publish, or start public checkout',async t=>{
 const {call,db}=fixture(t,{CLAIM_CHECKOUT:'preview',PLUS_CHECKOUT:'closed',PLUS_TEST_KEY:'rk_test_mock'})
 simulateServices(t)
 db.exec(`ALTER TABLE employees ADD COLUMN wallet_address;
 INSERT INTO employees(id,status,primary_nft_name,account_type,display_name,app_username,is_public,wallet_address)
 VALUES(27,'ACTIVE','','builder','Solo','solo',1,'member:solo');
 CREATE TABLE mf_logins(account,kind,subject);
 INSERT INTO mf_logins VALUES('member:solo','google','test');
 UPDATE employee_sessions SET employee_id=27,wallet_address='member:solo' WHERE employee_id=3`)
 db.prepare("UPDATE employee_sessions SET token_hash=? WHERE employee_id=27").run(createHash('sha256').update('sample-27').digest('hex'))
 const trial=route(call,'base:'+tokenA,true),regular=route(call)
 assert.equal((await regular('profile',undefined,27)).tester,true)
 await regular('start',{},27,409)
 const {code}=await trial('start',{},27)
 await trial('queue',undefined,27,403)
 await trial('simulate',{code},27)
 const {id}=(await trial('profile',undefined,27)).application
 await trial('publish',{claim:id,revision:0,profile:demo},27,403)
 await trial('checkout',{id},27)
 assert.equal((await regular('profile')).claimed,false)
})

import {products as merchProducts} from '../backend/maxi-merch.js'
test('MAXI Merch keeps house and claimed ownership separate, rejects stale edits and counts one vote',async t=>{
 const {call,db}=fixture(t)
 const draft={action:'save',title:'First shift',story:'The first shift',item:'Tee',artist:'Sam',hub:'house'}
 const house='community/merch-house'
 assert.equal((await call(house,undefined,2)).manage,false)
 await call(house,draft,2,403)
 await call(house,draft,1)
 assert.equal((await call(house)).drops.length,0)
 assert.equal((await call(house,undefined,1)).drops.length,1)
 await call('merch',undefined,2,403)
 const app=await submit(call)
 await call('review',approve(app),1)
 const hub=app.id
 await call('merch',{...draft,hub},3,403)
 await call('merch',{...draft,hub,image:'https://example.invalid/'},2,400)
 await call('merch',{...draft,hub},2)
 const [row]=(await call('merch',undefined,2)).drops
 assert.equal((await call('merch')).drops.length,0)
 const publish={action:'publish',hub,id:row.id,revision:row.revision,ends:0}
 await call('merch',publish,2,400)
 await call('merch',{...publish,rights:true},2)
 await call('merch',{...draft,hub,id:row.id,revision:1},2,409)
 const vote={action:'vote',hub,id:row.id,revision:2,value:true}
 await call('merch',vote,3)
 await call('merch',vote,3)
 assert.equal((await call('merch')).drops[0].votes,1)
 await call('merch',{...vote,value:false},3)
 assert.equal((await call('merch')).drops[0].votes,0)
 await call('merch',{...vote,action:'archive'},3,403)
 await call('merch',{...vote,action:'archive'},2)
 assert.equal((await call('merch')).drops.length,0)
 await call('merch',vote,3,409)
 db.prepare("UPDATE employees SET is_public=0 WHERE id=2").run()
 await call('merch',undefined,2,403)
})
test('MAXI Merch imports live available options only and strips supplier details',()=>{
 const product={title:'Uniform',cost:1200,image:'javascript:void(0)',variants:[{title:'M',priceCents:2900,available:true},{available:false,title:'XL',priceCents:3400}]}
 assert.deepEqual(merchProducts({mode:'test',products:[product]}),[])
 assert.deepEqual(merchProducts({mode:'live',products:[product]}),[{title:'Uniform',images:[],variants:[{label:'M',price:2900}]}])
})
test('Merch requests only the public catalog without forwarding viewer credentials',async()=>{
 const {catalog}=await import('../backend/maxi-merch.js')
 let target
 const result=await catalog({fetch:async req=>{
  target=req
  return Response.json({mode:'live',products:[{title:'Tee',variants:[{title:'S',available:true,priceCents:'1499'}]}]})
 }})
 assert.equal(target.method,'GET')
 assert.equal(target.url,'https://maxi-mart-worker.foolyonsol.workers.dev/store/catalog')
 assert.equal(target.headers.has('Authorization'),false)
 assert.equal(target.headers.has('Cookie'),false)
 assert.equal(result[0].variants[0].price,1499)
})
