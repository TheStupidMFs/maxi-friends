import {verifyEvent} from './plus.js'
import {updateSubscriber} from './mail.js'

import {pageFor} from './claim-asset.js'
import {stuck} from '../markets/stuck.js'
const sandboxKey=env=>/^rk_test_[a-zA-Z0-9]+$/.test(env.PLUS_TEST_KEY||'')
const isTest=order=>order.asset.startsWith('sandbox:')
const identity=order=>order.asset.replace(/^sandbox:/,'')
const purpose=order=>isTest(order)?'community_test':order.asset===stuck.assetKey?'stuck_activation':'community_activation'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const unavailable=()=>fail(503,'Claim checkout is unavailable. Your request is saved.')
const ready=env=>/^rk_live_[a-zA-Z0-9]+$/.test(env.CLAIM_KEY||'')&&/^whsec_[a-zA-Z0-9]+$/.test(env.CLAIM_WEBHOOK_SECRET||'')
export const canPay=(env,test=false)=>test?env.CLAIM_CHECKOUT==='preview'&&sandboxKey(env):env.CLAIM_CHECKOUT==='paid'&&ready(env)&&['automatic','off'].includes(env.CLAIM_TAX)
const sessionId=/^cs_live_[A-Za-z0-9]+$/
async function stripe(env,path,body,key,test=false){
  if(test?!canPay(env,true):!ready(env))unavailable()
  const headers={Authorization:'Bearer '+(test?env.PLUS_TEST_KEY:env.CLAIM_KEY),'Stripe-Version':'2026-11-18.endive'}
  if(key)headers['Idempotency-Key']=key
  const response=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{
    method:body?'POST':'GET',headers,body:body?new URLSearchParams(body):undefined,
    signal:AbortSignal.timeout(6500),redirect:'manual'}).catch(()=>{
      if(test)fail(409,'Could not reach Stripe test checkout. Your reservation is saved. Try again.')
      unavailable()
    })
  if(test&&!response.ok){
    const ref=response.headers.get('request-id')||''
    const hint=/^req_[A-Za-z0-9]{1,60}$/.test(ref)?' Reference '+ref+'.':''
    const reason=[401,403].includes(response.status)?'Stripe denied sandbox access. Check the test key permissions.':
      response.status===400?'Stripe rejected the test checkout request. Check the sandbox request log.':
      'Stripe test checkout is unavailable. Try again.'
    fail(409,reason+' Your reservation is saved.'+hint)
  }
  if(!response.ok)unavailable()
  const s=await response.json()
  if(s.livemode!==!test||!(test?/^cs_test_[a-zA-Z0-9]+$/:sessionId).test(s.id))unavailable()
  return s
}

const billingEvents=new Set(['charge.refunded','refund.created','refund.updated','refund.failed','charge.refund.updated',
  'charge.dispute.created','charge.dispute.updated','charge.dispute.closed','charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated'])
const messages={
  refunded:'Your payment was fully refunded. Studio access has ended.',
  lost:'The payment dispute was lost. Studio access has ended.',
  dispute:'A payment dispute is open. Your work is saved. Editing will resume if the dispute is won.',
  pending_refund:'Your refund is processing. Your work is saved and editing is paused.',
  paid:'Your payment is confirmed. You can edit your community again.'
}
// Re-read Stripe on every signal. A delayed event must never undo a newer decision.
async function billingState(env,test,intent,total){
  const list=async resource=>{
    const response=await fetch('https://api.stripe.com/v1/'+resource+'?payment_intent='+intent+'&limit=100',{
      headers:{Authorization:'Bearer '+(test?env.PLUS_TEST_KEY:env.CLAIM_KEY),'Stripe-Version':'2026-11-18.endive'},
      redirect:'manual',signal:AbortSignal.timeout(6500)}).catch(unavailable)
    if(!response.ok){
      if(test&&response.status===403)return {denied:resource}
      if(test)fail(409,'Stripe could not check '+resource+' (HTTP '+response.status+'). Keep this reservation and check again. Do not pay again.')
      unavailable()
    }
    const result=await response.json()
    if(result.has_more!==false||!Array.isArray(result.data)||result.data.some(x=>x.payment_intent!==intent||x.currency!=='usd'||(x.livemode!=null&&x.livemode!==!test)))unavailable()
    return result.data
  }
  const [refunds,disputes]=await Promise.all([list('refunds'),list('disputes')])
  const denied=[refunds,disputes].filter(x=>x.denied).map(x=>x.denied)
  if(denied.length)fail(409,'Stripe needs read access to '+denied.join(' and ')+' on the sandbox key. Your test payment is saved. Check status after updating permissions.')
  let complete=0,pending=0
  for(const r of refunds){
    if(!Number.isSafeInteger(r.amount)||r.amount<0)unavailable()
    if(r.status==='succeeded')complete+=r.amount
    else if(!['failed','canceled'].includes(r.status))pending+=r.amount
  }
  if(complete>=total)return 'refunded'
  if(disputes.some(d=>d.status==='lost'))return 'lost'
  if(disputes.some(d=>!['won','warning_closed','prevented'].includes(d.status)))return 'dispute'
  return complete+pending>=total?'pending_refund':'paid'
}
// One reservation per mint. A redirect alone never grants edit access.
async function settle(env,h,order,s){
  const db=env.DB
  if(s.id!==order.session||s.mode!=='payment'||s.currency!=='usd'||s.amount_subtotal!==4999||
    s.client_reference_id!==String(order.claim)||s.metadata?.purpose!==purpose(order)||(purpose(order)!=='stuck_activation'&&s.metadata?.asset!==identity(order))||s.metadata?.order!==order.nonce)unavailable()
  if(s.status==='expired'){
    await db.prepare("UPDATE token_orders SET session=NULL,started=NULL,attempt=attempt+1 WHERE claim=? AND session=? AND paid IS NULL").bind(order.claim,s.id).run()
    return 'expired'
  }
  if(s.status!=='complete'||s.payment_status!=='paid'||s.amount_total<4999||!Number.isSafeInteger(s.amount_total))return 'waiting'
  const test=isTest(order),intent=s.payment_intent
  if(!/^pi_[A-Za-z0-9]+$/.test(intent)){
    if(test)fail(409,'The sandbox session has no payment reference. Contact support before trying again.')
    unavailable()
  }
  const q=(sql,...args)=>db.prepare(sql).bind(...args)
  await q('INSERT OR IGNORE INTO claim_payments(claim,intent) VALUES(?,?)',order.claim,intent).run()
  const saved=await q('SELECT * FROM claim_payments WHERE claim=? AND intent=?',order.claim,intent).first()
  if(!saved)unavailable()
  const outcome=await billingState(env,test,intent,s.amount_total)
  const state=outcome==='paid'?'approved':outcome==='lost'||outcome==='refunded'?outcome:'reserved'
  const name=order.asset===stuck.assetKey?'$STUCK':'$'+(order.symbol||'Token')
  if(!test)await h.ensureNotificationTables(db)
  const first=!saved.outcome&&outcome==='paid'
  const title=name+(first?' community activated':' community payment update')
  const message=first?'Your studio is ready.':messages[outcome]
  // Commit only if the snapshot is current. Closed, revoked and reset claims stay closed.
  const results=await db.batch([
    q(`UPDATE claim_payments SET outcome=?,version=version+1 WHERE claim=? AND version=? AND EXISTS
      (SELECT 1 FROM token_claims c JOIN token_orders o ON o.claim=c.id WHERE c.id=? AND c.state IN ('approved','reserved') AND o.session=?)`,
      outcome,order.claim,saved.version,order.claim,s.id),
    q('UPDATE token_orders SET paid=COALESCE(paid,?) WHERE claim=? AND changes()=1',Date.now(),order.claim),
    q("UPDATE token_claims SET state=?,reason=? WHERE id=? AND changes()=1 AND ?<>?",state,outcome==='paid'?'':message,order.claim,saved.outcome||'',outcome),
    ...(test?[]:[q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
      SELECT applicant,'team_update',?,?,? FROM token_claims WHERE id=? AND changes()=1`,title,message,order.asset===stuck.assetKey?'stuck_community':'token_community',order.claim)])
  ])
  if(!results[0].meta.changes)fail(409,'Payment status changed. Please refresh.')
  if(!test&&results[2].meta.changes&&first)await updateSubscriber(env,h.ctx,'claim-'+order.code,'active',title,message,pageFor(order.asset)+'claim=1')
  return outcome
}
const lookup=`SELECT o.*,c.code,c.applicant,c.state,c.asset,(SELECT json_extract(listing,'$.symbol') FROM community_assets WHERE asset=c.asset) AS symbol FROM token_orders o JOIN token_claims c ON c.id=o.claim WHERE `
export async function claimWebhook(request,env,h,test=false){
  if(request.method!=='POST')fail(405,'POST required.')
  const secret=test?env.CLAIM_TEST_WEBHOOK_SECRET:env.CLAIM_WEBHOOK_SECRET
  if(test?!canPay(env,true)||!secret:!ready(env))unavailable()
  const event=await verifyEvent(request,secret,!test)
  const s=event.data.object
  let order
  if(billingEvents.has(event.type)&&/^pi_[A-Za-z0-9]+$/.test(s.payment_intent)){
    order=await env.DB.prepare(lookup+'o.claim=(SELECT claim FROM claim_payments WHERE intent=?)').bind(s.payment_intent).first()
  }else if(['checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded'].includes(event.type)&&
    (test?/^cs_test_[a-zA-Z0-9]+$/:sessionId).test(s.id)&&['community_test','stuck_activation','community_activation'].includes(s.metadata?.purpose)){
    order=await env.DB.prepare(lookup+'o.session=?').bind(s.id).first()
  }
  if(order&&isTest(order)===test&&['approved','reserved'].includes(order.state)){
    const outcome=await settle(env,h,order,await stripe(env,'/'+order.session,null,null,test))
    if(outcome==='waiting'&&event.type!=='checkout.session.expired')unavailable()
  }
  return new Response(null,{status:204})
}
export async function checkout(env,h,id,claim,check,asset){
  const db=env.DB
  const order=await db.prepare(lookup+'o.claim=? AND c.applicant=?').bind(claim,id).first()
  if(!order||order.asset!==asset)fail(403,'Only the approved applicant can activate this community.')
  const test=isTest(order)
  const home='https://maxifriends.com'+pageFor(identity(order))+(test?'sandbox=1&':'')+'claim=1'
  if(order.paid){
    if(!['approved','reserved'].includes(order.state))fail(409,'This activation has ended.')
    return {status:await settle(env,h,order,await stripe(env,'/'+order.session,null,null,test))}
  }
  if(order.state!=='reserved')fail(409,'This claim is no longer reserved.')
  if(order.session){
    const session=await stripe(env,'/'+order.session,null,null,test)
    const status=await settle(env,h,order,session)
    if(check||status==='paid'||session.status==='complete')return {status}
    if(status==='expired')fail(409,'Your payment link expired. Select checkout again for a new link.')
    if(!canPay(env,test)||!session.url?.startsWith('https://checkout.stripe.com/'))unavailable()
    return {url:session.url}
  }
  if(check)return {status:'waiting'}
  if(!canPay(env,test))unavailable()
  // Lock the reservation before calling Stripe. Concurrent retries share a key.
  const locked=await db.prepare(`UPDATE token_orders SET started=COALESCE(started,?) WHERE claim=? AND attempt=? AND session IS NULL
    AND EXISTS(SELECT 1 FROM token_claims WHERE id=? AND state='reserved')`).bind(Date.now(),claim,order.attempt,claim).run()
  if(!locked.meta.changes)fail(409,'Refresh this claim before continuing.')
  const s=await stripe(env,'',{
    mode:'payment',client_reference_id:String(claim),'metadata[purpose]':purpose(order),'metadata[asset]':identity(order),'metadata[order]':order.nonce,
    'allowed_payment_method_types[0]':'card','automatic_tax[enabled]':String(!test&&env.CLAIM_TAX==='automatic'),
    ...(test?{'line_items[0][price]':'price_1UomYJRUQk8zDRLtoWXryKyI'}:{
    'line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':'4999',
    'line_items[0][price_data][product_data][name]':'Maxi Friends · $'+(identity(order)===stuck.assetKey?'STUCK':order.symbol)+' community activation'}),
    'line_items[0][quantity]':'1',success_url:home+'&return=paid',cancel_url:home+'&return=cancel'
  },(test?'community-test-v2-':'stuck-')+order.nonce+'-'+order.attempt,test)
  if(!s.url?.startsWith('https://checkout.stripe.com/'))unavailable()
  const saved=await db.prepare('UPDATE token_orders SET session=? WHERE claim=? AND attempt=? AND (session IS NULL OR session=?) AND paid IS NULL')
    .bind(s.id,claim,order.attempt,s.id).run()
  if(!saved.meta.changes)fail(409,'Refresh your claim to check its status.')
  return {url:s.url}
}
