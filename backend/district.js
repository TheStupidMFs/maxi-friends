import {roles} from './network-roles.js'
import {creatorScan} from './creator-scan.js'
import {visible as unblocked} from './floor-policy.js'
import {showcase} from './showcase.js'
import {worn} from './hq.js'
import {install,rank,words,themes} from './shift.js'
const ready=new WeakSet()
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const text=(x,n)=>typeof x==='string'?x.trim().slice(0,n):''
const visible="e.status='ACTIVE' AND e.is_public=1"
async function setup(db){
 if(ready.has(db))return
 await install(db)
 await db.batch([
 'CREATE TABLE IF NOT EXISTS profile_showcase(owner INTEGER PRIMARY KEY,prefs TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS door_settings(owner INTEGER PRIMARY KEY,enabled INTEGER)',
 'CREATE TABLE IF NOT EXISTS door_notes(id INTEGER PRIMARY KEY AUTOINCREMENT,recipient INTEGER,sender INTEGER,message TEXT,created INTEGER,seen INTEGER DEFAULT 0)',
 'CREATE INDEX IF NOT EXISTS door_mail ON door_notes(recipient,created)',
 'CREATE TABLE IF NOT EXISTS door_quiet(owner INTEGER,sender INTEGER,PRIMARY KEY(owner,sender))',
 'CREATE TABLE IF NOT EXISTS mf_available(owner INTEGER PRIMARY KEY,mode TEXT,until_at INTEGER)',
 'CREATE TABLE IF NOT EXISTS maxi_profile_avatars(employee_id INTEGER PRIMARY KEY,mime_type TEXT NOT NULL,data_base64 TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
 'CREATE TABLE IF NOT EXISTS district_home(owner INTEGER PRIMARY KEY,title TEXT,about TEXT,theme TEXT,layout TEXT,published INTEGER)',
 'CREATE TABLE IF NOT EXISTS district_projects(id INTEGER PRIMARY KEY AUTOINCREMENT,sender INTEGER,recipient INTEGER,title TEXT,kind TEXT,description TEXT,stage TEXT,author_ok INTEGER DEFAULT 0,partner_ok INTEGER DEFAULT 0,created INTEGER,chat INTEGER)',
 "CREATE UNIQUE INDEX IF NOT EXISTS one_pitch ON district_projects(sender,recipient) WHERE stage='pending'",
 'CREATE TABLE IF NOT EXISTS district_job_consent(application INTEGER,person INTEGER,PRIMARY KEY(application,person))',
 'CREATE INDEX IF NOT EXISTS incoming_projects ON district_projects(recipient,stage)',
 'CREATE TABLE IF NOT EXISTS district_rsvp(event TEXT,owner INTEGER,PRIMARY KEY(event,owner))',
 'CREATE TABLE IF NOT EXISTS world_social(player INTEGER,peer INTEGER,state TEXT,PRIMARY KEY(player,peer))',
 'CREATE TABLE IF NOT EXISTS world_results(match TEXT,player INTEGER,xp INTEGER,ranked INTEGER,won INTEGER,finished INTEGER,PRIMARY KEY(match,player))'
 ].map(s=>db.prepare(s)))
 ready.add(db)
}
const credits=`SELECT j.id,j.sender,j.recipient,j.title,j.kind,j.description,j.stage,j.created,j.author_ok,j.partner_ok,a.display_name creator,b.display_name partner
 FROM district_projects j JOIN employees a ON a.id=j.sender JOIN employees b ON b.id=j.recipient
 WHERE a.status='ACTIVE' AND b.status='ACTIVE' AND a.is_public=1 AND b.is_public=1 AND ${unblocked('j.sender','j.recipient')}`
const history=async(db,id)=>(await db.prepare(credits+" AND (sender=? OR recipient=?) AND stage='completed' AND author_ok=1 AND partner_ok=1 ORDER BY j.id DESC LIMIT 20").bind(id,id).all()).results.map(r=>({title:r.title,kind:r.kind,peer:id===r.sender?r.recipient:r.sender,name:id===r.sender?r.partner:r.creator}))
const completed=`SELECT j.title,t.id application,a.id creator,b.id builder,a.display_name client,b.display_name worker,
 EXISTS(SELECT 1 FROM district_job_consent WHERE application=t.id AND person=a.id) approved,
 EXISTS(SELECT 1 FROM district_job_consent WHERE application=t.id AND person=b.id) confirmed
 FROM maxi_job_applications t JOIN maxi_jobs j ON j.id=t.job_id JOIN employees a ON a.id=j.employee_id JOIN employees b ON b.id=t.employee_id
 WHERE ((j.status='completed' AND t.status='completed') OR (j.status='paid' AND t.status='paid')) AND a.is_public=1 AND b.is_public=1 AND a.status='ACTIVE' AND b.status='ACTIVE'
 AND (a.id=? OR b.id=?) AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((player=a.id AND peer=b.id) OR (player=b.id AND peer=a.id)))`
const shops=`SELECT s.rowid spaceId,(SELECT id FROM shift_collection c WHERE c.license=s.license AND c.owner=s.owner) gallery,s.owner,s.license,s.content,e.wallet_address,e.display_name host FROM shift_business s JOIN employees e ON e.id=s.owner WHERE s.published=1 AND `+visible
const homes=`SELECT h.owner,COALESCE((SELECT enabled FROM door_settings WHERE owner=h.owner),0) accepts,h.title name,h.about description,h.theme,h.layout category,e.display_name host FROM district_home h JOIN employees e ON e.id=h.owner WHERE h.published=1 AND `+visible
async function licensed(env,h,row,memo=new Map()){
 if(!row)return null
 if(!memo.has(row.owner))memo.set(row.owner,Promise.resolve(h.ownedNfts(row.wallet_address,env.HELIUS_API_KEY)).then(list=>Promise.all(list.map(n=>h.sha256('license/'+n.mint)))))
 if(!(await memo.get(row.owner)).includes(row.license))return null
 return {...JSON.parse(row.content),gallery:row.gallery,key:'b'+row.spaceId,owner:row.owner,host:row.host}
}
export async function spaceInfo(env,h,key){
 const db=env.DB
 await setup(db)
 if(!/^[hb][1-9]\d{0,12}$/.test(key))return null
 const id=Number(key.slice(1))
 if(key[0]==='b'){
  const shop=await licensed(env,h,await db.prepare(shops+' AND s.rowid=?').bind(id).first())
  return shop?{...shop,decor:await worn(db,shop.owner,false)}:null
 }
 const home=await db.prepare(homes+' AND h.owner=?').bind(id).first()
 return home?{...home,key,decor:await worn(db,id,false)}:null
}
export function calendar(now){
 const mon=new Date(now)
 mon.setUTCHours(0,0,0,0);mon.setUTCDate(mon.getUTCDate()-(mon.getUTCDay()+6)%7)
 return [3,5,6].map((n,i)=>{
  let start=+mon+n*86400000+[0,1,19][i]*3600000
  if(start+3600000<now)start+=604800000
  return {start,key:'meet-'+start,title:['Portfolio social','Club listening party','Link Up finals hour'][i],path:['/play/?meet=exchange','/play/?meet=club','/play/?game=linkup'][i]}
 }).sort((a,b)=>a.start-b.start)
}
export async function district(req,url,env,cors,h){
 const db=env.DB,path=url.pathname.slice(10),get=req.method==='GET',param=k=>url.searchParams.get(k)
 await setup(db)
 const ok=d=>h.json({success:true,...d},200,cors)
 const query=(sql,...args)=>db.prepare(sql).bind(...args)
 const rows=async(...args)=>(await query(...args).all()).results
 const first=(...args)=>query(...args).first()
 if(path==='space'&&get){
  await h.securityRateLimit(req,env,'district-room',40,60)
  const room=await spaceInfo(env,h,param('key')||'')
  if(!room)fail(404,'Space unavailable or unpublished.')
  return ok({room})
 }
 if(path==='history'&&get){
  const owner=Number(param('id'))
  if(!Number.isSafeInteger(owner)||owner<1)fail(400,'Choose a profile.')
  const home=await first(homes+' AND h.owner=?',owner)
  const jobs=await rows('SELECT * FROM ('+completed+') WHERE approved=1 AND confirmed=1 ORDER BY application DESC LIMIT 20',owner,owner)
  return ok({history:await history(db,owner),jobs:jobs.map(r=>({title:r.title,peer:r.creator===owner?r.builder:r.creator,name:r.creator===owner?r.worker:r.client})),home:home?.name||''})
 }
 if(path==='events'&&get){
  const now=Date.now(),events=calendar(now)
  const start=new Date(now);start.setUTCHours(0,0,0,0);start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7)
  const week=+start-(param('last')==='1'?604800000:0)
  for(const e of events)e.going=(await first('SELECT count(*) n FROM district_rsvp WHERE event=?',e.key)).n
  const cup=await rows(`WITH scores AS (SELECT player,won,xp,ROW_NUMBER() OVER(PARTITION BY player ORDER BY won DESC,xp DESC,finished) n FROM world_results WHERE ranked=1 AND finished>=? AND finished<?)
   SELECT player id,e.display_name name,SUM(won) wins,SUM(xp) xp,COUNT(*) games FROM scores JOIN employees e ON e.id=player WHERE n<=5 AND ${visible}
   GROUP BY player ORDER BY wins DESC,xp DESC,player LIMIT 20`,week,week+604800000)
  return ok({events,week,cup})
 }
 const session=get&&!req.headers?.get('Authorization')?null:await h.requireSession(req,env),id=Number(session?.employee_id||0)
 if(path==='scan'){
  if(req.method!=='POST')fail(405,'Submit a creator search.')
  if(!id)fail(401,'Sign in to scan Network.')
  await h.securityRateLimit(req,env,'district-scan-'+id,6,60)
  const result=await creatorScan({env,h,session,rows,body:await h.readJson(req,1024)})
  return h.json({success:true,...result},200,{...cors,'Cache-Control':'private, no-store'})
 }
 const blocked=(a,b)=>first("SELECT 1 FROM world_social WHERE state='block' AND ((player=? AND peer=?) OR (player=? AND peer=?))",a,b,b,a)
 if(path==='showcase')return showcase({req,env,h,id,get,param,first,query,rows,blocked,ok})
 if(path==='browse'&&get){
  await h.securityRateLimit(req,env,'district-browse',40,60)
  await h.ensureDiscoveryTables(db);await h.ensureJobsTables(db)
  const term=text(param('q'),60).toLowerCase(),offset=Math.min(5000,Math.max(0,parseInt(param('offset'))||0))
  const skip=await rows("SELECT player,peer FROM world_social WHERE (player=? OR peer=?) AND state='block'",id,id)
  const hidden=new Set(skip.map(r=>r.player===id?r.peer:r.player))
  const self=await first('SELECT d.skills,d.looking_for,p.content FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id LEFT JOIN shift_profile p ON p.owner=e.id WHERE e.id=?',id)
  const prefs=JSON.parse(self?.content||'{}')
  const tags=words([self?.skills,self?.looking_for,prefs.open,prefs.specialty,prefs.goal].join(' '))
  const photo=`CASE WHEN EXISTS(SELECT 1 FROM maxi_profile_avatars a WHERE a.employee_id=e.id)
    THEN '/profile/avatar/public?employeeId='||e.id ELSE e.primary_nft_image END avatar`
  const available=term||offset?[]:await rows(`SELECT e.id,e.display_name name,${photo},v.mode,v.until_at
    FROM mf_available v JOIN employees e ON e.id=v.owner WHERE ${visible} AND v.until_at>?
    AND NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND
      ((w.player=? AND w.peer=e.id) OR (w.peer=? AND w.player=e.id)))
    ORDER BY v.until_at DESC LIMIT 80`,Date.now(),id,id)
  const people=await rows(`SELECT e.id,e.display_name name,${photo},d.headline,d.skills,d.looking_for needs,p.content FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id LEFT JOIN shift_profile p ON p.owner=e.id AND p.published=1 WHERE ${visible} AND (d.headline<>'' OR p.content IS NOT NULL) AND instr(lower(e.display_name||' '||coalesce(d.headline,'')||' '||coalesce(d.skills,'')||' '||coalesce(d.looking_for,'')||' '||coalesce(p.content,'')),?)>0 ORDER BY e.updated_at DESC LIMIT 100`,term)
  const jobs=await roles(rows,id,term)
  const studios=await rows(homes+" AND instr(lower(h.title||' '||h.about||' '||h.layout||' '||e.display_name),?)>0 ORDER BY h.owner DESC LIMIT 60",term)
  const listings=await rows(shops+" AND instr(lower(json_extract(s.content,'$.name')||' '||json_extract(s.content,'$.description')||' '||json_extract(s.content,'$.category')||' '||e.display_name),?)>0 ORDER BY s.rowid DESC LIMIT 7 OFFSET ?",term,offset)
  const memo=new Map()
  const checked=await Promise.allSettled(listings.slice(0,6).filter(r=>!hidden.has(r.owner)).map(r=>licensed(env,h,r,memo)))
  const spaces=checked.map(r=>r.value).filter(Boolean)
  const offers=words([self?.skills,prefs.specialty].join(' '))
  const seeks=words([self?.looking_for,prefs.open,prefs.goal].join(' '))
  // Compare with published fields only. Return overlapping terms, never private résumé text.
  const suggestions=people.filter(x=>!hidden.has(x.id)&&x.id!==id).map(({content,skills,...person})=>{
   const p=JSON.parse(content||'{}')
   const theirs=words([skills,p.specialty,person.headline].join(' '))
   const wants=words([person.needs,p.open].join(' '))
   const provides=seeks.filter(t=>theirs.includes(t)).slice(0,3)
   const needsHelp=offers.filter(t=>wants.includes(t)).slice(0,3)
   const shared=offers.filter(t=>theirs.includes(t)).slice(0,3)
   return {...person,specialty:p.specialty,open:p.open,skills:String(skills||'').replace(/[\[\]"]/g,'').slice(0,180),
     provides,needsHelp,shared,match:[...new Set([...provides,...needsHelp,...shared])].slice(0,4)}
  })
  const score=p=>2*(p.provides.length+p.needsHelp.length)+p.shared.length
  suggestions.sort((a,b)=>score(b)-score(a))
  return ok({available,spaces,partial:checked.some(r=>r.status==='rejected'),more:listings.length>6,homes:studios.filter(x=>!hidden.has(x.owner)).map(x=>({...x,key:'h'+x.owner})),
   people:suggestions,jobs:rank(jobs.filter(x=>!hidden.has(x.owner)&&x.owner!==id),tags)})

 }
 if(!id)fail(401,'Sign in to continue.')
 const inbox=`FROM door_notes n JOIN employees e ON e.id=n.sender WHERE n.recipient=? AND ${visible}
   AND NOT EXISTS(SELECT 1 FROM door_quiet WHERE owner=n.recipient AND sender=n.sender)
   AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((player=n.sender AND peer=n.recipient) OR (peer=n.sender AND player=n.recipient)))`
 if(path==='mail'&&get){
  const notes=await rows('SELECT n.id,n.message,n.created,n.seen,e.display_name name '+inbox+' ORDER BY n.id DESC LIMIT 50',id)
  const home=await first('SELECT * FROM district_home WHERE owner=?',id)
  const enabled=!!(await first('SELECT enabled FROM door_settings WHERE owner=?',id))?.enabled
  const profile=await first('SELECT display_name,is_public FROM employees WHERE id=?',id)
  return ok({notes,home,enabled,id,visible:!!profile?.is_public,name:profile?.display_name,decor:await worn(db,id,false)})
 }
 if(path==='pending'&&get){
  const result=await first(`SELECT count(*) total FROM district_projects j JOIN employees e ON j.sender=e.id WHERE j.recipient=? AND j.stage='pending' AND ${visible}
   AND NOT EXISTS (SELECT 1 FROM world_social WHERE state='block' AND ((player=j.sender AND peer=j.recipient) OR (player=j.recipient AND peer=j.sender)))`,id)
  const unread=await first('SELECT count(*) n '+inbox+' AND n.seen=0',id)
  return ok({total:result.total,mail:unread.n})
 }
 if(path==='me'&&get){
  if(param('view')==='matches')return h.json({success:true,id},200,{...cors,'Cache-Control':'private, no-store'})
  const home=await first('SELECT * FROM district_home WHERE owner=?',id)
  const projects=await rows(credits.replace('j.id,','j.id,j.chat,')+" AND (sender=? OR recipient=?) ORDER BY j.id DESC LIMIT 100",id,id)
  const going=await rows('SELECT event FROM district_rsvp WHERE owner=? ORDER BY event DESC LIMIT 6',id)
  const jobs=await rows(completed+' ORDER BY t.id DESC LIMIT 100',id,id)
  return h.json({success:true,jobs,home,projects,id,going:going.map(x=>x.event),visible:!!(await first('SELECT is_public FROM employees WHERE id=?',id))?.is_public},200,{...cors,'Cache-Control':'private, no-store'})
 }
 if(req.method!=='POST')fail(404,'Unavailable.')
 const b=await h.readJson(req,5000)
 if(!b)fail(400,'Check your details.')
 await h.securityRateLimit(req,env,'district-'+id,30,60)
 if(path==='note'){
  const target=Number(b.owner),message=text(b.message,180)
  if(!Number.isSafeInteger(target)||target<1||target===id||(!message&&b.knock!==true))fail(400,'Choose a neighbor and write a short note.')
  const home=await first(homes+' AND h.owner=?',target)
  if(!home?.accepts||await blocked(id,target)||await first('SELECT 1 FROM door_quiet WHERE owner=? AND sender=?',target,id))fail(403,'This door isn’t taking notes.')
  if(!await first('SELECT 1 FROM employees e WHERE '+visible+' AND e.id=?',id))fail(403,'A public profile is required to leave your name.')
  const now=Date.now()
  const saved=await query(`INSERT INTO door_notes(recipient,sender,message,created)
   SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM door_notes WHERE recipient=? AND sender=? AND created>?)
   AND (SELECT COUNT(*) FROM door_notes WHERE sender=? AND created>?)<12`,target,id,b.knock===true?'':message,now,target,id,now-60000,id,now-3600000).run()
  if(!saved.meta.changes)fail(429,'Give your neighbors a little time before sending another note.')
  return ok({})
 }
 if(path==='mail'){
  if(!Number.isSafeInteger(b.id))fail(400,'Choose a note.')
  const n=await first('SELECT sender FROM door_notes WHERE recipient=? AND id=?',id,b.id)
  if(!n)fail(404,'Note unavailable.')
  if(b.action==='mute'){
   await db.batch([query('INSERT OR IGNORE INTO door_quiet VALUES(?,?)',id,n.sender),query('DELETE FROM door_notes WHERE recipient=? AND sender=?',id,n.sender)])
  }else if(b.action==='delete')await query('DELETE FROM door_notes WHERE recipient=? AND id=?',id,b.id).run()
  else if(b.action==='read')await query('UPDATE door_notes SET seen=1 WHERE recipient=? AND id=?',id,b.id).run()
  else fail(400,'Invalid action.')
  return ok({})
 }
 if(path==='home'){
  const title=text(b.title,48)
  if(!title)fail(400,'Name your space.')
  const theme=typeof b.theme==='string'&&Object.hasOwn(themes,b.theme)?b.theme:'ink'
  const changes=[query('INSERT OR REPLACE INTO district_home VALUES(?,?,?,?,?,?)',id,title,text(b.about,220),theme,b.layout==='Office'?'Office':'Apartment',+(b.published===true))]
  if(typeof b.notes==='boolean'||b.published!==true)changes.push(query('INSERT OR REPLACE INTO door_settings VALUES(?,?)',id,+(b.notes===true&&b.published===true)))
  await db.batch(changes)
  return ok({})
 }
 if(path==='rsvp'){
  if(!calendar(Date.now()).some(e=>e.key===b.event))fail(409,'Check the event time.')
  await query(b.going===true?'INSERT OR IGNORE INTO district_rsvp VALUES(?,?)':'DELETE FROM district_rsvp WHERE event=? AND owner=?',b.event,id).run()
  return ok({})
 }
 if(path==='record'){
  const key=Number(b.id)
  if(!Number.isSafeInteger(key))fail(400,'Choose a completed job.')
  if(b.action==='withdraw')await query('DELETE FROM district_job_consent WHERE application=? AND person=?',key,id).run()
  else if(b.action==='share'&&await first(completed+' AND t.id=?',id,id,key)){
   await query('INSERT OR IGNORE INTO district_job_consent VALUES(?,?)',key,id).run()
  }else fail(403,'Completed work unavailable.')
  return ok({})
 }
 if(path==='pitch'){
  const peer=Number(b.peer),title=text(b.title,80),description=text(b.description,350)
  if(!title||!description||!Number.isSafeInteger(peer)||peer===id||!['Partnership','Recruitment','Collaboration'].includes(b.kind))fail(400,'Add a project title, type and introduction.')
  if(await blocked(id,peer)||(await first('SELECT count(*) n FROM employees e WHERE '+visible+' AND id IN (?,?)',id,peer)).n!==2)fail(403,'Both profiles must be public and available.')
  await h.securityRateLimit(req,env,'district-pitches-'+id,6,3600)
  const result=await query("INSERT OR IGNORE INTO district_projects(sender,recipient,title,kind,description,stage,created) VALUES(?,?,?,?,?,'pending',?)",id,peer,title,b.kind,description,Date.now()).run()
  if(!result.meta.changes)fail(409,'An introduction is already pending.')
  return ok({})
 }
 if(path==='project'){
  const r=await first('SELECT * FROM district_projects WHERE id=? AND (sender=? OR recipient=?)',Number(b.id)||0,id,id)
  if(!r)fail(404,'Project unavailable.')
  const mine=r.sender===id,peer=mine?r.recipient:r.sender,column=mine?'author_ok':'partner_ok'
  if(b.action==='hide'){await query('UPDATE district_projects SET '+column+'=0 WHERE id=?',r.id).run();return ok({})}
  if(await blocked(id,peer))fail(403,'Project unavailable.')
  if(b.action==='close'&&['pending','active'].includes(r.stage)){
   await query("UPDATE district_projects SET stage='closed' WHERE id=? AND stage=?",r.id,r.stage).run();return ok({})
  }
  if(!mine&&b.action==='accept'&&r.stage==='pending'){
   await h.ensureJobsTables(db)
   if((await first('SELECT count(*) n FROM employees e WHERE '+visible+' AND id IN (?,?)',id,peer)).n!==2)fail(403,'Project unavailable.')
   const chat=await h.ensureConversation(db,id,peer,'district',r.id)
   await query("UPDATE district_projects SET chat=?,stage='active' WHERE id=? AND stage='pending'",chat.id,r.id).run()
   return ok({})
  }
  if(b.action==='confirm'&&['active','completed'].includes(r.stage)){
   await query("UPDATE district_projects SET "+column+"=1,stage=CASE WHEN "+(mine?'partner_ok':'author_ok')+"=1 THEN 'completed' ELSE stage END WHERE id=? AND stage IN ('active','completed')",r.id).run()
   return ok({})
  }
  fail(409,'Project changed. Refresh and try again.')
 }
 fail(404,'Unavailable.')
}
export {setup as installDistrict}
