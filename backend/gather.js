import {roomApi} from './team-rooms.js'
import {memberAccess} from './member-access.js'
import {pulse} from './pulse.js'
import {handleMarketDataRoute} from './market-data.js'
import {ensureMarketSocialTables,ensureTables} from './stream-backend.js'

const majors='BTC ETH SOL BNB USDC USDT XRP DOGE ADA AVAX LINK DOT'.split(' ')
const modes=['Watching charts','Building','Looking for work','Hiring','Creating','Hanging out','Streaming']
const numeric=value=>Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):0
const validKey=k=>majors.includes(k)||/^[a-z0-9-]{1,32}:[A-Za-z0-9._-]{2,120}$/.test(k)
const people="e.status='ACTIVE' AND e.is_public=1"
const person="e.id,e.display_name name,e.app_username handle,CASE WHEN a.employee_id IS NOT NULL THEN 'https://maxi-friends-beta.foolyonsol.workers.dev/profile/avatar/public?employeeId='||e.id ELSE e.primary_nft_image END avatar"
const avatar='LEFT JOIN maxi_profile_avatars a ON a.employee_id=e.id'
const creator=`FROM creator_stream_channels c JOIN creator_stream_access z ON z.employee_id=c.employee_id AND z.status='approved'
 JOIN employees e ON e.id=c.employee_id LEFT JOIN creator_stream_profiles f ON f.employee_id=c.employee_id
 LEFT JOIN mf_calls g ON g.owner=c.employee_id WHERE ${people} AND c.status NOT IN ('blocked','restricted','disabled') AND COALESCE(f.audience,'Everyone')='Everyone'`
const schema=[
 'mf_reactions(post INTEGER,owner INTEGER,kind TEXT,choice TEXT,asset TEXT,changed INTEGER,PRIMARY KEY(post,owner,kind))',
 'mf_here(owner INTEGER PRIMARY KEY,asset TEXT,until_at INTEGER)',
 'mf_available(owner INTEGER PRIMARY KEY,mode TEXT,until_at INTEGER)',
 'mf_activity(asset TEXT,hour INTEGER,owner INTEGER,kind TEXT,PRIMARY KEY(asset,hour,owner,kind))',
 'mf_labels(asset TEXT PRIMARY KEY,label TEXT)',
 'world_social(player INTEGER,peer INTEGER,state TEXT,PRIMARY KEY(player,peer))',
 'mf_hellos(sender INTEGER,recipient INTEGER,created INTEGER,PRIMARY KEY(sender,recipient))',
 'mf_links(lo INTEGER,hi INTEGER,sender INTEGER,state TEXT,context TEXT,created INTEGER,PRIMARY KEY(lo,hi))',
 'mf_credits(owner INTEGER,asset TEXT,via INTEGER,created INTEGER,PRIMARY KEY(owner,asset))',
 'mf_cards(post INTEGER PRIMARY KEY,asset TEXT,kind TEXT,created INTEGER,price REAL,quoted INTEGER,provider TEXT,goal REAL,direction TEXT,due INTEGER,sealed TEXT,opened INTEGER,closing REAL,checked INTEGER DEFAULT 0,closed INTEGER DEFAULT 0)',
 'mf_notes(post INTEGER,owner INTEGER,body TEXT,PRIMARY KEY(post,owner))',
 'mf_public_credit(owner INTEGER,asset TEXT,PRIMARY KEY(owner,asset))',
 'mf_joins(post INTEGER,owner INTEGER,created INTEGER,PRIMARY KEY(post,owner))',
 'mf_calls(owner INTEGER PRIMARY KEY,minimum INTEGER,alerted INTEGER DEFAULT 0)',
 'mf_votes(owner INTEGER,fan INTEGER,created INTEGER,PRIMARY KEY(owner,fan))'
]
// Chart attendance is opt-in. Recompute posts and public stars so deletions,
 // hidden stars and moderation take effect immediately on the next read.
const activity=`WITH majors(k) AS (VALUES ${majors.map(k=>"('"+k+"')").join(',')}), activity(asset,hour,owner) AS (
 SELECT k,CAST(strftime('%s',p.created_at)/3600 AS INTEGER),p.employee_id FROM maxi_floor_posts p JOIN majors
 ON UPPER(' '||p.body||' ') GLOB '*[^A-Z0-9_$]$'||k||'[^A-Z0-9_]*'
 WHERE p.status='active' AND p.created_at>datetime(?1*3600,'unixepoch') AND NOT EXISTS(SELECT 1 FROM mf_cards WHERE post=p.id)
 UNION ALL
 SELECT asset,hour,owner FROM mf_activity WHERE hour>?1 AND kind='view'
 UNION ALL SELECT w.symbol,CAST(strftime('%s',w.created_at)/3600 AS INTEGER),w.employee_id FROM maxi_market_watchlists w
 WHERE w.is_public=1 AND w.created_at>datetime(?1*3600,'unixepoch')
 UNION ALL SELECT t.asset,CAST(t.created/3600000 AS INTEGER),p.employee_id FROM mf_cards t
 JOIN maxi_floor_posts p ON p.id=t.post WHERE p.status='active' AND t.created>?1*3600000
)`
const ready=new WeakSet()
export async function install(db){
 if(ready.has(db))return
 await db.batch([...schema.map(s=>db.prepare('CREATE TABLE IF NOT EXISTS '+s)),
 ...['mf_activity(hour,asset)','mf_cards(asset,created)','mf_links(hi,state)','mf_credits(via)','mf_here(until_at)','mf_available(until_at)','mf_joins(owner,created)','mf_reactions(kind,changed)'].map((t,i)=>db.prepare('CREATE INDEX IF NOT EXISTS mf_gather_'+i+' ON '+t))])
 ready.add(db)
}
const prepared=new WeakSet()
async function socialTables(db){
 if(prepared.has(db))return
 try{
  await db.prepare('SELECT asset_symbol, is_public FROM maxi_market_watchlists LIMIT 1').first()
  await db.prepare('SELECT starts_at FROM mf_show_times LIMIT 1').first()
 }catch{
  await ensureMarketSocialTables(db)
  await ensureTables(db)
 }
 prepared.add(db)
}
const sql=db=>(q,...args)=>args.length?db.prepare(q).bind(...args):db.prepare(q)
const rows=async stmt=>(await stmt.all()).results
const error=(status,msg)=>{throw Object.assign(Error(msg),{status})}
export async function marketQuote(env,key){
 if(!validKey(key))error(400,'Choose an asset.')
 const u=new URL('https://maxifriends.com/market/'+(key.includes(':')?'search?q='+encodeURIComponent(key.split(':')[1]):'assets'))
 const data=await handleMarketDataRoute(new Request(u),u,env,{}, {json:x=>x})
 const a=data.assets?.find(x=>(x.assetKey||x.symbol)===key)
 const at=Date.parse(data.updatedAt)
 if(!a||!data.success||data.stale||!Number.isFinite(at)||Date.now()-at>300000||at>Date.now()+30000||!Number.isFinite(a.priceUsd)||a.priceUsd<=0)
   error(409,'A fresh quote is unavailable. Try again in a few minutes.')
 return {price:a.priceUsd,provider:a.source||data.source,quoted:at,label:a.symbol}
}
const active="p.status='active' AND e.status='ACTIVE'"
const cardBase=' FROM mf_cards t JOIN maxi_floor_posts p ON p.id=t.post JOIN employees e ON e.id=p.employee_id '
const alert=(q,id,title,body,type,target)=>q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
 SELECT ?,'gather',?,?,?,? WHERE COALESCE((SELECT messages FROM maxi_notification_preferences WHERE employee_id=?),1)=1`,id,title,body,type,target,id)
const cardFields=`t.post,t.asset,t.kind,t.created,t.price,t.quoted,t.provider,t.goal,t.direction,t.due,t.opened,t.closing,t.closed,(SELECT COUNT(*) FROM mf_notes WHERE post=t.post) contributions,
 EXISTS(SELECT 1 FROM mf_notes WHERE post=t.post AND owner=? ) contributed,p.body,p.employee_id author,e.display_name name,
 (SELECT COUNT(*) FROM mf_joins WHERE post=t.post) total,
 EXISTS(SELECT 1 FROM mf_joins WHERE post=t.post AND owner=?) joined`
// Use an atomic batch to notify all current RSVPs and reveal the message exactly once.
// Never unlock from a stale sample, a similarly named contract or a browser price.
export async function settle(db,now,lookup){
 const q=sql(db)
 const due=await rows(q(`SELECT t.*,p.employee_id author ${cardBase} WHERE ${active} AND t.opened IS NULL AND t.closed=0 AND
 (t.due<=? OR t.goal IS NOT NULL) ORDER BY t.checked,t.post LIMIT 24`,now))
 const quotes=new Map()
 for(const c of due){
  let quote=null
  if(c.goal){
   if(!quotes.has(c.asset)){
    if(quotes.size>=5)continue
    quotes.set(c.asset,await lookup(c.asset).catch(()=>null))
   }
   quote=quotes.get(c.asset)
   if(!quote||!(quote.price>0)||quote.quoted<=c.quoted||quote.quoted<now-300000||quote.quoted>now+30000||
      !(c.direction==='above'?quote.price>=c.goal:quote.price<=c.goal)){
    await q('UPDATE mf_cards SET checked=? WHERE post=?',now,c.post).run()
    continue
   }
  }
  const title=c.kind==='capsule'?'A time capsule opened':'Meet Me At is happening'
  const body='Open Pulse / My activity to join the conversation.'
  await db.batch([
   q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
     SELECT j.owner,'gather',?,?,'post',? FROM mf_joins j LEFT JOIN maxi_notification_preferences n ON n.employee_id=j.owner
     WHERE j.post=? AND COALESCE(n.calendar,1)=1 AND EXISTS (SELECT 1 ${cardBase} WHERE t.post=j.post AND t.opened IS NULL AND t.closed=0 AND ${active})`,title,body,c.post,c.post),
   q(`UPDATE maxi_floor_posts SET body=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active'
     AND EXISTS (SELECT 1 FROM mf_cards WHERE post=? AND closed=0 AND opened IS NULL AND kind='capsule')`,'Time capsule · '+c.asset+'\n'+c.sealed,c.post,c.post),
   q(`INSERT INTO mf_floor_replies(post_id,employee_id,body)
     SELECT n.post,n.owner,n.body FROM mf_notes n JOIN employees e ON e.id=n.owner JOIN mf_cards t ON t.post=n.post
     JOIN maxi_floor_posts p ON p.id=n.post WHERE n.post=? AND t.kind='capsule' AND t.opened IS NULL AND t.closed=0 AND e.status='ACTIVE' AND p.status='active'`,c.post),
   q(`DELETE FROM mf_notes WHERE post=?`,c.post),
   q(`UPDATE mf_cards SET opened=?,closing=?,sealed=NULL WHERE post=? AND opened IS NULL AND closed=0 AND EXISTS(SELECT 1 FROM maxi_floor_posts WHERE id=? AND status='active')`,now,quote?.price??null,c.post,c.post)
  ])
 }
}
export async function runGather(env,h){
 const db=env.DB,now=Date.now(),q=sql(db)
 await install(db)
 await h.ensureNotificationTables(db)
 await db.batch([q('DELETE FROM mf_here WHERE until_at<=?',now),q('DELETE FROM mf_available WHERE until_at<=?',now),
  q('DELETE FROM mf_activity WHERE hour<?',Math.floor(now/3600000)-48),
  q("DELETE FROM mf_notes WHERE post IN (SELECT id FROM maxi_floor_posts WHERE status='deleted')"),
  q("UPDATE mf_cards SET sealed=NULL WHERE sealed IS NOT NULL AND post IN (SELECT id FROM maxi_floor_posts WHERE status='deleted')"),
  q('DELETE FROM mf_votes WHERE created<=?',now-86400000),
  q('UPDATE mf_calls SET alerted=0 WHERE alerted>0 AND alerted<=?',now-86400000)])
 await settle(db,now,k=>marketQuote(env,k))
}
export async function gather(request,url,env,cors,h){
 const db=env.DB,q=sql(db),now=Date.now(),hour=Math.floor(now/3600000)
 const path=url.pathname.slice('/gather/'.length),write=request.method==='POST'
 if(!write&&request.method!=='GET')error(405,'Method unavailable.')
 const me=await (write?h.requireSession:h.optionalSession)(request,env)
 const id=Number(me?.employee_id||0)
 const b=write?await h.readJson(request,4096):Object.fromEntries(url.searchParams)
 const key=String(b.asset||''),to=numeric(b.target),post=numeric(b.post)
 const send=obj=>h.json({success:true,viewer:id,...obj},200,{...cors,'Cache-Control':'private, no-store'})
 await install(db)
 if(path==='rooms')return roomApi({db,q,id,b,write,now,send,error,pass:display=>memberAccess(env,me,h,{display}),limit:(key,n)=>h.securityRateLimit(request,env,'rooms-'+key,n,60)})
 if(path==='reactions'||path==='outlook'&&!write){
  if(write)await h.securityRateLimit(request,env,'floor-reactions',60,60)
  return pulse({q,id,b,write,path,now,post,send,error,majors})
 }
 if(write){
  await h.securityRateLimit(request,env,path==='here'?'chart-presence':'gather',path==='here'?90:45,600)
  await h.ensureNotificationTables(db)
 }
 const checkKey=()=>{if(!validKey(key))error(400,'Choose a supported coin or contract.')}
 const record=async kind=>{
  checkKey()
  if(!await q('SELECT 1 FROM mf_labels WHERE asset=?',key).first()){
   const label=key.includes(':')?(await marketQuote(env,key)).label:key
   await q('INSERT OR IGNORE INTO mf_labels VALUES (?,?)',key,label).run()
  }
  if(kind!=='view')return q('SELECT 1')
  return q('INSERT OR IGNORE INTO mf_activity VALUES (?,?,?,?)',key,hour,id,kind)
 }
 const getPerson=async target=>{
  const row=await q(`SELECT ${person} FROM employees e ${avatar} WHERE e.id=? AND ${people}`,target).first()
  if(!row)error(404,'This public profile is unavailable.')
  return row
 }
 const cards=(where,...args)=>rows(q(`SELECT ${cardFields} ${cardBase} WHERE ${active} AND (${where}) ORDER BY t.created DESC LIMIT 40`,id,id,...args))
 if(write&&path==='here'){
  if(b.leave===true)await q('DELETE FROM mf_here WHERE owner=? AND asset=?',id,key).run()
  else {
   await getPerson(id)
   await db.batch([await record('view'),q('INSERT OR REPLACE INTO mf_here VALUES(?,?,?)',id,key,now+75000)])
  }
  return send({})
 }
 if(write&&path==='available'){
  if(b.mode==='')await q('DELETE FROM mf_available WHERE owner=?',id).run()
  else{
   if(!modes.includes(b.mode))error(400,'Choose an activity.')
   await getPerson(id)
   await q('INSERT OR REPLACE INTO mf_available VALUES(?,?,?)',id,b.mode,now+10800000).run()
  }
  return send({})
 }
 if(!write&&['room','pulse','mine'].includes(path))await socialTables(db)
 if(!write&&path==='room'){
  checkKey()
  const [here,history,list,credit,lineage]=await Promise.all([
   rows(q(`SELECT ${person},COUNT(*) OVER() total FROM mf_here v JOIN employees e ON e.id=v.owner ${avatar} WHERE v.asset=? AND v.until_at>? AND ${people} ORDER BY v.until_at DESC LIMIT 60`,key,now)),
   rows(q(`${activity} SELECT hour,COUNT(DISTINCT owner) total FROM activity v JOIN employees e ON e.id=v.owner WHERE asset=?2 AND hour>?1 AND ${people} GROUP BY hour ORDER BY hour`,hour-24,key)),
   cards('t.asset=?',key),
   q('SELECT via FROM mf_credits WHERE owner=? AND asset=?',id,key).first(),
   rows(q(`SELECT c.via,c.owner,e.display_name recipient,b.display_name source FROM mf_public_credit s
    JOIN mf_credits c ON s.owner=c.owner AND s.asset=c.asset JOIN employees e ON e.id=c.owner JOIN employees b ON b.id=c.via
    WHERE c.asset=? AND ${people} AND b.status='ACTIVE' AND b.is_public=1 ORDER BY c.created DESC LIMIT 30`,key))
  ])
  return send({here,lineage,history,hour,cards:list,credit:credit?.via||null,canPublish:!!id&&me.account_type!=='builder'})
 }
 if(!write&&path==='pulse'){
  const [available,hot,list]=await Promise.all([
   rows(q(`SELECT ${person},v.mode,v.until_at FROM mf_available v JOIN employees e ON e.id=v.owner ${avatar} WHERE v.until_at>? AND ${people} ORDER BY v.until_at DESC LIMIT 80`,now)),
   rows(q(`${activity} SELECT v.asset,COALESCE(l.label,v.asset) label,COUNT(DISTINCT owner) total FROM activity v LEFT JOIN mf_labels l ON v.asset=l.asset JOIN employees e ON e.id=v.owner WHERE hour>?1 AND ${people} GROUP BY v.asset ORDER BY total DESC,MAX(hour) DESC LIMIT 8`,hour-24)),
   cards("t.closed=0 AND (t.created>? OR t.opened>? OR (t.opened IS NULL AND (t.due IS NOT NULL OR t.goal IS NOT NULL OR t.direction='manual')))",now-604800000,now-86400000)
  ])
  return send({available,hot,cards:list,modes})
 }
 if(write&&path==='credit'){
  checkKey()
  if(!to)await db.batch([q('DELETE FROM mf_credits WHERE owner=? AND asset=?',id,key),q('DELETE FROM mf_public_credit WHERE owner=? AND asset=?',id,key)])
  else{
   if(to===id)error(400,'Choose someone else.')
   await getPerson(to)
   if(b.share===true)await getPerson(id)
   await db.batch([await record('credit'),q('INSERT OR IGNORE INTO mf_credits VALUES(?,?,?,?)',id,key,to,now),
    ...(b.share===true?[q('INSERT OR IGNORE INTO mf_public_credit VALUES(?,?)',id,key)]:[])])
  }
  return send({})
 }
 const blocked=peer=>q("SELECT 1 FROM world_social WHERE state='block' AND ((player=? AND peer=?) OR (player=? AND peer=?))",id,peer,peer,id).first()
 if(!write&&path==='person'){
  const who=to||id
  if(!who)error(400,'Select a profile.')
  if(id&&who!==id&&await blocked(who))error(403,'Handshake unavailable.')
  if(who!==id)await getPerson(who)
  const link=await q('SELECT sender,state,context,created FROM mf_links WHERE lo=? AND hi=?',Math.min(who,id),Math.max(who,id)).first()
  const credits=await rows(q('SELECT c.asset,l.label,COUNT(*) total FROM mf_credits c JOIN mf_labels l ON l.asset=c.asset JOIN employees e ON e.id=c.owner WHERE c.via=? AND e.status=\'ACTIVE\' GROUP BY c.asset ORDER BY total DESC LIMIT 8',who))
  const mutual=await q(`SELECT COUNT(*) n FROM (SELECT iif(lo=?,hi,lo) friend FROM mf_links WHERE (lo=? OR hi=?) AND state='accepted' INTERSECT SELECT iif(lo=?,hi,lo) FROM mf_links WHERE (lo=? OR hi=?) AND state='accepted')`,id,id,id,who,who,who).first()
  const work=link?.state==='accepted'?await q(`SELECT COUNT(DISTINCT j.id) total FROM maxi_job_applications a JOIN maxi_jobs j ON j.id=a.job_id
   WHERE a.status IN ('completed','paid','verified_paid') AND ((a.employee_id=? AND j.employee_id=?) OR (a.employee_id=? AND j.employee_id=?))`,id,who,who,id).first():null
  return send({completed:work?.total||0,link:link?.state==='declined'?null:(link??null),credits,mutual:who===id?0:mutual.n,cards:await cards('p.employee_id=?',who)})
 }
 const allowedLink="NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND ((w.player=l.lo AND w.peer=l.hi) OR (w.player=l.hi AND w.peer=l.lo)))"
 if(!write&&path==='handshakes'){
  if(!id)error(401,'Sign in to see your handshakes.')
  const links=await rows(q(`SELECT ${person},l.sender,l.context,l.created,l.state,
    incoming.created received,outgoing.created sent
    FROM mf_links l JOIN employees e ON e.id=iif(l.lo=?,l.hi,l.lo) ${avatar}
    LEFT JOIN mf_hellos incoming ON incoming.sender=e.id AND incoming.recipient=? AND incoming.created>=l.created
    LEFT JOIN mf_hellos outgoing ON outgoing.sender=? AND outgoing.recipient=e.id AND outgoing.created>=l.created
    WHERE (l.lo=? OR l.hi=?) AND ${people} AND ${allowedLink} AND l.state IN ('pending','accepted')
    ORDER BY (l.state='pending' AND l.sender<>?) DESC,max(l.created,coalesce(incoming.created,0),coalesce(outgoing.created,0)) DESC LIMIT 500`,id,id,id,id,id,id))
  return send({links,now})
 }
 if(write&&path==='handshake'){
  if(!to||to===id)error(400,'Select another Maxi.')
  await getPerson(to)
  await getPerson(id)
  const lo=Math.min(to,id),hi=Math.max(to,id)
  const action=b.action
  if(action!=='remove'&&await blocked(to))error(403,'Handshake unavailable.')
  const previous=await q('SELECT * FROM mf_links WHERE lo=? AND hi=?',lo,hi).first()
  if(action==='send'){
   if(previous?.state==='declined'&&previous.created>now-604800000)error(409,'Please wait a week before reconnecting.')
   if(previous&&previous.state!=='declined')error(409,'A handshake already exists.')
   const source=['Floor','Live','Teams','Work','Markets','Network','Profile','HQ'].includes(b.context)?b.context:'Floor'
   const reason=['Let’s collaborate','Podcast invitation','I want to hire you','Sponsorship inquiry','Build a project','Respect your work','Welcome aboard','Great post','GM'].includes(b.reason)?b.reason:''
   const context=reason?source+' · '+reason:source
   await h.securityRateLimit(request,env,'handshake',12,3600)
   const r=await q("INSERT INTO mf_links VALUES(?,?,?,'pending',?,?) ON CONFLICT(lo,hi) DO UPDATE SET state='pending',sender=excluded.sender,context=excluded.context,created=excluded.created WHERE state='declined' AND created<=?",lo,hi,id,context,now,now-604800000).run()
   if(!r.meta.changes)error(409,'Request unavailable.')
   await alert(q,to,'New handshake','Open Handshakes to respond.','person',id).run()
  }else if(['accept','decline'].includes(action)){
   const r=await q("UPDATE mf_links SET state=?,created=? WHERE lo=? AND hi=? AND state='pending' AND sender=?",action==='accept'?'accepted':'declined',now,lo,hi,to).run()
   if(!r.meta.changes)error(409,'Request unavailable.')
   if(action==='accept')await alert(q,to,'Handshake accepted','See your new connection in Handshakes.','person',id).run()
  }else if(action==='hello'){
   if(previous?.state!=='accepted')error(409,'Connect first to say hi.')
   await h.securityRateLimit(request,env,'handshake-hello',12,3600)
   const r=await q(`INSERT INTO mf_hellos(sender,recipient,created)
    SELECT ?,?,? FROM mf_links WHERE lo=? AND hi=? AND state='accepted'
    ON CONFLICT(sender,recipient) DO UPDATE SET created=excluded.created WHERE mf_hellos.created<=?`,id,to,now,lo,hi,now-86400000).run()
   if(!r.meta.changes)error(409,'Say hi once per friend every 24 hours.')
   await alert(q,to,'A friend says hi','Open Handshakes to shake back.','person',id).run()
  }else if(action==='remove'){
   await db.batch([q("DELETE FROM mf_links WHERE lo=? AND hi=? AND (state='accepted' OR (sender=? AND state='pending'))",lo,hi,id),
    q('DELETE FROM mf_hellos WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',id,to,to,id)])
  }else error(400,'Unknown handshake action.')
  return send({})
 }
 if(!write&&path==='creators'){
  await ensureTables(db)
  const list=await rows(q(`SELECT e.id,e.display_name name,c.live_input_uid uid,COALESCE(g.minimum,0) minimum,g.alerted,
    (SELECT COUNT(*) FROM mf_votes v WHERE v.owner=e.id AND created>?) votes,
    EXISTS(SELECT 1 FROM mf_votes v WHERE v.owner=e.id AND created>? AND fan=?) voted
    ${creator} AND (g.minimum>0 OR e.id=?) ORDER BY votes DESC LIMIT 100`,now-86400000,now-86400000,id,id))
  return send({list})
 }
 if(write&&path==='summon'){
  await ensureTables(db)
  const owner=to||id
  const c=await q(`SELECT g.minimum,g.alerted ${creator} AND e.id=?`,owner).first()
  if(!c)error(403,'An approved public channel is required.')
  if(owner===id){
   if(b.action==='settings'){
    if(!Number.isInteger(b.minimum)||b.minimum<0||b.minimum>500)error(400,'Set a threshold from 1 to 500, or 0 to pause.')
    await db.batch([q('INSERT OR REPLACE INTO mf_calls VALUES(?,?,0)',id,b.minimum),q('DELETE FROM mf_votes WHERE owner=?',id)])
   }else if(['accept','schedule','decline'].includes(b.action)){
    const msg={accept:'The creator plans to go live. Check Live for the broadcast.',schedule:'Check the creator’s channel for the next show.',decline:'The creator is unavailable this time.'}[b.action]
    if(b.action==='schedule'&&!await q("SELECT 1 FROM mf_show_times WHERE employee_id=? AND datetime(starts_at)>datetime('now')",id).first())error(409,'Set a future show time in Studio and save details first.')
    await db.batch([q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
     SELECT v.fan,'gather',e.display_name||' replied to your request',?,'person',? FROM mf_votes v JOIN employees e ON e.id=v.owner
     LEFT JOIN maxi_notification_preferences n ON n.employee_id=v.fan WHERE v.owner=? AND v.created>? AND COALESCE(n.messages,1)=1`,msg,id,id,now-86400000),
     q('DELETE FROM mf_votes WHERE owner=?',id),q('UPDATE mf_calls SET alerted=0 WHERE owner=?',id)])
   }else error(400,'Choose a creator action.')
  }else{
   if(!(c.minimum>0))error(409,'Requests are paused.')
   if(b.undo===true)await q('DELETE FROM mf_votes WHERE owner=? AND fan=?',owner,id).run()
   else await db.batch([
    q(`INSERT INTO mf_votes SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM mf_calls WHERE owner=? AND minimum>0)
       ON CONFLICT(owner,fan) DO UPDATE SET created=excluded.created WHERE created<=?`,owner,id,now,owner,now-86400000),
    q(`UPDATE mf_calls SET alerted=? WHERE owner=? AND alerted=0 AND minimum>0 AND minimum<=(SELECT COUNT(*) FROM mf_votes WHERE owner=? AND created>?)`,now,owner,owner,now-86400000),
    q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
       SELECT ?,'gather','Your audience is ready','Respond in Creator Studio.','person',? WHERE changes()=1
       AND COALESCE((SELECT messages FROM maxi_notification_preferences WHERE employee_id=?),1)=1`,owner,owner,owner)])
  }
  return send({})
 }
 if(write&&path==='publish'){
  checkKey()
  if(me.account_type==='builder')error(403,'Original Floor posts require a verified holder account.')
  await h.securityRateLimit(request,env,'floor-post',12,3600)
  const kind=b.kind,body=String(b.body||'').trim()
  if(!['build','receipt','meet','capsule'].includes(kind)||!body||body.length>450)error(400,'Enter up to 450 characters.')
  const timed=['meet','capsule'].includes(kind)
  const manual=kind==='meet'&&b.trigger==='manual'
  const due=timed&&b.due?numeric(b.due):null
  if(timed&&b.due&&(!due||due<now+60000||due>now+366*86400000))error(400,'Choose a time within the next year.')
  const goal=timed&&!due&&!manual?Number(b.goal):null
  if(timed&&!due&&!manual&&(!Number.isFinite(goal)||goal<=0||goal>1e15))error(400,'Choose a positive USD target.')
  const quote=kind==='receipt'||goal?await marketQuote(env,key):null
  if(goal===quote?.price)error(400,'Choose a target above or below the current price.')
  const direction=manual?'manual':goal?(goal>quote.price?'above':'below'):null
  const tag=key.includes(':')?key:'$'+key
  const when=manual?'a host-confirmed milestone':due?new Date(due).toISOString().replace('T',' ').slice(0,16)+' UTC':goal?'USD '+goal+' ('+direction+')':''
  const prefix={meet:'Meet me at '+when,capsule:'Sealed until '+when,receipt:'Maxi Receipt',build:'Build with me'}[kind]
  const content=prefix+' · '+tag+(kind==='capsule'?'':'\n'+body)
  // D1 batches are transactional. The newest post is our INSERT in this batch.
  const result=await db.batch([await record('post'),
    q("INSERT INTO maxi_floor_posts(employee_id,body,post_type) VALUES(?,?,'update')",id,content),
    q(`INSERT INTO mf_cards(post,asset,kind,created,price,quoted,provider,goal,direction,due,sealed)
      SELECT id,?,?,?,?,?,?,?,?,?,? FROM maxi_floor_posts ORDER BY id DESC LIMIT 1`,key,kind,now,quote?.price??null,quote?.quoted??null,quote?.provider??null,goal,direction,due,kind==='capsule'?body:null),
    q('INSERT INTO mf_joins SELECT MAX(post),?,? FROM mf_cards HAVING ?=1',id,now,timed?1:0)])
  return send({post:result[1].meta.last_row_id})
 }
 if(!write&&path==='quote'){
  if(!await q("SELECT 1 FROM mf_cards WHERE asset=? AND kind='receipt' LIMIT 1",key).first())error(404,'No receipt.')
  return send(await marketQuote(env,key))
 }
 if(!write&&path==='cards'){
  const ids=String(b.ids||'').split(',').map(numeric).filter(Boolean).slice(0,40)
  return send({cards:ids.length?await cards('t.post IN ('+ids.map(()=>'?').join(',')+')',...ids):[]})
 }
 if(write&&path==='milestone'){
  const r=await q(`UPDATE mf_cards SET due=? WHERE post=? AND direction='manual' AND kind='meet' AND closed=0 AND opened IS NULL AND due IS NULL AND EXISTS(
   SELECT 1 FROM maxi_floor_posts WHERE id=? AND employee_id=? AND status='active')`,now,post,post,id).run()
  if(!r.meta.changes)error(409,'Only the host can confirm an open milestone once.')
  return send({})
 }
 if(write&&path==='contribute'){
  if(b.undo===true){
   await q("DELETE FROM mf_notes WHERE post=? AND owner=?",post,id).run()
  }else{
   const body=String(b.body||'').trim()
   if(!body||body.length>450)error(400,'Enter up to 450 characters.')
   await h.securityRateLimit(request,env,'floor-reply',30,600)
   const [r]=await db.batch([q(`INSERT OR IGNORE INTO mf_notes SELECT t.post,?,? ${cardBase}
      WHERE t.post=? AND t.kind='capsule' AND t.opened IS NULL AND t.closed=0 AND (t.due IS NULL OR t.due>?) AND ${active}`,id,body,post,now),
     q('INSERT OR IGNORE INTO mf_joins SELECT post,owner,? FROM mf_notes WHERE post=? AND owner=?',now,post,id)])
   if(!r.meta.changes)error(409,'The capsule is closed or you already contributed.')
  }
  return send({})
 }
 if(write&&path==='join'){
  const c=await q(`SELECT t.kind,p.employee_id author,t.closed,t.opened,t.asset ${cardBase} WHERE t.post=? AND ${active}`,post).first()
  if(c?.kind==='build'&&id!==c.author&&!b.undo)await getPerson(id)
  if(!c||c.kind==='receipt')error(404,'This invitation is unavailable.')
  if(id===c.author){
   if(b.close!==true)error(400,'You created this invitation.')
   await db.batch([q('UPDATE mf_cards SET closed=1,sealed=NULL WHERE post=?',post),q('DELETE FROM mf_notes WHERE post=?',post)])
  }else if(b.undo===true)await db.batch([q('DELETE FROM mf_joins WHERE post=? AND owner=?',post,id),q('DELETE FROM mf_notes WHERE post=? AND owner=?',post,id)])
  else{
   const result=await q(`INSERT OR IGNORE INTO mf_joins SELECT t.post,?,? ${cardBase} WHERE t.post=? AND t.closed=0 AND t.opened IS NULL AND ${active}`,id,now,post).run()
   if(result.meta.changes&&c.kind==='build')await alert(q,c.author,'Someone wants to build with you','See interested Maxis in Pulse / My activity.','post',post).run()
  }
  return send({})
 }
 if(!write&&path==='mine'&&id){
  await h.ensureNotificationTables(db)
  const since=now-86400000
  const [links,list,interested,discoveries,follows,shows,discussion,activity,invites,opportunities]=await Promise.all([
   rows(q(`SELECT ${person},l.sender,l.context,l.created,l.state FROM mf_links l JOIN employees e ON e.id=iif(l.lo=?,l.hi,l.lo) ${avatar}
    WHERE (l.lo=? OR l.hi=?) AND ${people} AND ${allowedLink} AND l.state<>'declined' ORDER BY l.state DESC,l.created DESC LIMIT 150`,id,id,id)),
   cards('p.employee_id=? OR EXISTS(SELECT 1 FROM mf_joins WHERE owner=? AND post=t.post)',id,id),
   rows(q(`SELECT ${person},j.post FROM mf_joins j JOIN maxi_floor_posts p ON p.id=j.post JOIN employees e ON e.id=j.owner ${avatar} JOIN mf_cards t ON t.post=p.id
    WHERE p.employee_id=? AND t.kind='build' AND p.status='active' AND ${people} ORDER BY j.created DESC LIMIT 100`,id)),
   rows(q('SELECT asset,COUNT(*) total FROM mf_credits WHERE via=? AND created>? GROUP BY asset',id,since)),
   rows(q(`SELECT e.id,e.display_name name,w.symbol asset,w.asset_symbol label FROM maxi_market_watchlists w JOIN maxi_people_follows f ON f.target_employee_id=w.employee_id JOIN employees e ON e.id=w.employee_id WHERE f.follower_employee_id=? AND w.is_public=1 AND ${people} AND w.created_at>=datetime('now','-1 day') ORDER BY w.created_at DESC LIMIT 8`,id)),
   rows(q(`SELECT e.display_name name,c.live_input_uid uid,s.starts_at FROM mf_show_times s JOIN maxi_people_follows f ON f.target_employee_id=s.employee_id JOIN employees e ON e.id=s.employee_id JOIN creator_stream_channels c ON c.employee_id=e.id JOIN creator_stream_access z ON z.employee_id=e.id LEFT JOIN creator_stream_profiles cp ON cp.employee_id=e.id WHERE f.follower_employee_id=? AND z.status='approved' AND c.status NOT IN ('blocked','restricted','disabled') AND COALESCE(cp.audience,'Everyone')='Everyone' AND ${people} AND datetime(s.starts_at)>datetime('now') ORDER BY s.starts_at LIMIT 6`,id)),
   rows(q(`SELECT t.asset,COUNT(*) total FROM mf_cards t JOIN maxi_floor_posts p ON p.id=t.post JOIN maxi_market_watchlists w ON w.symbol=t.asset WHERE w.employee_id=? AND p.status='active' AND t.created>? GROUP BY t.asset ORDER BY total DESC LIMIT 6`,id,since)),
   q('SELECT mode,until_at FROM mf_available WHERE owner=? AND until_at>?',id,now).first(),
   rows(q(`SELECT title,body,target_type,target_id,created_at FROM maxi_notifications WHERE employee_id=? AND notification_type='gather' AND created_at>=datetime('now','-1 day') ORDER BY id DESC LIMIT 12`,id)),
   rows(q(`SELECT DISTINCT p.id,p.body FROM maxi_floor_posts p JOIN mf_cards t ON t.post=p.id WHERE p.status='active' AND t.kind='build' AND t.closed=0
    AND t.created>? AND p.employee_id<>? AND (EXISTS(SELECT 1 FROM maxi_people_follows WHERE follower_employee_id=? AND target_employee_id=p.employee_id)
    OR EXISTS(SELECT 1 FROM maxi_market_watchlists WHERE employee_id=? AND symbol=t.asset) OR EXISTS(SELECT 1 FROM mf_links WHERE state='accepted' AND ((lo=? AND hi=p.employee_id) OR (hi=? AND lo=p.employee_id)))) ORDER BY p.id DESC LIMIT 6`,since,id,id,id,id,id))
  ])
  return send({opportunities,links,cards:list,interested,discoveries,follows,shows,discussion,activity,invites,modes})
 }
 error(id?404:401,id?'Unknown action.':'Sign in first.')
}
