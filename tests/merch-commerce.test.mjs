import {test} from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {merchApi,advance,processMerch,netShare} from '../backend/merch-commerce.js'
import {createHmac} from 'node:crypto'
function setup(t,mode='live'){
 const DB=memory(),db=DB.db
 const e={DB,MERCH_KEY:'rk_'+mode+'_fixture',MERCH_PUBLIC:'pk_'+mode+'_sample',MERCH_MODE:mode,MERCH_HOOK:'whsec_fixture',MERCH_SHOP:'98765',MERCH_PRINTIFY_TOKEN:'sample',MERCH_TESTERS:'1,2',MERCH_PUBLISH:'yes',MERCH_PAYOUTS:'yes',MERCH_CHECKOUT:'yes',MERCH_US_SHIPPING:'500',MERCH_TAX_CODE:'txcd_99999999',HELIUS_API_KEY:'local'}
 const mint='Q'.repeat(43),wallet='W'.repeat(43)
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,status,is_public);
 INSERT INTO employees VALUES(2,'ACTIVE',1);
 CREATE TABLE token_claims(id INTEGER PRIMARY KEY,applicant,asset,state);
 INSERT INTO token_claims VALUES(77,2,'solana:${mint}','approved');
 CREATE TABLE merch_drops(id INTEGER PRIMARY KEY,hub TEXT,phase,details,revision);
 INSERT INTO merch_drops VALUES(5,'77','vote','{"title":"One"}',1),(6,'house','vote','{"title":"Two"}',1);`)
 const state={holder:true,balance:'1',prints:0,pay:0,reverse:0,checkout:0,paid:false,refund:0,delivered:null,created:0}
 const old=global.fetch
 t.after(()=>{global.fetch=old;db.close()})
 const order=()=>db.prepare('SELECT * FROM mm_sales').get()
 const account={id:'acct_77',metadata:{owner:'2',hub:'77'},capabilities:{transfers:'active'},payouts_enabled:true}
 const cs=()=>({id:'cs_example',client_reference_id:order().id,metadata:{merch:order().id},livemode:mode==='live',mode:'payment',status:state.paid?'complete':'open',payment_status:state.paid?'paid':'unpaid',currency:'usd',amount_subtotal:3500,total_details:{amount_shipping:500,amount_tax:200},amount_total:state.total??4200,automatic_tax:{status:'complete'},payment_intent:'pi_1',client_secret:'fixture',customer_details:{email:'test@example.org'},collected_information:{shipping_details:{name:'Test Buyer',address:{country:'US',state:'CA',city:'Covina',line1:'Test',postal_code:'91723'}}}})
 const p={id:'abcd',tags:['maxi-5'],title:'One',variants:[{id:1,title:'M',price:3500,cost:1500,is_available:true,is_enabled:true}]}
 global.fetch=async(url,opt)=>{
  const path=new URL(url).pathname.replace('/v1/','')
  const res=x=>Response.json(x)
  if(url.includes('helius-rpc.com'))return res({result:{value:[{account:{data:{parsed:{info:{mint,owner:wallet,tokenAmount:{amount:state.balance}}}}}}]}})
  if(path==='shops.json')return res([{id:98765,sales_channel:state.channel||'custom_integration'}])
  if(path==='accounts'){state.created++;return res(account)}
  if(path==='accounts/acct_77')return res(account)
  if(path==='shops/98765/products/abcd.json')return res(p)
  if(path.endsWith('/publish.json'))return res({})
  if(path.endsWith('/publishing_succeeded.json')){p.external=JSON.parse(opt.body).external;return res({})}
  if(path==='checkout/sessions'){state.checkout++;state.params=opt.body;return res(cs())}
  if(path==='checkout/sessions/cs_example')return res(cs())
  if(path==='payment_intents/pi_1')return res({id:'pi_1',metadata:cs().metadata,status:'succeeded',amount_received:4200,currency:'usd',latest_charge:{id:'ch_example',amount:4200,currency:'usd',livemode:mode==='live',amount_refunded:state.refund,paid:true,captured:true,balance_transaction:{fee:150,currency:'usd'}}})
  if(path==='shops/98765/orders.json'){state.prints++;if(state.timeout)throw Error();return res({id:'print'})}
  if(path==='shops/98765/orders/print.json')return res({id:'print',external_id:order().id,status:'fulfilled',shipments:[{delivered_at:state.delivered}],line_items:[{product_id:p.id,variant_id:1,quantity:1,cost:1500}],total_shipping:450,total_tax:100})
  if(path==='transfers'){state.pay++;return res({id:'tr_1',amount:Number(opt.body.get('amount')),destination:'acct_77'})}
  if(path==='transfers/tr_1/reversals'){state.reverse++;return res({id:'rv_1',amount:Number(opt.body.get('amount'))})}
  throw Error(path)
 }
 const api=(path,b,uid=1)=>{
  const user={employee_id:uid,wallet_address:wallet}
  const hooks={json:d=>d,requireManager:()=>assert.equal(uid,1),securityRateLimit:()=>{},optionalSession:()=>user,requireSession:()=>user,readJson:()=>b,ownedNfts:()=>state.holder?[{}]:[]}
  const url=new URL('https://example.org/merch-api/'+path)
  if(path==='events')return merchApi(b,url,e,{},hooks)
  return merchApi({method:b?'POST':'GET'},url,e,{},hooks)
 }
 const sell={drop:5,revision:1,confirm:true,product:p.id,holders:true}
 const buy={drop:5,variant:1,price:10}
 const list=async()=>{await api('connect',{hub:'77'},2);sell.digest=(await api('preview',sell)).digest;await api('publish',sell)}
 const paid=async()=>{await list();await api('buy',buy,2);state.paid=true;await advance(e,order())}
 return {e,db,state,api,buy,sell,order,list,paid}
}
test('No credentials disables commerce and preserves the fallback',async t=>{
 const {e,api}=setup(t)
 delete e.MERCH_KEY
 assert.deepEqual((await api('list')).items,[])
 await assert.rejects(api('buy',{}))
 await processMerch(e)
})
test('Payout owner, publication permissions, repeat publish and holder checks',async t=>{
 const {api,state,list,buy,sell,db}=setup(t)
 await assert.rejects(api('connect',{hub:'77'},3))
 await assert.rejects(api('publish',sell,2))
 await list()
 await assert.rejects(api('publish',sell))
 state.balance='0'
 await assert.rejects(api('buy',buy,3),/positive balance/)
 assert.equal(state.checkout,0)
 db.exec("UPDATE token_claims SET state='revoked'")
 assert.equal((await api('list')).items.length,0)
 await assert.rejects(api('buy',buy))
})
test('Same open checkout, price authority, single print, delivery hold, split, reversal',async t=>{
 const {api,state,list,buy,order,e}=setup(t)
 await list()
 const a=await api('buy',buy,3)
 assert.equal((await api('buy',buy,3)).order,a.order)
 assert.equal(state.checkout,1)
 assert.equal(state.params.get('allowed_payment_method_types[0]'),'card')
 assert.equal(state.params.get('line_items[0][price_data][unit_amount]'),'3500')
 assert.equal((await api('orders',undefined,2)).orders.length,0)
 state.paid=true
 const before=order()
 await Promise.all([advance(e,before),advance(e,before)])
 assert.equal(state.prints,1)
 assert.equal(order().state,'submitted')
 const now=Date.now()
 state.delivered=new Date(now).toISOString()
 await advance(e,order(),now+13*86400000)
 assert.equal(order().state,'delivered')
 assert.equal(state.pay,0)
 await advance(e,order(),now+14*86400000)
 assert.equal(order().share,1440)
 assert.equal(order().state,'sent')
 assert.equal(state.pay,1)
 const ts=Math.floor(Date.now()/1000)
 const raw=JSON.stringify({livemode:true,type:'charge.dispute.created',data:{object:{payment_intent:'pi_1'}}})
 const sig=createHmac('sha256',e.MERCH_HOOK).update(ts+'.'+raw).digest('hex')
 const event=sign=>new Request('https://example.org/',{method:'POST',body:raw,headers:{'Stripe-Signature':'t='+ts+',v1='+sign}})
 await assert.rejects(api('events',event('wrong')))
 await api('events',event(sig))
 await processMerch(e)
 await api('events',event(sig))
 await processMerch(e)
 assert.equal(order().state,'reversed')
 assert.equal(state.reverse,1)
})
test('Review ambiguous print submission with no automatic resubmission',async t=>{
 const {state,paid,order,e}=setup(t)
 state.timeout=true
 await paid()
 await processMerch(e)
 assert.equal(state.prints,1)
 assert.equal(order().state,'review')
})
test('Mismatched Stripe totals never produce merchandise',async t=>{
 const {state,paid,order}=setup(t)
 state.total=4199
 await paid()
 assert.equal(state.prints,0)
 assert.equal(order().state,'review')
})
test('A refund halts a pending community transfer',async t=>{
 const {state,paid,order,e}=setup(t)
 await paid()
 state.refund=100
 await advance(e,order())
 assert.equal(order().state,'held')
 assert.equal(state.pay,0)
})
test('Private sandbox rejects outsiders, rechecks NFT and never prints',async t=>{
 const {e,api,state,sell,order}=setup(t,'test')
 await api('publish',{...sell,drop:6})
 assert.equal((await api('list',undefined,3)).items.length,0)
 state.holder=false
 await assert.rejects(api('buy',{drop:6,variant:1},2),/NFT/)
 state.holder=true
 await api('buy',{drop:6,variant:1},2)
 state.paid=true
 await advance(e,order())
 assert.equal(order().state,'test_paid')
 assert.equal(state.prints+state.pay,0)
})
test('Missing cost information never creates a payout',()=>assert.throws(()=>netShare({}, {},0)))
test('Manager must preview the same access policy and use a custom Printify shop',async t=>{
 const {api,state,sell}=setup(t)
 await api('connect',{hub:'77'},2)
 state.channel='shopify'
 await assert.rejects(api('preview',sell),/custom API/)
 state.channel='custom_integration'
 const {digest}=await api('preview',sell)
 await assert.rejects(api('publish',{...sell,digest,holders:false}),/changed/)
 assert.equal((await api('list')).items.length,0)
})
test('Sale pause closes new checkout without altering prior records',async t=>{
 const {api,list,buy}=setup(t)
 await list()
 await api('pause',buy)
 await assert.rejects(api('buy',buy))
 assert.equal((await api('list')).items.length,0)
})
test('Payout pause and missing delivery confirmation hold the transfer',async t=>{
 const {e,paid,state,order}=setup(t)
 await paid()
 const now=Date.now()
 await advance(e,order(),now+15*86400000)
 assert.equal(order().state,'submitted')
 state.delivered=new Date(now).toISOString()
 e.MERCH_PAYOUTS='no'
 await advance(e,order(),now+15*86400000)
 assert.equal(order().state,'delivered')
 assert.equal(state.pay,0)
})
test('Private samples need no public vote, cannot be purchased live',async t=>{
 const {api,e,state,db}=setup(t,'test')
 db.exec('DELETE FROM merch_drops')
 const {items}=await api('list')
 assert.deepEqual(items.map(i=>i.gate),[0,1])
 state.holder=false
 await assert.rejects(api('buy',{drop:items[1].drop,variant:1}),/NFT/)
 await api('buy',{drop:items[0].drop,variant:1})
 Object.assign(e,{MERCH_MODE:'live',MERCH_KEY:'rk_live_sample',MERCH_PUBLIC:'pk_live_sample'})
 assert.deepEqual((await api('list')).items,[])
 await assert.rejects(api('buy',{drop:items[0].drop,variant:1}))
})
