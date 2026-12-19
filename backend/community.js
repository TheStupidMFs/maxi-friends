import {entitlement} from './plus.js'
import {installDistrict} from './district.js'
import {installIdeas} from './ideas.js'
import {install as installGather,marketQuote} from './gather.js'
import {ensureMarketSocialTables} from './stream-backend.js'
import {handleMarketDataRoute} from './market-data.js'
import {words} from './shift.js'
import {coins,themes,periods,day,pacific,badges,summary} from '../community/rules.js'
import {circleRoute,circleSchema} from './circles.js'

const setup=new WeakSet()
const tables=[
 'cm_flex(owner INTEGER PRIMARY KEY,theme TEXT,interests TEXT,badge TEXT,feature INTEGER)',
 'cm_opportunities(owner INTEGER PRIMARY KEY,terms TEXT,since INTEGER)',
 'cm_calls(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER,coin TEXT,opening REAL,goal REAL,days INTEGER,created INTEGER,due INTEGER,quoted INTEGER,source TEXT,post INTEGER UNIQUE,closing REAL,checked INTEGER,provider TEXT,result TEXT DEFAULT \'open\',UNIQUE(owner,coin,due))',
 'cm_closes(day TEXT PRIMARY KEY,stamp INTEGER,payload TEXT)',
 ...circleSchema
]
export async function installCommunity(db,h){
 if(setup.has(db))return
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(x=>x.name))
 if(!names.has('cm_calls'))await db.batch([...tables.map(t=>db.prepare('CREATE TABLE IF NOT EXISTS '+t)),
  db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS cm_single ON cm_calls(owner,coin,days) WHERE result='open'"),
  db.prepare('CREATE INDEX IF NOT EXISTS cm_due ON cm_calls(result,due)'),
  db.prepare('CREATE INDEX IF NOT EXISTS cm_history ON cm_calls(owner,created)')])
 if(!names.has('district_projects')||!names.has('shift_profile')||!names.has('maxi_profile_avatars'))await installDistrict(db)
 if(!names.has('br_note'))await installIdeas(db)
 if(!names.has('mf_links'))await installGather(db)
 if(!names.has('maxi_market_watchlists'))await ensureMarketSocialTables(db)
 for(const [name,fn] of [['maxi_notifications',h.ensureNotificationTables],['maxi_jobs',h.ensureJobsTables],['maxi_discovery_profiles',h.ensureDiscoveryTables],['maxi_floor_posts',h.ensureV23Tables]]){
  if(!names.has(name))await fn(db)
 }
 setup.add(db)
}
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const read=async q=>(await q.all()).results
const safeId=n=>{if(!Number.isSafeInteger(+n)||+n<=0)fail(400,'Choose a valid record.');return +n}
const scope=db=>(s,...args)=>args.length?db.prepare(s).bind(...args):db.prepare(s)
const visible="e.status='ACTIVE' AND e.is_public=1"
const accessible=`NOT EXISTS(SELECT 1 FROM world_social b WHERE b.state='block' AND ((b.player=? AND b.peer=e.id) OR (b.peer=? AND b.player=e.id)))`
const avatar="CASE WHEN EXISTS(SELECT 1 FROM maxi_profile_avatars a WHERE a.employee_id=e.id) THEN 'https://maxi-friends-beta.foolyonsol.workers.dev/profile/avatar/public?employeeId='||e.id ELSE e.primary_nft_image END avatar"
const base=`SELECT e.id,e.display_name name,e.app_username handle,e.is_public visible,${avatar},d.headline,d.skills,d.looking_for needs,f.owner custom,f.theme,f.interests,f.badge,f.feature
 FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id LEFT JOIN cm_flex f ON f.owner=e.id`
const split=s=>s?s.split(','):[]
const publicCard=x=>({id:x.id,name:x.name,handle:x.handle,headline:x.headline,avatar:x.avatar,theme:x.theme||themes[0],interests:split(x.interests)})
const projects=`FROM district_projects p JOIN employees a ON a.id=p.sender JOIN employees z ON z.id=p.recipient
 WHERE p.stage='completed' AND p.author_ok=1 AND p.partner_ok=1 AND a.is_public=1 AND z.is_public=1 AND a.status='ACTIVE' AND z.status='ACTIVE'
 AND NOT EXISTS(SELECT 1 FROM world_social b WHERE b.state='block' AND ((b.player=p.sender AND b.peer=p.recipient) OR (b.peer=p.sender AND b.player=p.recipient)))`
async function record(q,id,viewer){
 const member=await q(base+` WHERE e.id=? AND e.status='ACTIVE' AND (e.is_public=1 OR e.id=?) AND ${accessible}`,id,viewer,viewer,viewer).first()
 if(!member)fail(404,'This profile is unavailable.')
 const [work,activity,calls]=await Promise.all([
  read(q(`SELECT p.id,p.title,p.kind ${projects} AND (p.sender=? OR p.recipient=?)
   AND NOT EXISTS(SELECT 1 FROM world_social b WHERE b.state='block' AND
   ((b.player=? AND b.peer IN(p.sender,p.recipient)) OR (b.peer=? AND b.player IN(p.sender,p.recipient))))
   ORDER BY p.id DESC`,id,id,viewer,viewer)),
  q(`SELECT (SELECT COUNT(DISTINCT n.pitch) FROM br_note n JOIN br_pitch p ON p.id=n.pitch JOIN employees e ON e.id=p.owner
     WHERE n.writer=? AND n.writer<>p.owner AND n.hidden=0 AND p.hidden=0 AND ${visible}) feedback,
   (SELECT COUNT(*) FROM br_pitch WHERE owner=? AND hidden=0) pitches,
   (SELECT COUNT(DISTINCT date(created_at)) FROM maxi_floor_posts WHERE employee_id=? AND status='active') days`,id,id,id).first(),
  read(q('SELECT result,coin,days FROM cm_calls WHERE owner=?',id))
 ])
 const stats={...activity,projects:work.length,...summary(calls)}
 const earned=badges(stats)
 return {...publicCard(member),visible:!!member.visible,customized:!!member.custom,stats,earned,badge:earned.includes(member.badge)?member.badge:earned[0]||'',
  feature:work.find(x=>x.id===member.feature)||null,work:viewer===id?work.slice(0,60):[]}
}

function matching(me,person){
 const yours=words(me?.skills||''),theirs=words(person.skills||''),needs=words(me?.needs||''),wanted=words(person.needs||'')
 const reasons=[]
 const overlap=(a,b,why)=>{const m=a.filter(x=>b.includes(x));if(m.length)reasons.push(why+m.slice(0,3).join(', '))}
 overlap(yours,wanted,'They need your skills in ')
 overlap(needs,theirs,'They offer ')
 overlap(split(me?.interests),split(person.interests),'Both watching ')
 overlap(yours,theirs,'Shared skills in ')
 return reasons
}
async function radar(q,id,now){
 const me=id?await q(base+' WHERE e.id=?',id).first():null
 const week=now-7*day
 const list=await read(q(`SELECT x.*,
  (SELECT COUNT(DISTINCT n.pitch) FROM br_note n JOIN br_pitch p ON p.id=n.pitch JOIN employees a ON a.id=p.owner
   WHERE n.writer=x.id AND p.owner<>x.id AND n.created>=? AND n.hidden=0 AND p.hidden=0 AND a.status='ACTIVE' AND a.is_public=1) feedback,
  (SELECT COUNT(*) FROM br_pitch WHERE owner=x.id AND created>=? AND hidden=0) pitches,
  (SELECT COUNT(DISTINCT date(created_at)) FROM maxi_floor_posts WHERE employee_id=x.id AND status='active' AND created_at>=datetime(?/1000,'unixepoch')) days,
  (SELECT COUNT(*) ${projects} AND (p.sender=x.id OR p.recipient=x.id) AND p.created>=?) projects
  FROM (${base} WHERE ${visible} AND ${accessible} ORDER BY e.updated_at DESC LIMIT 300) x`,week,week,week,week,id,id))
 const people=list.map(p=>({...publicCard(p),reasons:matching(me,p),feedback:p.feedback,pitches:p.pitches,days:p.days,projects:p.projects,
  score:Math.min(6,p.feedback)*2+Math.min(3,p.pitches)*3+p.days+Math.min(p.projects,3)*5}))
 return {matches:people.filter(p=>p.id!==id).sort((a,b)=>b.reasons.length-a.reasons.length||b.score-a.score).slice(0,30),
  trending:people.filter(p=>p.score).sort((a,b)=>b.score-a.score||b.projects-a.projects||a.id-b.id).slice(0,12)}
}
async function activity(q,id,now){
 const since=now-day
 const [watch,posts,calls]=await Promise.all([
  read(q(`SELECT w.symbol coin,count(*) n FROM maxi_market_watchlists w JOIN employees e ON e.id=w.employee_id WHERE w.is_public=1 AND ${visible} AND ${accessible} GROUP BY w.symbol`,id,id)),
  read(q(`SELECT p.body,e.id,e.display_name name,p.id post FROM maxi_floor_posts p JOIN employees e ON e.id=p.employee_id
   WHERE ${visible} AND ${accessible} AND p.status='active' AND p.created_at>=datetime(?/1000,'unixepoch') AND instr(p.body,'$')>0 ORDER BY p.id DESC LIMIT 500`,id,id,since)),
  read(q(`SELECT c.coin,COUNT(*) n FROM cm_calls c JOIN employees e ON e.id=c.owner WHERE ${visible} AND ${accessible} AND c.created>=? GROUP BY c.coin`,id,id,since))
 ])
 const map=coins.map(coin=>{
  const mentions=posts.filter(p=>new RegExp('(?:^|[^A-Z0-9_$])\\$'+coin+'(?![A-Z0-9_])','i').test(p.body))
  return {coin,watch:watch.find(x=>x.coin===coin)?.n||0,calls:calls.find(x=>x.coin===coin)?.n||0,posts:mentions.length,
   recent:mentions.slice(0,4).map(p=>({...p,body:p.body.slice(0,135)}))}
 })
 return {map,at:now}
}

async function matchedWork(q,id){
 const pref=await q('SELECT terms FROM cm_opportunities WHERE owner=?',id).first()
 const profile=await q('SELECT skills,headline FROM maxi_discovery_profiles WHERE employee_id=?',id).first()
 const suggested=words([profile?.skills,profile?.headline].join(' ')).slice(0,6)
 const terms=pref?JSON.parse(pref.terms):suggested
 const jobs=await read(q(`SELECT j.id,j.title,j.category,j.project_name project,j.created_at created,j.brief
  FROM maxi_jobs j JOIN employees e ON j.employee_id=e.id WHERE j.status='open' AND j.employee_id<>? AND ${visible} AND ${accessible} ORDER BY j.id DESC LIMIT 300`,id,id,id))
 const matches=jobs.map(({brief,...j})=>({...j,terms:terms.filter(x=>[j.title,j.category,brief,j.project].join(' ').toLowerCase().includes(x))}))
  .filter(j=>j.terms.length).sort((a,b)=>b.terms.length-a.terms.length).slice(0,15)
 return {matches,terms,enabled:!!pref}
}
export async function jobAlerts(db){
 // Insert from eligible, public jobs only. The watermark prevents redelivery even after a read.
 await db.batch([db.prepare(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
  SELECT o.owner,'opportunity','New work match',substr(j.title||' · '||j.project_name,1,160),'job',j.id
  FROM cm_opportunities o JOIN employees me ON me.id=o.owner JOIN maxi_jobs j ON j.id>o.since
  JOIN employees e ON e.id=j.employee_id LEFT JOIN maxi_notification_preferences prefs ON prefs.employee_id=o.owner
  WHERE me.status='ACTIVE' AND ${visible} AND e.id<>o.owner AND j.status='open' AND coalesce(prefs.jobs,1)=1
  AND NOT EXISTS(SELECT 1 FROM world_social b WHERE b.state='block' AND ((b.player=o.owner AND b.peer=e.id) OR (b.peer=o.owner AND b.player=e.id)))
  AND EXISTS(SELECT 1 FROM json_each(o.terms) t WHERE instr(lower(j.title||' '||j.category||' '||j.brief||' '||j.project_name),t.value)>0)`),
  db.prepare('UPDATE cm_opportunities SET since=(SELECT max(id) FROM maxi_jobs) WHERE since<(SELECT max(id) FROM maxi_jobs)')])
}
async function prices(env){
 const url=new URL('https://maxifriends.com/market/assets')
 const data=await handleMarketDataRoute(new Request(url),url,env,{}, {json:x=>x})
 const stamp=Date.parse(data.updatedAt)
 if(!data.success||data.stale||!Number.isFinite(stamp)||stamp<Date.now()-300000||stamp>Date.now()+30000)return null
 const assets=data.assets.filter(a=>coins.includes(a.symbol)&&Number.isFinite(a.priceUsd)&&a.priceUsd>0)
  .map(a=>({coin:a.symbol,price:a.priceUsd,change:a.change24h,source:a.source||data.source}))
 return assets.length?{stamp,assets}:null
}
export async function settleCalls(db,now,tape){
 // No interpolation. A missed observation window remains visible and never counts as a win.
 const q=scope(db)
 if(tape&&tape.stamp<=now&&tape.stamp>=now-300000){
  const ops=tape.assets.filter(a=>coins.includes(a.coin)&&Number.isFinite(a.price)&&a.price>0).map(a=>q(`UPDATE cm_calls SET closing=?,checked=?,provider=?,
   result=CASE WHEN (goal>opening AND ?>=goal) OR (goal<opening AND ?<=goal) THEN 'hit' ELSE 'miss' END
   WHERE coin=? AND result='open' AND due<=? AND due>=?`,a.price,tape.stamp,a.source,a.price,a.price,a.coin,tape.stamp,tape.stamp-3600000))
  if(ops.length)await db.batch(ops)
 }
 await q("UPDATE cm_calls SET result='void' WHERE result='open' AND due<?",now-3600000).run()
}
const hourPT=now=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hourCycle:'h23',hour:'2-digit'}).format(now))
export async function refreshCommunity(env,h){
 const db=env.DB
 await installCommunity(db,h)
 const q=scope(db),now=Date.now(),date=pacific(now)
 await jobAlerts(db).catch(()=>console.error('Work alerts refresh failed'))
 const close=hourPT(now)===18&&!await q('SELECT day FROM cm_closes WHERE day=?',date).first()
 const due=await q("SELECT 1 FROM cm_calls WHERE result='open' AND due<=? LIMIT 1",now).first()
 if(!close&&!due)return
 const tape=await prices(env).catch(()=>null)
 if(due)await settleCalls(db,Date.now(),tape)
 if(close&&tape&&hourPT(tape.stamp)===18&&pacific(tape.stamp)===date){
  await q('INSERT OR IGNORE INTO cm_closes VALUES(?,?,?)',date,tape.stamp,JSON.stringify(tape.assets)).run()
 }
}
async function publish(env,h,req,session,id,b,now){
 const {coin,days}=b,goal=Number(b.goal)
 if(!coins.includes(coin)||!periods.includes(days)||!Number.isFinite(goal)||goal<=0||goal>1e12)fail(400,'Choose a market, positive price and time frame.')
 const q=scope(env.DB)
 if(!await q('SELECT id FROM employees e WHERE id=? AND '+visible,id).first())fail(403,'A public profile is required to publish a call.')
 const floor=b.floor===true
 if(floor&&session.account_type==='builder')fail(403,'Floor posts require a verified holder account.')
 const note=String(b.note||'').trim()
 if(note.length>300||(!floor&&note))fail(400,'Use up to 300 characters on a Floor post.')
 await h.securityRateLimit(req,env,'conviction',8,3600)
 if(floor)await h.securityRateLimit(req,env,'floor-post',12,3600)
 const quote=await marketQuote(env,coin)
 const dir=goal>quote.price?'above':'below'
 if(b.direction!==dir||goal===quote.price)fail(409,'The price moved. Check the direction and target again.')
 const created=Date.now(),due=created+days*day
 const ops=[]
 if(floor){
  const text='Conviction · $'+coin+' · '+(dir==='above'?'≥':'≤')+' $'+goal+' in '+days+'d'+(note?'\n'+note:'')
  ops.push(q("INSERT INTO maxi_floor_posts(employee_id,body,post_type) VALUES(?,?,'update')",id,text))
 }
 // A partial unique index enforces one open call per market and horizon, including rapid double submits.
 ops.push(q(`INSERT INTO cm_calls(owner,coin,opening,goal,days,created,due,quoted,source,post) VALUES(?,?,?,?,?,?,?,?,?,${floor?'(SELECT max(id) FROM maxi_floor_posts)':'NULL'})`,id,coin,quote.price,goal,days,created,due,quote.quoted,quote.provider))
 try{
  const result=await env.DB.batch(ops)
  return {call:result.at(-1).meta.last_row_id}
 }catch(err){
  if(/unique/i.test(err.message))fail(409,'You already have an open call for this market and time frame.')
  throw err
 }
}
async function history(q,id,params){
 const who=params.get('owner'),one=params.get('call'),before=params.get('before'),post=params.get('post')
 const filters=[],values=[]
 for(const [val,clause] of [[who,'c.owner=?'],[one,'c.id=?'],[before,'c.id<?'],[post,'c.post=?']]){
  if(val){filters.push(clause);values.push(safeId(val))}
 }
 const calls=await read(q(`SELECT c.*,e.display_name name,CASE WHEN p.status='active' THEN p.body END body
   FROM cm_calls c JOIN employees e ON e.id=c.owner LEFT JOIN maxi_floor_posts p ON p.id=c.post
   WHERE e.status='ACTIVE' AND (e.is_public=1 OR e.id=?) AND ${accessible} ${filters.length?' AND '+filters.join(' AND '):''}
   ORDER BY c.id DESC LIMIT 21`,id,id,id,...values))
 return {calls:calls.slice(0,20),next:calls.length>20?calls[19].id:null,profile:who?await record(q,+who,id):null}
}
async function closeReport(q,id,now){
 const today=pacific(now)
 if(!await q('SELECT 1 FROM attendance WHERE employee_id=? AND clock_in_date=?',id,today).first())return {locked:true}
 const [tape,watch,work,scene,news,tasks]=await Promise.all([
  q('SELECT * FROM cm_closes WHERE day=?',today).first(),
  read(q('SELECT symbol FROM maxi_market_watchlists WHERE employee_id=?',id)),
  matchedWork(q,id),activity(q,id,now),
  read(q(`SELECT p.id,p.title,e.display_name name FROM br_pitch p JOIN employees e ON e.id=p.owner WHERE ${visible} AND ${accessible} AND p.hidden=0 AND p.changed>=? ORDER BY p.changed DESC LIMIT 5`,id,id,now-day)),
  q('SELECT count(*) n FROM shift_focus WHERE owner=? AND day=? AND done=1',id,today).first()
 ])
 return {today,stamp:tape?.stamp||null,assets:tape?JSON.parse(tape.payload):[],watch:watch.map(x=>x.symbol).filter(c=>coins.includes(c)),
  work:work.matches.slice(0,5),scene:scene.map.filter(x=>x.posts+x.calls>0),news,tasks:tasks.n}
}
async function rewind(q,id,now){
 const end=pacific(now),start=new Date(Date.parse(end)-6*day).toISOString().slice(0,10)
 const totals=await q(`SELECT
  (SELECT COUNT(*) FROM attendance WHERE employee_id=? AND clock_in_date BETWEEN ? AND ?) shifts,
  (SELECT COUNT(*) FROM shift_focus WHERE owner=? AND done=1 AND day BETWEEN ? AND ?) missions,
  (SELECT COUNT(*) FROM mf_links l JOIN employees e ON e.id=iif(l.lo=?,l.hi,l.lo)
    WHERE (l.lo=? OR l.hi=?) AND l.state='accepted' AND l.created>=? AND ${visible} AND ${accessible}) connections,
  (SELECT COUNT(*) FROM maxi_floor_posts WHERE employee_id=? AND status='active' AND created_at>=datetime(?/1000,'unixepoch')) posts,
  (SELECT COUNT(*) FROM br_note n JOIN br_pitch p ON p.id=n.pitch WHERE n.writer=? AND p.owner<>n.writer AND n.hidden=0 AND p.hidden=0 AND n.created>=?) feedback`,
  id,start,end,id,start,end,id,id,id,now-7*day,id,id,id,now-7*day,id,now-7*day).first()
 const calls=await read(q('SELECT coin,days,result FROM cm_calls WHERE owner=? AND created>=?',id,now-7*day))
 return {end,start,totals,calls:summary(calls),profile:await record(q,id,id)}
}
export async function community(request,env,cors,h){
 const url=new URL(request.url),params=url.searchParams,path=url.pathname.slice(11),write=request.method==='POST'
 if(!write&&request.method!=='GET')fail(405,'Unsupported method.')
 const session=await (write?h.requireSession:h.optionalSession)(request,env)
 const id=Number(session?.employee_id||0),db=env.DB,q=scope(db),now=Date.now()
 if(!id&&!['radar','activity','profile','calls'].includes(path))fail(401,'Please sign in.')
 await installCommunity(db,h)
 const ok=data=>h.json({success:true,viewer:id,...data},200,{...cors,'Cache-Control':'private, no-store'})
 if(write)await h.securityRateLimit(request,env,'community-write',60,600)
 const b=write?await h.readJson(request,4096):{}
 if(path==='circles')return ok(await circleRoute({limit:write&&b.action==='create'&&((await entitlement(env,id,true))?.active||(h.ownedNfts&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(session.wallet_address)&&(await h.ownedNfts(session.wallet_address,env.HELIUS_API_KEY)).length))?24:12,db,q,id,write,b,params,now,fail,safeId,read,accessible,visible}))
 if(!write){
  if(path==='radar')return ok(await radar(q,id,now))
  if(path==='activity')return ok(await activity(q,id,now))
  if(path==='profile')return ok({profile:await record(q,safeId(params.get('id')||id),id)})
  if(path==='calls')return ok({...await history(q,id,params),canPost:!!id&&session.account_type!=='builder'})
  if(path==='close')return ok(await closeReport(q,id,now))
  if(path==='rewind')return ok(await rewind(q,id,now))
  if(path==='jobs')return ok(await matchedWork(q,id))
 }else{
  if(path==='calls')return ok(await publish(env,h,request,session,id,b,now))
  if(path==='jobs'){
   if(b.enabled===false)await q('DELETE FROM cm_opportunities WHERE owner=?',id).run()
   else{
    const terms=[...new Set(String(b.terms||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean))]
    if(!terms.length||terms.length>8||terms.some(t=>t.length<2||t.length>40))fail(400,'Choose 1–8 keywords, each 2–40 characters.')
    await q(`INSERT INTO cm_opportunities VALUES(?,?,(SELECT coalesce(max(id),0) FROM maxi_jobs))
     ON CONFLICT(owner) DO UPDATE SET terms=excluded.terms,since=excluded.since`,id,JSON.stringify(terms)).run()
   }
   return ok(await matchedWork(q,id))
  }
  if(path==='profile'){
   const profile=await record(q,id,id)
   const list=[...new Set(Array.isArray(b.interests)?b.interests:[])]
   if(list.length>5||list.some(c=>!coins.includes(c))||!themes.includes(b.theme)||b.badge&&!profile.earned.includes(b.badge)
    ||b.feature&&!profile.work.some(x=>x.id===+b.feature))fail(400,'Check your theme, interests, badge and featured project.')
   await q('INSERT OR REPLACE INTO cm_flex VALUES(?,?,?,?,?)',id,b.theme,list.join(','),b.badge||'',+b.feature||0).run()
   return ok({saved:true})
  }
 }
 fail(404,'Unknown community action.')
}
