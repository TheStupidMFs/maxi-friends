import {tester} from './monthly-preview.js'
import {linkPreview,loginTarget,pairState} from './identity-link.js'
import {notice} from './mail.js'
// Provider identities are isolated from wallet accounts. Never link by email.
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const setup=new WeakSet()
export async function prepare(db){
 if(setup.has(db))return
 await db.batch([
 'CREATE TABLE IF NOT EXISTS mf_logins(kind TEXT,subject TEXT,account TEXT UNIQUE,PRIMARY KEY(kind,subject))',
 'CREATE TABLE IF NOT EXISTS mf_challenges(ticket TEXT PRIMARY KEY,subject TEXT,proof TEXT,expires INTEGER,tries INTEGER)',
 'CREATE TABLE IF NOT EXISTS mf_invites(owner INTEGER PRIMARY KEY,code TEXT UNIQUE,source INTEGER,created INTEGER)',
 'CREATE TABLE IF NOT EXISTS mf_case_log(id INTEGER PRIMARY KEY,report INTEGER,moderator INTEGER,target INTEGER,decision TEXT,reason TEXT,created INTEGER)',
 'CREATE TABLE IF NOT EXISTS mf_timeouts(target INTEGER PRIMARY KEY,until INTEGER)',
 'CREATE TABLE IF NOT EXISTS world_reports(reporter INTEGER,peer INTEGER,reason TEXT,room TEXT,created INTEGER)'
 ].map(s=>db.prepare(s)))
 setup.add(db)
}
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const parse=s=>JSON.parse(new TextDecoder().decode(decode(s)))
export async function google(token,client,nonce){
 const [head,payload,sig,...tail]=String(token).split('.')
 const h=parse(head),p=parse(payload),now=Date.now()/1000
 if(tail.length||h.alg!=='RS256'||!client||p.aud!==client||p.nonce!==nonce||!['accounts.google.com','https://accounts.google.com'].includes(p.iss)||!Number.isFinite(p.exp)||p.exp<=now||!Number.isFinite(p.iat)||p.iat>now+60||typeof p.sub!=='string'||!p.sub||p.email_verified!==true)throw Error()
 const keys=await fetch('https://www.googleapis.com/oauth2/v3/certs',{cf:{cacheEverything:true,cacheTtl:900},signal:AbortSignal.timeout(5000)})
 const key=(await keys.json()).keys.find(k=>k.kid===h.kid&&k.alg==='RS256')
 const pub=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pub,decode(sig),new TextEncoder().encode(head+'.'+payload)))throw Error()
 return p.sub
}
export async function access(req,url,env,cors,h){
 const db=env.DB,path=url.pathname.slice(8),post=req.method==='POST',now=Date.now()
 const ok=x=>h.json({success:true,...x},200,cors)
 const q=(s,...a)=>db.prepare(s).bind(...a)
 const from=env.LOGIN_FROM||env.STORE_EMAIL_FROM||env.NOTIFICATION_FROM
 const email=!!(env.RESEND_API_KEY&&from&&!/resend\.dev/i.test(from))
 const client=/^[\w.-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID)?env.GOOGLE_CLIENT_ID:''
 if(path==='methods')return ok({email,client})
 await prepare(db)
 const b=post?await h.readJson(req,6200):{}
 if(!b)fail(400,'Missing details.')
 if(path==='link')return ok(await linkPreview(req,env,h,b,{emailHash:tester,google,client,from,email}))
 if(post&&['code','verify','nonce','google'].includes(path)){
  await h.securityRateLimit(req,env,'login-'+path,path==='code'?4:20,600)
  const ticket=String(b.ticket||'')
  const address=String(b.email||'').trim().toLowerCase()
  const hash=h.sha256
  if(path==='nonce'&&client){
   const id=crypto.randomUUID()
   await q('DELETE FROM mf_challenges WHERE expires<?',now).run()
   await q("INSERT INTO mf_challenges VALUES(?,'google','',?,0)",id,now+600000).run()
   return ok({ticket:id})
  }
  let identity,kind
  if((path==='code'||path==='verify')&&email){
   if(address.length>254||!/^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(address))fail(400,'Check your email address.')
   kind='email';identity=await hash('email:'+address)
   if(path==='code'){
    const code=String(10000000+crypto.getRandomValues(new Uint32Array(1))[0]%90000000)
    const id=crypto.randomUUID()
    const proof=await hash(env.RESEND_API_KEY+id+code)
    const [,sent]=await db.batch([
     q('DELETE FROM mf_challenges WHERE expires<? OR (subject=? AND expires<=?)',now,identity,now+540000),
     q('INSERT INTO mf_challenges SELECT ?,?,?,?,0 WHERE NOT EXISTS (SELECT 1 FROM mf_challenges WHERE subject=?)',id,identity,proof,now+600000,identity)
    ])
    if(!sent.meta.changes)fail(429,'Wait a minute before requesting another code.')
    const text='Your MAXI Friends sign-in code is '+code+'. It expires in 10 minutes. Never share your code. If you did not request it, ignore this email.'
    const html=`<div style="background:#fffaf1;padding:26px;font:16px/1.5 Arial,sans-serif;color:#161821"><div style="max-width:440px;margin:auto"><strong style="color:#1647bd">MAXI FRIENDS</strong><h1 style="font-size:26px">Your sign-in code</h1><div style="text-align:center;background:#ffda35;border-radius:14px;padding:16px 4px;font:bold 28px monospace;letter-spacing:3px">${code}</div><p>Enter this code in the MAXI Friends tab where you requested it. It expires in 10 minutes.</p><p>Never share this code. If you didn’t request it, ignore this email.</p></div></div>`
    try{
     const r=await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(7500),
      headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({from,to:[address],subject:'Your MAXI Friends sign-in code',text,html})
     })
     if(!r.ok)throw Error()
    }catch{
     await q('DELETE FROM mf_challenges WHERE ticket=?',id).run()
     fail(503,'We couldn’t send the email. Try again later.')
    }
    return ok({ticket:id})
   }
   const proof=await hash(env.RESEND_API_KEY+ticket+String(b.code||''))
   const r=await q('DELETE FROM mf_challenges WHERE ticket=? AND subject=? AND proof=? AND expires>? AND tries<5',ticket,identity,proof,now).run()
   if(!r.meta.changes){
    await q('UPDATE mf_challenges SET tries=tries+1 WHERE ticket=? AND tries<5',ticket).run()
    fail(400,'Invalid or expired code.')
   }
  }else if(path==='google'&&client){
   const r=await q("DELETE FROM mf_challenges WHERE ticket=? AND subject='google' AND expires>?",ticket,now).run()
   if(!r.meta.changes)fail(400,'Refresh to sign in.')
   kind='google'
   try{identity=await hash('google:'+await google(b.credential,client,ticket))}catch{fail(403,'Google sign-in could not be verified.')}
  }else fail(503,'Sign-in method unavailable.')
  await h.ensureMarketplaceAccounts(db)
  await q('INSERT OR IGNORE INTO mf_logins VALUES(?,?,?)',kind,identity,'member:'+crypto.randomUUID()).run()
  const {account}=await q('SELECT account FROM mf_logins WHERE kind=? AND subject=?',kind,identity).first()
  const number=h.createEmployeeNumber(account)
  const created=await q(`INSERT OR IGNORE INTO employees(employee_number,wallet_address,primary_nft_mint,primary_nft_name,primary_nft_image,display_name,department,position,bio,x_username,telegram_username,favorite_aisle,status,is_public,account_type,primary_intent,created_at,updated_at)
   VALUES(?,?,'','NO MF YET','',?,'Builder','Builder','','','','','ACTIVE',0,'builder','',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,number,account,'Member '+number).run()
  const person=await q("SELECT id FROM employees WHERE wallet_address=? AND status='ACTIVE' AND account_type='builder'",account).first()
  if(!person)fail(403,'Account unavailable.')
  await db.batch([q('INSERT OR IGNORE INTO employee_stats(employee_id) VALUES(?)',person.id),q('INSERT OR IGNORE INTO builder_reward_progress(employee_id) VALUES(?)',person.id)])
  const target=await loginTarget(env,person.id,account,tester)
  const session=await h.issueEmployeeSession(env,target.id,target.account)
  if(target.revision!==undefined&&(await pairState(env,person.id))?.revision!==target.revision){
   await q('DELETE FROM employee_sessions WHERE token_hash=?',await h.sha256(session.token)).run()
   fail(409,'Sign-in settings changed. Sign in again.')
  }
  if(created.meta.changes&&kind==='email')await notice(env,h.ctx,'welcome-'+person.id,'Welcome to Maxi Friends',
    'Clock in on the Floor, follow your favorite coins and say hello to the people watching them.','/','Visit the Floor',address)
  return ok(session)
 }
 if(path==='cases'){
  const admin=await h.requireModerator(req,env)
  if(post){
   const report=await q('SELECT peer FROM world_reports WHERE rowid=?',Number(b.report)||0).first()
   if(!report||!['dismiss','timeout','restore'].includes(b.decision)||typeof b.reason!=='string'||!b.reason.trim())fail(400,'Choose a report and add a reason.')
   const jobs=[q('INSERT INTO mf_case_log(report,moderator,target,decision,reason,created) VALUES(?,?,?,?,?,?)',b.report,admin.employee_id,report.peer,b.decision,b.reason.trim().slice(0,300),now)]
   if(b.decision!=='dismiss'){
    if(report.peer===admin.employee_id)fail(400,'Cannot moderate yourself.')
    jobs.push(q('INSERT OR REPLACE INTO mf_timeouts VALUES(?,?)',report.peer,b.decision==='restore'?0:now+86400000))
   }
   await db.batch(jobs)
  }
  const items=(await db.prepare(`SELECT r.rowid id,r.reason,r.room,r.created,r.peer,e.display_name name,t.until,
   (SELECT decision FROM mf_case_log WHERE report=r.rowid ORDER BY id DESC LIMIT 1) decision
   FROM world_reports r LEFT JOIN employees e ON e.id=r.peer LEFT JOIN mf_timeouts t ON t.target=r.peer ORDER BY decision IS NOT NULL,r.created DESC LIMIT 100`).all()).results
  return ok({items,audit:(await db.prepare('SELECT * FROM mf_case_log ORDER BY id DESC LIMIT 20').all()).results})
 }
 const s=await h.requireSession(req,env),id=s.employee_id
 if(path==='signout'&&post){
  await q('DELETE FROM employee_sessions WHERE id=? AND employee_id=?',s.id,id).run()
  return ok({})
 }
 if(path==='profile'&&post){
  const name=String(b.name||'').trim().slice(0,24)
  if(!name)fail(400,'Choose a display name.')
  await q('UPDATE employees SET display_name=?,is_public=COALESCE(?,is_public),updated_at=CURRENT_TIMESTAMP WHERE id=?',name,b.public===undefined?null:+(b.public===true),id).run()
  return ok({})
 }
 if(path==='hub'){
  if(post){
   const source=await q('SELECT owner FROM mf_invites WHERE code=? AND owner<>?',String(b.code||''),id).first()
   if(!source)fail(400,'Invite unavailable.')
   await q('INSERT OR IGNORE INTO mf_invites VALUES(?,?,?,?)',id,crypto.randomUUID(),source.owner,now).run()
   await q('UPDATE mf_invites SET source=? WHERE owner=? AND source IS NULL AND created>=?',source.owner,id,now-86400000).run()
   if(!await q('SELECT 1 FROM mf_invites WHERE owner=? AND source=?',id,source.owner).first())fail(409,'This invite is no longer available.')
  }else await q('INSERT OR IGNORE INTO mf_invites VALUES(?,?,NULL,?)',id,crypto.randomUUID(),now).run()
  const me=await q('SELECT e.display_name name,e.is_public visible,i.code,i.created,i.source IS NOT NULL referred FROM employees e JOIN mf_invites i ON i.owner=e.id WHERE e.id=?',id).first()
  const {n}=await q('SELECT count(*) n FROM mf_invites WHERE source=?',id).first()
  return ok({me,eligible:me.created>=now-86400000&&!me.referred,count:n,moderator:['manager','admin','supervisor'].includes(await h.portalRole(db,s)),wallet:!s.wallet_address.startsWith('member:')})
 }
 fail(404,'Unavailable.')
}
