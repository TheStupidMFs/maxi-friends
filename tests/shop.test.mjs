import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {memory} from './memory-db.js'
import {shop} from '../backend/shop.js'
import {webhook} from '../backend/shop-provider.js'
function setup(){
 const DB=memory(),env={DB,SHOP_SANDBOX:true}
 DB.db.exec("CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,status);INSERT INTO employees VALUES(1,'Seller','ACTIVE'),(2,'Buyer','ACTIVE'),(3,'Other','ACTIVE')")
 const act=(id,path,body)=>shop({headers:new Headers(id?{Authorization:'Bearer test'}:{}),method:body?'POST':'GET'},new URL('https://site.test/shop/'+path),env,{},{
  json:x=>x,readJson:()=>body,securityRateLimit(){},manager:'admin',ensureJobsTables:async()=>DB.db.exec("CREATE TABLE IF NOT EXISTS maxi_offer_topics(id INTEGER PRIMARY KEY,listing TEXT UNIQUE,title TEXT)"),ensureConversation:async(db,a,b,type,id)=>{assert.deepEqual([a,b,type,id],[2,1,"offer",1]);return {id:7}},requireSession:()=>({employee_id:id,wallet_address:'test'})})
 const publish=async(kind='product',price=0)=>(await act(1,'publish',{kind,title:'My offer',summary:'A useful template',duration:30,content:'Here is my content',price})).listing
 return {DB,env,act,publish}
}
test('public previews, private drafts, purchase-scoped access and archival',async()=>{
 const {act,publish}=setup()
 const id=await publish()
 await publish('product',20)
 const publicPage=await act(0,'browse')
 assert.equal(publicPage.items.length,1)
 assert.ok(!JSON.stringify(publicPage).includes('my content'))
 assert.equal((await act(1,'browse')).items.length,2)
 await assert.rejects(act(0,'order',{id}))
 await assert.rejects(act(1,'order',{id}))
 const o=await act(2,'order',{id})
 await assert.rejects(act(2,'order',{id}))
 await assert.rejects(act(3,'read',{id:o.order}))
 await assert.rejects(act(2,'archive',{id}))
 await act(1,'archive',{id})
 assert.equal((await act(2,'read',{id:o.order})).content,'Here is my content')
 assert.equal((await act(0,'browse')).items.length,0)
})
test('swaps require both participants and ratings are unique',async()=>{
 const {act,publish}=setup()
 const listing=await publish('swap')
 const {order:id}=await act(2,'order',{id:listing,note:'Design help'})
 await assert.rejects(act(2,'accept',{id,reply:'accept'}))
 await act(1,'accept',{id,reply:'Accepted'})
 await act(2,'finish',{id})
 await assert.rejects(act(2,'rate',{id,score:4}))
 await act(1,'finish',{id,delivery:'Delivered'})
 await act(2,'rate',{id,score:4})
 await act(2,'rate',{id,score:2})
 assert.equal((await act(0,'browse')).items[0].rating,4)
})
test('seller cannot accept overlapping sessions',async()=>{
 const {act,publish}=setup()
 const listing=await publish('session'),slot=Date.now()+3600000
 const a=await act(2,'order',{id:listing,note:'help with audio',slot})
 const b=await act(3,'order',{id:listing,note:'help with setup',slot:slot+60000})
 await act(1,'accept',{id:a.order,reply:'Yes thanks'})
 await assert.rejects(act(1,'accept',{id:b.order,reply:'Okay then'}))
})
test('services require seller delivery before receipt',async()=>{
 const {act,publish}=setup()
 const {order:id}=await act(2,'order',{id:await publish('service'),note:'a new cover'})
 await act(1,'accept',{id,reply:'Agreed'})
 await assert.rejects(act(2,'finish',{id}))
 await act(1,'finish',{id,delivery:'Cover sent'})
 await act(2,'finish',{id})
 assert.equal((await act(1,'browse')).orders[0].status,'complete')
})
test('only signed matching events unlock digital orders, refund blocks access even after replay',async()=>{
 const {act,publish,env,DB}=setup()
 Object.assign(env,{SHOP_STRIPE_KEY:'sk_test_fixture',SHOP_WEBHOOK_SECRET:'whsec_fixture',SHOP_STRIPE_MODE:'test'})
 await act(1,'browse')
 DB.db.exec("INSERT INTO shop_sellers VALUES('w1','test','acct_test',1)")
 const {order:id}=await act(2,'order',{id:await publish('product',15)})
 await assert.rejects(act(2,'read',{id}))
 DB.db.exec("UPDATE shop_orders SET session='cs_test'")
 const base={id:'cs_test',metadata:{order:id},client_reference_id:id,currency:'usd',amount_total:1500,payment_status:'paid',payment_intent:'pi_fixture'}
 function event(type='checkout.session.completed',fields={},secret=env.SHOP_WEBHOOK_SECRET){
  const body=JSON.stringify({type,livemode:false,account:'acct_test',data:{object:{...base,...fields}}})
  const t=Math.floor(Date.now()/1000)
  const sig=createHmac('sha256',secret).update(t+'.'+body).digest('hex')
  return webhook(env,DB,new Request('https://test',{method:'POST',body,headers:{'stripe-signature':'t='+t+',v1='+sig}}))
 }
 await assert.rejects(event(undefined,{},'wrong'))
 await assert.rejects(event(undefined,{amount_total:100}))
 await event();await event()
 assert.ok((await act(2,'read',{id})).content)
 await event('charge.refunded');await event()
 await assert.rejects(act(2,'read',{id}))
})
test('production offers open conversations without generating payable orders even with keys present',async()=>{
 const {act,DB,env,publish}=setup()
 Object.assign(env,{SHOP_SANDBOX:false,SHOP_STRIPE_MODE:'live',SHOP_LIVE_APPROVED:'yes',SHOP_STRIPE_KEY:'sk_live_fixture',SHOP_WEBHOOK_SECRET:'whsec_fixture'})
 const cfg=await act(1,'browse')
 assert.equal(cfg.cards,null)
 for(const path of ['pay','activate','onboard'])await assert.rejects(act(1,path,{id:'a'}),{status:410})
 await assert.rejects(publish('product',20))
 await assert.rejects(publish('service',20))
 const {listing:id}=await act(1,'publish',{kind:'service',price:25,direct:true,title:'My offer',summary:'A custom cover'})
 assert.equal((await act(0,'browse')).items[0].id,id)
 await assert.rejects(act(2,'order',{id,note:'a new cover'}))
 await assert.rejects(act(1,'connect',{id}))
 await assert.rejects(act(0,'connect',{id}))
 assert.equal((await act(2,'connect',{id})).conversationId,7)
 assert.equal(DB.prepare('SELECT COUNT(*) n FROM shop_orders').first().n,0)
 await act(1,'archive',{id})
 await assert.rejects(act(2,'connect',{id}))
 const guide=await publish()
 assert.equal((await act(2,'order',{id:guide})).status,'complete')
})
test('public worker declines new funding and verification without touching the ledger',async()=>{
 const worker=(await import('../backend/worker.js')).default
 for(const path of ['funding-quote','fund','x402/blockhash','verify-paid']){
  for(const method of ['GET','POST']){
   const response=await worker.fetch(new Request('https://site.test/jobs/'+path+'?intent=old',{method}),{})
   assert.equal(response.status,410)
  }
 }
})
