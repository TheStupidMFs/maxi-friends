import {paidInFull} from './plus-payment.js'
// Billing previews only. Neither a public handle nor a URL grants access.
// Kept separate from live membership tables, referral credit and daily rewards.
import {pairState} from './identity-link.js'
export const tester='93972838c0adefadc90798e2d59a39f6ad8d749c58d70ed65c205218e42102bb'
const monthly='price_1Un6jKRUQk8zDRLtYKjcDdv6'
const yearly='price_1Un6k4RUQk8zDRLt3oPQqCYi'
const home='https://maxifriends.com/membership/'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const invalid=()=>fail(409,'Unable to verify this sandbox session. Refresh My Membership and retry.')
const now=()=>Math.floor(Date.now()/1000)
export async function canPreview(env,s){
 if(env.PLUS_CHECKOUT!=='closed'||s.account_type!=='builder'||!s.wallet_address?.startsWith('member:'))return false
 if(Number(s.employee_id)===27){
  return !!await env.DB.prepare(`SELECT 1 FROM employees e JOIN mf_logins m ON m.account=e.wallet_address
    WHERE e.id=27 AND e.status='ACTIVE' AND e.account_type='builder'
    AND m.kind='google' AND m.account=?`).bind(s.wallet_address).first()
 }
 return !!await env.DB.prepare("SELECT 1 FROM mf_logins WHERE kind='email' AND subject=? AND account=?")
  .bind(tester,s.wallet_address).first()
}
// Operator-approved, nonrenewing pass. No Stripe sandbox event, payment,
// URL parameter or client claim can activate real benefits.
export async function privatePass(env,id){
 if(env.PLUS_PRIVATE_PASS==='paused')return null
 const until=Date.parse('2026-12-21T00:00:00-08:00')/1000
 if(env.PLUS_CHECKOUT!=='closed'||id!==25||now()>=until)return null
 const verified=await env.DB.prepare(`SELECT 1 FROM employees e JOIN mf_logins m ON m.account=e.wallet_address
  WHERE e.id=? AND e.status='ACTIVE' AND e.account_type='builder' AND e.wallet_address LIKE 'member:%'
  AND m.kind='email' AND m.subject=?`).bind(id,tester).first()
 return verified?{active:true,privatePass:true,until,manage:false,open:false,ending:true,trial:false}:null
}
async function stripe(env,path,body,key){
 if(!/^rk_test_[a-zA-Z0-9]+$/.test(env.PLUS_TEST_KEY||''))fail(409,'Add the restricted Stripe sandbox key in Cloudflare to start testing.')
 const headers={Authorization:'Bearer '+env.PLUS_TEST_KEY,'Stripe-Version':'2026-11-18.endive'}
 if(key)headers['Idempotency-Key']='mf-preview-'+key
 const response=await fetch('https://api.stripe.com/v1/'+path,{
  method:body?'POST':'GET',body:body?new URLSearchParams(body):undefined,
  headers,redirect:'manual',signal:AbortSignal.timeout(6000)
 })
 if(!response.ok){
  if(response.status===401||response.status===403)fail(409,'Stripe denied access to the sandbox. Check the test key permissions.')
  if(response.status===400)fail(409,'Stripe rejected the sandbox request. Check the Stripe request log.')
  invalid()
 }
 const data=await response.json()
 if(data.livemode!==false&&!(data.object==='list'&&Array.isArray(data.data)&&data.data.every(x=>x.livemode===false)))invalid()
 return data
}
export async function preview(request,env,cors,h){
 if(!['https://maxifriends.com','https://www.maxifriends.com'].includes(request.headers.get('Origin')))fail(403,'Open My Membership.')
 const s=await h.requireSession(request,env)
 if(!await canPreview(env,s))fail(403,'Private test unavailable.')
 const owner=Number(s.employee_id)
 if(!Number.isSafeInteger(owner)||owner<1)fail(403,'Sign in again.')
 await h.securityRateLimit(request,env,'preview-'+owner,12,60)
 const {action:command,agree}=await h.readJson(request,512)||{}
 const wallet=typeof command==='string'&&command.startsWith('wallet-')
 const decline=typeof command==='string'&&command.startsWith('decline-')
 const annual=typeof command==='string'&&command.startsWith('annual-')
 const plan=annual?{id:yearly,cents:4999,interval:'year'}:{id:monthly,cents:499,interval:'month'}
 const action=annual?command.slice(7):decline?command.slice(8):wallet?command.slice(7):command
 const back=annual?home+'?annual=1':decline?home+'?decline=1':wallet?home+'?wallet=1':home
 const resultUrl=back+(annual||wallet||decline?'&':'?')+'preview='
 if(!['status','start','portal'].includes(action)||action==='start'&&agree!==true)fail(400,'Review the test plan first.')
 const linked=(await pairState(env,owner))?.main
 if(linked&&(owner!==linked||action==='start'))fail(409,'New test checkouts are paused while your sign-ins are linked.')
 const ok=data=>h.json({success:true,...data},200,cors)
 // The private wallet run must never replace the original card trial.
 const table=annual?'annual_preview':decline?'decline_preview':wallet?'wallet_preview':'monthly_preview'
 const db=env.DB
 await db.prepare(`CREATE TABLE IF NOT EXISTS ${table}(owner INTEGER PRIMARY KEY, attempt TEXT UNIQUE, expires INTEGER, checkout TEXT)`).run()
 const read=()=>db.prepare(`SELECT * FROM ${table} WHERE owner=?`).bind(owner).first()
 let row=await read()
 if(row?.checkout){
  const cs=await stripe(env,'checkout/sessions/'+row.checkout+'?expand[]=subscription')
  if(cs.id!==row.checkout||cs.mode!=='subscription'||cs.client_reference_id!==row.attempt)invalid()
  if(cs.status==='complete'){
   const sub=cs.subscription,item=sub?.items?.data?.[0],price=item?.price
   if(!sub||sub.livemode!==false||!/^cus_[a-zA-Z0-9]+$/.test(cs.customer)||sub.customer!==cs.customer||
     sub.metadata?.preview!==row.attempt||sub.items?.data?.length!==1||item?.quantity!==1||
     price?.id!==plan.id||price.livemode!==false||price.unit_amount!==plan.cents||price.currency!=='usd'||
     price.recurring?.interval!==plan.interval||price.recurring.interval_count!==1)invalid()
   if(action==='portal'){
    const result=await stripe(env,'billing_portal/sessions',{customer:cs.customer,return_url:back+'#plus'})
    if(!result.url?.startsWith('https://billing.stripe.com/'))invalid()
    return ok({url:result.url})
   }
   const until=Math.min(sub.status==='trialing'?sub.trial_end:item.current_period_end,sub.cancel_at??Infinity)
   let active=['trialing','active'].includes(sub.status)&&!sub.pause_collection&&until>now()
   let status=sub.status
   if(active&&status==='active'){
    try{
     if(!/^in_[a-zA-Z0-9]+$/.test(sub.latest_invoice))invalid()
     const invoice=await stripe(env,'invoices/'+sub.latest_invoice)
     if(invoice.id!==sub.latest_invoice)invalid()
     active=await paidInFull(path=>stripe(env,path),invoice,cs.customer,plan.cents,false,invalid)
     if(!active)status='payment not eligible'
    }catch{
     active=false
     status='payment verification unavailable. Check sandbox read permissions before retrying'
    }
   }
   return ok({status,active,
    until:Number.isFinite(until)?until:null,ending:!!(sub.cancel_at_period_end||sub.cancel_at),manage:true})
  }
  if(cs.status==='open'){
   if(action!=='start')return ok({status:linked?'linked':'open'})
   if(!cs.url?.startsWith('https://checkout.stripe.com/'))invalid()
   return ok({url:cs.url})
  }
  if(cs.status!=='expired')invalid()
  await db.prepare(`DELETE FROM ${table} WHERE owner=? AND attempt=?`).bind(owner,row.attempt).run()
 }
 if(action!=='start')return ok({status:linked?'linked':'ready'})
 // Stripe cached the rejected v2 decline request. Rotate only unsaved
 // attempts with obsolete parameters, preserving completed and open sessions.
 const prefix=decline?'v3-':'v2-'
 const time=now()
 await db.prepare(`INSERT INTO ${table}(owner,attempt,expires) VALUES(?,?,?)
 ON CONFLICT(owner) DO UPDATE SET attempt=excluded.attempt,expires=excluded.expires
 WHERE ${table}.checkout IS NULL AND (${table}.expires<=? OR ${table}.attempt NOT LIKE ?)`).bind(owner,prefix+crypto.randomUUID(),time+2100,time,prefix+'%').run()
 row=await read()
 if(!row||row.checkout)fail(409,'Refresh to resume your test.')
 const cs=await stripe(env,'checkout/sessions',{mode:'subscription',payment_method_collection:'always',
  'line_items[0][price]':plan.id,'line_items[0][quantity]':'1',
  ...(decline?{'allowed_payment_method_types[0]':'card'}:{'subscription_data[trial_period_days]':'7'}),
  'subscription_data[metadata][preview]':row.attempt,client_reference_id:row.attempt,
  success_url:resultUrl+'return#plus',cancel_url:resultUrl+'cancel#plus',expires_at:row.expires
 },row.attempt)
 if(!/^cs_test_[a-zA-Z0-9]+$/.test(cs.id)||cs.mode!=='subscription'||cs.status!=='open'||
    cs.client_reference_id!==row.attempt||!cs.url?.startsWith('https://checkout.stripe.com/'))invalid()
 const saved=await db.prepare(`UPDATE ${table} SET checkout=? WHERE owner=? AND attempt=?`).bind(cs.id,owner,row.attempt).run()
 if(!saved.meta.changes)invalid()
 return ok({url:cs.url})
}
