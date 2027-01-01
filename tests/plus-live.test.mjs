import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {fixture} from './shift-fixture.js'
import {billing,entitlement,salesOpen} from '../backend/plus.js'
import {recordPunch} from '../backend/shift.js'
import {gather} from '../backend/gather.js'

const now=()=>Math.floor(Date.now()/1000)
const product='prod_VokDahnaWMv51m'
const ids={month:'price_1UnAKwDqO8aTQfC5BXIVvViq',year:'price_1UnAKvDqO8aTQfC5MV11sLSg'}
const customer='cus_Test01', origin='https://maxifriends.com'
const plan=(interval='month')=>({
  livemode:true,customer,metadata:{project:'maxi_plus'},status:'active',
  items:{data:[{quantity:1,current_period_end:now()+7200,price:{id:ids[interval],product,livemode:true,
    currency:'usd',unit_amount:interval==='month'?499:4999,recurring:{interval,interval_count:1}}}]},
  latest_invoice:{id:'in_QA',status:'paid',customer,livemode:true,currency:'usd',amount_paid:interval==='month'?499:4999}
})

function setup(t){
 const {DB,call}=fixture()
 const env={DB,PLUS_LIVE_KEY:'rk_live_fixture',PLUS_WEBHOOK_SECRET:'whsec_fixture',PLUS_CHECKOUT:'open',PLUS_TAX:'off'}
 const state={history:[],orders:[],calls:[],nfts:[],owner:2,charge:{},portal:null}
 const helper={json:x=>x,securityRateLimit(){},requireSession:()=>({employee_id:state.owner,account_type:'builder',wallet_address:'wallet-two'}),
  readJson:req=>req.json(),ownedNfts:()=>state.nfts}
 t.mock.method(globalThis,'fetch',async (href,init)=>{
  const url=new URL(href)
  assert.equal(url.origin,'https://api.stripe.com')
  assert.equal(init.redirect,'manual')
  assert.equal(init.headers.Authorization,'Bearer rk_live_fixture')
  const path=url.pathname.slice(4)
  state.calls.push(path)
  const ok=obj=>Response.json({livemode:true,...obj})
  if(state.outage)return new Response('example',{status:503})
  if(path==='customers')return ok({id:customer})
  if(path==='subscriptions'){
   if(state.sponsor && url.searchParams.get('customer')==='cus_Sponsor')
    return ok({data:[state.sponsor],has_more:false})
   assert.equal(url.searchParams.get('customer'),customer)
   assert.equal(url.searchParams.get('status'),'all')
   return ok({data:state.history,has_more:false})
  }
  if(path==='invoice_payments'){
   assert.equal(url.searchParams.get('invoice'),'in_QA')
   return ok({data:[{invoice:'in_QA',livemode:true,status:'paid',payment:{payment_intent:{
     customer,livemode:true,status:'succeeded',id:'pi_QA',latest_charge:'ch_QA'}}}]})
  }
  if(path==='disputes'){
   assert.equal(url.searchParams.get('charge'),'ch_QA')
   return ok({has_more:false,data:state.disputes||[]})
  }
  if(path==='charges/ch_QA')return ok({id:'ch_QA',customer,paid:true,captured:true,refunded:false,disputed:false,
   amount_captured:4999,amount_refunded:0,currency:'usd',payment_intent:'pi_QA',...state.charge})
  if(path==='checkout/sessions'){
   state.orders.push({...Object.fromEntries(init.body),key:init.headers['Idempotency-Key']})
   return ok({customer,mode:'subscription',status:'open',url:state.redirect||'https://checkout.stripe.com/example'})
  }
  if(path==='billing_portal/sessions'){
   state.portal=Object.fromEntries(init.body)
   return ok({url:'https://billing.stripe.com/example'})
  }
  throw Error('Unexpected Stripe action')
 })
 const send=(route,body={},headers={Origin:origin})=>{
  const url=new URL('/plus/'+route,'https://maxi-friends-beta.foolyonsol.workers.dev')
  const request=new Request(url,{method:'POST',headers,body:JSON.stringify(body)})
  return billing(request,url,env,{},helper)
 }
 const hook=(fields={},time=now(),secret=env.PLUS_WEBHOOK_SECRET)=>{
  const event={livemode:true,type:'customer.subscription.updated',data:{object:{customer}},...fields}
  const sig=createHmac('sha256',secret).update(time+'.'+JSON.stringify(event)).digest('hex')
  return send('webhook',event,{'Stripe-Signature':'t='+time+',v1='+sig})
 }
 return {env,DB,state,send,hook,call,helper}
}

test('Public checkout needs live restricted credentials, explicit tax choice, webhook and launch flag',async t=>{
 const {env,state,send}=setup(t)
 assert.equal(await entitlement({},2),null)
 for(const key of ['PLUS_LIVE_KEY','PLUS_WEBHOOK_SECRET','PLUS_CHECKOUT','PLUS_TAX']){
  const before=env[key]
  delete env[key]
  assert.equal(salesOpen(env),false)
  await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'}))
  env[key]=before
 }
 for(const key of ['sk_live_fixture','rk_test_fixture'])assert.equal(salesOpen({...env,PLUS_LIVE_KEY:key}),false)
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'},{Origin:'https://example.com'}),{status:403})
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'__proto__'}),{status:400})
 state.nfts=[{mint:'holder'}]
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'}),{status:409})
 assert.equal(state.calls.length,0)
})

test('a paid plan can create a chat during NFT outages and an expired plan cannot reuse the access preview',async t=>{
 const {env,state,send,helper}=setup(t)
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'})
 state.history=[plan()]
 const room=(write=false)=>gather({method:write?'POST':'GET'},new URL(origin+'/gather/rooms?access=create'),env,{},{
  ...helper,optionalSession:helper.requireSession,readJson:()=>({action:'create',name:'Friends'}),
  ownedNfts:()=>{if(state.offline)throw Error('Unavailable');return []}
 })
 state.offline=true
 assert.equal((await room()).canCreate,true)
 assert.ok((await room(true)).room)
 state.offline=false
 state.history=[]
 await assert.rejects(room(true),{status:403})
})

test('Concurrent checkout retries reuse one subscription session and prevent overlapping plans',async t=>{
 const {env,state,send}=setup(t)
 await Promise.all([send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month',amount:1,customer:'cus_Else',trial:60}),send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'})])
 assert.deepEqual(state.orders[0],state.orders[1])
 const order=state.orders[0]
 assert.equal(order.customer,customer)
 assert.equal(order['subscription_data[trial_period_days]'],'7')
 assert.equal(order['line_items[0][price]'],ids.month)
 assert.equal(order.success_url,origin+'/membership/?checkout=complete')
 assert.equal(order['automatic_tax[enabled]'],'false')
 assert.equal((await entitlement(env,2)).active,false)
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'}),{status:409})
 state.history=[plan()]
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'}),{status:409})
 state.history.push(plan('year'))
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'}),{status:409})
 env.PLUS_CHECKOUT='closed'
 await send('portal',{customer:'cus_other'})
 assert.deepEqual(state.portal,{customer,return_url:origin+'/membership/'})
 state.owner=3
 await assert.rejects(send('portal',{customer}),{status:404})
})

test('Annual price and automatic tax configuration, no second trial after cancellation',async t=>{
 const {env,state,send,DB}=setup(t)
 env.PLUS_TAX='automatic'
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'})
 assert.equal(state.orders[0]['line_items[0][price]'],ids.year)
 assert.equal(state.orders[0]['automatic_tax[enabled]'],'true')
 state.history=[{...plan('year'),status:'canceled'}]
 assert.equal((await entitlement(env,2)).active,false)
 DB.db.exec('UPDATE maxi_plus_accounts SET expires=0')
 state.history=[]
 await send('checkout',{renewal:'2026-12-18',trialDays:0,plan:'year'})
 assert.equal(state.orders[1]['subscription_data[trial_period_days]'],undefined)
 state.redirect='https://checkout.stripe.com.example.org/'
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:0,plan:'year'}),{status:503})
})

test('Trial, paid and scheduled end dates respect Stripe and the earlier cancellation cutoff',async t=>{
 const {env,state,send,DB,call}=setup(t)
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'})
 const sub={...plan(),status:'trialing',trial_end:now()+400,cancel_at:now()+300,cancel_at_period_end:false,latest_invoice:null}
 state.history=[sub]
 const view=await entitlement(env,2)
 assert.equal(view.active,true)
 assert.equal(view.ending,true)
 assert.equal(view.until,sub.cancel_at)
 await recordPunch(DB,2,'2026-12-14',0,[],view.active)
 await recordPunch(DB,2,'2026-12-14',0,[],view.active)
 assert.equal((await call(2,'state')).balance,50)
 await recordPunch(DB,2,'2026-12-15',1,[{mint:'1'},{mint:'2'},{mint:'3'}],view.active)
 assert.equal((await call(2,'state')).balance,115)
 sub.cancel_at=now()-1
 assert.equal((await entitlement(env,2)).active,false)
 sub.cancel_at=null;sub.trial_end=now()-1
 assert.equal((await entitlement(env,2)).active,false)
 state.history=[plan('year')]
 assert.equal((await entitlement(env,2)).active,true)
})

test('Failed renewals, refunds, disputed charges and mismatched plans cannot grant paid rewards',async t=>{
 const {env,state,send}=setup(t)
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'})
 for(const status of ['canceled','past_due','unpaid','paused','incomplete','incomplete_expired']){
  state.history=[{...plan(),status}]
  assert.equal((await entitlement(env,2)).active,false)
 }
 state.history=[plan()]
 for(const charge of [{refunded:true},{disputed:true},{customer:'cus_Else'},{paid:false},{amount_captured:0}]){
  state.charge=charge
  assert.equal((await entitlement(env,2)).active,false)
 }
 state.charge={}
 for(const change of [{product:'prod_Else'},{currency:'cad'},{unit_amount:1},{id:ids.year},{livemode:false}]){
  state.history=[plan()]
  Object.assign(state.history[0].items.data[0].price,change)
  await assert.rejects(entitlement(env,2),{status:409})
 }
 state.outage=true
 assert.equal((await entitlement(env,2,true)).unavailable,true)
 await assert.rejects(entitlement(env,2),{status:409})
 assert.equal((await entitlement(env,3)).active,false)
})

test('Only fresh signed live notifications refresh local status, and replay cannot award anything',async t=>{
 const {env,state,send,hook,DB}=setup(t)
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'})
 for(const request of [()=>hook({},now(),'wrong'),()=>hook({},now()-400),()=>hook({livemode:false}),()=>hook({account:'acct_other'})]){
  await assert.rejects(request(),{status:400})
 }
 state.history=[plan('year')]
 assert.equal((await hook()).status,204)
 assert.equal((await hook()).status,204)
 assert.equal((await entitlement(env,2,true)).active,true)
 state.history[0].status='past_due'
 assert.equal((await entitlement(env,2)).active,false)
 await hook({type:'invoice.paid'})
 const row=DB.db.prepare('SELECT * FROM maxi_plus_accounts').get()
 assert.equal(JSON.parse(row.snapshot).active,false)
 assert.equal(DB.db.prepare('SELECT count(*) n FROM attendance').get().n,0)
})

test('No configuration means no public checkout or billing data, including on the production Worker',async()=>{
 const {default:worker}=await import('../backend/worker.js')
 for(const route of ['portal','checkout']){
  const response=await worker.fetch(new Request('https://example.org/plus/'+route,{method:'POST',headers:{Origin:origin}}),{})
  assert.equal(response.status,404)
  assert.equal((await response.json()).success,false)
 }
 const {call}=fixture()
 assert.equal((await call(2,'member')).plus,null)
 assert.equal((await call(2,'member')).dailyBucks,0)
})

test('The membership response exposes benefits only and keeps billing available to upgraded holders',async t=>{
 const {shift}=await import('../backend/shift.js')
 const {env,send,state,helper}=setup(t)
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'})
 state.history=[plan('year')]
 const read=()=>shift({method:'GET'},new URL('https://example.org/shift/member'),env,{},
  {...helper,pacificDate:()=> '2026-12-15',sha256:async str=>str})
 const member=await read()
 assert.equal(member.plus.active,true)
 assert.equal(member.dailyBucks,50)
 assert.doesNotMatch(JSON.stringify(member),/cus_|ch_QA|rk_live|pi_QA|price_/)
 helper.requireSession=()=>({employee_id:2,account_type:'nft_holder',wallet_address:'wallet-two'})
 state.nfts=Array.from({length:5},(_,i)=>({mint:'owner-'+i}))
 const holder=await read()
 assert.equal(holder.dailyBucks,80)
 assert.equal(holder.plus.open,false)
 assert.equal(holder.plus.manage,true)
})

test('Worker deploys preserve dashboard checkout gates and fail closed without them',async t=>{
 const {readFile}=await import('node:fs/promises')
 const {env,state,send}=setup(t)
 const config=JSON.parse(await readFile(new URL('../backend/wrangler.jsonc',import.meta.url),'utf8'))
 const workflow=await readFile(new URL('../.github/workflows/deploy-maxi-friends-backend.yml',import.meta.url),'utf8')
 assert.match(workflow,/wrangler deploy --keep-vars/)
 for(const key of ['PLUS_CHECKOUT','CLAIM_CHECKOUT','PLUS_TAX','CLAIM_TAX'])assert.equal(Object.hasOwn(config.vars,key),false)
 const {canPay}=await import('../backend/claim-payment.js')
 Object.assign(env,config.vars,{PLUS_TAX:'automatic',CLAIM_KEY:'rk_live_fixture',CLAIM_WEBHOOK_SECRET:'whsec_fixture',CLAIM_TAX:'automatic'})
 delete env.PLUS_CHECKOUT
 assert.equal(canPay(env),false)
 assert.equal(canPay({...env,CLAIM_CHECKOUT:'paid'}),true)
 assert.equal(salesOpen({...env,PLUS_CHECKOUT:'open'}),true)
 assert.equal(salesOpen(env),false)
 assert.equal(await entitlement(env,2,true),null)
 await assert.rejects(send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'}),{status:403})
 assert.deepEqual(state.calls,[])
})

test('Checkout requires a current renewal agreement and records the offered terms',async t=>{
 const {send,DB,state}=setup(t)
 await assert.rejects(send('checkout',{plan:'month'}),{status:400})
 await assert.rejects(send('checkout',{plan:'month',renewal:'2026-12-18',trialDays:0}),{status:409})
 assert.equal(state.orders.length,0)
 await send('checkout',{plan:'month',renewal:'2026-12-18',trialDays:7})
 const receipt=DB.db.prepare('SELECT * FROM maxi_plus_consent').get()
 assert.equal(receipt.usd_cents,499)
 assert.equal(receipt.trial_days,7)
 assert.equal(receipt.terms_version,'2026-12-18')
})

test('Only a verified paid member invoice awards a verified holder 1,000 Bucks once for either interval',async t=>{
 const {DB,state,send,hook,helper}=setup(t)
 const {referralSchema}=await import('../backend/referral.js')
 await referralSchema(DB)
 DB.db.exec("INSERT INTO mf_member_refs VALUES(2,1,1,NULL)")
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'})
 helper.ownedNfts=wallet=>wallet==='wallet-one'?[{mint:'verified-holder'}]:[]
 const event={type:'invoice.paid',data:{object:{customer,id:'in_QA'}}}
 state.history=[plan('year')]
 state.charge.refunded=true
 await hook(event)
 state.charge.refunded=false
 await hook({type:'invoice.paid',data:{object:{customer,id:'in_other'}}})
 assert.equal(DB.db.prepare('SELECT count(*) n FROM shift_ledger').get().n,0)
 await hook(event);await hook(event)
 state.history=[plan('month')]
 await hook(event)
 assert.equal(DB.db.prepare('SELECT sum(amount) n FROM shift_ledger WHERE owner=1').get().n,1000)
})

for(const active of [false,true])test('The invoice webhook rechecks a '+(active?'current':'lapsed')+' MAXI+ inviter before awarding Bucks',async t=>{
 const {DB,state,send,hook,helper}=setup(t)
 t.after(()=>DB.db.close())
 const {referralSchema}=await import('../backend/referral.js')
 await referralSchema(DB)
 DB.db.exec("INSERT INTO mf_member_refs VALUES(2,1,1,NULL)")
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'})
 DB.db.prepare("INSERT INTO maxi_plus_accounts(owner,customer,snapshot,refreshed) VALUES(1,'cus_Sponsor',?,?)")
  .run(JSON.stringify({active:!active,until:now()+7200}),now())
 helper.isPlatformOwner=()=>true
 state.sponsor={...plan(),customer:'cus_Sponsor',status:active?'trialing':'canceled',trial_end:now()+3600}
 state.history=[plan()]
 const event={type:'invoice.paid',data:{object:{customer,id:'in_QA'}}}
 await hook(event)
 assert.equal(DB.db.prepare('SELECT invoice FROM mf_member_refs WHERE member=2').get().invoice,'in_QA')
 state.sponsor.status='trialing'
 await hook(event)
 assert.equal(DB.db.prepare("SELECT coalesce(sum(amount),0) n FROM shift_ledger WHERE owner=1 AND entry='referral/2'").get().n,active?1000:0)
})

test('Emergency Floor pause preserves a verified MAXI+ subscription and fails closed on expiration',async t=>{
 const {emailWriter}=await import('../backend/floor-policy.js')
 const {env,DB,state,send}=setup(t)
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'year'})
 state.history=[plan('year')]
 DB.db.exec(`ALTER TABLE employees ADD COLUMN created_at TEXT;
 UPDATE employees SET wallet_address='member:paid',created_at=CURRENT_TIMESTAMP WHERE id=2;
 CREATE TABLE IF NOT EXISTS mf_logins(kind,subject,account);
 INSERT INTO mf_logins VALUES('email','test','member:paid')`)
 const s={employee_id:2,account_type:'builder',wallet_address:'member:paid'}
 env.FLOOR_EMAIL_RELEASE='open'
 env.FLOOR_EMAIL_PAUSED='yes'
 assert.ok((await emailWriter(env,s)).created_at)
 state.history[0].status='canceled'
 assert.equal((await emailWriter(env,s)).paused,true)
})

for(const interval of ['month','year'])test(interval+' renewal failure, retry, dispute webhooks, refund and checkout shutdown',async t=>{
 const {env,send,hook,state}=setup(t)
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:interval})
 const sub=plan(interval)
 state.history=[sub]
 const check=async active=>assert.equal((await entitlement(env,2,true)).active,active)
 await check(true)
 sub.status='past_due'
 await hook({type:'invoice.payment_failed'})
 await check(false)
 sub.status='active'
 await hook({type:'invoice.paid'})
 await check(true)
 env.PLUS_CHECKOUT='closed'
 await assert.rejects(send('checkout',{plan:interval}),{status:403})
 const dispute={charge:'ch_QA',payment_intent:'pi_QA',livemode:true,currency:'usd'}
 state.charge.disputed=true
 for(const status of ['needs_response','lost','won']){
  state.disputes=[{...dispute,status}]
  await hook({type:status==='needs_response'?'charge.dispute.created':'charge.dispute.closed',data:{object:dispute}})
  await check(status==='won')
 }
 state.disputes[0].charge='ch_other'
 await hook()
 await check(false)
 state.disputes[0].charge='ch_QA'
 state.charge.refunded=true
 await hook({type:'charge.refunded'})
 await hook({type:'invoice.paid'})
 await check(false)
 await send('portal')
})

import {scheduleFloor,publishDue} from '../backend/floor-schedule.js'
test('Studio scheduled text needs verified MAXI+ at submission and publication, with no photo or first-day bypass',async t=>{
 const {env,DB,state,helper,send}=setup(t)
 const db=DB.db
 db.exec(`ALTER TABLE employees ADD COLUMN created_at TEXT;
 ALTER TABLE employees ADD COLUMN account_type TEXT;
 UPDATE employees SET account_type='builder',wallet_address='member:test',created_at=CURRENT_TIMESTAMP WHERE id=2;
 CREATE TABLE mf_logins(account TEXT,kind TEXT);
 INSERT INTO mf_logins VALUES('member:test','google');
 CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY,employee_id,body,media_url,post_type,status,created_at,updated_at)`)
 env.FLOOR_EMAIL_RELEASE='open'
 const due=Math.ceil(Date.now()/60000)*60000+3600000
 const queue=(extra={})=>scheduleFloor(new Request(origin,{method:'POST',body:JSON.stringify({action:'create',body:'Review me',key:crypto.randomUUID(),due,...extra})}),new URL(origin),env,{},{
  ...helper,requireSession:()=>({employee_id:2,wallet_address:'member:test',account_type:'builder'}),ensureV23Tables(){},httpError:(status,message)=>Object.assign(Error(message),{status})})
 await send('checkout',{renewal:'2026-12-18',trialDays:7,plan:'month'})
 state.history=[plan()]
 await assert.rejects(queue(),{status:403})
 db.exec("UPDATE employees SET created_at=datetime('now','-2 days')")
 await assert.rejects(queue({mediaDataUrl:'photo'}),{status:403})
 await queue()
 const tick=()=>publishDue(env,async()=>{},due)
 await Promise.all([tick(),tick()])
 assert.equal(db.prepare('SELECT COUNT(*) n FROM maxi_floor_posts').get().n,1)
 await queue()
 state.history=[{...plan(),status:'canceled'}]
 await tick()
 assert.equal(db.prepare("SELECT COUNT(*) n FROM mf_floor_schedule WHERE state='blocked'").get().n,1)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM maxi_floor_posts').get().n,1)
 await assert.rejects(queue(),{status:403})
})
