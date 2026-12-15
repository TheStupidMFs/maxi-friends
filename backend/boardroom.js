import {installIdeas} from './ideas.js'
import {installDistrict} from './district.js'

const installed = new WeakSet()
async function setup(db,h){
 if(installed.has(db))return
 await installIdeas(db)
 await installDistrict(db)
 // Only initialize missing directories on a fresh database.
 const tables=(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('maxi_jobs','maxi_discovery_profiles','maxi_teams')").all()).results.map(r=>r.name)
 if(!tables.includes('maxi_discovery_profiles'))await h.ensureDiscoveryTables(db)
 if(!tables.includes('maxi_jobs'))await h.ensureJobsTables(db)
 if(!tables.includes('maxi_teams'))await h.ensureTeamsTables(db)
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS board_listing(pitch INTEGER PRIMARY KEY, published INTEGER NOT NULL, featured INTEGER DEFAULT 0)'),
  db.prepare('CREATE TABLE IF NOT EXISTS board_saved(member INTEGER, kind TEXT, item INTEGER, note TEXT, changed INTEGER, PRIMARY KEY(member,kind,item))')
 ])
 installed.add(db)
}
function fail(status,message){throw Object.assign(Error(message),{status})}
function key(id){
 if(!Number.isSafeInteger(id)||id<1)fail(400,'Choose a valid listing.')
 return id
}

// The owner and visitor views use the same live eligibility checks.
const profiles=`profiles AS (
 SELECT e.id, e.display_name author, e.is_public=1 AND e.status='ACTIVE' public,
 coalesce(nullif(trim(json_extract(s.content,'$.specialty')),''),trim(d.headline),'') headline,
 coalesce(nullif(json_extract(s.content,'$.open'),''),d.looking_for,'') needs,d.skills
 FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id
 LEFT JOIN shift_profile s ON s.owner=e.id AND s.published=1
)`
const projects=`projects AS (
 SELECT p.id,p.owner,p.title,p.topic,p.ask,p.stage,l.published,l.featured,n.created,n.body milestone,
 a.public,a.headline,a.author
 FROM br_pitch p JOIN profiles a ON a.id=p.owner
 LEFT JOIN board_listing l ON l.pitch=p.id
 LEFT JOIN br_note n ON n.id=(SELECT id FROM br_note WHERE pitch=p.id AND writer=p.owner
   AND kind='update' AND hidden=0 ORDER BY id DESC LIMIT 1)
 WHERE p.hidden=0
)`
const eligible="public=1 AND headline<>'' AND stage>=1 AND milestone IS NOT NULL"
const sources={
 project:`SELECT 'project' kind,id,owner,title,topic tag,milestone summary,ask detail,stage,created updated,featured
  FROM projects WHERE published IS NOT NULL AND ${eligible}`,
 person:`SELECT 'person' kind,id,id owner,author title,headline tag,needs summary,skills detail,0 stage,id updated,0 featured
  FROM profiles WHERE headline<>''`,
 team:`SELECT 'team' kind,id,owner_employee_id owner,name title,focus tag,bio summary,seeking detail,0 stage,id updated,0 featured
  FROM maxi_teams WHERE status='active'`,
 studio:`SELECT 'studio' kind,owner id,owner,title,layout tag,about summary,'' detail,0 stage,owner updated,0 featured
  FROM district_home WHERE published=1`,
 work:`SELECT 'work' kind,id,employee_id owner,title,category tag,project_name summary,'' detail,0 stage,id updated,0 featured
  FROM maxi_jobs WHERE status='open'`
}
function directory(kind){
 const parts=Object.hasOwn(sources,kind)?[sources[kind]]:Object.values(sources)
 return `WITH ${profiles},${projects}, listings AS (${parts.join(' UNION ALL ')}),
 visible AS (
 SELECT l.*,a.author FROM listings l JOIN profiles a ON a.id=l.owner WHERE a.public=1
 AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block'
 AND ((player=l.owner AND peer=?) OR (peer=l.owner AND player=?))))`
}

export async function boardroom(req,url,env,cors,h){
 const db=env.DB,get=req.method==='GET',path=url.pathname.slice('/boardroom/'.length)
 if(!get&&req.method!=='POST')fail(405,'Unsupported method.')
 const session=await (get?h.optionalSession:path==='feature'?h.requireModerator:h.requireSession)(req,env)
 const me=session?key(Number(session.employee_id)):0
 const ok=data=>h.json({success:true,me,...data},200,cors)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const rows=async(...args)=>(await q(...args).all()).results
 await h.securityRateLimit(req,env,get?'board-read':'board-write',get?90:30,60)
 await setup(db,h)
 if(get){
  const p=url.searchParams,kind=p.get('kind')||'all'
  const offset=Number(p.get('offset')||0)
  if(!Number.isSafeInteger(offset)||offset<0)fail(400,'Invalid page.')
  if(path==='mine'){
   if(!me)fail(401,'Sign in to manage your projects.')
   const items=await rows(`WITH ${profiles},${projects}
    SELECT id,title,stage,public,headline,milestone,published,(${eligible}) ready
    FROM projects WHERE owner=? ORDER BY id DESC LIMIT 13 OFFSET ?`,me,offset)
   return ok({items:items.slice(0,12),more:items.length>12})
  }
  if(path!=='browse')fail(404,'Unknown page.')
  if(!Object.hasOwn(sources,kind)&&!['all','saved'].includes(kind))fail(400,'Unknown directory.')
  if(kind==='saved'&&!me)fail(401,'Sign in to see your shortlist.')
  const term=(p.get('q')||'').trim().slice(0,80)
  const preview=kind==='all'
  const query=directory(kind)+`, matches AS (
   SELECT v.*,s.note,s.changed,s.item IS NOT NULL saved,
    v.kind='project' AND EXISTS(SELECT 1 FROM br_photo WHERE pitch=v.id) photo
   FROM visible v ${kind==='saved'?'JOIN':'LEFT JOIN'} board_saved s
   ON s.member=? AND s.kind=v.kind AND s.item=v.id
   WHERE instr(lower(title||' '||author||' '||coalesce(tag,'')||' '||coalesce(summary,'')||' '||coalesce(detail,'')),lower(?))>0
  ) `+(preview?`SELECT * FROM (SELECT *,row_number() OVER (PARTITION BY kind ORDER BY featured DESC,updated DESC,id DESC) pos FROM matches)
   WHERE pos<=3 ORDER BY kind,pos`:`SELECT * FROM matches ORDER BY ${kind==='saved'?'changed':'featured DESC,updated'} DESC,id DESC,kind LIMIT 13 OFFSET ?`)
  const items=await rows(query,me,me,me,term,...(preview?[]:[offset]))
  return ok({items:preview?items:items.slice(0,12),more:!preview&&items.length>12})
 }
 const b=await h.readJson(req,5000),id=key(b?.id)
 if(path==='listing'){
  if(b.publish===false){
   await q('DELETE FROM board_listing WHERE pitch=? AND EXISTS(SELECT 1 FROM br_pitch WHERE id=? AND owner=?)',id,id,me).run()
  }else if(b.publish===true){
   const result=await q(`WITH ${profiles},${projects} INSERT OR IGNORE INTO board_listing(pitch,published)
    SELECT id,? FROM projects WHERE owner=? AND id=? AND ${eligible}`,Date.now(),me,id).run()
   if(!result.meta.changes)fail(403,'Use your public profile, add a headline or published specialty and post a milestone at Building or later.')
  }else fail(400,'Choose a listing status.')
 }else if(path==='feature'){
  if(typeof b.featured!=='boolean')fail(400,'Choose a spotlight status.')
  const result=await q(directory('project')+` UPDATE board_listing SET featured=?
   WHERE pitch=? AND pitch IN (SELECT id FROM visible)`,me,me,b.featured?Date.now():0,id).run()
  if(!result.meta.changes)fail(404,'Only eligible, listed projects can be featured.')
 }else if(path==='save'){
  if(!Object.hasOwn(sources,b.kind)||typeof b.kind!=='string')fail(400,'Unknown listing.')
  if(b.save===false){
   await q('DELETE FROM board_saved WHERE member=? AND kind=? AND item=?',me,b.kind,id).run()
  }else if(b.save===true){
   if(typeof b.note!=='string'||b.note.length>500)fail(400,'Use up to 500 characters.')
   const result=await q(directory(b.kind)+` INSERT OR REPLACE INTO board_saved
    SELECT ?,kind,id,?,? FROM visible WHERE id=?`,me,me,me,b.note.trim(),Date.now(),id).run()
   if(!result.meta.changes)fail(404,'This listing is no longer available.')
  }else fail(400,'Choose a save status.')
 }else fail(404,'Unknown action.')
 return ok({})
}
