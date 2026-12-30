import {earnsBucks} from './buck-eligibility.js'
// Every award is derived from server records. No client-supplied owner, time or amount.
const friendsReady=new WeakSet()
export async function friendsInstall(db){
 if(friendsReady.has(db))return
 await db.batch([
  'CREATE TABLE IF NOT EXISTS friends_points(owner INTEGER,day TEXT,kind TEXT,xp INTEGER,at INTEGER,receipt TEXT,PRIMARY KEY(owner,day,kind))',
  'CREATE TABLE IF NOT EXISTS friends_live(owner INTEGER PRIMARY KEY,start INTEGER,last INTEGER,ticks INTEGER,audience INTEGER)',
  'CREATE TABLE IF NOT EXISTS shift_ledger(owner INTEGER,entry TEXT,amount INTEGER,day TEXT,created INTEGER,PRIMARY KEY(owner,entry))'
 ].map(s=>db.prepare(s)))
 friendsReady.add(db)
}
export async function friendsGrant(db,id,day,events,eligible){
 if(!events.length)return
 const at=Date.now(),ops=[],receipt=crypto.randomUUID()
 for(const [key,amount] of events){
  const entry='activity/'+day+'/'+key
  ops.push(db.prepare('INSERT OR IGNORE INTO friends_points VALUES(?,?,?,?,?,?)').bind(id,day,key,amount,at,receipt))
  // A later request can't redeem a prior free event, even after an upgrade.
  if(eligible)ops.push(db.prepare(`INSERT OR IGNORE INTO shift_ledger(owner,entry,amount,day,created)
   SELECT ?,?,MIN(?,200-COALESCE(SUM(amount),0)),?,? FROM shift_ledger
   WHERE owner=? AND day=? AND entry LIKE 'activity/%' HAVING EXISTS(SELECT 1 FROM friends_points WHERE owner=? AND day=? AND kind=? AND receipt=?) AND COALESCE(SUM(amount),0)<200`).bind(id,entry,amount,day,at,id,day,id,day,key,receipt))
 }
 return await db.batch(ops)
}
export async function friendsTeams(db,id,link){
 await friendsInstall(db)
 const rows=(await db.prepare(`SELECT c.id,c.asset,c.applicant owner,e.display_name name,h.symbol,h.mission,
  CASE WHEN json_valid(c.profile) THEN json_extract(c.profile,'$.bio') END bio,
  CASE WHEN json_valid(c.profile) THEN json_array_length(c.profile,'$.jobs') END openings,
  EXISTS(SELECT 1 FROM studio_members WHERE hub=c.id AND member=?) joined,
  (SELECT COUNT(*) FROM studio_members WHERE hub=c.id) size,
  (SELECT COUNT(*) FROM studio_entries WHERE hub=c.id AND closed=0 AND created>?) recent
  FROM token_claims c JOIN employees e ON e.id=c.applicant LEFT JOIN studio_hubs h ON c.id=h.hub
  WHERE c.state='approved' AND c.asset NOT LIKE 'sandbox:%' AND e.is_public=1 AND e.status='ACTIVE'
  ORDER BY joined DESC,recent DESC,size DESC,c.id DESC LIMIT 100`).bind(id||0,Date.now()-604800000).all()).results
 const leaders=(await db.prepare(`SELECT m.hub,m.member,e.display_name name,COALESCE(SUM(p.xp),0) xp,
  SUM(CASE WHEN p.at>=? THEN p.xp ELSE 0 END) week FROM studio_members m JOIN employees e ON e.id=m.member
  LEFT JOIN friends_points p ON p.owner=m.member AND p.at>=m.created
  WHERE m.visible=1 AND e.is_public=1 AND e.status='ACTIVE' GROUP BY m.hub,m.member ORDER BY xp DESC LIMIT 1000`).bind(Date.now()-604800000).all()).results
 return rows.map(r=>({...r,url:link(r.asset),leaders:leaders.filter(l=>l.hub===r.id).slice(0,50)}))
}
export async function friendsActivity(env,id,day,eligible,checkPodcast=false){
 const db=env.DB
 await friendsInstall(db)
 const start=Date.parse(day+'T08:00:00Z')-(Number(new Date(day+'T08:00:00Z').toLocaleString('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',hourCycle:'h23'}))*3600000)
 const checks=[
  ['post','Share an original post of 30+ characters','/',"SELECT 1 FROM maxi_floor_posts WHERE employee_id=?1 AND created_at>=datetime(?2/1000,'unixepoch') AND status='active' AND length(trim(body))>=30 LIMIT 1"],
  ['reply','Reply to another creator in 25+ characters','/',"SELECT 1 FROM mf_floor_replies r JOIN maxi_floor_posts p ON p.id=r.post_id WHERE r.employee_id=?1 AND p.employee_id<>?1 AND p.status='active' AND r.created_at>=datetime(?2/1000,'unixepoch') AND length(trim(r.body))>=25 LIMIT 1"],
  ['conversation','Get a reply from another member','/',"SELECT 1 FROM maxi_floor_posts p JOIN mf_floor_replies r ON p.id=r.post_id WHERE p.employee_id=?1 AND r.employee_id<>?1 AND p.status='active' AND r.created_at>=datetime(?2/1000,'unixepoch') LIMIT 1"],
  ['connect','Make a mutual handshake','/district/',"SELECT 1 FROM mf_links WHERE (lo=?1 OR hi=?1) AND state='accepted' AND created>=?2 LIMIT 1"]
 ]
 const omit=(Number(day.replaceAll('-',''))+id)%checks.length
 const tasks=checks.filter((_,i)=>i!==omit)
 const results=await db.batch(tasks.map(t=>db.prepare(t[3]).bind(id,start)))
 const earned=(await db.prepare('SELECT kind FROM friends_points WHERE owner=? AND day=?').bind(id,day).all()).results.map(r=>r.kind)
 const awards=tasks.flatMap(([key],i)=>results[i].results.length?[[key,[10,15,20][i]]]:[])
 const done=key=>earned.includes(key)||awards.some(a=>a[0]===key)
 if(tasks.every(([k])=>done(k)))awards.push(['daily',25])
 const startHour=8+(id+Number(day.replaceAll('-',''))*7)%11
 const flashStart=start+startHour*3600000,flashEnd=flashStart+7200000
 const live=Date.now()>=flashStart&&Date.now()<flashEnd
 const [key,label,url,sql]=checks[omit]
 if(Date.now()>=flashStart&&!done('flash')&&await db.prepare(sql.replace(' LIMIT 1',key==='connect'?' AND created<?3 LIMIT 1':" AND "+(key==='post'?'':'r.')+"created_at<datetime(?3/1000,'unixepoch') LIMIT 1")).bind(id,flashStart,flashEnd).first())awards.push(['flash',30])
 if(await db.prepare(checks[0][3]).bind(id,start).first())awards.push(['original',5])
 const weekStart=new Date(day+'T12:00:00Z')
 weekStart.setUTCDate(weekStart.getUTCDate()-(weekStart.getUTCDay()+6)%7)
 const week=weekStart.toISOString().slice(0,10)
 const completed=(await db.prepare("SELECT day FROM friends_points WHERE owner=? AND kind='daily' AND day>=?").bind(id,week).all()).results.map(r=>r.day)
 const progress=new Set([...completed,...(done('daily')?[day]:[])]).size
 if(progress===4&&done('daily')&&(!completed.includes(day)||completed.length===4))awards.push(['weekly',100])
 if(checkPodcast&&!earned.includes('podcast')&&env.WORLD)try{
  const room=env.WORLD.get(env.WORLD.idFromName('podcast-v1:'+id))
  const res=await room.fetch('https://internal/podcast',{method:'POST',body:'{"action":"usage"}'})
  const info=await res.json()
  if(info.completedAt>=start&&info.completedAt<=Date.now()&&info.completedAt<start+25*3600000)awards.push(['podcast',50])
 }catch{}
 const missing=awards.filter(a=>!earned.includes(a[0]))
 if(missing.length)await friendsGrant(db,id,day,missing,await eligible())
 const totals=await db.prepare(`SELECT COALESCE(SUM(xp),0) xp,(SELECT COALESCE(SUM(amount),0) FROM shift_ledger WHERE owner=?1 AND day=?2 AND entry LIKE 'activity/%') bucks FROM friends_points WHERE owner=?1`).bind(id,day).first()
 return {...totals,day,progress,flash:live?{label,url,until:flashEnd,done:done('flash')}:null,tasks:tasks.map(([key,label,url],i)=>({key,label,url,xp:[10,15,20][i],done:earned.includes(key)||awards.some(a=>a[0]===key)}))}
}
export async function friendsLive(db,id,started,at,count,day,eligible){
 await friendsInstall(db)
 if(started){
  await db.prepare(`INSERT INTO friends_live VALUES(?,?,?,1,?) ON CONFLICT(owner) DO UPDATE SET
   start=excluded.start,last=excluded.last,ticks=CASE WHEN start=excluded.start THEN ticks+1 ELSE 1 END,
   audience=CASE WHEN start=excluded.start THEN audience+excluded.audience ELSE excluded.audience END WHERE last<excluded.last`).bind(id,started,at,+(count>0)).run()
  return
 }
 const prev=await db.prepare('SELECT * FROM friends_live WHERE owner=? AND last<?').bind(id,at).first()
 if(!prev)return
 // Launch migration: the minute meter shipped at 03:13:04 UTC during a public
 // broadcast. Only bridge the pre-launch interval for a continuous input
 // already sampled at rollout. Preserve raw ticks, viewer checks and caps.
 const rollout=Date.UTC(2026,11,23,3,13)
 const firstPossible=prev.last-(prev.ticks-1)*60000
 const bridgesLaunch=prev.start>=rollout-86400000&&prev.start<rollout&&
  prev.last>=rollout&&prev.last<rollout+86400000&&firstPossible>=rollout&&firstPossible<=rollout+120000
 const qualifying=prev.ticks+(bridgesLaunch?Math.floor((rollout-prev.start)/60000):0)
 if(qualifying>=30&&prev.audience>=5&&at-prev.last<=300000){
  await friendsGrant(db,id,day,[['stream',qualifying>=60?100:50]],await eligible())
 }
 await db.prepare('DELETE FROM friends_live WHERE owner=? AND last=?').bind(id,prev.last).run()
}
export async function friendsSample(env,row,videos,m,day,owned,plus){
 if(!Array.isArray(videos))return
 const db=env.DB,id=row.employee_id
 if(row.approval!=='approved'||['blocked','disabled','restricted'].includes(row.status)||row.audience&&row.audience!=='Everyone')return
 const sample=await db.prepare('SELECT started,viewers FROM live_hq_sample WHERE owner=? AND at=?').bind(id,m*60000).first()
 if(!sample||sample.started===0)return
 await friendsLive(db,id,sample.started,m*60000,sample.viewers,day,async()=>{
  const user=await db.prepare("SELECT wallet_address FROM employees WHERE id=? AND status='ACTIVE'").bind(id).first()
  if(!user)return false
  return earnsBucks(env,id,user.wallet_address,owned,plus)
 })
}
