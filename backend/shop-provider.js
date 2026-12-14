// External payment and sign-in credentials stay in Worker secrets.
const returnUrl=env=>env.SHOP_SANDBOX===true?'https://maxi-shop-test.foolyonsol.workers.dev/shop/':'https://maxifriends.com/shop/'
const fail=(message,status=409)=>{throw Object.assign(Error(message),{status})}
const enc=new TextEncoder()
export function providers(env){
 const auth=env.SHOP_AUTH_DOMAIN
 const login=/^[a-z0-9.-]+\.auth0\.com$/.test(auth||'') && env.SHOP_AUTH_CLIENT
 const mode=env.SHOP_SANDBOX===true?'test':env.SHOP_STRIPE_MODE
 const cards=['test','live'].includes(mode) && env.SHOP_STRIPE_KEY?.startsWith('sk_'+mode+'_') &&
   env.SHOP_WEBHOOK_SECRET?.startsWith('whsec_') && (mode==='test'||env.SHOP_LIVE_APPROVED==='yes')
 return {login:login?{domain:auth,client:env.SHOP_AUTH_CLIENT}:null,cards:cards?mode:null}
}
export async function identity(env,body){
 const login=providers(env).login
 if(!login || !body.code || !body.verifier) fail('Sign-in is unavailable.',401)
 const base='https://'+login.domain
 const res=await fetch(base+'/oauth/token',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({grant_type:'authorization_code',client_id:login.client,code:body.code,code_verifier:body.verifier,redirect_uri:returnUrl(env)})})
 const token=await res.json()
 if(!res.ok||!token.access_token) fail('Please sign in again.',401)
 const user=await fetch(base+'/userinfo',{headers:{Authorization:'Bearer '+token.access_token}})
 const profile=await user.json()
 if(!user.ok || !profile.sub || profile.email_verified!==true) fail('Verify your email before signing in.',401)
 if(env.SHOP_SANDBOX===true && (!profile.email || !env.SHOP_TEST_EMAILS?.split(',').map(s=>s.trim().toLowerCase()).includes(profile.email.toLowerCase())))fail('Use an approved test account.',403)
 return base+'|'+profile.sub
}
async function stripe(env,path,params,account,key){
 if(!providers(env).cards) fail('Card checkout is unavailable.')
 const headers={Authorization:'Bearer '+env.SHOP_STRIPE_KEY.trim()}
 if(params) headers['Content-Type']='application/x-www-form-urlencoded'
 if(account) headers['Stripe-Account']=account
 if(key) headers['Idempotency-Key']=key
 const result=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers,
   body:params?new URLSearchParams(params):undefined,signal:AbortSignal.timeout(15000)})
 if(!result.ok && env.SHOP_SANDBOX===true){
  const err=(await result.json().catch(()=>({}))).error||{}
  const stage=path==='account'?'sandbox identity':path==='accounts'?'seller creation':path==='account_links'?'onboarding link':path.startsWith('accounts/')?'seller status':'checkout'
  if(result.status===401)fail('Stripe rejected the sandbox API key. Check SHOP_STRIPE_KEY.')
  if(/signed up for connect|enable connect|connect platform|connect settings/i.test(err.message||''))fail('Stripe Connect setup is required in this sandbox.')
  if(path==='accounts' && result.status===400 && err.type==='invalid_request_error'){
   // Only public guidance for a static account creation request. Exclude provider identifiers and URLs.
   const guidance=String(err.message||'').replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+|\S*_[a-zA-Z0-9_]{5,}\S*|[a-zA-Z0-9]{20,}|\d{5,}/gi,'…').slice(0,320)
   if(guidance)fail('Stripe sandbox onboarding: '+guidance)
  }
  const code=/^[a-z][a-z_]{2,50}$/.test(err.code||'')?err.code:result.status===403?'permission denied':err.type==='invalid_request_error'?'invalid request':'request failed'
  fail('Stripe test '+stage+': '+result.status+' ('+code+').')
 }
 if(!result.ok) fail('Unable to reach checkout. Check My orders before retrying.')
 return result.json()
}
async function checkSandbox(env){
 if(env.SHOP_SANDBOX!==true || !env.SHOP_TEST_PLATFORM_HASH)return
 const platform=await stripe(env,'account')
 const digest=await crypto.subtle.digest('SHA-256',enc.encode(platform.id))
 const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
 if(hex!==env.SHOP_TEST_PLATFORM_HASH)fail('Wrong Stripe environment. Choose Maxi Friends sandbox and use its test secret key.')
}
export async function onboard(env,db,owner,mode,existing){
 await checkSandbox(env)
 let id=existing
 if(!id){
  const test=env.SHOP_SANDBOX===true
  const a=await stripe(env,'accounts',test?{type:'standard',country:'US'}:{type:'standard'},null,(test?'shop-test-standard-us-':'shop-account-')+owner+'-'+mode)
  await db.prepare('INSERT OR IGNORE INTO shop_sellers(owner,mode,account) VALUES(?,?,?)').bind(owner,mode,a.id).run()
  id=(await db.prepare('SELECT account FROM shop_sellers WHERE owner=? AND mode=?').bind(owner,mode).first()).account
 }
 const account=await stripe(env,'accounts/'+id)
 const ready=!!(account.charges_enabled && account.payouts_enabled && account.capabilities?.card_payments==='active')
 await db.prepare('UPDATE shop_sellers SET ready=? WHERE owner=? AND mode=?').bind(+ready,owner,mode).run()
 if(ready) return {ready}
 const link=await stripe(env,'account_links',{account:id,type:'account_onboarding',refresh_url:returnUrl(env)+'?setup=retry',return_url:returnUrl(env)+'?setup=done'})
 return {url:link.url}
}
export async function checkout(env,db,o){
 await checkSandbox(env)
 if(!providers(env).cards || providers(env).cards!==o.mode || !o.account) fail('Checkout unavailable.')
 if(o.session){
   const current=await stripe(env,'checkout/sessions/'+encodeURIComponent(o.session),null,o.account)
   if(current.status==='open' && current.url)return {url:current.url}
   fail('This checkout has ended. Refresh My orders for confirmation.')
 }
 const s=await stripe(env,'checkout/sessions',{
   mode:'payment',client_reference_id:o.id,'metadata[order]':o.id,
   'line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':o.cents,
   'line_items[0][price_data][product_data][name]':o.title,'line_items[0][quantity]':'1',
   'payment_method_types[0]':'card','payment_intent_data[application_fee_amount]':Math.round(o.cents/20),
   'payment_intent_data[metadata][order]':o.id,
   success_url:returnUrl(env)+'?orders=paid',cancel_url:returnUrl(env)+'?orders=cancel'
 },o.account,'shop-order-'+o.id)
 if(!s.url || s.status!=='open') fail('Check your order status before continuing.')
 const saved=await db.prepare("UPDATE shop_orders SET session=? WHERE id=? AND status='checkout' AND (session='' OR session=?)").bind(s.id,o.id,s.id).run()
 if(!saved.meta.changes)fail('Refresh My orders.')
 return {url:s.url}
}
export async function webhook(env,db,req){
 const mode=providers(env).cards
 if(!mode)fail('Payments disabled.',403)
 const sig=(req.headers.get('stripe-signature')||'').split(',')
 const t=sig.find(v=>v.startsWith('t='))?.slice(2)
 if(!/^\d+$/.test(t||'')||Math.abs(Date.now()/1000-Number(t))>300)fail('Invalid timestamp.',400)
 const raw=await req.text()
 const key=await crypto.subtle.importKey('raw',enc.encode(env.SHOP_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 let ok=false
 for(const v of sig.filter(x=>/^v1=[a-f0-9]{64}$/.test(x))){
   const bytes=Uint8Array.from(v.slice(3).match(/../g),x=>parseInt(x,16))
   if(await crypto.subtle.verify('HMAC',key,bytes,enc.encode(t+'.'+raw))){ok=true;break}
 }
 if(!ok)fail('Invalid signature.',400)
 const e=JSON.parse(raw),s=e.data.object
 if(e.livemode!==(mode==='live')||!e.account)fail('Wrong payment environment.',400)
 if(['charge.refunded','charge.dispute.created'].includes(e.type)){
   if(!s.payment_intent)return
   await db.batch([
    db.prepare('INSERT OR IGNORE INTO shop_holds(account,payment) VALUES(?,?)').bind(e.account,s.payment_intent),
    db.prepare("UPDATE shop_orders SET status='review' WHERE account=? AND payment=?").bind(e.account,s.payment_intent)
   ])
   return
 }
 if(!['checkout.session.completed','checkout.session.expired'].includes(e.type)||!s.metadata?.order)return
 const o=await db.prepare('SELECT * FROM shop_orders WHERE id=? AND account=? AND mode=?').bind(s.metadata.order,e.account,mode).first()
 if(!o || o.status!=='checkout')return
 if(!o.session)fail('Session pending.',409)
 if(s.id!==o.session || s.client_reference_id!==o.id)return
 if(e.type==='checkout.session.expired'){
   await db.prepare("UPDATE shop_orders SET status='expired' WHERE id=? AND status='checkout'").bind(o.id).run()
   return
 }
 if(s.payment_status!=='paid'||s.currency!=='usd'||s.amount_total!==o.cents||!s.payment_intent)fail('Payment mismatch.',400)
 await db.prepare(`UPDATE shop_orders SET payment=?,status=CASE WHEN EXISTS(SELECT 1 FROM shop_holds WHERE account=? AND payment=?) THEN 'review' ELSE ? END
   WHERE id=? AND status='checkout'`).bind(s.payment_intent,e.account,s.payment_intent,o.kind==='product'?'complete':'active',o.id).run()
}
