// Private operational data. No stream keys, individual audience identities or payment actions.
import {setupShield,shieldState,settings} from './stream-shield.js'
const ready=new WeakSet()
const q=(db,sql,...args)=>db.prepare(sql).bind(...args)
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const period=ms=>new Date(ms).toISOString().slice(0,7)
export async function installLive(db){
 if(ready.has(db))return
 await db.batch([
  "policy(owner INTEGER PRIMARY KEY,minutes INTEGER DEFAULT 0,hold TEXT DEFAULT '',revision INTEGER DEFAULT 0,actor INTEGER)",
  'sample(owner INTEGER PRIMARY KEY,at INTEGER,started INTEGER,viewers INTEGER)',
  'usage(month TEXT,owner INTEGER,first INTEGER,last INTEGER,samples INTEGER,missing INTEGER,minutes INTEGER,PRIMARY KEY(month,owner))',
  'storage(id INTEGER PRIMARY KEY,at INTEGER,used REAL,cap REAL,band INTEGER,since INTEGER)'
 ].map(s=>db.prepare('CREATE TABLE IF NOT EXISTS live_hq_'+s)))
 await setupShield(db)
 ready.add(db)
}
export async function held(db,id){
 await installLive(db)
 return Boolean((await q(db,"SELECT hold FROM live_hq_policy WHERE owner IN (0,?) AND hold<>'' LIMIT 1",id).first())?.hold)
}
export async function storageSample(env,usage,ownerWallet,ensureNotifications){
 const db=env.DB
 await installLive(db)
 const used=usage?.totalStorageMinutes,cap=usage?.totalStorageMinutesLimit
 if(!Number.isFinite(used)||used<0||!Number.isFinite(cap)||cap<=0)return
 const band=[90,80,70].find(n=>used*100>=n*cap)||0
 const at=Date.now()
 const update=q(db,`INSERT INTO live_hq_storage VALUES(1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
 at=excluded.at,used=excluded.used,cap=excluded.cap,band=excluded.band WHERE excluded.at>at`,at,used,cap,band,at)
 if(!band){await update.run();return}
 await ensureNotifications(db)
 // Alert once on crossing into a higher band. Write alert and checkpoint atomically.
 await db.batch([q(db,`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type)
 SELECT id,'team_update',?,?,'profile' FROM employees WHERE status='ACTIVE'
 AND (wallet_address=? OR lower(trim(primary_nft_name)) IN ('stupid mf #0','stupid mf 0','stupidmf#0','stupidmf0'))
 AND NOT EXISTS(SELECT 1 FROM live_hq_storage WHERE band>=? OR at>=?)`,
 'Live storage · '+band+'% threshold',Math.max(0,Math.floor(cap-used))+' minutes free. Open Live controls in MAXI HQ.',ownerWallet,band,at),update])
}
export async function sampleChannel(env,row,videos,stop,minute){
 const db=env.DB,id=row.employee_id,at=minute*60000
 await installLive(db)
 const live=videos?.find(v=>v?.status?.state==='live-inprogress')
 const created=Date.parse(live?.created)
 const started=live?(Number.isFinite(created)&&created>0&&created<=at+60000?created:0):null
 const rule=await q(db,'SELECT * FROM live_hq_policy WHERE owner=?',id).first()
 if(live&&started&&rule?.minutes>0&&!rule.hold&&at-started>=rule.minutes*60000){
  await q(db,"UPDATE live_hq_policy SET hold='limit',revision=revision+1 WHERE owner=? AND revision=?",id,rule.revision).run()
 }
 if(!['blocked','disabled'].includes(row.status)&&await held(db,id)){
  try{await stop(id)}catch{console.warn('Live pause pending')}
 }
 if(!videos)return
 let count=null
 if(live){
  try{
   const res=await fetch('https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com/'+row.live_input_uid+'/views',
     {headers:{Origin:'https://maxifriends.com'},signal:AbortSignal.timeout(2500)})
   const n=res.ok?(await res.json()).liveViewers:null
   if(Number.isSafeInteger(n)&&n>=0)count=n
  }catch{}
 }
 const ops=[q(db,`INSERT INTO live_hq_sample VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET
 at=excluded.at,started=excluded.started,viewers=excluded.viewers WHERE excluded.at>at`,id,at,started,count)]
 if(live)ops.push(q(db,'INSERT OR IGNORE INTO shield_usage VALUES(?,?,?)',at,id,count))
 if(live)ops.push(q(db,`INSERT INTO live_hq_usage VALUES(?,?,?,?,1,?,?) ON CONFLICT(month,owner) DO UPDATE SET
 last=excluded.last,samples=samples+1,missing=missing+excluded.missing,minutes=minutes+excluded.minutes
 WHERE excluded.last>last`,period(at),id,at,at,count===null?1:0,count||0))
 await db.batch(ops)
}
export async function liveHQ(req,env,h,stop){
 const manager=await h.requireManager(req,env),db=env.DB
 await installLive(db)
 const json=data=>h.json({success:true,...data},200,h.cors)
 if(req.method==='POST'){
  await h.securityRateLimit(req,env,'live-hq',40,60)
  const b=await h.readJson(req,2048),id=b?.owner
  if(b?.action==='shield'){await settings(db,b);return json({})}
  if(!Number.isSafeInteger(id)||id<0||b.confirm!==true||!Number.isSafeInteger(b.revision)||
     !['pause','release','limit'].includes(b.action))fail(400,'Confirm a valid Live action.')
  const limit=b.action==='limit'
  if(limit&&(!id||!Number.isInteger(b.minutes)||b.minutes<0||b.minutes>1440))fail(400,'Choose 0–1440 whole minutes.')
  if(id&&!await q(db,'SELECT 1 FROM creator_stream_channels WHERE employee_id=?',id).first())fail(404,'Channel unavailable.')
  await q(db,'INSERT OR IGNORE INTO live_hq_policy(owner) VALUES(?)',id).run()
  const update=await q(db,`UPDATE live_hq_policy SET ${limit?'minutes':'hold'}=?,actor=?,revision=revision+1 WHERE owner=? AND revision=?`,
   limit?b.minutes:b.action==='pause'?'manual':'',manager.employee_id,id,b.revision).run()
  if(!update.meta.changes)fail(409,'Settings changed. Refresh before trying again.')
  // Release never grants access. Normal Studio eligibility checks enable the input.
  let pending=false
  if(b.action==='pause'){
   const {results}=await q(db,"SELECT employee_id FROM creator_stream_channels WHERE (?=0 OR employee_id=?) AND status NOT IN ('disabled','blocked') LIMIT 13",id,id).all()
   const done=await Promise.allSettled(results.slice(0,12).map(r=>stop(r.employee_id)))
   pending=results.length>12||done.some(v=>v.status==='rejected')
  }
  return json({pending})
 }
 if(req.method!=='GET')fail(405,'Use GET or POST.')
 const now=Date.now()
 const storage=await db.prepare('SELECT at,used,cap,band,since FROM live_hq_storage WHERE id=1').first()
 const global=await db.prepare('SELECT hold,revision FROM live_hq_policy WHERE owner=0').first()
 const {results}=await q(db,`SELECT c.employee_id owner,e.display_name name,e.app_username handle,c.status,
 s.at,s.started,s.viewers,g.state protection,g.at checked,p.minutes,p.hold,p.revision,u.samples,u.missing,u.minutes delivered
 FROM creator_stream_channels c JOIN employees e ON e.id=c.employee_id
 LEFT JOIN shield_inputs g ON g.owner=c.employee_id AND g.input=c.live_input_uid
 LEFT JOIN live_hq_sample s ON s.owner=c.employee_id LEFT JOIN live_hq_policy p ON p.owner=c.employee_id
 LEFT JOIN live_hq_usage u ON u.owner=c.employee_id AND u.month=? ORDER BY s.started DESC,e.display_name`,period(now)).all()
 const total=await q(db,'SELECT sum(minutes) delivered,sum(missing) missing FROM live_hq_usage WHERE month=?',period(now)).first()
 return json({now,storage,global,channels:results,total,shield:await shieldState(env,now)})
}
