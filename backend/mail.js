// Transactional notices contain only application-owned copy. Ticket access
// and claim review still require the original credentials on the website.
const site='https://maxifriends.com'
const day=86400000
const random=()=>crypto.randomUUID().replaceAll('-','')
async function digest(token){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
export function optionalEmail(value){
  const email=String(value??'').trim().toLowerCase()
  if(email&&(email.length>254||email.includes('..')||!/^[a-z0-9_+%-][a-z0-9._+%-]{0,63}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)))
    throw Object.assign(Error('Check your email address or leave it blank.'),{status:400})
  return email
}
function setup(db){
  return db.prepare(`CREATE TABLE IF NOT EXISTS mf_mail_alerts(
    scope TEXT PRIMARY KEY,email TEXT NOT NULL,confirm_hash TEXT UNIQUE,
    stop TEXT UNIQUE NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL)`).run()
}
export async function expireMail(env){
  await setup(env.DB)
  await env.DB.prepare('DELETE FROM mf_mail_alerts WHERE expires<=?').bind(Date.now()).run()
}
export function configured(env){
  return Boolean(env.RESEND_API_KEY&&env.NOTIFICATION_FROM&&env.SUPPORT_REPLY_TO&&env.MANAGER_EMAIL)
}
async function background(ctx,task){
  const work=task().catch(()=>console.warn('Transactional notification failed'))
  if(ctx?.waitUntil)ctx.waitUntil(work)
  else await work
}
async function deliver(env,id,to,subject,body,path,label,stop){
  const url=site+path
  const manage=stop?site+'/support/?email=1#stop='+stop:''
  const text=subject+'\n\n'+body+'\n\n'+label+'\n'+url+(stop?'\n\nTurn off these updates\n'+manage:'')
  const html=`<div style="margin:auto;max-width:500px;background:#faf8ef;font:16px/1.55 Arial,sans-serif;color:#151e38;padding:24px;border-top:5px solid #ffda43">
  <strong style="letter-spacing:2px;color:#c42518">MAXI FRIENDS</strong>
  <h1 style="font-size:25px;line-height:1.2">${subject}</h1><p>${body}</p>
  <a style="display:inline-block;background:#2141bd;color:white;padding:12px 17px;border-radius:10px;font-weight:bold;text-decoration:none" href="${url}">${label}</a>
  <p style="font-size:13px;color:#505873">maxifriends.com${stop?' · <a href="'+manage+'">Turn off these updates</a>':''}</p></div>`
  const payload=JSON.stringify({from:env.NOTIFICATION_FROM,to:[to],reply_to:env.SUPPORT_REPLY_TO,subject,text,html})
  for(let attempt=0;attempt<3;attempt++){
    try{
      const r=await fetch('https://api.resend.com/emails',{method:'POST',
        headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'mf-'+id},
        signal:AbortSignal.timeout(5000),body:payload})
      if(r.ok)return
      if(r.status<500&&r.status!==429){console.warn('Mail rejected',r.status);return}
    }catch{}
    if(attempt<2)await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))
  }
  console.warn('Mail retries exhausted')
}
export async function notice(env,ctx,id,subject,body,path,label,to=env.MANAGER_EMAIL){
  if(configured(env))await background(ctx,()=>deliver(env,id,to,subject,body,path,label))
}
export async function subscribe(env,ctx,scope,email){
  if(!email||!configured(env))return false
  try{
    const db=env.DB,now=Date.now(),token=random()
    await setup(db)
    const insert=await db.prepare(`INSERT INTO mf_mail_alerts(scope,email,confirm_hash,stop,created,expires)
      SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM mf_mail_alerts WHERE email=? AND created>?)<3`)
      .bind(scope,email,await digest(token),random(),now,now+day,email,now-day).run()
    if(insert.meta.changes)await background(ctx,()=>deliver(env,'confirm-'+scope,email,
      'Confirm email updates','Confirm within 24 hours to receive updates for this '+(scope.startsWith('claim-')?'community claim':'support ticket')+'. If you did not request this, ignore this email.',
      '/support/?email=1#confirm='+token,'Review request'))
    return true
  }catch{console.warn('Email signup failed');return false}
}
export async function manageMail(db,action,token){
  if(typeof token!=='string'||!/^[0-9a-f]{32}$/.test(token))return false
  await setup(db)
  const now=Date.now()
  const r=action==='stop'?await db.prepare('DELETE FROM mf_mail_alerts WHERE stop=?').bind(token).run():
    await db.prepare('UPDATE mf_mail_alerts SET confirm_hash=NULL,expires=? WHERE confirm_hash=? AND expires>?')
      .bind(now+90*day,await digest(token),now).run()
  return !!r.meta.changes
}
export async function updateSubscriber(env,ctx,scope,version,subject,body,path){
  if(!configured(env))return
  await background(ctx,async()=>{
    await setup(env.DB)
    const row=await env.DB.prepare('SELECT email,stop FROM mf_mail_alerts WHERE scope=? AND confirm_hash IS NULL AND expires>?').bind(scope,Date.now()).first()
    if(row)await deliver(env,scope+'-'+version,row.email,subject,body,path,'View update',row.stop)
  })
}
