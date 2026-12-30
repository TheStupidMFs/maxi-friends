import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {billing} from '../backend/plus.js'
import {canPreview} from '../backend/monthly-preview.js'
function setup(){
 const DB=memory()
 DB.db.exec(`CREATE TABLE mf_logins(kind,subject,account);
 INSERT INTO mf_logins VALUES('email','93972838c0adefadc90798e2d59a39f6ad8d749c58d70ed65c205218e42102bb','member:tester')`)
 const env={DB,PLUS_CHECKOUT:'closed',PLUS_TEST_KEY:'rk_test_fixture'}
 const s={account_type:'builder',employee_id:3,wallet_address:'member:tester'}
 const h={requireSession:()=>s,securityRateLimit(){},readJson:r=>r.json(),json:x=>x}
 const run=(action='status',agree=false)=>billing(new Request('https://worker.example/plus/preview',{method:'POST',
  headers:{Origin:'https://maxifriends.com'},body:JSON.stringify({action,agree})}),new URL('https://worker.example/plus/preview'),env,{},h)
 return {s,env,DB,run}
}
test('Only the verified email identity can start a private trial and only while sales are closed',async()=>{
 const {s,env,run}=setup()
 assert.equal(await canPreview(env,s),true)
 await assert.rejects(run('start'),{status:400})
 env.PLUS_TEST_KEY='rk_live_fixture'
 await assert.rejects(run('start',true),{status:409})
 env.PLUS_CHECKOUT='open'
 await assert.rejects(run(),{status:403})
 env.PLUS_CHECKOUT='closed'
 env.DB.db.exec("INSERT INTO mf_logins VALUES('email','9117be57c53c2c554424315ce2120c5b6923587534c3772223c00b662a81302d','member:support')")
 s.wallet_address='member:support'
 await assert.rejects(run('start',true),{status:403})
 s.wallet_address='member:somebody'
 await assert.rejects(run('start',true),{status:403})
})
test('Sandbox session resumes and only a matching test subscription confirms the preview',async t=>{
 const {run,DB}=setup()
 const cs={id:'cs_test_abc',livemode:false,status:'open',mode:'subscription',url:'https://checkout.stripe.com/c/pay/cs_test_abc'}
 let creates=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.redirect,'manual')
  assert.equal(init.headers.Authorization,'Bearer rk_test_fixture')
  if(init.body){
   creates++
   cs.client_reference_id=init.body.get('client_reference_id')
   assert.equal(init.body.get('subscription_data[trial_period_days]'),'7')
   assert.equal(init.body.get('line_items[0][price]'),'price_1Un6jKRUQk8zDRLtYKjcDdv6')
   assert.equal(init.body.get('success_url'),'https://maxifriends.com/membership/?preview=return#plus')
  }
  return Response.json(cs)
 })
 assert.equal((await run()).status,'ready')
 assert.equal((await run('start',true)).url,cs.url)
 assert.equal((await run('start',true)).url,cs.url)
 assert.equal(creates,1)
 cs.livemode=true
 await assert.rejects(run(),{status:409})
 cs.livemode=false;cs.status='complete';cs.customer='cus_mock'
 cs.subscription={customer:cs.customer,livemode:false,status:'trialing',trial_end:Math.floor(Date.now()/1000)+3600,
  metadata:{preview:'other'},items:{data:[{quantity:1,price:{id:'price_1Un6jKRUQk8zDRLtYKjcDdv6',unit_amount:499,livemode:false,currency:'usd',recurring:{interval:'month',interval_count:1}}}]}}
 await assert.rejects(run(),{status:409})
 cs.subscription.metadata.preview=cs.client_reference_id
 assert.equal((await run()).active,true)
 cs.subscription.status='canceled'
 assert.equal((await run()).active,false)
 assert.deepEqual(DB.db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(x=>x.name),['mf_logins','monthly_preview'])
})
test('A failed legacy start retries with fresh expiry and never follows a Stripe redirect',async t=>{
 const {run,DB}=setup()
 await run()
 DB.db.exec("INSERT INTO monthly_preview VALUES(3,'legacy',unixepoch()+300,NULL)")
 const attempts=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.redirect,'manual')
  assert.ok(Number(init.body.get('expires_at'))>Date.now()/1000+1800)
  attempts.push(init.body.get('client_reference_id'))
  return Response.redirect('https://example.org/',307)
 })
 await assert.rejects(run('start',true),{status:409})
 await assert.rejects(run('start',true),{status:409})
 assert.notEqual(attempts[0],'legacy')
 assert.equal(attempts[0],attempts[1])
})
test('Wallet checkout is private and preserves the card trial',async t=>{
 const {run,DB,s}=setup()
 await run()
 DB.db.exec("INSERT INTO monthly_preview VALUES(3,'original',0,'cs_test_original')")
 await assert.rejects(run('wallet-start'),{status:400})
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.headers.Authorization,'Bearer rk_test_fixture')
  assert.equal(init.body.get('success_url'),'https://maxifriends.com/membership/?wallet=1&preview=return#plus')
  return Response.json({id:'cs_test_wallet',client_reference_id:init.body.get('client_reference_id'),status:'open',mode:'subscription',livemode:false,url:'https://checkout.stripe.com/test'})
 })
 assert.equal((await run('wallet-status')).status,'ready')
 assert.equal((await run('wallet-start',true)).url,'https://checkout.stripe.com/test')
 assert.equal(DB.db.prepare('SELECT checkout FROM monthly_preview').get().checkout,'cs_test_original')
 assert.equal(DB.db.prepare('SELECT checkout FROM wallet_preview').get().checkout,'cs_test_wallet')
 s.wallet_address='member:other'
 await assert.rejects(run('wallet-start',true),{status:403})
})
test('Private decline test charges immediately in sandbox and keeps failed checkout inactive',async t=>{
 const {run,s,DB}=setup()
 await run('decline-status')
 DB.db.exec("INSERT INTO decline_preview VALUES(3,'v2-rejected',unixepoch()+1500,NULL)")
 await assert.rejects(run('decline-start'),{status:400})
 let cs
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.headers.Authorization,'Bearer rk_test_fixture')
  if(init.body){
   assert.equal(init.body.has('subscription_data[trial_period_days]'),false)
   assert.equal(init.body.has('payment_method_types[0]'),false)
   assert.equal(init.body.get('allowed_payment_method_types[0]'),'card')
   assert.notEqual(init.headers['Idempotency-Key'],'mf-preview-v2-rejected')
   assert.ok(Number(init.body.get('expires_at'))>Date.now()/1000+1800)
   assert.equal(init.body.get('cancel_url'),'https://maxifriends.com/membership/?decline=1&preview=cancel#plus')
   cs={id:'cs_test_decline',client_reference_id:init.body.get('client_reference_id'),status:'open',payment_status:'unpaid',mode:'subscription',livemode:false,url:'https://checkout.stripe.com/test'}
  }
  return Response.json(cs)
 })
 assert.equal((await run('decline-start',true)).url,'https://checkout.stripe.com/test')
 assert.deepEqual(await run('decline-status'),{success:true,status:'open'})
 assert.equal((await run('wallet-status')).status,'ready')
 assert.equal((await run('status')).status,'ready')
 s.wallet_address='member:other'
 await assert.rejects(run('decline-start',true),{status:403})
})

test('Private pass opens tools for the verified tester before expiry and never earns real Bucks',async t=>{
 const {entitlement}=await import('../backend/plus.js')
 const {recordPunch,shift}=await import('../backend/shift.js')
 const {livePlus}=await import('../backend/buck-eligibility.js')
 const {desk}=await import('../backend/desk.js')
 const {store}=await import('../backend/season-store.js')
 const {DB,env,s}=setup()
 const id=25
 s.employee_id=id
 env.PLUS_LIVE_KEY='rk_live_fixture'
 const end=Date.parse('2026-12-21T00:00:00-08:00')
 t.mock.method(Date,'now',()=>end-90000000)
 t.mock.method(globalThis,'fetch',()=>assert.fail('No billing calls expected'))
 DB.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,account_type,wallet_address,status,display_name,created_at);
 INSERT INTO employees VALUES(25,'builder','member:tester','ACTIVE','QA',CURRENT_TIMESTAMP),(26,'builder','member:other','ACTIVE','Other',CURRENT_TIMESTAMP);
 CREATE TABLE attendance(employee_id,clock_in_date,xp_earned,PRIMARY KEY(employee_id,clock_in_date));
 CREATE TABLE sx_wear(owner,slot,item,PRIMARY KEY(owner,slot));`)
 const h={requireSession:()=>s,securityRateLimit(){},json:d=>d,ownedNfts:()=>[],pacificDate:()=>'2026-12-19'}
 const member=()=>shift({method:'GET'},new URL('https://example.org/shift/member'),env,{},h)
 const openDesk=()=>desk({method:'GET'},new URL('https://example.org/desk/access'),env,{},h)
 const wear=async()=>store({id,write:true,b:{action:'equip',item:'prism'},plus:!!(await entitlement(env,id))?.active,
  q:(sql,...a)=>DB.prepare(sql).bind(...a),read:q=>q.all().results,ok:x=>x,fail:()=>{throw Error('Denied')}})
 assert.equal(await entitlement(env,26),null)
 DB.db.exec("UPDATE employees SET wallet_address='member:other' WHERE id=25")
 assert.equal(await entitlement(env,id),null)
 DB.db.exec("UPDATE employees SET wallet_address='member:tester' WHERE id=25")
 const access=await member()
 assert.equal(access.dailyBucks,0)
 assert.equal(access.plus.privatePass,true)
 assert.equal(access.plus.open,false)
 assert.equal((await openDesk()).active,true)
 assert.equal((await wear()).worn.Plate,'prism')
 const punch=async day=>recordPunch(DB,id,day,0,[],livePlus(await entitlement(env,id)))
 await recordPunch(DB,id,'2026-12-19',0,[],false)
 await punch('2026-12-19')
 Date.now.mock.mockImplementation(()=>end-3600000)
 await punch('2026-12-20')
 await punch('2026-12-20')
 assert.deepEqual(DB.db.prepare("SELECT amount FROM shift_ledger ORDER BY day").all().map(r=>r.amount),[0,0])
 assert.equal(DB.db.prepare('SELECT sum(xp_earned) n FROM attendance').get().n,0)
 assert.equal(DB.db.prepare('SELECT count(*) n FROM maxi_plus_accounts').get().n,0)
 env.PLUS_CHECKOUT='open'
 assert.equal(await entitlement(env,id),null)
 env.PLUS_CHECKOUT='closed'
 env.PLUS_PRIVATE_PASS='paused'
 const paused=await member()
 assert.equal(paused.plus,null)
 assert.equal(paused.dailyBucks,0)
 assert.equal(paused.monthlyPreview,true)
 assert.equal((await openDesk()).active,false)
 await assert.rejects(wear(),/Denied/)
 assert.equal(DB.db.prepare('SELECT item FROM sx_wear WHERE owner=25').get().item,'prism')
 assert.deepEqual(DB.db.prepare('SELECT amount FROM shift_ledger ORDER BY day').all().map(r=>r.amount),[0,0])
 // The Worker deploy uses --keep-vars. Removing the key can retain 'paused'.
 env.PLUS_PRIVATE_PASS='resumed'
 assert.equal((await member()).plus.privatePass,true)
 assert.equal((await member()).plus.open,false)
 assert.equal(await entitlement(env,26),null)
 assert.equal(DB.db.prepare('SELECT item FROM sx_wear WHERE owner=25').get().item,'prism')
 assert.deepEqual(DB.db.prepare('SELECT amount FROM shift_ledger ORDER BY day').all().map(r=>r.amount),[0,0])
 assert.equal((await openDesk()).active,true)
 assert.equal((await member()).dailyBucks,0)
 Date.now.mock.mockImplementation(()=>end)
 assert.equal((await member()).dailyBucks,0)
 assert.equal((await openDesk()).active,false)
 await assert.rejects(wear(),/Denied/)
})
test('Annual sandbox checkout is isolated, resumable and validates the yearly subscription',async t=>{
 const {run,DB,s}=setup()
 await assert.rejects(run('annual-start'),{status:400})
 const original=s.wallet_address
 s.wallet_address='member:other'
 await assert.rejects(run('annual-start',true),{status:403})
 s.wallet_address=original
 const price='price_1Un6k4RUQk8zDRLt3oPQqCYi'
 const back='https://maxifriends.com/membership/?annual=1'
 const cs={id:'cs_test_year',livemode:false,status:'open',mode:'subscription',url:'https://checkout.stripe.com/c/pay/cs_test_year'}
 let creates=0
 t.mock.method(globalThis,'fetch',async(url,{body,headers})=>{
  assert.equal(headers.Authorization,'Bearer rk_test_fixture')
  if(url.endsWith('billing_portal/sessions')){
   assert.equal(body.get('customer'),'cus_year')
   assert.equal(body.get('return_url'),back+'#plus')
   return Response.json({livemode:false,url:'https://billing.stripe.com/test'})
  }
  if(body){
   creates++
   assert.equal(body.get('line_items[0][price]'),price)
   assert.equal(body.get('subscription_data[trial_period_days]'),'7')
   assert.equal(body.get('success_url'),back+'&preview=return#plus')
   assert.equal(body.get('cancel_url'),back+'&preview=cancel#plus')
   cs.client_reference_id=body.get('client_reference_id')
  }
  return Response.json(cs)
 })
 assert.equal((await run('annual-start',true)).url,cs.url)
 assert.equal((await run('annual-start',true)).url,cs.url)
 assert.equal(creates,1)
 assert.equal((await run()).status,'ready')
 cs.status='complete';cs.customer='cus_year'
 const item={quantity:1,price:{id:price,unit_amount:4999,currency:'usd',livemode:false,recurring:{interval:'month',interval_count:1}}}
 cs.subscription={livemode:false,customer:cs.customer,metadata:{preview:cs.client_reference_id},items:{data:[item]},
  status:'trialing',trial_end:Math.floor(Date.now()/1000)+604800}
 await assert.rejects(run('annual-status'),{status:409})
 item.price.recurring.interval='year'
 assert.equal((await run('annual-status')).active,true)
 assert.equal((await run('annual-portal')).url,'https://billing.stripe.com/test')
 assert.equal(DB.db.prepare('SELECT count(*) n FROM monthly_preview').get().n,0)
})

test('Google tester is bound to active employee and login, independent from email billing and real rewards',async t=>{
 const {DB,s,env,run}=setup()
 DB.db.exec(`CREATE TABLE employees(id,status,account_type,wallet_address);
 INSERT INTO employees VALUES(27,'ACTIVE','builder','member:solo');
 INSERT INTO mf_logins VALUES('google','g1','member:solo'),('google','g2','member:other')`)
 const email={...s}
 Object.assign(s,{employee_id:27,wallet_address:'member:solo'})
 const {privatePass}=await import('../backend/monthly-preview.js')
 assert.equal(await privatePass(env,27),null)
 const ids=new Set()
 t.mock.method(globalThis,'fetch',async(url,{headers,body})=>{
  assert.equal(headers.Authorization,'Bearer rk_test_fixture')
  assert.equal(body.get('subscription_data[trial_period_days]'),'7')
  const attempt=body.get('client_reference_id')
  ids.add(attempt)
  return Response.json({client_reference_id:attempt,id:'cs_test_'+ids.size,mode:'subscription',status:'open',livemode:false,url:'https://checkout.stripe.com/test'})
 })
 assert.equal((await run()).status,'ready')
 await run('start',true)
 await run('annual-start',true)
 Object.assign(s,email)
 assert.equal((await run()).status,'ready')
 await run('start',true)
 assert.equal(ids.size,3)
 Object.assign(s,{employee_id:27,wallet_address:'member:other'})
 await assert.rejects(run(),{status:403})
 Object.assign(s,{employee_id:28,wallet_address:'member:solo',app_username:'solo'})
 await assert.rejects(run(),{status:403})
 s.employee_id=27
 env.PLUS_CHECKOUT='open'
 await assert.rejects(run(),{status:403})
 env.PLUS_CHECKOUT='closed'
 DB.db.exec("UPDATE employees SET status='SUSPENDED'")
 await assert.rejects(run(),{status:403})
 DB.db.exec("UPDATE employees SET status='ACTIVE';UPDATE mf_logins SET kind='email' WHERE account='member:solo'")
 await assert.rejects(run(),{status:403})
})

test('Paid Google preview respects current invoice, full refund and sandbox read failures',async t=>{
 const {DB,run,s}=setup()
 DB.db.exec(`CREATE TABLE employees(id,status,account_type,wallet_address);
 INSERT INTO employees VALUES(27,'ACTIVE','builder','member:solo');
 INSERT INTO mf_logins VALUES('google','g1','member:solo')`)
 Object.assign(s,{employee_id:27,wallet_address:'member:solo'})
 await run('decline-status')
 DB.db.exec("INSERT INTO decline_preview VALUES(27,'qa',unixepoch()+2000,'cs_test_qa')")
 const customer='cus_QA',livemode=false
 const price={id:'price_1Un6jKRUQk8zDRLtYKjcDdv6',currency:'usd',unit_amount:499,livemode,recurring:{interval:'month',interval_count:1}}
 const charge={id:'ch_QA',livemode,customer,payment_intent:'pi_QA',currency:'usd',paid:true,captured:true,refunded:false,disputed:false,amount_captured:499,amount_refunded:0}
 let denied=false
 t.mock.method(globalThis,'fetch',async(url,{headers})=>{
  assert.equal(headers.Authorization,'Bearer rk_test_fixture')
  const path=new URL(url).pathname.slice(4)
  if(path==='checkout/sessions/cs_test_qa')return Response.json({id:'cs_test_qa',livemode,customer,mode:'subscription',client_reference_id:'qa',status:'complete',subscription:{
   metadata:{preview:'qa'},customer,livemode,status:'active',latest_invoice:'in_QA',items:{data:[{quantity:1,price,current_period_end:Date.now()/1000+86400}]}}})
  if(path==='invoices/in_QA')return Response.json({id:'in_QA',customer,livemode,status:'paid',currency:'usd',amount_paid:499})
  if(path==='invoice_payments')return Response.json({object:'list',has_more:false,data:[{invoice:'in_QA',livemode,status:'paid',payment:{payment_intent:{livemode,customer,id:'pi_QA',status:'succeeded',latest_charge:'ch_QA'}}}]})
  if(path==='charges/ch_QA')return denied?new Response('',{status:403}):Response.json(charge)
  throw Error(path)
 })
 assert.equal((await run('decline-status')).active,true)
 charge.refunded=true
 assert.equal((await run('decline-status')).active,false)
 denied=true
 const state=await run('decline-status')
 assert.equal(state.active,false)
 assert.equal(state.manage,true)
 assert.match(state.status,/unavailable/)
})
