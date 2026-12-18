import {verifyEvent} from './plus.js'
import {updateSubscriber} from './mail.js'

const home='https://maxifriends.com/c/stuck/?claim=1'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const unavailable=()=>fail(503,'Claim checkout is unavailable. Your request is saved.')
const ready=env=>/^rk_live_[a-zA-Z0-9]+$/.test(env.CLAIM_KEY||'')&&/^whsec_[a-zA-Z0-9]+$/.test(env.CLAIM_WEBHOOK_SECRET||'')
export const canPay=env=>env.CLAIM_CHECKOUT==='paid'&&ready(env)&&['automatic','off'].includes(env.CLAIM_TAX)
const sessionId=/^cs_live_[A-Za-z0-9]+$/
async function stripe(env,path,body,key){
  if(!ready(env))unavailable()
  const headers={Authorization:'Bearer '+env.CLAIM_KEY,'Stripe-Version':'2026-11-18.endive'}
  if(key)headers['Idempotency-Key']=key
  const response=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{
    method:body?'POST':'GET',headers,body:body?new URLSearchParams(body):undefined,
    signal:AbortSignal.timeout(6500),redirect:'error'})
  if(!response.ok)unavailable()
  const s=await response.json()
  if(!s.livemode||!sessionId.test(s.id))unavailable()
  return s
}

// One reservation per mint. A redirect alone never grants edit access.
async function settle(env,h,order,s){
  const db=env.DB
  if(s.id!==order.session||s.mode!=='payment'||s.currency!=='usd'||s.amount_subtotal!==4999||
    s.client_reference_id!==String(order.claim)||s.metadata?.purpose!=='stuck_activation'||s.metadata?.order!==order.nonce)unavailable()
  if(s.status==='expired'){
    await db.prepare("UPDATE token_orders SET session=NULL,started=NULL,attempt=attempt+1 WHERE claim=? AND session=? AND paid IS NULL").bind(order.claim,s.id).run()
    return 'expired'
  }
  if(s.status!=='complete'||s.payment_status!=='paid'||s.amount_total<4999||!Number.isSafeInteger(s.amount_total))return 'waiting'
  await h.ensureNotificationTables(db)
  const results=await db.batch([
    db.prepare(`UPDATE token_claims SET state='approved' WHERE id=? AND state='reserved'
      AND EXISTS (SELECT 1 FROM token_orders WHERE claim=? AND session=? AND paid IS NULL)`).bind(order.claim,order.claim,s.id),
    db.prepare('UPDATE token_orders SET paid=? WHERE claim=? AND changes()=1').bind(Date.now(),order.claim),
    db.prepare(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
      SELECT applicant,'team_update','$STUCK community activated','Your studio is ready.','stuck_community'
      FROM token_claims WHERE id=? AND changes()=1`).bind(order.claim)
  ])
  if(results[0].meta.changes)await updateSubscriber(env,h.ctx,'claim-'+order.code,'active',
    '$STUCK community activated','Your community studio is ready.','/c/stuck/')
  return 'paid'
}
const lookup='SELECT o.*,c.code,c.applicant,c.state FROM token_orders o JOIN token_claims c ON c.id=o.claim WHERE '
export async function claimWebhook(request,env,h){
  if(request.method!=='POST')fail(405,'POST required.')
  if(!ready(env))unavailable()
  const event=await verifyEvent(request,env.CLAIM_WEBHOOK_SECRET)
  const s=event.data.object
  if(['checkout.session.completed','checkout.session.expired'].includes(event.type)&&sessionId.test(s.id)&&s.metadata?.purpose==='stuck_activation'){
    const order=await env.DB.prepare(lookup+'o.session=?').bind(s.id).first()
    if(order&&!order.paid)await settle(env,h,order,await stripe(env,'/'+s.id))
  }
  return new Response(null,{status:204})
}
export async function checkout(env,h,id,claim,check){
  const db=env.DB
  const order=await db.prepare(lookup+'o.claim=? AND c.applicant=?').bind(claim,id).first()
  if(!order)fail(403,'Only the approved applicant can activate this community.')
  if(order.paid)return {status:'paid'}
  if(order.state!=='reserved')fail(409,'This claim is no longer reserved.')
  if(order.session){
    const session=await stripe(env,'/'+order.session)
    const status=await settle(env,h,order,session)
    if(check||status==='paid'||session.status==='complete')return {status}
    if(status==='expired')fail(409,'Your payment link expired. Select checkout again for a new link.')
    if(!canPay(env)||!session.url?.startsWith('https://checkout.stripe.com/'))unavailable()
    return {url:session.url}
  }
  if(check)return {status:'waiting'}
  if(!canPay(env))unavailable()
  // Lock the reservation before calling Stripe. Concurrent retries share a key.
  const locked=await db.prepare(`UPDATE token_orders SET started=COALESCE(started,?) WHERE claim=? AND attempt=? AND session IS NULL
    AND EXISTS(SELECT 1 FROM token_claims WHERE id=? AND state='reserved')`).bind(Date.now(),claim,order.attempt,claim).run()
  if(!locked.meta.changes)fail(409,'Refresh this claim before continuing.')
  const s=await stripe(env,'',{
    mode:'payment',client_reference_id:String(claim),'metadata[purpose]':'stuck_activation','metadata[order]':order.nonce,
    'payment_method_types[0]':'card','automatic_tax[enabled]':String(env.CLAIM_TAX==='automatic'),
    'line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':'4999',
    'line_items[0][price_data][product_data][name]':'Maxi Friends · $STUCK community activation',
    'line_items[0][quantity]':'1',success_url:home+'&return=paid',cancel_url:home+'&return=cancel'
  },'stuck-'+order.nonce+'-'+order.attempt)
  if(!s.url?.startsWith('https://checkout.stripe.com/'))unavailable()
  const saved=await db.prepare('UPDATE token_orders SET session=? WHERE claim=? AND attempt=? AND (session IS NULL OR session=?) AND paid IS NULL')
    .bind(s.id,claim,order.attempt,s.id).run()
  if(!saved.meta.changes)fail(409,'Refresh your claim to check its status.')
  return {url:s.url}
}
