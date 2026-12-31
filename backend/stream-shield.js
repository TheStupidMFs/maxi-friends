// No raw IP, playback token, stream key or individual viewing history in HQ.
const ready=new WeakSet()
const q=(db,s,...a)=>db.prepare(s).bind(...a)
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const valid=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
const minute=60000
export async function setupShield(db){
 if(ready.has(db))return
 await db.batch([
 "CREATE TABLE IF NOT EXISTS shield_config(id INTEGER PRIMARY KEY,mode TEXT DEFAULT 'auto',hour INTEGER DEFAULT 20,month INTEGER DEFAULT 100,revision INTEGER DEFAULT 0,created INTEGER)",
 'CREATE TABLE IF NOT EXISTS shield_usage(at INTEGER,owner INTEGER,viewers INTEGER,PRIMARY KEY(at,owner))',
 'CREATE TABLE IF NOT EXISTS shield_inputs(owner INTEGER PRIMARY KEY,input TEXT,at INTEGER,state TEXT,video TEXT)',
 'CREATE TABLE IF NOT EXISTS shield_alert(id INTEGER PRIMARY KEY,band INTEGER,at INTEGER)',
 'CREATE TABLE IF NOT EXISTS shield_tickets(slot INTEGER,kind TEXT,n INTEGER,PRIMARY KEY(slot,kind))'
 ].map(s=>db.prepare(s)))
 await db.prepare('INSERT OR IGNORE INTO shield_config(id,created) VALUES(1,unixepoch()*1000)').run()
 ready.add(db)
}
export function risk(config,usage){
 const {hour,month,viewers}=usage
 const ratio=Math.max(hour/config.hour,month/config.month)
 const band=ratio>=1?4:ratio>=.75||viewers>=250?3:ratio>=.5||viewers>=100?2:ratio>=.25?1:0
 const level=config.mode==='lock'?4:Math.max(band,config.mode==='members'?3:0)
 return {band,level}
}
export async function shieldState(env,now=Date.now()){
 const db=env.DB
 await setupShield(db)
 const config=await db.prepare('SELECT * FROM shield_config WHERE id=1').first()
 const m=new Date(now).toISOString().slice(0,7)
 const cost=await q(db,`SELECT coalesce(sum(viewers),0) hour,
 (SELECT coalesce(sum(minutes),0) FROM live_hq_usage WHERE month=?) month,
 (SELECT coalesce(sum(viewers),0) FROM live_hq_sample WHERE started IS NOT NULL AND at>?) viewers
 FROM shield_usage WHERE at>?`,m,now-4*minute,now-60*minute).first()
 const usage={hour:cost.hour/1000,month:cost.month/1000,viewers:cost.viewers}
 return {config,usage,...risk(config,usage),challenge:!!(env.STREAM_TURNSTILE_SITE_KEY&&env.STREAM_TURNSTILE_SECRET)}
}
export async function settings(db,b){
 if(!['auto','members','lock'].includes(b.mode)||![b.hour,b.month].every(v=>Number.isSafeInteger(v)&&v>=1&&v<=10000)||b.confirm!==true||!Number.isInteger(b.revision))fail(400,'Check the mode and whole dollar limits.')
 await setupShield(db)
 const r=await q(db,'UPDATE shield_config SET mode=?,hour=?,month=?,revision=revision+1 WHERE id=1 AND revision=?',b.mode,b.hour,b.month,b.revision).run()
 if(!r.meta.changes)fail(409,'Refresh before saving changes.')
}
export async function shieldTick(env,ownerWallet,notifications){
 const db=env.DB,now=Date.now()
 await setupShield(db)
 await db.batch([q(db,'DELETE FROM shield_usage WHERE at<=?',now-3600000),q(db,'DELETE FROM shield_tickets WHERE slot<?',Math.floor(now/minute)-10)])
 const s=await shieldState(env,now)
 const issue=await db.prepare("SELECT 1 FROM shield_inputs WHERE state='error' LIMIT 1").first()
 const band=s.band+(issue?8:0)
 const prev=await db.prepare('SELECT * FROM shield_alert WHERE id=1').first()
 if(prev?.band===band)return
 if(band&&(!prev||band>prev.band)){
  await notifications(db)
  const msg=(issue?'Signing check failed. ':'')+s.usage.viewers+' sampled viewers. $'+s.usage.hour.toFixed(2)+' over the last hour. Check Live controls in MAXI HQ.'
  await q(db,`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
   SELECT id,'team_update','Stream Shield',?,'profile' FROM employees WHERE status='ACTIVE' AND (wallet_address=? OR lower(trim(primary_nft_name)) IN ('stupid mf #0','stupid mf 0','stupidmf#0','stupidmf0'))
   AND NOT EXISTS(SELECT 1 FROM shield_alert WHERE band=? OR (at>? AND band>=?))`,msg,ownerWallet,band,now-5*minute,band).run()
 }
 await q(db,'INSERT OR REPLACE INTO shield_alert VALUES(1,?,?)',band,now).run()
}
export async function signed(env,video,ip,downloadable=false){
 if(!valid(video))fail(400,'Invalid video.')
 const expiresAt=Math.floor(Date.now()/1000)+(downloadable?900:300)
 const accessRules=ip?[{type:'ip.src',ip:[ip],action:'allow'},{type:'any',action:'block'}]:undefined
 let key
 try{
  if(env.STREAM)key=await env.STREAM.video(video).generateToken({expiresAt,downloadable,accessRules})
  else{
   const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/stream/'+video+'/token',{
    method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.CLOUDFLARE_STREAM_API_TOKEN},
    body:JSON.stringify({exp:expiresAt,downloadable,accessRules}),signal:AbortSignal.timeout(4000)})
   if(r.ok)key=(await r.json()).result?.token
  }
 }catch{}
 if(typeof key!=='string'||!/^[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+$/.test(key))fail(503,'Playback authorization unavailable. Try again shortly.')
 return key
}
// Only adopt a MAXI-owned automatic input after an offline observation and a
// fresh provider read. Never change encoder keys, enabled state, or outputs.
export async function reviewInput(env,row,videos,cloudflare){
 const db=env.DB,id=row.employee_id,input=row.live_input_uid,now=Date.now()
 if(!Array.isArray(videos)||!valid(input)||row.approval!=='approved'||row.status!=='ready')return
 await setupShield(db)
 const old=await q(db,'SELECT * FROM shield_inputs WHERE owner=? AND input=?',id,input).first()
 const live=videos.find(v=>v.status?.state==='live-inprogress')
 const save=(state,video=null)=>q(db,'INSERT OR REPLACE INTO shield_inputs VALUES(?,?,?,?,?)',id,input,now,state,video).run()
 if(live){
  if(!valid(live.uid)||live.liveInput&&live.liveInput!==input)return
  return save(live.requireSignedURLs===true?'signed':live.requireSignedURLs===false?'pending':old?.state||'pending',live.uid)
 }
 if(old?.state==='signed'&&now-old.at<3600000&&!old.video)return
 if(old?.state==='error'&&now-old.at<5*minute)return
 if(!old||old.video)return save('pending')
 const cfg=await db.prepare('SELECT created FROM shield_config WHERE id=1').first()
 if(now-cfg.created<300000||now-old.at<45000)return
 const path='/stream/live_inputs/'+input
 try{
  const cf=opts=>cloudflare(env,path,{...opts,signal:AbortSignal.timeout(3500)},(status,message)=>Object.assign(Error(message),{status}))
  const item=await cf({})
  if(item.uid!==input||String(item.meta?.maxiEmployeeId||item.defaultCreator)!==String(id))return save('error')
  if(item.recording?.requireSignedURLs===true)return save('signed')
  const state=item.status?.current?.state??item.status?.state??item.status
  if(state!=null&&!['disconnected','idle','offline'].includes(state))return save('pending')
  if(item.recording?.mode!=='automatic'||!env.STREAM)return save('error')
  await signed(env,input,null)
  const updated=await cf({method:'PUT',body:JSON.stringify({recording:{...item.recording,requireSignedURLs:true}})})
  await save(updated.uid===input&&updated.recording?.requireSignedURLs===true?'signed':'error')
 }catch{await save('error')}
}
export async function reserve(db,kind,now,limit){
 const slot=Math.floor(now/minute)
 const r=await q(db,`INSERT INTO shield_tickets(slot,kind,n) SELECT ?,?,1
 WHERE (SELECT coalesce(sum(n),0) FROM shield_tickets WHERE kind=? AND slot>=?)<?
 ON CONFLICT(slot,kind) DO UPDATE SET n=n+1`,slot,kind,kind,slot-4,limit).run()
 if(!r.meta.changes)fail(429,'Viewer capacity reached. Try again in a few minutes.')
}
export async function authorizeView(req,env,h,b){
 const origin=req.headers.get('Origin'),ip=req.headers.get('CF-Connecting-IP')
 if(!ip||!['https://maxifriends.com','https://www.maxifriends.com'].includes(origin))fail(403,'Open this stream on MAXI Friends.')
 await h.securityRateLimit(req,env,'live-shield',15,60)
 const session=req.headers.get('Authorization')?await h.requireSession(req,env):null
 const s=await shieldState(env)
 if(s.level===4)fail(403,'Playback is temporarily locked by Stream Shield.')
 if(!session&&(s.level>=3||s.level===2&&!s.challenge))fail(403,'High traffic. Sign in to watch this stream.')
 if(!session&&s.challenge){
  if(!b.proof)return {challenge:env.STREAM_TURNSTILE_SITE_KEY}
  const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.STREAM_TURNSTILE_SECRET,response:b.proof,remoteip:ip}),signal:AbortSignal.timeout(4500)})
  const v=await response.json()
  if(!response.ok||!v.success||v.action!=='live'||v.hostname!==new URL(origin).hostname)fail(403,'Viewer verification failed. Please retry.')
 }
 return {ip,member:!!session,level:s.level}
}
export async function playback(req,env,h,cloudflare){
 const b=await h.readJson(req,4096)
 if(!valid(b?.input))fail(400,'Choose a valid channel.')
 const viewer=await authorizeView(req,env,h,b)
 return issueLive(env,h,cloudflare,viewer,b.input)
}
// Frames and playback must use the same approval, audience and hold checks.
export function publicLiveInput(db,input){
 return q(db,`SELECT c.employee_id owner,s.video,s.at FROM creator_stream_channels c
 JOIN creator_stream_access a ON a.employee_id=c.employee_id AND a.status='approved'
 JOIN employees e ON e.id=c.employee_id AND e.status='ACTIVE'
 LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id
 LEFT JOIN shield_inputs s ON s.owner=c.employee_id AND s.input=c.live_input_uid
 WHERE c.live_input_uid=? AND c.status='ready' AND coalesce(p.audience,'Everyone')='Everyone'
 AND NOT EXISTS(SELECT 1 FROM live_hq_policy WHERE owner IN (0,c.employee_id) AND hold<>'')`,input).first()
}
export async function issueLive(env,h,cloudflare,viewer,input,expected){
 const db=env.DB
 const row=await publicLiveInput(db,input)
 if(!row)fail(404,'Channel unavailable.')
 if(viewer.challenge)return viewer
 const now=Date.now()
 let video=row.at>now-70000&&row.video
 if(!video){
  const list=await cloudflare(env,'/stream/live_inputs/'+input+'/videos',{signal:AbortSignal.timeout(3500)},h.httpError)
  video=list.find(v=>v.status?.state==='live-inprogress'&&(!v.liveInput||v.liveInput===input))?.uid
 }
 if(!valid(video)||expected&&video!==expected)fail(409,'Waiting for the broadcast to start.')
 await reserve(db,viewer.member?'member':'guest',now,viewer.member?200:100)
 return {key:await signed(env,video,viewer.ip),video}
}
