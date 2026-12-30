import {friendsTeams} from './friends.js'
import {pageFor} from './claim-asset.js'
import {visible} from './floor-policy.js'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
function field(value,max,min=1){
 if(typeof value!=='string'||value.trim().length<min||value.length>max)fail(400,'Check the required fields and lengths.')
 return value.trim()
}
const publicOwner="c.state='approved' AND e.status='ACTIVE' AND e.is_public=1"
const directory=" FROM studio_hubs h JOIN token_claims c ON c.id=h.hub JOIN employees e ON e.id=c.applicant "
const publicHub=publicOwner+" AND c.asset NOT LIKE 'sandbox:%'"
const path=k=>pageFor(k).slice(0,-1)
async function tables(db){
 await db.batch([
  'CREATE TABLE IF NOT EXISTS studio_hubs(hub INTEGER PRIMARY KEY,symbol TEXT,alias TEXT UNIQUE,role TEXT,mission TEXT,ecosystem TEXT,partners TEXT,releases TEXT)',
  'CREATE TABLE IF NOT EXISTS studio_entries(id INTEGER PRIMARY KEY,hub INTEGER,kind TEXT,title TEXT,body TEXT,stage TEXT,starts INTEGER,created INTEGER,closed INTEGER DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS studio_list ON studio_entries(hub,kind,closed,id)',
  'CREATE INDEX IF NOT EXISTS studio_upcoming ON studio_entries(starts) WHERE closed=0 AND kind=\'Event\'',
  'CREATE TABLE IF NOT EXISTS studio_history(hub INTEGER,item INTEGER,stage TEXT,created INTEGER)',
  'CREATE INDEX IF NOT EXISTS studio_milestones ON studio_history(hub,item)',
  'CREATE TABLE IF NOT EXISTS studio_members(hub INTEGER,member INTEGER,visible INTEGER,created INTEGER,PRIMARY KEY(hub,member))',
  'CREATE INDEX IF NOT EXISTS studio_pass ON studio_members(member,visible)',
  'CREATE TABLE IF NOT EXISTS studio_activity(hub INTEGER,member INTEGER,kind TEXT,item INTEGER,day INTEGER,hits INTEGER,PRIMARY KEY(hub,member,kind,item,day))',
  "CREATE TABLE IF NOT EXISTS studio_candidates(id INTEGER PRIMARY KEY,hub INTEGER,member INTEGER,role TEXT,note TEXT,created INTEGER,state TEXT DEFAULT 'New',UNIQUE(hub,member,role))",
  'CREATE TABLE IF NOT EXISTS studio_demo(hub INTEGER PRIMARY KEY,role TEXT,accepted INTEGER DEFAULT 0)'
 ].map(s=>db.prepare(s)))
}
export async function directoryRead({db,url,id,ok}){
 if(!await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='studio_hubs'").first())return ok({items:[]})
 const q=(s,...args)=>db.prepare(s).bind(...args)
 const mode=url.searchParams.get('view')
 if(mode==='events'){
  const from=Number(url.searchParams.get('from')),until=Number(url.searchParams.get('until'))
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(until)||from<=0||until<=from||until-from>32*86400000)
   fail(400,'Select one month of events.')
  // No RSVP list, private profile data, drafts or sandbox events in Calendar.
  const filter=id&&await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='world_social'").first()
  const rows=await q(`SELECT a.id,a.title,a.stage,a.starts,c.asset,h.symbol
    ${directory} JOIN studio_entries a ON a.hub=h.hub
    WHERE ${publicHub} AND a.closed=0 AND a.kind='Event' AND a.starts>=? AND a.starts<?
    ${filter?' AND '+visible('c.applicant','?'):''}
    ORDER BY a.starts,a.id LIMIT 101`,from,until,...(filter?[id,id]:[])).all()
  return ok({more:rows.results.length>100,items:rows.results.slice(0,100).map(({asset,...r})=>({...r,url:path(asset)+'#Events'}))})
 }
 if(mode==='teams')return ok({items:await friendsTeams(db,id,path)})
 if(mode==='resolve'){
  const row=await q('SELECT c.asset'+directory+' WHERE '+publicHub+' AND h.alias=?',url.searchParams.get('slug')).first()
  if(!row)fail(404,'This community address is unavailable.')
  return ok({url:path(row.asset)})
 }
 if(mode==='passport'){
  const member=Number(url.searchParams.get('member'))
  if(!Number.isSafeInteger(member)||member<=0)fail(400,'Choose a profile.')
  const rows=await q(`SELECT c.asset,h.symbol,CASE WHEN c.applicant=? THEN COALESCE(h.role,'Manager') ELSE COALESCE(t.role,'Member') END role
    ${directory} JOIN studio_members m ON m.hub=h.hub JOIN employees p ON p.id=m.member
    LEFT JOIN token_members t ON t.claim=h.hub AND t.employee=m.member AND t.accepted=1
    WHERE ${publicHub} AND m.visible=1 AND m.member=? AND p.is_public=1 AND p.status='ACTIVE' ORDER BY m.created DESC LIMIT 24`,member,member).all()
  return ok({items:rows.results.map(r=>({...r,url:path(r.asset)}))})
 }
 const rows=await q(`SELECT c.asset,h.symbol,a.title,a.body,a.created,m.member IS NOT NULL following
   ${directory} JOIN studio_entries a ON a.hub=h.hub LEFT JOIN studio_members m ON m.hub=h.hub AND m.member=?
   WHERE ${publicHub} AND a.closed=0 AND a.kind='News' ORDER BY following DESC,a.id DESC LIMIT 12`,id||0).all()
 return ok({items:rows.results.map(r=>({...r,url:path(r.asset)+'#Updates'}))})
}

export async function studio({db,owner,key,token,id,mine,sandbox,b,ok,now,post}){
 await tables(db)
 const hub=owner.id,viewer=id||0
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const one=(s,...args)=>q(s,...args).first()
 const list=async(s,...args)=>(await q(s,...args).all()).results
 const changed=async stmt=>{if(!(await stmt.run()).meta.changes)fail(409,'Refresh the studio and try again.');return ok()}
 const current=await one('SELECT c.profile,c.revision'+ " FROM token_claims c JOIN employees e ON e.id=c.applicant WHERE "+publicOwner+' AND c.id=? AND c.asset=?',hub,key)
 if(!current)fail(409,'This community is paused.')
 const p=JSON.parse(current.profile||'{}')
 const day=Math.floor(now/86400000)
 if(!post){
  const [info,entries,history,member,total,demo]=await Promise.all([
   one('SELECT * FROM studio_hubs WHERE hub=?',hub),
   list(`SELECT a.*,EXISTS(SELECT 1 FROM studio_activity v WHERE v.hub=a.hub AND v.item=a.id AND v.member=? AND v.kind IN ('rsvp','like') AND hits=1) reacted,
    (SELECT count(*) FROM studio_activity v WHERE v.hub=a.hub AND v.item=a.id AND v.kind IN ('rsvp','like') AND hits=1) responses
    FROM studio_entries a WHERE hub=? AND closed=0 ORDER BY id DESC LIMIT 100`,viewer,hub),
   list('SELECT item,stage,created FROM studio_history WHERE hub=? ORDER BY rowid DESC LIMIT 200',hub),
   one('SELECT visible FROM studio_members WHERE hub=? AND member=?',hub,viewer),
   one('SELECT count(*) n FROM studio_members WHERE hub=?',hub),
   sandbox?one('SELECT * FROM studio_demo WHERE hub=?',hub):null
  ])
  const applications=viewer?await list(`SELECT a.id,a.member,a.role,a.state,a.created,a.note,e.app_username handle FROM studio_candidates a JOIN employees e ON e.id=a.member WHERE a.hub=? AND (a.member=? OR (?=1 AND e.is_public=1 AND e.status='ACTIVE')) ORDER BY a.id DESC LIMIT 100`,hub,viewer,+mine):[]
  let stats=null,contributors=[]
  if(mine){
   stats=await list(`SELECT kind,sum(hits) total,count(DISTINCT member) people FROM studio_activity WHERE hub=? AND (day=0 OR day>=?) GROUP BY kind`,hub,day-6)
   const returning=await one("SELECT count(*) n FROM (SELECT member FROM studio_activity WHERE hub=? AND kind='visit' AND day>=? GROUP BY member HAVING COUNT(*)>1)",hub,day-6)
   const growth=await one("SELECT count(*) n FROM studio_members WHERE hub=? AND created>=?",hub,now-604800000)
   stats.push({kind:'returning',total:returning.n},{kind:'growth',total:growth.n})
   contributors=await list(`SELECT e.app_username handle,SUM(a.hits) total FROM studio_activity a JOIN employees e ON e.id=a.member WHERE hub=? AND kind IN ('like','rsvp') AND e.is_public=1 AND e.status='ACTIVE' GROUP BY a.member HAVING SUM(a.hits)>0 ORDER BY total DESC LIMIT 5`,hub)
  }
  return ok({hub,info:info||{},entries,history,member:member||null,total:total.n,demo:demo||null,applications,stats,contributors})
 }
 if(!id||!b||b.hub!==hub)fail(409,'Refresh this community.')
 if(['stage','decide','archive','like','rsvp','withdraw'].includes(b.action)&&!Number.isSafeInteger(b.item))fail(400,'Select an entry.')
 const {action,item}=b
 const user=await one("SELECT is_public FROM employees WHERE id=? AND status='ACTIVE'",id)
 if(!user)fail(403,'An active account is required.')
 if(['follow','apply','like','rsvp'].includes(action)&&!user.is_public&&b.enabled!==false)fail(403,'Set your profile to public first.')
 await q('INSERT OR IGNORE INTO studio_hubs(hub,symbol) VALUES(?,?)',hub,token.symbol).run()
 if(action==='follow'){
  if(b.enabled===false)return changed(q('DELETE FROM studio_members WHERE hub=? AND member=?',hub,id))
  return changed(q('INSERT INTO studio_members VALUES(?,?,?,?) ON CONFLICT(hub,member) DO UPDATE SET visible=excluded.visible',hub,id,+(b.visible===true),now))
 }
 if(action==='visit'||action==='link'){
  if(mine&&!sandbox)return ok()
  return changed(q('INSERT INTO studio_activity VALUES(?,?,?,0,?,1) ON CONFLICT(hub,member,kind,item,day) DO UPDATE SET hits=hits+1',hub,id,action,day))
 }
 if(['like','rsvp'].includes(action)){
  const entry=await one('SELECT kind,starts FROM studio_entries WHERE hub=? AND id=? AND closed=0',hub,item)
  if(!entry||entry.kind!==(action==='like'?'News':'Event')||action==='rsvp'&&entry.starts<now)fail(409,'This update is unavailable.')
  return changed(q('INSERT OR REPLACE INTO studio_activity VALUES(?,?,?,?,0,?)',hub,id,action,item,+(b.enabled===true)))
 }
 if(action==='apply'){
  if(mine&&!sandbox)fail(403,'Managers cannot apply to their own role.')
  if(!p.jobs?.some(j=>j.title===b.role))fail(409,'This position has closed.')
  return changed(q('INSERT OR IGNORE INTO studio_candidates(hub,member,role,note,created) VALUES(?,?,?,?,?)',hub,id,b.role,field(b.note,500,3),now))
 }
 if(action==='withdraw')return changed(q('DELETE FROM studio_candidates WHERE hub=? AND member=? AND id=?',hub,id,item))
 if(!mine)fail(403,'Only the active community manager can make this change.')
 if(action==='demo'&&sandbox){
  if(b.remove)return changed(q('DELETE FROM studio_demo WHERE hub=?',hub))
  if(b.accept)return changed(q('UPDATE studio_demo SET accepted=1 WHERE hub=?',hub))
  return changed(q('INSERT OR REPLACE INTO studio_demo(hub,role) VALUES(?,?)',hub,field(b.role,50)))
 }
 if(action==='decide'&&['Shortlisted','Declined','Accepted'].includes(b.state))return changed(q('UPDATE studio_candidates SET state=? WHERE id=? AND hub=?',b.state,item,hub))
 if(action==='info'){
  const alias=field(b.alias||'',32,0).toLowerCase()
  if(alias&&(!/^[a-z0-9][a-z0-9-]{2,31}$/.test(alias)||['stuck','token','admin','maxi','maxifriends','support','official','help','studio','settings','login','api','security'].includes(alias)))fail(400,'Choose another address using 3–32 letters, numbers or hyphens.')
  const slug=alias?(sandbox?'test:'+hub+':':'')+alias:null
  if(slug)await q("UPDATE studio_hubs SET alias=NULL WHERE alias=? AND hub IN (SELECT id FROM token_claims WHERE state NOT IN ('approved','reserved'))",slug).run()
  const r=await q('UPDATE OR IGNORE studio_hubs SET alias=?,role=?,mission=?,ecosystem=?,partners=?,releases=? WHERE hub=?',slug,field(b.role||'Manager',50),...['mission','ecosystem','partners','releases'].map(k=>field(b[k]||'',360,0)),hub).run()
  if(!r.meta.changes)fail(409,'That community address is taken.')
  return ok()
 }
 if(action==='archive')return changed(q('UPDATE studio_entries SET closed=1 WHERE hub=? AND id=?',hub,item))
 const stages=['Upcoming','In progress','Completed']
 if(action==='stage'&&stages.includes(b.stage)){
  const result=await db.batch([q("UPDATE studio_entries SET stage=? WHERE hub=? AND id=? AND kind='Roadmap' AND closed=0 AND stage<>?",b.stage,hub,item,b.stage),q('INSERT INTO studio_history SELECT ?,?,?,? WHERE changes()=1',hub,item,b.stage,now)])
  if(!result[0].meta.changes)fail(409,'Check the current milestone.')
  return ok()
 }
 if(action==='create'&&['News','Roadmap','Event'].includes(b.kind)){
  const starts=b.kind==='Event'?b.starts:null
  if(b.kind==='Event'&&(!Number.isSafeInteger(starts)||starts<=now||starts>now+31536000000||!['AMA','Livestream','Meeting','Tournament','Launch','Watch party'].includes(b.stage)))fail(400,'Choose an event type and a future date within a year.')
  const stage=b.kind==='Roadmap'?'Upcoming':b.kind==='Event'?b.stage:''
  const ops=[q(`INSERT INTO studio_entries(hub,kind,title,body,stage,starts,created) SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM studio_entries WHERE hub=? AND closed=0)<100`,hub,b.kind,field(b.title,90),field(b.body||'',640,0),stage,starts,now,hub)]
  if(b.kind==='Roadmap')ops.push(q('INSERT INTO studio_history SELECT ?,last_insert_rowid(),?,? WHERE changes()=1',hub,stage,now))
  if(!(await db.batch(ops))[0].meta.changes)fail(409,'Archive an older entry first.')
  return ok()
 }
 fail(400,'Choose a studio action.')
}
