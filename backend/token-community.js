import {allowed} from "./merch-commerce.js"
import {catalog,merch} from './maxi-merch.js'
import {canPay,checkout,claimWebhook} from './claim-payment.js'
import {optionalEmail,notice,subscribe,updateSubscriber} from './mail.js'
import {stuck} from '../markets/stuck.js'
import {exactTag} from './stream-backend.js'

import {canonical,resolveAsset,pageFor} from './claim-asset.js'
import {canPreview} from './monthly-preview.js'
import {studio,directoryRead} from './community-studio.js'
const week=7*86400000
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const changed=result=>{if(!result.meta.changes)fail(409,'This request has changed. Refresh the page to continue.')}
async function schema(db){
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS community_assets(asset TEXT PRIMARY KEY,listing TEXT NOT NULL,updated INTEGER NOT NULL)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS token_claims(
      id INTEGER PRIMARY KEY,asset TEXT NOT NULL,applicant INTEGER NOT NULL,code TEXT UNIQUE NOT NULL,
      state TEXT NOT NULL,created INTEGER NOT NULL,role TEXT,proof TEXT,submitted INTEGER,
      reviewer INTEGER,reviewed INTEGER,reason TEXT,profile TEXT,revision INTEGER DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS token_orders(
      claim INTEGER PRIMARY KEY,nonce TEXT UNIQUE NOT NULL,session TEXT UNIQUE,attempt INTEGER DEFAULT 1,started INTEGER,paid INTEGER)`),
    db.prepare('CREATE TABLE IF NOT EXISTS claim_checks(claim INTEGER PRIMARY KEY,checked INTEGER NOT NULL)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS claim_payments(
      claim INTEGER PRIMARY KEY,intent TEXT UNIQUE NOT NULL,version INTEGER DEFAULT 0,outcome TEXT)`),
    db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS token_reservation ON token_claims(asset) WHERE state IN ('reserved','approved')"),
    db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS token_owner ON token_claims(asset) WHERE state='approved'"),
    db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS token_application ON token_claims(asset,applicant) WHERE state IN ('draft','pending')"),
    db.prepare(`CREATE TABLE IF NOT EXISTS token_members(
      claim INTEGER NOT NULL,employee INTEGER NOT NULL,role TEXT NOT NULL,accepted INTEGER DEFAULT 0,
      PRIMARY KEY(claim,employee))`)
  ])
}

function text(value,max,min=0){
  if(value==null)value=''
  if(typeof value!=='string'||value.trim().length<min||value.trim().length>max||/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/.test(value.replaceAll('\r\n','\n')))
    fail(400,'Check the required fields and text lengths.')
  return value.trim()
}
function link(value,kind){
  if(!value&&kind!=='proof'&&kind!=='project')return ''
  let u
  try{u=new URL(text(value,300,1))}catch{fail(400,'Enter a full HTTPS link.')}
  if(u.protocol!=='https:'||u.password||u.username||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname))
    fail(400,'Use a public HTTPS address.')
  const path=u.hostname.replace(/^www\./,'')+u.pathname
  if(kind==='project'&&!/^(?:(?:x\.com|twitter\.com)\/[a-z0-9_]{1,15}\/status|t\.me\/[a-z0-9_]{4,32})\/[0-9]+\/?$/i.test(path))
    fail(400,'Use a public post from the official project X or Telegram account.')
  if(kind==='proof'&&!/^(?:(?:x\.com|twitter\.com)\/_thekonrad\/status\/[0-9]+|t\.me\/StuckTo5m\/[0-9]+|tks\.zone\/stuck)\/?$/i.test(path))
    fail(400,'Use a post from the listed X or Telegram channel, or the project page at tks.zone/stuck.')
  if(kind==='x'&&!/^(?:x\.com|twitter\.com)\/[a-z0-9_]{1,15}\/?$/i.test(path))fail(400,'Enter an X profile link.')
  if(kind==='telegram'&&!/^t\.me\/[a-z0-9_]{4,32}\/?$/i.test(path))fail(400,'Enter a public Telegram channel link.')
  u.hash=''
  u.search=''
  return u.href
}
function photo(value,max){
  if(!value)return ''
  if(typeof value!=='string'||value.length>max||!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(value))
    fail(400,'Choose a smaller image and try again.')
  return value
}
function profile(p){
  if(!p||!Array.isArray(p.jobs)||p.jobs.length>3)fail(400,'Add up to three opportunities.')
  return {bio:text(p.bio,280),announcement:text(p.announcement,480),website:link(p.website,'website'),
    x:link(p.x,'x'),telegram:link(p.telegram,'telegram'),banner:photo(p.banner,260000),logo:photo(p.logo,60000),
    jobs:p.jobs.map(j=>({title:text(j?.title,60,2),details:text(j?.details,220,3)})),
    theme:['blue','plum','teal','ink'].includes(p.theme)?p.theme:'blue'}
}
const validId=id=>{if(!Number.isSafeInteger(id)||id<1)fail(400,'Choose a valid record.');return id}
const person='e.id,e.display_name AS name,e.app_username AS handle'
export async function tokenCommunity(request,url,env,cors,h){
  const legacy=url.pathname.startsWith('/token/stuck/')
  const path=url.pathname.slice(legacy?'/token/stuck/'.length:'/token/community/'.length)
  const sandbox=url.searchParams.get('sandbox')==='1'
  const preview=env.CLAIM_CHECKOUT==='preview'
  const paid=env.CLAIM_CHECKOUT==='paid'
  const pilot=legacy&&env.CLAIM_CHECKOUT==='free-pilot'
  if(!legacy&&path==='directory'&&request.method==='GET'&&!sandbox){
    const session=await h.optionalSession(request,env)
    return directoryRead({db:env.DB,url,id:session?.employee_id,ok:data=>h.json({success:true,...data},200,cors)})
  }
  if(!legacy&&!sandbox&&['merch-catalog','merch-house'].includes(path)){
    const ok=data=>h.json({success:true,...data},200,cors)
    if(!['GET','POST'].includes(request.method))fail(405,'Unsupported method.')
    await h.securityRateLimit(request,env,'merch-'+request.method,request.method==='GET'?120:35,600)
    if(path==='merch-catalog'){
      if(request.method!=='GET')fail(405,'Read only.')
      return ok({products:await catalog(env.MERCH_STORE)})
    }
    const post=request.method==='POST'
    const session=await (post?h.requireSession:h.optionalSession)(request,env)
    let mine=false
    if(session)try{await h.requireManager(request,env);mine=true}catch(err){if(err.status!==403)throw err}
    return merch({commerce:allowed(env,session?.employee_id),db:env.DB,hub:'house',id:session?.employee_id,mine,post,b:post?await h.readJson(request,65000):null,now:Date.now(),ok})
  }
  const base=legacy?stuck.assetKey:canonical(url.searchParams.get('asset'))
  if(!legacy&&base===stuck.assetKey)fail(400,'Use the dedicated $STUCK community page.')
  const page=pageFor(base)+(sandbox?'sandbox=1&':'')
  const key=sandbox?'sandbox:'+base:base
  const db=env.DB,now=Date.now(),post=request.method==='POST'
  const ok=(fields={})=>h.json({success:true,...fields},200,cors)
  const q=(sql,...params)=>db.prepare(sql).bind(...params)
  const previewReview=sandbox&&preview&&path==='profile'&&url.searchParams.get('review')==='1'
  const admin=previewReview||path==='review'||path==='queue'||path==='reconcile'
  if(path==='webhook'&&legacy){await schema(db);return claimWebhook(request,env,h,sandbox)}
  const session=await (admin?h.requireManager:post?h.requireSession:h.optionalSession)(request,env)
  const id=session?.employee_id
  const tester=!!(preview&&session&&!admin&&await canPreview(env,session))
  if(sandbox&&!tester&&!(preview&&admin))fail(403,'Private claim testing is restricted.')
  if(sandbox&&['invite','respond','remove'].includes(path))fail(403,'Team invitations are off in the sandbox.')
  if(post&&['checkout','start','submit','simulate'].includes(path)&&!sandbox&&!paid&&!pilot)
    fail(409,'Public claims are not open yet.')
  if(post&&path==='studio')await h.securityRateLimit(request,env,'studio-actions',120,600)
  else if(post)await h.securityRateLimit(request,env,'token-'+(admin?'review':'actions'),admin?90:35,600)
  await schema(db)
  const owner=await q("SELECT id,applicant,revision FROM token_claims WHERE asset=? AND state='approved'",key).first()
  const reserved=await q("SELECT id,applicant FROM token_claims WHERE asset=? AND state='reserved'",key).first()
  if(!legacy&&path==='profile')await h.securityRateLimit(request,env,'claim-read',120,600)
  if(path==='merch'){
    if(!owner||sandbox)fail(403,'An approved community is required.')
    if(!post&&request.method!=='GET')fail(405,'Unsupported method.')
    if(!post)await h.securityRateLimit(request,env,'merch-read',120,600)
    return merch({commerce:allowed(env,id),db,hub:owner.id,asset:key,id,post,b:post?await h.readJson(request,65000):null,now,ok})
  }
  const token=await resolveAsset(db,base,path==='start'||path==='submit')
  if(previewReview&&!post)return ok({token,sandbox,viewer:id,members:[],claimed:false,open:false})
  if(path==='studio'){
    if(!owner)fail(409,'Claim this community first.')
    return studio({db,owner,key,token,id,mine:!!id&&owner.applicant===id,sandbox,b:post?await h.readJson(request,12000):null,ok,now,post})
  }
  const title='$'+token.symbol
  const mine=!!owner&&owner.applicant===id
  if(!post&&request.method==='GET'&&path==='profile'){
    const active=owner&&await q(`SELECT c.id AS claim,c.profile,c.revision,${person} FROM token_claims c
      JOIN employees e ON e.id=c.applicant WHERE c.id=? AND c.state='approved' AND e.status='ACTIVE' AND e.is_public=1`,owner.id).first()
    const members=active?(await q(`SELECT ${person},m.role,m.accepted FROM token_members m JOIN employees e ON e.id=m.employee
      WHERE m.claim=? AND (m.accepted=1 OR ?=1 OR m.employee=?) AND e.status='ACTIVE' AND e.is_public=1
      ORDER BY m.accepted DESC,e.display_name`,active.claim,mine?1:0,id||0).all()).results:[]
    const application=id&&!mine?await q(`SELECT id,state,code,created,role,proof,reason,submitted,
      (SELECT outcome FROM claim_payments WHERE claim=token_claims.id) AS billing,
      EXISTS(SELECT 1 FROM token_orders WHERE claim=token_claims.id) AS fee FROM token_claims
      WHERE applicant=? AND asset=? ORDER BY id DESC LIMIT 1`,id,key).first():null
    if(application?.state==='draft'&&application.created<=now-week)application.state='expired'
    const stats=mine&&active?await q(`SELECT COUNT(*) AS mentions,COUNT(DISTINCT employee_id) AS authors
      FROM maxi_floor_posts WHERE status='active' AND created_at>=datetime('now','-7 days') AND UPPER(' '||body||' ') GLOB ?`,exactTag(token.symbol)).first():null
    const viewer=id?await q('SELECT app_username AS handle,is_public AS visible FROM employees WHERE id=?',id).first():null
    return ok({token,sandbox,tester,open:sandbox||pilot||(paid&&canPay(env)),handle:viewer?.handle,visible:!!viewer?.visible,reserved:!!reserved,paidMode:!pilot,checkoutReady:canPay(env,sandbox),claimed:!!owner,manager:active?{id:active.id,name:active.name,handle:active.handle}:null,
      profile:active?.profile?JSON.parse(active.profile):null,members,viewer:id||null,application:application||null,
      editor:mine&&active?{revision:active.revision,claim:active.claim,stats}:null})
  }
  if(!post&&request.method==='GET'&&path==='queue'){
    const rows=await q(`SELECT c.id,c.state,(SELECT outcome FROM claim_payments WHERE claim=c.id) AS billing,EXISTS(SELECT 1 FROM token_orders WHERE claim=c.id) AS fee,
      EXISTS(SELECT 1 FROM token_orders WHERE claim=c.id AND started IS NOT NULL) AS started,c.role,c.proof,c.code,c.submitted,c.applicant,e.display_name AS name,e.app_username AS handle
      FROM token_claims c JOIN employees e ON e.id=c.applicant
      WHERE c.asset=? AND c.state IN ('pending','approved','reserved') ${sandbox?"AND c.proof IS NOT NULL":''} ORDER BY c.state,c.submitted LIMIT 100`,key).all()
    return ok({items:rows.results})
  }
  if(!post)fail(404,'Unknown action.')
  const b=await h.readJson(request,path==='publish'?380000:3000)
  if(!b||typeof b!=='object')fail(400,'Check your request.')
  if(path==='reconcile'){
    const claim=validId(b.id)
    const row=await q("SELECT applicant FROM token_claims WHERE id=? AND asset=? AND state IN ('approved','reserved')",claim,key).first()
    if(!row)fail(409,'Refresh the queue to see the latest status.')
    return ok(await checkout(env,h,row.applicant,claim,true,key))
  }
  if(path==='checkout'||path==='status')return ok(await checkout(env,h,id,validId(b.id),path==='status',key))
  const noOwner="NOT EXISTS (SELECT 1 FROM token_claims WHERE asset=? AND state IN ('approved','reserved'))"
  if(path==='start'){
    if(!pilot&&!canPay(env,sandbox))fail(503,'New claims are paused until checkout is ready.')
    if(owner||reserved)fail(409,'A manager already has access.')
    if(!await q('SELECT id FROM employees WHERE id=? AND is_public=1 AND length(trim(app_username))>0',id).first())fail(403,'Set your Maxi username and make your profile public before claiming a community.')
    const code=(base===stuck.assetKey?'MAXI-STUCK-':'MAXI-')+crypto.randomUUID().slice(0,13).replace('-','').toUpperCase()
    await db.batch([
      q("UPDATE token_claims SET state='expired' WHERE asset=? AND applicant=? AND state='draft' AND created<=?",key,id,now-week),
      q(`INSERT OR IGNORE INTO token_claims(asset,applicant,code,state,created) SELECT ?,?,?,'draft',? WHERE ${noOwner}`,key,id,code,now,key),
      ...(!pilot?[q(`INSERT INTO token_orders(claim,nonce) SELECT id,? FROM token_claims WHERE code=? AND changes()=1`,crypto.randomUUID(),code)]:[])
    ])
    const draft=await q("SELECT code,created FROM token_claims WHERE asset=? AND applicant=? AND state='draft'",key,id).first()
    if(!draft)fail(409,'Check your existing request.')
    return ok(draft)
  }
  // No real proof, email, public ownership or staff privileges in a rehearsal.
  if(path==='simulate'&&sandbox){
    changed(await q(`UPDATE token_claims SET state='reserved',submitted=?,reviewed=?,role='Private test'
      WHERE asset=? AND applicant=? AND code=? AND state='draft' AND created>? AND ${noOwner}
      AND EXISTS(SELECT 1 FROM token_orders WHERE claim=token_claims.id)`,now,now,key,id,text(b.code,40),now-week,key).run())
    return ok()
  }
  if(path==='submit'){

    const email=optionalEmail(b.email)
    const proof=link(b.proof,base===stuck.assetKey?'proof':'project'),role=text(b.role,80,2)
    if(!legacy&&token.channels?.length){
      const proofURL=new URL(proof)
      const channel=(proofURL.hostname.replace(/^www\./,'')==='t.me'?'t.me':'x.com')+'/'+proofURL.pathname.split('/')[1].toLowerCase()
      if(!token.channels.includes(channel))fail(400,'Post from a project account shown on the contract listing.')
    }
    changed(await q(`UPDATE token_claims SET state='pending',role=?,proof=?,submitted=?
      WHERE asset=? AND applicant=? AND code=? AND state='draft' AND created>? AND ${noOwner}`,
      role,proof,now,key,id,text(b.code,40),now-week,key).run())
    if(sandbox)return ok()
    const scope='claim-'+text(b.code,40)
    await notice(env,h.ctx,scope,'New '+title+' community claim','Check the project proof and applicant in the review queue.',
      page+'review=1','Review claim')
    return ok({requested:await subscribe(env,h.ctx,scope,email)})
  }
  if(path==='withdraw'){
    changed(await q("UPDATE token_claims SET state='withdrawn' WHERE id=? AND asset=? AND applicant=? AND state IN ('draft','pending')",validId(b.id),key,id).run())
    return ok()
  }
  if(path==='review'){
    let action=b.decision
    if(!['approved','declined','revoked','released'].includes(action))fail(400,'Choose a review decision.')
    const claim=validId(b.id),prior=action==='revoked'?'approved':action==='released'?'reserved':'pending'
    const entry=await q('SELECT applicant,code,created FROM token_claims WHERE asset=? AND id=? AND state=?',key,claim,prior).first()
    if(!entry)fail(409,'Request already reviewed.')
    const approve=action==='approved'
    if(approve){
      if(entry.created<=now-week)fail(409,'This proof expired. Decline it and ask for a fresh code.')
      if(entry.applicant===id)fail(403,'A different manager must review this claim.')
      if(b.checked!==true||b.code!==entry.code)fail(400,'Verify the exact code and project account first.')
      const applicant=await q("SELECT app_username FROM employees WHERE id=? AND status='ACTIVE' AND is_public=1 AND length(trim(app_username))>0",entry.applicant).first()
      if(!applicant)
        fail(409,'Applicant must have an active public profile.')
      const words=text(b.evidence,1800).split(/[^a-zA-Z0-9_@.-]+/).map(w=>w.replace(/[.]+$/,''))
      if(!words.includes(entry.code))fail(400,'The proof text is missing the exact code.')
      if(!words.some(w=>w.toLowerCase()==='@'+applicant.app_username.toLowerCase()))fail(400,'The Maxi username in the post does not match.')
      if(!words.includes(token.tokenAddress))fail(400,'The post needs the full contract for this community.')
    }
    const order=await q('SELECT claim FROM token_orders WHERE claim=?',claim).first()
    if(approve&&!order&&!legacy)fail(409,'Missing activation order.')
    if(approve&&order)action='reserved'
    const releaseGuard=action==='released'?' AND NOT EXISTS(SELECT 1 FROM token_orders WHERE claim=token_claims.id AND started IS NOT NULL)':''
    const reason=approve?'':text(b.reason,200,3)
    await h.ensureNotificationTables(db)
    const ops=[q(`UPDATE token_claims SET state=?,reviewer=?,reviewed=?,reason=?,profile=NULL
      WHERE asset=? AND id=? AND state=? ${releaseGuard} ${approve?'AND '+noOwner:''}`,action,id,now,reason,key,claim,prior,...(approve?[key]:[])),
      ...(sandbox?[]:[q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
        SELECT ?,'team_update',?,?,? WHERE changes()=1`,entry.applicant,
      title+' community access '+action,reason||(action==='reserved'?'Proof accepted. Open the community to activate your studio.':'Your profile is ready to customize.'),legacy?'stuck_community':'token_community')])]
    if(approve)ops.push(q(`UPDATE token_claims SET state='closed',reason='Another request was approved.'
      WHERE asset=? AND state IN ('draft','pending') AND EXISTS (SELECT 1 FROM token_claims WHERE id=? AND state IN ('approved','reserved'))`,key,claim))
    changed((await db.batch(ops))[0])
    if(sandbox)return ok()
    await updateSubscriber(env,h.ctx,'claim-'+entry.code,action,title+' community access '+action,
      'Sign in to view your community access details.',page+'claim=1')
    return ok()
  }
  if(!owner)fail(403,'No community is active.')
  if(path==='reset'&&sandbox&&mine){
    changed(await q("UPDATE token_claims SET state='reset',profile=NULL WHERE id=? AND asset=? AND applicant=? AND state='approved'",owner.id,key,id).run())
    return ok()
  }
  if(path==='respond'){
    const sql=b.accept===true?'UPDATE token_members SET accepted=1 WHERE claim=? AND employee=? AND accepted=0':
      'DELETE FROM token_members WHERE claim=? AND employee=?'
    changed(await q(sql,owner.id,id).run())
    return ok()
  }
  if(!mine)fail(403,'Community manager access required.')
  if(validId(b.claim)!==owner.id)fail(409,'This claim has changed.')
  const permitted="EXISTS (SELECT 1 FROM token_claims WHERE id=? AND state='approved' AND applicant=?)"
  if(path==='publish'){
    if(!Number.isSafeInteger(b.revision))fail(400,'Reopen the editor.')
    changed(await q(`UPDATE token_claims SET profile=?,revision=revision+1 WHERE id=? AND applicant=? AND state='approved'
      AND revision=? AND EXISTS (SELECT 1 FROM employees WHERE id=? AND is_public=1)`,
      JSON.stringify(profile(b.profile)),owner.id,id,b.revision,id).run())
    return ok()
  }
  if(path==='invite'){
    const handle=text(b.handle,32,2).replace(/^@/,'')
    const role=text(b.role,50,2)
    const target=await q("SELECT id FROM employees WHERE lower(app_username)=lower(?) AND is_public=1 AND status='ACTIVE' AND id<>?",handle,id).first()
    if(!target)fail(404,'Choose another public Maxi username.')
    await h.ensureNotificationTables(db)
    const sent=await db.batch([q(`INSERT OR IGNORE INTO token_members(claim,employee,role)
      SELECT ?,?,? WHERE ${permitted} AND (SELECT COUNT(*) FROM token_members WHERE claim=?)<12`,owner.id,target.id,role,owner.id,id,owner.id),
      q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
        SELECT ?,'team_update',?,?,? WHERE changes()=1`,target.id,title+' team invitation','Join the public team as '+role+'?',legacy?'stuck_community':'token_community')])
    if(!sent[0].meta.changes)fail(409,'Already invited or the team has reached 12 members.')
    return ok()
  }
  if(path==='remove'){
    changed(await q('DELETE FROM token_members WHERE claim=? AND employee=? AND '+permitted,owner.id,validId(b.employee),owner.id,id).run())
    return ok()
  }
  fail(404,'Unknown action.')
}

// Bounded sweep for missed events, older paid sessions and closed browser tabs.
// Rotate even on failure so a single unavailable payment cannot stall the queue.
export async function refreshClaimPayments(env,h){
  const test=canPay(env,true)
  const live=!!(env.CLAIM_KEY&&env.CLAIM_WEBHOOK_SECRET)
  if(!test&&!live)return
  const db=env.DB
  await schema(db)
  const now=Date.now()
  const {results}=await db.prepare(`SELECT c.id,c.asset,c.applicant FROM token_claims c
    JOIN token_orders o ON o.claim=c.id LEFT JOIN claim_checks k ON k.claim=c.id
    WHERE c.state IN ('approved','reserved') AND o.session IS NOT NULL
    AND (CASE WHEN c.asset LIKE 'sandbox:%' THEN ? ELSE ? END)=1
    AND (k.checked IS NULL OR k.checked<?)
    ORDER BY k.checked,c.id LIMIT 3`).bind(+test,+live,now-540000).all()
  const checks=await Promise.allSettled(results.map(async row=>{
    await db.prepare('INSERT OR REPLACE INTO claim_checks VALUES(?,?)').bind(row.id,now).run()
    return checkout(env,h,row.applicant,row.id,true,row.asset)
  }))
  if(checks.some(r=>r.status==='rejected'))throw Error('Some claim payments could not be verified.')
}
