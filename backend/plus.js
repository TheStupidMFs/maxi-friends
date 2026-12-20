import {preview,privatePass} from './monthly-preview.js'
import {reward} from './referral.js'
// Direct Maxi Friends subscriptions only. Never use a marketplace or sandbox key.
const prices = {
  month: {id:'price_1UnAKwDqO8aTQfC5BXIVvViq', cents:499},
  year: {id:'price_1UnAKvDqO8aTQfC5MV11sLSg', cents:4999}
}
const product = 'prod_VokDahnaWMv51m'
const site = 'https://maxifriends.com'
const home = site + '/membership/'
const now = () => Math.floor(Date.now()/1000)
const fail = (status,message) => { throw Object.assign(Error(message),{status}) }
const unavailable = () => fail(503,'Billing is temporarily unavailable.')
const keyReady = env => /^rk_live_[a-zA-Z0-9]+$/.test(env.PLUS_LIVE_KEY||'')
const hookReady = env => /^whsec_[a-zA-Z0-9]+$/.test(env.PLUS_WEBHOOK_SECRET||'')
// Turning off sales must leave existing subscribers able to cancel and clock in.
export const salesOpen = env => keyReady(env) && hookReady(env) &&
  env.PLUS_CHECKOUT === 'open' && ['automatic','off'].includes(env.PLUS_TAX)

async function stripe(env,path,params,key){
  if(!keyReady(env))unavailable()
  const headers = {Authorization:'Bearer '+env.PLUS_LIVE_KEY,'Stripe-Version':'2026-11-18.endive'}
  if(key)headers['Idempotency-Key']=key
  const response = await fetch('https://api.stripe.com/v1/'+path,{
    method:params?'POST':'GET',headers,body:params?new URLSearchParams(params):undefined,
    signal:AbortSignal.timeout(5000),redirect:'manual'
  })
  if(!response.ok)unavailable()
  const result = await response.json()
  if(result.livemode===false)unavailable()
  return result
}

const prepared = new WeakSet()
async function install(db){
  if(prepared.has(db))return
  await db.prepare(`CREATE TABLE IF NOT EXISTS maxi_plus_accounts(
    owner INTEGER PRIMARY KEY, customer TEXT NOT NULL UNIQUE, used INTEGER NOT NULL DEFAULT 0,
    signup TEXT, plan TEXT, expires INTEGER NOT NULL DEFAULT 0,
    snapshot TEXT, refreshed INTEGER DEFAULT 0, revision INTEGER DEFAULT 0)`).run()
  prepared.add(db)
}
async function account(env,owner,create=false){
  const db=env.DB
  await install(db)
  const get=()=>db.prepare('SELECT * FROM maxi_plus_accounts WHERE owner=?').bind(owner).first()
  let row=await get()
  if(!row && create){
    const customer=await stripe(env,'customers',{description:'MAXI+ member'},'maxi-plus-live-customer-'+owner)
    if(customer.livemode!==true || !/^cus_[a-zA-Z0-9]+$/.test(customer.id))unavailable()
    await db.prepare('INSERT OR IGNORE INTO maxi_plus_accounts(owner,customer) VALUES(?,?)').bind(owner,customer.id).run()
    row=await get()
    if(!row)unavailable()
  }
  return row
}

function planFor(price){
  const plan=Object.keys(prices).find(k=>prices[k].id===price?.id)
  if(!plan || price.livemode!==true || price.product!==product ||
    price.currency!=='usd' || price.unit_amount!==prices[plan].cents ||
    price.recurring?.interval!==plan || price.recurring.interval_count!==1)unavailable()
  return plan
}

// The invoice can still say "paid" after a refund. Check the underlying charge.
async function paidInFull(env,invoice,customer,cents){
  if(invoice?.livemode!==true || invoice.customer!==customer || invoice.currency!=='usd' ||
    invoice.status!=='paid' || !(invoice.amount_paid>=cents) || !/^in_[a-zA-Z0-9]+$/.test(invoice.id))return false
  const list=await stripe(env,'invoice_payments?invoice='+invoice.id+'&status=paid&expand[]=data.payment.payment_intent')
  if(list.has_more || list.data?.length!==1)unavailable()
  const entry=list.data[0], intent=entry.payment?.payment_intent
  if(entry.invoice!==invoice.id || entry.livemode!==true || entry.status!=='paid' ||
    !intent || intent.livemode!==true || intent.customer!==customer || intent.status!=='succeeded' ||
    !/^ch_[a-zA-Z0-9]+$/.test(intent.latest_charge))unavailable()
  const charge=await stripe(env,'charges/'+intent.latest_charge)
  return charge.livemode===true && charge.customer===customer && charge.payment_intent===intent.id &&
    charge.id===intent.latest_charge && charge.paid===true && charge.captured===true && charge.refunded===false && charge.disputed===false &&
    charge.currency==='usd' && charge.amount_captured>=cents && charge.amount_refunded<charge.amount_captured
}

async function lookup(env,row,event){
  const list=await stripe(env,'subscriptions?customer='+row.customer+'&status=all&limit=100&expand[]=data.latest_invoice')
  if(!Array.isArray(list.data) || list.has_more)unavailable()
  const history=list.data.filter(s=>s.metadata?.project==='maxi_plus')
  if(history.some(s=>s.livemode!==true || s.customer!==row.customer))unavailable()
  const current=history.filter(s=>!['canceled','incomplete_expired'].includes(s.status))
  if(current.length>1)fail(409,'Multiple memberships found. Open billing to review them.')
  if(!current.length)return {active:false,manage:false,trial:!row.used && !history.length}
  const sub=current[0], item=sub.items?.data?.[0]
  if(!item || sub.items.has_more || sub.items.data.length!==1 || item.quantity!==1 ||
    !Number.isSafeInteger(item.current_period_end))unavailable()
  const plan=planFor(item.price)
  const trial=sub.status==='trialing'
  const through=trial?Math.min(sub.trial_end||0,item.current_period_end):item.current_period_end
  const until=Math.min(through,sub.cancel_at??through)
  const ending=!!sub.cancel_at_period_end || (sub.cancel_at!=null && sub.cancel_at<=through)
  const active=until>now() && !sub.pause_collection && (trial ||
    (sub.status==='active' && await paidInFull(env,sub.latest_invoice,row.customer,prices[plan].cents)))
  if(active && !trial && event?.type==='invoice.paid' && event.data.object.id===sub.latest_invoice.id)
    await reward(env.DB,row.owner,sub.latest_invoice.id)
  return {active,manage:true,trial:false,plan,until,ending,status:sub.status}
}

async function refresh(env,row,event){
  const state=await lookup(env,row,event)
  // Compare revisions so a delayed read cannot overwrite a newer webhook update.
  await env.DB.prepare(`UPDATE maxi_plus_accounts SET snapshot=?,refreshed=?,used=MAX(used,?),
    revision=revision+1 WHERE owner=? AND revision=?`)
    .bind(JSON.stringify(state),now(),Number(!state.trial),row.owner,row.revision).run()
  return state
}

export async function entitlement(env,id,display=false){
  if(!env.PLUS_LIVE_KEY && env.PLUS_CHECKOUT!=='open' && !env.PLUS_WEBHOOK_SECRET)return null
  const row=await account(env,id)
  const open=salesOpen(env)
  if(!row)return open?{active:false,manage:false,trial:true,open}:privatePass(env,id)
  try{
    // Only the display can reuse a recent signed-event refresh. Clock-in always reads Stripe.
    const cached=display && row.snapshot && row.refreshed>now()-30 && JSON.parse(row.snapshot)
    const state=cached?.active && cached.until>now()?cached:await refresh(env,row)
    return {...state,open}
  }catch{
    if(display)return {active:false,manage:true,unavailable:true,open:false}
    fail(409,'We could not verify your MAXI+ reward. Please retry clock-in in a moment.')
  }
}

export async function verifyEvent(request,secret,live=true){
  const parts=(request.headers.get('Stripe-Signature')||'').split(',').map(s=>s.trim())
  const stamp=parts.find(s=>s.startsWith('t='))?.slice(2)
  const signatures=parts.filter(s=>/^v1=[a-f0-9]{64}$/.test(s)).map(s=>s.slice(3))
  const invalid=()=>fail(400,'Invalid Stripe event.')
  if(!/^\d+$/.test(stamp) || Math.abs(now()-Number(stamp))>300 || !signatures.length)invalid()
  const raw=await request.text()
  if(raw.length>512000)invalid()
  const encoder=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  for(const sig of signatures){
    const bytes=Uint8Array.from(sig.match(/../g),s=>parseInt(s,16))
    if(await crypto.subtle.verify('HMAC',key,bytes,encoder.encode(stamp+'.'+raw))){
      let event
      try{event=JSON.parse(raw)}catch{invalid()}
      if(event?.livemode!==live || event.account || !event.data?.object)invalid()
      return event
    }
  }
  invalid()
}

async function webhook(request,env){
  if(!hookReady(env) || !keyReady(env))unavailable()
  const event=await verifyEvent(request,env.PLUS_WEBHOOK_SECRET)
  const object=event.data.object
  // Treat signed events as a signal to re-read Stripe. No event directly credits a member.
  if(/^cus_[a-zA-Z0-9]+$/.test(object.customer)){
    await install(env.DB)
    const row=await env.DB.prepare(`UPDATE maxi_plus_accounts SET revision=revision+1,snapshot=NULL
      WHERE customer=? RETURNING *`).bind(object.customer).first()
    if(row)await refresh(env,row,event)
  }
  return new Response(null,{status:204})
}

export async function billing(request,url,env,cors,h){
  if(request.method!=='POST')fail(405,'POST required.')
  if(url.pathname==='/plus/webhook')return webhook(request,env)
  if(url.pathname==='/plus/preview')return preview(request,env,cors,h)
  if(!keyReady(env) || !['/plus/checkout','/plus/portal'].includes(url.pathname))fail(404,'Unavailable.')
  if(![site,'https://www.maxifriends.com'].includes(request.headers.get('Origin')))fail(403,'Open My Membership on Maxi Friends.')
  const session=await h.requireSession(request,env)
  const owner=Number(session.employee_id)
  if(!Number.isSafeInteger(owner) || owner<=0)fail(401,'Sign in again.')
  await h.securityRateLimit(request,env,'maxi-plus-'+owner,8,60)
  const redirect=(link,host)=>{
    if(link.livemode!==true || !link.url?.startsWith('https://'+host+'/'))unavailable()
    return h.json({success:true,url:link.url},200,cors)
  }
  if(url.pathname==='/plus/portal'){
    const row=await account(env,owner)
    if(!row)fail(404,'No billing account.')
    const portal=await stripe(env,'billing_portal/sessions',{customer:row.customer,return_url:home})
    return redirect(portal,'billing.stripe.com')
  }
  if(!salesOpen(env))fail(403,'New subscriptions are closed.')
  const {plan,renewal,trialDays}=await h.readJson(request,1024)||{}
  if(typeof plan!=='string' || !Object.hasOwn(prices,plan))fail(400,'Choose monthly or yearly.')
  if(session.account_type!=='builder' || (await h.ownedNfts(session.wallet_address,env.HELIUS_API_KEY)).length)
    fail(409,'Holder rewards are already included. Refresh your membership.')
  if(renewal!=='2026-12-18')fail(400,'Review the current renewal terms first.')
  const row=await account(env,owner,true)
  const state=await refresh(env,row)
  if(state.manage)fail(409,'You already have a subscription. Open billing to manage it.')
  const time=now()
  if(trialDays!==(state.trial?7:0))fail(409,'Your trial eligibility changed. Refresh to review the price.')
  // Concurrent tabs share one checkout and idempotency key until its Stripe expiry.
  await env.DB.prepare(`UPDATE maxi_plus_accounts SET signup=?,plan=?,expires=?
    WHERE owner=? AND expires<=?`).bind(crypto.randomUUID(),plan,time+2100,owner,time).run()
  const pending=await account(env,owner)
  if(pending.plan!==plan)fail(409,'Your other checkout is still open. Try switching plans in 35 minutes.')
  if(!pending.signup || pending.expires<=time)fail(409,'Refresh your membership and try again.')
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS maxi_plus_consent(
    signup TEXT PRIMARY KEY, owner INTEGER NOT NULL, plan TEXT, usd_cents INTEGER,
    tax_mode TEXT, trial_days INTEGER, terms_version TEXT, agreed_at INTEGER)`).run()
  await env.DB.prepare('INSERT OR IGNORE INTO maxi_plus_consent VALUES(?,?,?,?,?,?,?,?)')
    .bind(pending.signup,owner,plan,prices[plan].cents,env.PLUS_TAX,trialDays,renewal,time).run()
  const params={mode:'subscription',customer:row.customer,payment_method_collection:'always',
    'line_items[0][price]':prices[plan].id,'line_items[0][quantity]':'1',
    'subscription_data[metadata][project]':'maxi_plus',success_url:home+'?checkout=complete',
    cancel_url:home+'?checkout=cancel',expires_at:pending.expires,
    'automatic_tax[enabled]':String(env.PLUS_TAX==='automatic')}
  if(env.PLUS_TAX==='automatic')params['customer_update[address]']='auto'
  if(state.trial)params['subscription_data[trial_period_days]']='7'
  const checkout=await stripe(env,'checkout/sessions',params,'maxi-plus-live-'+pending.signup)
  if(checkout.status!=='open' || checkout.customer!==row.customer || checkout.mode!=='subscription')
    fail(409,'Refresh your membership before continuing.')
  return redirect(checkout,'checkout.stripe.com')
}

