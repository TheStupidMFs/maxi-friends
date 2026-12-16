import test from 'node:test'
import assert from 'node:assert/strict'
import {launch} from './maxi-plus/server.mjs'

test('Local launcher keeps test key server-side and only accepts its temporary account',async t=>{
 await assert.rejects(launch('invalid'))
 const {start,server}=await launch('rk_test_fixture')
 t.after(()=>server.close())
 const host=new URL(start).origin
 const init=await fetch(start,{redirect:'manual'})
 assert.equal(init.status,303)
 const cookie=init.headers.get('set-cookie').split(';')[0]
 assert.equal((await fetch(start)).status,403)
 const html=await (await fetch(host+'/membership/',{headers:{cookie}})).text()
 assert.match(html,/MAXI\+ sandbox/)
 assert.doesNotMatch(html,/rk_test_|network.js|account-guard.js|gather.js/)
 assert.equal((await fetch(host+'/backend/plus.js',{headers:{cookie}})).status,403)
 const headers={cookie,'X-MAXI-Test':'1',Origin:host}
 assert.equal((await fetch(host+'/plus/checkout',{headers:{...headers,Origin:'https://example.com'},method:'POST'})).status,403)
 const fetchReal=globalThis.fetch
 let customer,subscribed=false
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(new URL(url).origin===host)return fetchReal(url,opts)
  assert.equal(new URL(url).origin,'https://api.stripe.com')
  if(url.endsWith('/customers'))return Response.json({id:'cus_local',livemode:false})
  if(url.endsWith('/checkout/sessions')){
   customer=opts.body.get('customer')
   assert.equal(opts.body.get('success_url'),host+'/membership/')
   assert.equal(opts.body.get('subscription_data[trial_period_days]'),'7')
   return Response.json({status:'open',livemode:false,url:'https://checkout.stripe.com/test'})
  }
  if(url.includes('/subscriptions?'))return Response.json({data:subscribed?[{livemode:false,customer,metadata:{project:'maxi_plus'},status:'trialing',trial_end:Date.now()/1000+3600,items:{data:[{quantity:1,price:{id:'price_1Un6jKRUQk8zDRLtYKjcDdv6'},current_period_end:Date.now()/1000+3600}]}}]:[]})
  throw Error('Unexpected test URL')
 })
 const post=path=>fetch(host+path,{headers,method:'POST',body:'{"plan":"month"}'})
 const get=async path=>(await fetch(host+path,{headers})).json()
 assert.equal((await post('/test-punch')).status,409)
 assert.equal((await post('/plus/checkout')).status,200)
 assert.equal((await get('/shift/member')).plus.active,false)
 subscribed=true
 assert.equal((await get('/shift/member')).plus.active,true)
 assert.equal((await post('/plus/checkout')).status,409)
 assert.equal((await post('/test-punch')).status,200)
 assert.equal((await post('/test-punch')).status,200)
 assert.equal((await get('/shift/state')).balance,50)
})
