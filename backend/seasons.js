import {headlines,wrapped} from './moments.js'
import {installCommunity} from './community.js'
import {memberAccess} from './member-access.js'
import {calendar,medals} from '../seasons/rules.js'
import {day,summary} from '../community/rules.js'
import {storeTables,store,worn,tasks,sponsors,expireTasks} from './season-store.js'
import {marketTables,markets,wallets,briefing} from './season-markets.js'
import {audio,voiceTable} from './season-voice.js'

const schema=[
 ...storeTables,...marketTables,voiceTable,
 'sx_join(season INTEGER,person INTEGER,joined INTEGER,PRIMARY KEY(season,person))',
 'sx_finish(season INTEGER,person INTEGER,points INTEGER,place INTEGER,PRIMARY KEY(season,person))',
 'sx_show(season INTEGER PRIMARY KEY,uid TEXT,starts INTEGER)',
 'sx_prefs(person INTEGER PRIMARY KEY,online INTEGER DEFAULT 0,visits INTEGER DEFAULT 0,earnings INTEGER DEFAULT 0,seen INTEGER DEFAULT 0)',
 'sx_visit(visitor INTEGER,person INTEGER,stamp INTEGER,PRIMARY KEY(visitor,person))',
 'sx_debate(week INTEGER,person INTEGER,stance TEXT,body TEXT,created INTEGER,hidden INTEGER DEFAULT 0,PRIMARY KEY(week,person))',
 'sx_up(week INTEGER,person INTEGER,voter INTEGER,PRIMARY KEY(week,voter))'
]
const installed=new WeakSet()
const fail=(status,msg)=>{throw Object.assign(Error(msg),{status})}
const num=x=>{if(!Number.isSafeInteger(+x)||+x<=0)fail(400,'Check the selection.');return +x}
const str=(t,n)=>{if(typeof t!=='string'||!t.trim()||t.trim().length>n)fail(400,'Check the length of your entry.');return t.trim()}
const visible="e.status='ACTIVE' AND e.is_public=1"
const access="NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND ((w.player=e.id AND w.peer=?) OR (w.peer=e.id AND w.player=?)))"
const read=async q=>(await q.all()).results
const queries=db=>(sql,...args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql)
export async function setup(db,h){
 if(installed.has(db))return
 await installCommunity(db,h)
 if(!await db.prepare("SELECT 1 FROM sqlite_master WHERE name='sx_join'").first()){
  await db.batch(schema.map(t=>db.prepare('CREATE TABLE IF NOT EXISTS '+t)).concat([
   db.prepare('CREATE INDEX IF NOT EXISTS sx_end ON sx_task(state,due)'),
   db.prepare('CREATE INDEX IF NOT EXISTS sx_seen ON sx_visit(person,stamp)')]))
 }
 // Existing seasons also need the co-funding table. Zero marks an opt-in by the host.
 await db.prepare('CREATE TABLE IF NOT EXISTS sx_boost(task TEXT,person INTEGER,amount INTEGER,receipt TEXT UNIQUE,PRIMARY KEY(task,person))').run()
 await db.prepare('CREATE TABLE IF NOT EXISTS sx_display(person INTEGER PRIMARY KEY,items TEXT)').run()
 installed.add(db)
}
// A season only counts public activity within its own Pacific dates. Purchased currency never affects rank.
const standing=`WITH contributions AS (
 SELECT j.person,j.season,
 (SELECT count(*) FROM attendance WHERE employee_id=j.person AND clock_in_date BETWEEN ? AND ?) shifts,
 (SELECT count(DISTINCT date(created_at)) FROM maxi_floor_posts WHERE employee_id=j.person AND status='active' AND created_at>=datetime(?/1000,'unixepoch') AND created_at<datetime(?/1000,'unixepoch')) posts,
 (SELECT count(DISTINCT n.pitch) FROM br_note n JOIN br_pitch p ON p.id=n.pitch JOIN employees a ON a.id=p.owner
  WHERE n.writer=j.person AND n.writer<>p.owner AND p.hidden=0 AND n.hidden=0 AND a.is_public=1 AND a.status='ACTIVE' AND n.created>=? AND n.created<?) reviews,
 (SELECT count(*) FROM sx_debate WHERE person=j.person AND hidden=0 AND created>=? AND created<?) debates,
 (SELECT count(*) FROM district_projects d JOIN employees a ON a.id=d.sender JOIN employees z ON z.id=d.recipient WHERE
  (d.sender=j.person OR d.recipient=j.person) AND d.sender<>d.recipient AND a.is_public=1 AND z.is_public=1 AND a.status='ACTIVE' AND z.status='ACTIVE'
  AND d.stage='completed' AND d.author_ok=1 AND d.partner_ok=1 AND d.created>=? AND d.created<?
  AND NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND ((w.player=d.sender AND w.peer=d.recipient) OR (w.peer=d.sender AND w.player=d.recipient)))) projects
 FROM sx_join j JOIN employees e ON e.id=j.person WHERE j.season=? AND ${visible}
), scored AS (SELECT *,shifts*2+posts+min(20,reviews)*3+debates*4+min(10,projects)*10 points FROM contributions),
 ranked AS (SELECT *,dense_rank() OVER(ORDER BY points DESC) place FROM scored) `
const range=s=>[s.from,s.through,...Array(4).fill([s.begin,s.end]).flat(),s.n]
export async function maintenance(env,h,now=Date.now()){
 const db=env.DB,q=queries(db),s=calendar(now)
 await setup(db,h)
 if(s.n>1){
  const last=calendar(s.begin-1)
  if(!await q('SELECT 1 FROM sx_finish WHERE season=?',last.n).first())
   await q(standing+'INSERT OR IGNORE INTO sx_finish SELECT season,person,points,place FROM ranked',...range(last)).run()
 }
 await expireTasks(db,q,s.today,now)
 await db.batch([q('DELETE FROM sx_visit WHERE stamp<?',now-7*day),q('DELETE FROM sx_voice WHERE expires<=?',now),q('DELETE FROM sx_vote WHERE day<?',s.today)])
}
async function season(ctx){
 const {q,s,id,now,read,ok,publicOnly,mod,b,write}=ctx
 if(write){
  if(b.action==='join'){
   publicOnly()
   if(s.n<1||+b.season!==s.n)fail(409,'Refresh for the current season.')
   await q('INSERT OR IGNORE INTO sx_join VALUES(?,?,?)',s.n,id,now).run()
  }else if(b.action==='leave'){
   await q('DELETE FROM sx_join WHERE season=? AND person=?',s.n,id).run()
  }else if(b.action==='show'&&mod){
   const starts=num(b.starts)
   if(starts<s.end||starts>s.end+7*day||starts<now)fail(400,'Schedule the show within a week after the season ends.')
   if(!/^[a-f0-9]{32}$/i.test(b.uid)||!await q(`SELECT 1 FROM creator_stream_channels c JOIN creator_stream_access a ON a.employee_id=c.employee_id AND a.status='approved'
     LEFT JOIN creator_stream_profiles p ON p.employee_id=c.employee_id WHERE c.live_input_uid=? AND c.status NOT IN ('blocked','restricted','disabled') AND coalesce(p.audience,'Everyone')='Everyone'`,b.uid).first())fail(400,'Choose a public MAXI Live channel.')
   await q('INSERT OR REPLACE INTO sx_show VALUES(?,?,?)',s.n,b.uid,starts).run()
  }else if(b.action==='cancelShow'&&mod)await q('DELETE FROM sx_show WHERE season=?',s.n).run()
  else fail(403,'Unavailable action.')
  return ok({})
 }
 const rows=await read(q(standing+`SELECT r.*,e.display_name name FROM ranked r JOIN employees e ON e.id=r.person WHERE ${access} ORDER BY place,person`,...range(s),id,id))
 const past=await read(q(`SELECT f.*,e.display_name name FROM sx_finish f JOIN employees e ON e.id=f.person WHERE f.season=? AND f.place<=3 AND f.points>0 AND ${visible} AND ${access} ORDER BY f.place LIMIT 30`,s.n-1,id,id))
 const shows=await read(q('SELECT * FROM sx_show WHERE season>=? AND starts>=? ORDER BY starts',s.n-1,now-3*3600000))
 const totals=rows.reduce((t,x)=>({shifts:t.shifts+x.shifts,reviews:t.reviews+x.reviews,projects:t.projects+x.projects}),{shifts:0,reviews:0,projects:0})
 const features=await read(q(`SELECT p.title,p.brand,p.kind,p.destination FROM sx_promo p JOIN employees e ON e.id=p.owner
  WHERE p.season=? AND p.state='approved' AND p.winner IS NULL AND ${visible} AND ${access} ORDER BY p.id DESC LIMIT 3`,s.n,id,id))
 const mine=rows.find(x=>x.person===id)||null
 return ok({mod,board:rows.slice(0,50),count:rows.length,mine,totals,past,shows,features})
}
async function career(ctx){
 const {q,id,params,ok,plus,s}=ctx
 const who=num(params.get('id')||id),own=who===id
 const p=await q(`SELECT e.id,e.display_name name,e.app_username handle,e.is_public public,f.earnings
  FROM employees e LEFT JOIN sx_prefs f ON f.person=e.id WHERE e.id=? AND e.status='ACTIVE' AND (e.is_public=1 OR e.id=?) AND ${access}`,who,id,id,id).first()
 if(!p)fail(404,'Profile unavailable.')
 const stats=await q(`SELECT
 (SELECT count(*) FROM attendance WHERE employee_id=?) shifts,
 (SELECT count(*) FROM br_pitch WHERE owner=? AND stage=3 AND hidden=0) launches,
 (SELECT count(*) FROM district_projects d JOIN employees e ON e.id=iif(d.sender=?,d.recipient,d.sender)
   WHERE (d.sender=? OR d.recipient=?) AND d.stage='completed' AND d.author_ok=1 AND d.partner_ok=1 AND ${visible} AND ${access}
   AND NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND ((w.player=d.sender AND w.peer=d.recipient) OR (w.peer=d.sender AND w.player=d.recipient)))) projects,
 (SELECT count(*) FROM shift_credit c JOIN employees e ON e.id=c.author WHERE c.recipient=? AND c.accepted=1 AND ${visible} AND ${access}
   AND NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND ((w.player=c.author AND w.peer=c.recipient) OR (w.peer=c.author AND w.player=c.recipient)))) endorsements,
 (SELECT count(*) FROM sx_task WHERE winner=? AND state='awarded') bounties,
 (SELECT count(*) FROM sx_promo WHERE winner=? AND state='approved') wins`,who,who,who,who,who,id,id,who,id,id,who,who).first()
 if(own||p.earnings)stats.earned=(await q("SELECT coalesce(sum(amount),0) total FROM shift_ledger WHERE owner=? AND amount>0 AND entry NOT LIKE 'refund/%' AND entry NOT LIKE 'gift/in/%' AND entry NOT LIKE 'job-payout/%'",who).first()).total
 const history=await read(q('SELECT season,points,place FROM sx_finish WHERE person=? ORDER BY season DESC',who))
 const joined=!!await q('SELECT 1 FROM sx_join WHERE person=? AND season=?',who,s.n).first()
 const calls=summary(await read(q('SELECT result,coin,days FROM cm_calls WHERE owner=?',who)))
 const premium=own?plus:await ctx.lookup(who)

 const outfits=await worn(q,read,who,premium)
 const display=await q('SELECT items FROM sx_display WHERE person=?',who).first()
 return ok({p,stats,display:display?.items.split(',')||['projects','launches','endorsements'],joined,history:history.map(row=>({...row,badge:medals(row.points)})),calls,worn:outfits,own})
}
async function social(ctx){
 const {q,db,id,s,write,b,now,ok,publicOnly,mod}=ctx
 if(write){
  if(b.action==='prefs'){
   const statements=[q(`INSERT INTO sx_prefs(person,online,visits,earnings,seen) VALUES(?,?,?,?,?)
    ON CONFLICT(person) DO UPDATE SET online=excluded.online,visits=excluded.visits,earnings=excluded.earnings,seen=excluded.seen`,id,+(b.online===true),+(b.visits===true),+(b.earnings===true),b.online===true?now:0)]
   if(b.visits!==true)statements.push(q('DELETE FROM sx_visit WHERE visitor=? OR person=?',id,id))
   await db.batch(statements)
  }else if(b.action==='ping'){
   const on=await q('UPDATE sx_prefs SET seen=? WHERE person=? AND online=1',now,id).run()
   return ok({online:!!on.meta.changes})
  }else if(b.action==='visit'){
   const peer=num(b.peer)
   if(peer!==id)await q(`INSERT OR REPLACE INTO sx_visit SELECT ?,?,? WHERE
    (SELECT count(*) FROM sx_prefs f JOIN employees e ON e.id=f.person WHERE f.person IN(?,?) AND f.visits=1 AND ${visible} AND ${access})=2`,id,peer,now,id,peer,id,id).run()
  }else if(b.action==='speak'){
   publicOnly()
   if(!['Agree','Disagree'].includes(b.stance)||num(b.week)!==s.week+1)fail(409,'Refresh this week’s topic.')
   const r=await q('INSERT OR IGNORE INTO sx_debate(week,person,stance,body,created) VALUES(?,?,?,?,?)',s.week,id,b.stance,str(b.body,650),now).run()
   if(!r.meta.changes)fail(409,'You already took a side this week.')
  }else if(b.action==='hide'){
   const peer=num(b.peer)
   if(peer!==id&&!mod)fail(403,'Only the author or a moderator can remove this.')
   await q('UPDATE sx_debate SET hidden=1 WHERE week=? AND person=?',s.week,peer).run()
  }else if(b.action==='vote'){
   publicOnly()
   const peer=num(b.peer)
   if(peer===id)fail(400,'Choose another member.')
   const r=await q(`INSERT OR REPLACE INTO sx_up SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sx_debate d JOIN employees e ON e.id=d.person WHERE d.week=? AND d.person=? AND d.hidden=0 AND ${visible} AND ${access})`,s.week,peer,id,s.week,peer,id,id).run()
   if(!r.meta.changes)fail(404,'Argument unavailable.')
  }else fail(400,'Unknown action.')
  return ok({})
 }
 const prefs=id?await q('SELECT online,visits,earnings FROM sx_prefs WHERE person=?',id).first():null
 const friends=id?await read(q(`SELECT e.id,e.display_name name FROM mf_links l JOIN employees e ON e.id=iif(l.lo=?,l.hi,l.lo)
  JOIN sx_prefs f ON f.person=e.id WHERE (l.lo=? OR l.hi=?) AND l.state='accepted' AND f.online=1 AND f.seen>=? AND ${visible} AND ${access} ORDER BY name LIMIT 50`,id,id,id,now-150000,id,id)):[]
 const visitors=prefs?.visits&&ctx.me?.is_public?await read(q(`SELECT e.id,e.display_name name,v.stamp FROM sx_visit v JOIN employees e ON e.id=v.visitor JOIN sx_prefs f ON f.person=v.visitor
  WHERE v.person=? AND v.stamp>=? AND f.visits=1 AND ${visible} AND ${access} ORDER BY v.stamp DESC LIMIT 60`,id,now-7*day,id,id)):[]
 const debate=await read(q(`SELECT d.*,e.display_name name,(SELECT count(*) FROM sx_up u JOIN employees a ON u.voter=a.id WHERE u.week=d.week AND u.person=d.person AND a.status='ACTIVE' AND a.is_public=1) votes,
  EXISTS(SELECT 1 FROM sx_up WHERE week=d.week AND voter=? AND person=d.person) mine FROM sx_debate d JOIN employees e ON e.id=d.person WHERE d.week=? AND d.hidden=0 AND ${visible} AND ${access} ORDER BY votes DESC,d.created DESC LIMIT 100`,id,s.week,id,id))
 const milestones=await read(q(`SELECT e.id,e.display_name name,m.label,m.stamp FROM (
  SELECT owner,'Launched '||title label,changed stamp FROM br_pitch WHERE stage=3 AND hidden=0
  UNION ALL SELECT winner,'Completed '||title,closed FROM sx_task WHERE state='awarded'
  UNION ALL SELECT winner,'Won '||title,created FROM sx_promo WHERE state='approved' AND winner IS NOT NULL
  UNION ALL SELECT sender,'Collaborated on '||title,created FROM district_projects d JOIN employees a ON a.id=d.recipient WHERE a.is_public=1 AND a.status='ACTIVE' AND d.stage='completed' AND d.author_ok=1 AND d.partner_ok=1 AND NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND ((w.player=d.sender AND w.peer=d.recipient) OR (w.peer=d.sender AND w.player=d.recipient) OR (w.player=d.recipient AND w.peer=?) OR (w.peer=d.recipient AND w.player=?)))
  UNION ALL SELECT person,'Finished season '||season||' with '||points||' points',season*90*86400000+unixepoch('2026-12-16')*1000 FROM sx_finish
 ) m JOIN employees e ON e.id=m.owner WHERE ${visible} AND ${access} ORDER BY stamp DESC LIMIT 24`,id,id,id,id))
 return ok({prefs:prefs||{},friends,visitors,debate,milestones,mod})
}
export async function seasons(request,env,cors,h){
 const url=new URL(request.url),params=url.searchParams,path=url.pathname.slice(9),write=request.method==='POST'
 if(!write&&request.method!=='GET')fail(405,'Unsupported method.')
 const session=await (write?h.requireSession:h.optionalSession)(request,env)
 const id=Number(session?.employee_id||0),db=env.DB,q=queries(db),now=Date.now(),s=calendar(now)
 if(!id&&['store','wallets','brief','audio','wrapped'].includes(path))fail(401,'Sign in to continue.')
 await setup(db,h)
 const b=write?await h.readJson(request,4096):{}
 if(write)await h.securityRateLimit(request,env,path==='social'&&b.action==='ping'?'sx-presence':'sx-write',b.action==='ping'?100:90,600)
 const me=id?await q("SELECT is_public,display_name FROM employees WHERE id=? AND status='ACTIVE'",id).first():null
 if(id&&!me)fail(403,'Account unavailable.')
 const mod=!!(id&&['season','social','sponsors','audio'].includes(path)&&!['ping','visit','prefs','speak','vote','ticket'].includes(b.action)&&['manager','admin','supervisor'].includes(await h.portalRole(db,session)))
 const plus=!!(id&&['store','markets','career','wallets'].includes(path)&&(await memberAccess(env,session,h,{display:true})).active)
 const ok=data=>h.json({success:true,viewer:id,plus,s,now,...data},200,{...cors,'Cache-Control':'private, no-store'})
 const publicOnly=()=>{if(!id||!me.is_public)fail(403,'A public profile is required.')}
 const lookup=async who=>{
  const account=await q("SELECT id employee_id,wallet_address FROM employees WHERE id=?",who).first()
  return (await memberAccess(env,account,h,{display:true})).active
 }
 const ctx={lookup,db,q,id,s,write,b,me,now,ok,read,access,visible,str,num,fail,plus,mod,publicOnly,env,params,session}
 if(path==='settings'&&!write&&id)return ok(await q('SELECT visits,online FROM sx_prefs WHERE person=?',id).first()||{})
 if(path==='brief'&&!write)return ok(await briefing(ctx))
 if(path==='pulse'&&!write)return headlines(ctx)
 if(path==='wrapped'&&!write)return wrapped(ctx,()=>q(standing+'SELECT points,place FROM ranked WHERE person=?',...range(s),id).first())
 if(path==='career'&&!write)return career(ctx)
 if(path==='career'&&write&&b.action==='showcase'){
  const keys=['shifts','projects','launches','endorsements','bounties','wins','accuracy']
  const items=keys.filter(k=>b[k]==='on')
  if(!items.length||items.length>3)fail(400,'Choose one to three highlights.')
  await q('INSERT OR REPLACE INTO sx_display VALUES(?,?)',id,items.join(',')).run()
  return ok({})
 }
 const route={season,store,tasks,sponsors,social,markets,wallets,audio}
 if(!Object.hasOwn(route,path))fail(404,'View unavailable.')
 return route[path](ctx)
}
