// MAXI+ sandbox only. No seller accounts, marketplace credentials or live prices.
const prices={month:'price_1Un6jKRUQk8zDRLtYKjcDdv6',year:'price_1Un6k4RUQk8zDRLt3oPQqCYi'}
const portal='bpc_1Un6k9RUQk8zDRLtYpZeFExb'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const home='http://127.0.0.1:5500/membership/'
const now=()=>Math.floor(Date.now()/1000)
export function enabled(env){
 return env.PLUS_MODE==='sandbox' && /^rk_test_/.test(env.PLUS_TEST_KEY||'')
}
async function stripe(env,path,params,key){
 if(!enabled(env))fail(403,'Sandbox only.')
 const headers={Authorization:'Bearer '+env.PLUS_TEST_KEY,'Stripe-Version':'2026-11-18.endive'}
 if(key)headers['Idempotency-Key']=key
 const r=await fetch('https://api.stripe.com/v1/'+path,{headers,method:params?'POST':'GET',
  body:params?new URLSearchParams(params):undefined,signal:AbortSignal.timeout(7000)})
 const data=await r.json()
 if(!r.ok||data.livemode===true)fail(502,'Stripe test service unavailable.')
 return data
}
async function account(env,owner,create=false){
 const db=env.DB
 await db.prepare(`CREATE TABLE IF NOT EXISTS plus_test_accounts(
  owner INTEGER PRIMARY KEY, customer TEXT UNIQUE, signup TEXT, plan TEXT, expires INTEGER DEFAULT 0)`).run()
 const get=()=>db.prepare('SELECT * FROM plus_test_accounts WHERE owner=?').bind(owner).first()
 let row=await get()
 if(!row&&create){
  const c=await stripe(env,'customers',{description:'MAXI+ sandbox member'},'plus-test-customer-'+owner)
  if(c.livemode!==false||!/^cus_[a-zA-Z0-9]+$/.test(c.id))fail(502,'Invalid sandbox customer.')
  await db.prepare('INSERT OR IGNORE INTO plus_test_accounts(owner,customer) VALUES(?,?)').bind(owner,c.id).run()
  row=await get()
 }
 return row
}
// The sandbox reads Stripe directly on every access. Never trust the redirect or client.
export function inspect(list,customer,time=now()){
 if(!Array.isArray(list.data)||list.has_more)fail(409,'Review the test subscriptions before continuing.')
 const history=list.data.filter(s=>s.livemode===false&&s.customer===customer&&s.metadata?.project==='maxi_plus')
 const ongoing=history.filter(s=>!['canceled','incomplete_expired'].includes(s.status))
 if(ongoing.length>1)fail(409,'Review duplicate test subscriptions.')
 const s=ongoing[0]
 if(!s)return {active:false,trial:history.length===0,manage:false}
 const item=s.items?.data?.[0],price=item?.price
 if(s.items?.data?.length!==1||item.quantity!==1||!Object.values(prices).includes(price?.id))fail(409,'Unexpected test plan.')
 const invoice=s.latest_invoice
 const trialing=s.status==='trialing'&&s.trial_end>time
 const paid=s.status==='active'&&invoice?.status==='paid'&&invoice.amount_paid>0&&invoice.currency==='usd'
 // The portal can set an explicit cancellation time without setting cancel_at_period_end.
 // A later cancellation date never extends the currently verified trial or paid period.
 const periodEnd=s.status==='trialing'?Math.min(s.trial_end,item.current_period_end):item.current_period_end
 const cancelAt=Number.isSafeInteger(s.cancel_at)?s.cancel_at:null
 const ending=s.cancel_at_period_end===true||(cancelAt!==null&&cancelAt<=periodEnd)
 const until=cancelAt===null?periodEnd:Math.min(cancelAt,periodEnd)
 return {active:until>time&&(trialing||paid),trial:false,manage:true,
  plan:price.id===prices.month?'month':'year',status:s.status,ending,until}
}
async function lookup(env,row){
 if(!row)return {active:false,trial:true,manage:false}
 const list=await stripe(env,'subscriptions?customer='+encodeURIComponent(row.customer)+'&status=all&limit=100&expand[]=data.latest_invoice')
 return inspect(list,row.customer)
}
export async function entitlement(env,id){
 if(!enabled(env))return null
 return lookup(env,await account(env,id))
}
export async function billing(request,url,env,cors,h){
 if(!enabled(env)||!['127.0.0.1','localhost'].includes(url.hostname))fail(404,'Unavailable.')
 if(request.method!=='POST')fail(405,'POST required.')
 const session=await h.requireSession(request,env)
 const id=Number(session.employee_id)
 await h.securityRateLimit(request,env,'plus-test-'+id,8,60)
 const body=await h.readJson(request,1024)
 const checkout=url.pathname==='/plus/checkout'
 if(!checkout&&url.pathname!=='/plus/portal')fail(404,'Unknown route.')
 if(checkout){
  if(!Object.hasOwn(prices,body.plan))fail(400,'Choose monthly or annual.')
  if((await h.ownedNfts(session.wallet_address,env.HELIUS_API_KEY)).length)fail(409,'Your holder membership is already included.')
 }
 const row=await account(env,id,checkout)
 if(!row)fail(404,'No billing account.')
 const state=await lookup(env,row)
 const respond=href=>h.json({success:true,url:href},200,cors)
 if(!checkout){
  const p=await stripe(env,'billing_portal/sessions',{configuration:portal,customer:row.customer,return_url:home})
  if(!p.url?.startsWith('https://billing.stripe.com/'))fail(502,'Invalid test portal.')
  return respond(p.url)
 }
 if(state.manage)fail(409,'Manage the existing plan before starting another.')
 const timestamp=now()
 const signup=crypto.randomUUID()
 await env.DB.prepare('UPDATE plus_test_accounts SET signup=?,plan=?,expires=? WHERE owner=? AND expires<=?')
  .bind(signup,body.plan,timestamp+2100,id,timestamp).run()
 const pending=await account(env,id)
 if(pending.plan!==body.plan)fail(409,'A different test checkout is still open. Try again after it expires.')
 const params={mode:'subscription',customer:row.customer,payment_method_collection:'always',
  'line_items[0][price]':prices[body.plan],'line_items[0][quantity]':'1',
  'subscription_data[metadata][project]':'maxi_plus',success_url:home,cancel_url:home,
  expires_at:pending.expires,integration_identifier:'maxi_plus_'+pending.signup.slice(0,8).replace(/[0-9]/g,d=>String.fromCharCode(103+Number(d)))}
 if(state.trial)params['subscription_data[trial_period_days]']='7'
 const s=await stripe(env,'checkout/sessions',params,'plus-test-'+pending.signup)
 if(s.status!=='open'||s.livemode!==false||!s.url?.startsWith('https://checkout.stripe.com/'))fail(409,'Refresh your membership.')
 return respond(s.url)
}
