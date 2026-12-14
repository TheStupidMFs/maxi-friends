import test from 'node:test'
import assert from 'node:assert/strict'
import {handleTest as sandbox} from '../backend/sandbox/worker.js'
import {providers,identity,checkout} from '../backend/shop-provider.js'
import {memory} from './memory-db.js'
const base='https://maxi-shop-test.foolyonsol.workers.dev'
const cfg={SHOP_AUTH_DOMAIN:'test.auth0.com',SHOP_AUTH_CLIENT:'public',SHOP_TEST_EMAILS:'tester@example.org',SHOP_SANDBOX:true,SHOP_STRIPE_KEY:'sk_test_fixture',SHOP_WEBHOOK_SECRET:'whsec_test'}
test('test-only Worker refuses production keys, wallets and foreign origins',async()=>{
 const env={...cfg,DB:memory(),SHOP_STRIPE_MODE:'live',SHOP_LIVE_APPROVED:'yes',SHOP_STRIPE_KEY:'sk_live_fixture'}
 const get=options=>sandbox.fetch(new Request(base+'/api/shop/browse',options),env)
 assert.equal(providers(env).cards,null)
 assert.equal((await (await get()).json()).cards,null)
 assert.equal((await get({headers:{Authorization:'Bearer ignored'}})).status,401)
 assert.equal((await get({method:'POST',headers:{Origin:'https://maxifriends.com'}})).status,403)
})
test('only verified test identities and isolated redirect URLs',async t=>{
 let email='other@example.org'
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(url.endsWith('/oauth/token')){
   assert.equal(JSON.parse(opts.body).redirect_uri,base+'/shop/')
   return Response.json({access_token:'test'})
  }
  return Response.json({email,email_verified:true,sub:'id'})
 })
 const auth=()=>identity(cfg,{code:'test',verifier:'test'})
 await assert.rejects(auth(),{status:403})
 email='tester@example.org'
 assert.equal(await auth(),'https://test.auth0.com|id')
})
test('card checkout uses sandbox return and expected direct-charge fee',async t=>{
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(opts.body.get('success_url'),base+'/shop/?orders=paid')
  assert.equal(opts.body.get('payment_intent_data[application_fee_amount]'),'50')
  assert.equal(opts.headers['Stripe-Account'],'acct_test')
  return Response.json({id:'cs_test',status:'open',url:'https://checkout.stripe.com/test'})
 })
 const db=memory()
 db.db.exec("CREATE TABLE shop_orders(id,status,session);INSERT INTO shop_orders VALUES('order','checkout','')")
 await checkout(cfg,db,{mode:'test',account:'acct_test',id:'order',title:'Test',cents:1000})
 assert.equal(db.prepare('SELECT session FROM shop_orders').first().session,'cs_test')
})
test('sandbox handles requests through the isolated SQL adapter',async()=>{
 const {TestShop}=await import('../backend/sandbox/worker.js')
 const {db}=memory()
 const storage={transactionSync:fn=>fn(),sql:{exec:(stmt,...args)=>{
   const rows=db.prepare(stmt).all(...args)
   return {toArray:()=>rows,rowsWritten:db.prepare('SELECT changes() AS n').get().n}
 }}}
 const obj=new TestShop({storage},cfg)
 const view=await (await obj.fetch(new Request(base+'/api/shop/browse'))).json()
 assert.equal(view.cards,'test')
 assert.deepEqual(view.items,[])
 const res=await obj.fetch(new Request(base+'/api/shop/login',{method:'POST',headers:{Origin:base},body:'{}'}))
 assert.equal(res.status,401)
})
test('the sandbox can start hosted login but never issues access without approved testers',async t=>{
 const env={...cfg,DB:memory(),SHOP_TEST_EMAILS:''}
 const get=await sandbox.fetch(new Request(base+'/api/shop/browse'),env)
 const publicPage=await get.json()
 assert.equal(publicPage.login.client,cfg.SHOP_AUTH_CLIENT)
 assert.equal(publicPage.cards,null)
 t.mock.method(globalThis,'fetch',async url=>Response.json(url.endsWith('/oauth/token')?{access_token:'test'}:{sub:'example',email:'tester@example.org',email_verified:true}))
 const res=await sandbox.fetch(new Request(base+'/api/shop/login',{method:'POST',headers:{Origin:base},body:JSON.stringify({code:'test',verifier:'fixture'})}),env)
 assert.equal(res.status,403)
 assert.equal(env.DB.prepare('SELECT count(*) AS n FROM shop_sessions').first().n,0)
})
test('wrong sandbox stops before creating any seller or checkout',async t=>{
 const api=t.mock.method(globalThis,'fetch',async()=>Response.json({id:'acct_other'}))
 const env={...cfg,SHOP_TEST_PLATFORM_HASH:'different'}
 await assert.rejects(checkout(env,memory(),{}),/Wrong Stripe environment/)
 assert.equal(api.mock.callCount(),1)
 assert.equal(api.mock.calls[0].arguments[0],'https://api.stripe.com/v1/account')
})
test('provider errors never disclose raw Stripe messages',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({error:{message:'private text',code:'resource_missing'}},{status:400}))
 await assert.rejects(checkout({...cfg,SHOP_TEST_PLATFORM_HASH:'different'},memory(),{}),e=>e.message.includes('resource_missing')&&!e.message.includes('private text'))
})
test('seller setup uses Accounts v2 and a stable sandbox account key',async t=>{
 const {onboard}=await import('../backend/shop-provider.js')
 const env={...cfg}
 const db=memory()
 db.db.exec('CREATE TABLE shop_sellers(owner,mode,account,ready)')
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  calls.push(url)
  if(url.endsWith('/accounts')){
   assert.ok(url.endsWith('/v2/core/accounts'))
   assert.equal(opts.headers['Content-Type'],'application/json')
   const payload=JSON.parse(opts.body)
   assert.equal(payload.dashboard,'full')
   assert.equal(payload.identity.country,'us')
   assert.equal(payload.configuration.merchant.capabilities.card_payments.requested,true)
   assert.equal(opts.headers['Idempotency-Key'],'shop-v2-buyer-test')
   return Response.json({id:'acct_fixture'})
  }
  if(url.endsWith('/v2/core/account_links')){
   assert.equal(JSON.parse(opts.body).use_case.account_onboarding.return_url,'https://maxi-shop-test.foolyonsol.workers.dev/shop/?setup=done')
   return Response.json({url:'https://connect.stripe.com/test'})
  }
  return Response.json({charges_enabled:false})
 })
 const result=await onboard(env,db,'buyer','test',null)
 assert.equal(calls.length,3)
 assert.equal(result.url,'https://connect.stripe.com/test')
})
