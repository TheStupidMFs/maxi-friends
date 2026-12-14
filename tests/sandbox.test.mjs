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
