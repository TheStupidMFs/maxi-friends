// Private pilot. The original login rows and all profile-owned data stay in place.
const ids=[25,27]
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const deny=()=>fail(403,'Account linking is private.')
const retry=()=>fail(409,'This request changed or expired. Start again.')
const ready=new WeakSet()
async function prepare(db){
 if(ready.has(db))return
 await db.batch([
  db.prepare(`CREATE TABLE IF NOT EXISTS mf_login_pair(
   slot INTEGER PRIMARY KEY CHECK(slot=1),main INTEGER NOT NULL DEFAULT 0 CHECK(main IN(0,25)),
   revision INTEGER NOT NULL DEFAULT 0, email_account TEXT, google_account TEXT, changed INTEGER)`),
  db.prepare('INSERT OR IGNORE INTO mf_login_pair(slot) VALUES(1)'),
  db.prepare(`CREATE TABLE IF NOT EXISTS mf_pair_proof(
   id TEXT PRIMARY KEY,session_hash TEXT UNIQUE,revision INTEGER,target INTEGER,expires INTEGER,
   email_account TEXT,google_account TEXT,proof TEXT,tries INTEGER DEFAULT 0,sent INTEGER)`)
 ])
 ready.add(db)
}
export async function pairState(env,id){
 if(env.LINK_PREVIEW!=='private'||!ids.includes(Number(id)))return null
 await prepare(env.DB)
 return env.DB.prepare('SELECT * FROM mf_login_pair WHERE slot=1').first()
}
async function pair(db,emailHash){
 const {results}=await db.prepare(`SELECT e.id,e.app_username,e.wallet_address,m.subject FROM employees e
  JOIN mf_logins m ON m.account=e.wallet_address WHERE e.status='ACTIVE' AND e.account_type='builder'
  AND e.wallet_address LIKE 'member:%' AND ((e.id=25 AND m.kind='email' AND m.subject=?) OR
  (e.id=27 AND m.kind='google')) ORDER BY e.id`).bind(emailHash).all()
 if(results.length!==2)deny()
 return results
}
export async function loginTarget(env,id,account,emailHash){
 const state=await pairState(env,id)
 if(!state?.main)return {id,account,revision:state?.revision}
 const [mail,g]=await pair(env.DB,emailHash)
 if(mail.wallet_address!==state.email_account||g.wallet_address!==state.google_account||
    account!==(id===25?mail:g).wallet_address)deny()
 return {id:state.main,account:state.email_account,revision:state.revision}
}
export async function linkPreview(req,env,h,b,{emailHash,google,client,from,email}){
 const s=await h.requireSession(req,env),id=Number(s.employee_id),db=env.DB
 const state=await pairState(env,id)
 // Existing testers can still undo a link after sandbox enrollment closes.
 if(!state||(!state.main&&env.PLUS_CHECKOUT!=='closed')||s.account_type!=='builder'||!s.token_hash)deny()
 const [mail,g]=await pair(db,emailHash)
 const a=mail.wallet_address,z=g.wallet_address
 if(s.wallet_address!==(id===25?a:z)||state.main&&(state.email_account!==a||state.google_account!==z||state.main!==id))deny()
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const now=Date.now(),owner=s.token_hash
 const profiles=[mail,g].map(x=>({id:x.id,handle:'@'+x.app_username}))
 if(req.method==='GET')return {profiles,main:state.main,current:id,revision:state.revision}
 if(req.method!=='POST'||!['https://maxifriends.com','https://www.maxifriends.com'].includes(req.headers.get('Origin')))deny()
 if(!client||!email)fail(503,'Both sign-in methods must be available. Please try later.')
 const {step,target,revision,ticket}=b
 if(!['begin','send','confirm'].includes(step)||!Number.isInteger(target)||(state.main?target!==0:target!==25)||revision!==state.revision)retry()
 await h.securityRateLimit(req,env,'pair-'+id+'-'+step,step==='send'?4:12,600)
 if(step==='begin'){
  const ticket=crypto.randomUUID()
  await db.batch([q('DELETE FROM mf_pair_proof WHERE expires<=? OR session_hash=?',now,owner),
   q('INSERT INTO mf_pair_proof(id,session_hash,revision,target,expires,email_account,google_account) VALUES(?,?,?,?,?,?,?)',
    ticket,owner,revision,target,now+600000,a,z)])
  return {ticket,client}
 }
 if(typeof ticket!=='string')retry()
 const args=[ticket,owner,revision,target,a,z]
 const where='id=? AND session_hash=? AND revision=? AND target=? AND email_account=? AND google_account=? AND tries<5 AND expires>?'
 const row=await q('SELECT * FROM mf_pair_proof WHERE '+where,...args,now).first()
 if(!row)retry()
 const operation=target?'Link both sign-ins to '+profiles.find(p=>p.id===target).handle:'Separate your Google and email sign-ins'
 if(step==='send'){
  if(row.proof)retry()
  const address=String(b.email||'').trim().toLowerCase()
  if(await h.sha256('email:'+address)!==emailHash)fail(400,'Enter the email used to sign in to '+profiles[0].handle+'.')
  let sub
  try{sub=await google(b.credential,client,ticket)}catch{fail(403,'Google verification failed. Start again.')}
  if(await h.sha256('google:'+sub)!==g.subject)fail(403,'Choose the Google account for '+profiles[1].handle+'.')
  const code=String(10000000+crypto.getRandomValues(new Uint32Array(1))[0]%90000000)
  const proof=await h.sha256([env.RESEND_API_KEY,'pair',ticket,code].join(':'))
  const changed=await q('UPDATE mf_pair_proof SET proof=?,sent=? WHERE '+where+' AND proof IS NULL',proof,now,...args,Date.now()).run()
  if(!changed.meta.changes)retry()
  try{
   const r=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(7000),
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from,to:[address],subject:'Confirm a Maxi Friends sign-in change',
     text:operation+' on Maxi Friends. Your one-time confirmation code is '+code+'. Enter it only on maxifriends.com in the tab where you started this change. Never share this code. If you did not request this, ignore this email.'})})
   if(!r.ok)throw Error()
  }catch{
   await q('DELETE FROM mf_pair_proof WHERE id=?',ticket).run()
   fail(503,'We couldn’t send the code. Start again.')
  }
  return {sent:true}
 }
 if(!row.proof||b.confirm!==true)retry()
 const proof=await h.sha256([env.RESEND_API_KEY,'pair',ticket,String(b.code||'')].join(':'))
 if(row.proof!==proof){
  await q('UPDATE mf_pair_proof SET tries=tries+1 WHERE id=? AND tries<5',ticket).run()
  fail(400,row.tries>=4?'Too many attempts. Start again.':'Incorrect code. Check the latest email.')
 }
 // One transaction consumes both proofs, updates routing and revokes both profiles' sessions.
 const [result]=await db.batch([
  q(`UPDATE mf_login_pair SET revision=revision+1,main=?,changed=?,email_account=?,google_account=?
    WHERE slot=1 AND revision=? AND EXISTS(SELECT 1 FROM mf_pair_proof WHERE ${where} AND proof=?)
    AND EXISTS(SELECT 1 FROM employee_sessions WHERE token_hash=? AND employee_id=? AND wallet_address=? AND expires_at>?)
    AND EXISTS(SELECT 1 FROM employees e JOIN mf_logins m ON m.account=e.wallet_address WHERE e.id=25 AND e.wallet_address=? AND e.status='ACTIVE' AND e.account_type='builder' AND m.kind='email' AND m.subject=?)
    AND EXISTS(SELECT 1 FROM employees e JOIN mf_logins m ON m.account=e.wallet_address WHERE e.id=27 AND e.wallet_address=? AND e.status='ACTIVE' AND e.account_type='builder' AND m.kind='google' AND m.subject=?)`,
    target,now,target?a:null,target?z:null,revision,...args,Date.now(),proof,owner,id,s.wallet_address,new Date().toISOString(),a,emailHash,z,g.subject),
  q('DELETE FROM employee_sessions WHERE employee_id IN (25,27) AND changes()=1'),
  q('DELETE FROM mf_pair_proof WHERE revision<=? AND changes()>0',revision)
 ])
 if(!result.meta.changes)retry()
 return {changed:true}
}
