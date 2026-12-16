import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
import {recordPunch} from '../backend/shift.js'
import {billing,enabled,entitlement,inspect} from '../backend/plus.js'

const owner='cus_Test01'
const subscription=(fields={})=>({customer:owner,livemode:false,metadata:{project:'maxi_plus'},
 status:'active',items:{data:[{quantity:1,price:{id:'price_1Un6jKRUQk8zDRLtYKjcDdv6'},current_period_end:300}]},
 latest_invoice:{status:'paid',amount_paid:499,currency:'usd'},...fields})
const access=fields=>inspect({data:[subscription(fields)]},owner,200)
test('Sandbox never accepts live credentials or unrelated Stripe objects',()=>{
 assert.equal(enabled({PLUS_MODE:'sandbox',PLUS_TEST_KEY:'rk_live_fake'}),false)
 assert.equal(enabled({PLUS_TEST_KEY:'rk_test_fake'}),false)
 for(const fields of [{livemode:true},{customer:'cus_else'},{metadata:{}},{status:'past_due'},{status:'canceled'},{latest_invoice:null},{latest_invoice:{status:'open'}}]){
  assert.equal(access(fields).active,false)
 }
 assert.throws(()=>access({items:{data:[]}}))
 assert.throws(()=>inspect({data:[subscription(),subscription()]},owner))
})
test('Trials and paid periods end on time, including scheduled cancellation',()=>{
 assert.equal(access({status:'trialing',trial_end:220,latest_invoice:null}).active,true)
 assert.equal(access({status:'trialing',trial_end:200}).active,false)
 assert.equal(access({cancel_at_period_end:true}).active,true)
 assert.equal(inspect({data:[subscription()]},owner,300).active,false)
 assert.equal(access({status:'canceled'}).trial,false)
})
test('Stripe sandbox checkout, daily reward, portal and duplicate prevention',async t=>{
 const {DB,state,call}=fixture()
 const env={DB,PLUS_MODE:'sandbox',PLUS_TEST_KEY:'rk_test_fixture'}
 const h={json:x=>x,securityRateLimit(){},requireSession:()=>({employee_id:2,wallet_address:'wallet-two'}),readJson:async req=>req.body,ownedNfts:()=>[]}
 const send=(route,body={},host='127.0.0.1')=>billing({method:'POST',body},new URL('http://'+host+'/plus/'+route),env,{},h)
 let data=[],params,checkoutKey
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(new URL(url).origin,'https://api.stripe.com')
  const path=new URL(url).pathname
  const result=payload=>Response.json({livemode:false,...payload})
  if(path==='/v1/customers')return result({id:owner})
  if(path==='/v1/subscriptions')return result({data,has_more:false})
  if(path==='/v1/checkout/sessions'){
   params=Object.fromEntries(opts.body)
   const key=opts.headers['Idempotency-Key']
   if(checkoutKey)assert.equal(key,checkoutKey)
   checkoutKey=key
   return result({status:'open',url:'https://checkout.stripe.com/test'})
  }
  if(path==='/v1/billing_portal/sessions'){
   assert.equal(opts.body.get('customer'),owner)
   return result({url:'https://billing.stripe.com/test'})
  }
  throw Error('Unexpected route')
 })
 await assert.rejects(send('checkout',{plan:'month'},'maxifriends.com'),{status:404})
 await assert.rejects(send('checkout',{plan:'__proto__'}),{status:400})
 h.ownedNfts=()=>[{mint:'first'}]
 await assert.rejects(send('checkout',{plan:'month'}),{status:409})
 h.ownedNfts=()=>[]
 await send('checkout',{plan:'month',customer:'other',amount:0})
 await send('checkout',{plan:'month'})
 assert.equal(params.customer,owner)
 assert.equal(params['subscription_data[trial_period_days]'],'7')
 assert.equal(params['line_items[0][price]'],subscription().items.data[0].price.id)
 await assert.rejects(send('checkout',{plan:'year'}),{status:409})
 assert.equal((await entitlement(env,2)).active,false)
 data=[subscription()]
 data[0].items.data[0].current_period_end=Date.now()/1000+3600
 const paid=await entitlement(env,2)
 assert.equal(paid.active,true)
 await assert.rejects(send('checkout',{plan:'month'}),{status:409})
 assert.equal((await send('portal',{customer:'other'})).url,'https://billing.stripe.com/test')
 await recordPunch(DB,2,state.day,0,[],paid.active)
 assert.equal((await call(2,'claim',{})).award,50)
 state.day='2026-12-15'
 await recordPunch(DB,2,state.day,1,[{mint:'a'},{mint:'b'},{mint:'c'}],paid.active)
 assert.equal((await call(2,'claim',{})).award,65)
 data[0].status='past_due'
 assert.equal((await entitlement(env,2)).active,false)
})
test('An explicit trial cancellation keeps access until the cutoff with renewal disabled',()=>{
 const sample=subscription({status:'trialing',trial_end:300,cancel_at:300,cancel_at_period_end:false,canceled_at:180,latest_invoice:null})
 const at=time=>inspect({data:[sample]},owner,time)
 assert.equal(at(200).ending,true)
 assert.equal(at(299).active,true)
 assert.equal(at(300).active,false)
 assert.equal(at(301).active,false)
 sample.cancel_at=null
 assert.equal(at(200).ending,false)
})
test('Scheduled dates do not grant extra access or hide an earlier stop',()=>{
 assert.equal(access({cancel_at_period_end:true}).ending,true)
 assert.equal(access({cancel_at:215}).until,215)
 assert.equal(access({cancel_at:199}).active,false)
 assert.equal(access({cancel_at:400}).until,300)
 assert.equal(access({cancel_at:400}).ending,false)
 assert.equal(access({cancel_at:null,canceled_at:150}).ending,false)
})
