import {onTrail,pitch} from '../play/ascent/climb.js'
import {summitStatus} from './ascent-save.js'
// A non-ranked presence snapshot. Never used for XP, payments or match scores.
let ready
const valid=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b
const visible=`JOIN employees e ON e.id=a.player AND e.status='ACTIVE'
 WHERE a.player<>? AND NOT EXISTS (SELECT 1 FROM world_social w WHERE w.state='block'
 AND ((w.player=? AND w.peer=a.player) OR (w.peer=? AND w.player=a.player)))
 AND NOT EXISTS (SELECT 1 FROM mf_timeouts t WHERE t.target=a.player AND t.until>?)`
export async function expedition(db,id,b,now=Date.now()){
 if(ready!==db){
  await db.batch([
   'CREATE TABLE IF NOT EXISTS peak_people(player INTEGER PRIMARY KEY,seen INTEGER,x REAL,y REAL,skin INTEGER,camp INTEGER,color INTEGER,walk_z REAL)',
   'CREATE INDEX IF NOT EXISTS peak_seen ON peak_people(seen)',
   'CREATE TABLE IF NOT EXISTS peak_notes(owner INTEGER,player INTEGER,msg INTEGER,sent INTEGER,PRIMARY KEY(owner,player))'
  ].map(q=>db.prepare(q)))
  // Shared camps from before the open trails have no depth coordinate.
  const hasDepth=async()=> (await db.prepare('PRAGMA table_info(peak_people)').all()).results.some(c=>c.name==='walk_z')
  if(!await hasDepth()){
   try{await db.prepare('ALTER TABLE peak_people ADD COLUMN walk_z REAL').run()}
   catch(error){if(!await hasDepth())throw error}
  }
  ready=db
 }
 const fail=()=>{throw Object.assign(Error('Check the camp and try again.'),{status:400})}
 if(!id)fail()
 if(b.action==='hide'){
  await db.batch([db.prepare('DELETE FROM peak_people WHERE player=?').bind(id),db.prepare('DELETE FROM peak_notes WHERE owner=? OR player=?').bind(id,id)])
  return {people:[],notes:[]}
 }
 if(await db.prepare('SELECT 1 FROM mf_timeouts WHERE target=? AND until>?').bind(id,now).first())throw Object.assign(Error('World access paused.'),{status:403})
 const cutoff=now-7*86400000
 const args=[id,id,id,now]
 if(b.action==='note'){
  if(!valid(b.peer,1,Number.MAX_SAFE_INTEGER)||!valid(b.msg,0,3))fail()
  const r=await db.prepare(`INSERT INTO peak_notes(owner,player,msg,sent)
    SELECT a.player,?,?,? FROM peak_people a ${visible}
    AND a.player=? AND a.camp>=0 AND a.seen>? AND EXISTS(SELECT 1 FROM peak_people WHERE player=? AND seen>?)
    ON CONFLICT(owner,player) DO UPDATE SET msg=excluded.msg,sent=excluded.sent`)
    .bind(id,b.msg,now,...args,b.peer,cutoff,id,now-60000).run()
  if(!r.meta.changes)fail()
  return {}
 }
 if(b.action==='check')return {shared:!!await db.prepare('SELECT 1 FROM peak_people WHERE player=? AND seen>?').bind(id,cutoff).first()}
 if(b.action!=='sync'||!valid(b.skin,0,25)||!valid(b.color,0,3)||!valid(b.camp,-1,1049)||
  !Number.isFinite(b.x)||!Number.isFinite(b.y)||b.y<0||b.y>21000)fail()
 const walkZ=b.walkZ??null
 if(walkZ===null?Math.abs(b.x)>8:!onTrail(Math.floor(b.y/pitch),b.x,walkZ)||b.y%pitch>1.1)fail()
 if(b.skin===2&&!await summitStatus(db,id,true))b={...b,skin:0}
 await db.prepare('INSERT OR REPLACE INTO peak_people(player,seen,x,y,skin,camp,color,walk_z) VALUES(?,?,?,?,?,?,?,?)').bind(id,now,b.x,b.y,b.skin,b.camp,b.color,walkZ).run()
 const rows=await db.prepare(`SELECT a.*,e.display_name,e.is_public FROM peak_people a ${visible}
 AND ((seen>? AND abs(y-?)<25) OR (camp>=0 AND seen>? AND abs(camp*20-?)<35)) ORDER BY seen DESC LIMIT 14`)
 .bind(...args,now-18000,b.y,cutoff,b.y).all()
 const inbox=await db.prepare(`SELECT e.display_name,e.is_public,a.msg FROM peak_notes a ${visible}
 AND a.owner=? AND a.sent>? ORDER BY a.sent DESC LIMIT 12`).bind(...args,id,cutoff).all()
 const name=r=>r.is_public&&r.display_name?r.display_name.slice(0,22):'Climber'
 return {notes:inbox.results.map(r=>({name:name(r),msg:r.msg})),people:rows.results.map(r=>({
  id:r.player,name:name(r),camp:r.camp,color:r.color,
  ...(now-r.seen<18000?{x:r.x,y:r.y,skin:r.skin,...(r.walk_z!=null?{walkZ:r.walk_z}:{})}:{})
 }))}
}
