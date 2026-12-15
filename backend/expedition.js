import {earned,selection} from './paused-play/ascent/collection.js'
import {onTrail,pitch} from './paused-play/ascent/climb.js'
import {weight,capacity} from './paused-play/ascent/survival.js'
import {summitStatus,checkpoint} from './ascent-save.js'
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
   'CREATE TABLE IF NOT EXISTS peak_people(player INTEGER PRIMARY KEY,seen INTEGER,x REAL,y REAL,skin INTEGER,camp INTEGER,color INTEGER,walk_z REAL,tier INTEGER DEFAULT 0,display TEXT)',
   'CREATE INDEX IF NOT EXISTS peak_seen ON peak_people(seen)',
   'CREATE TABLE IF NOT EXISTS peak_visits(owner INTEGER,player INTEGER,camp INTEGER,seen INTEGER,PRIMARY KEY(owner,player))',
   'CREATE TABLE IF NOT EXISTS peak_gifts(owner INTEGER,player INTEGER,item TEXT,sent INTEGER,claimed INTEGER,PRIMARY KEY(owner,player))',
   'CREATE TABLE IF NOT EXISTS peak_notes(owner INTEGER,player INTEGER,msg INTEGER,sent INTEGER,PRIMARY KEY(owner,player))'
  ].map(q=>db.prepare(q)))
  const columns=async()=> (await db.prepare('PRAGMA table_info(peak_people)').all()).results.map(c=>c.name)
  const existing=await columns()
  for(const [name,type] of [['walk_z','REAL'],['tier','INTEGER DEFAULT 0'],['display','TEXT']]){
   if(existing.includes(name))continue
   try{await db.prepare('ALTER TABLE peak_people ADD COLUMN '+name+' '+type).run()}
   catch(error){if(!(await columns()).includes(name))throw error}
  }
  ready=db
 }
 const fail=()=>{throw Object.assign(Error('Check the camp and try again.'),{status:400})}
 if(!id)fail()
 if(b.action==='hide'){
  await db.batch([db.prepare('DELETE FROM peak_people WHERE player=?').bind(id),db.prepare('DELETE FROM peak_visits WHERE owner=? OR player=?').bind(id,id),db.prepare('DELETE FROM peak_notes WHERE owner=? OR player=?').bind(id,id)])
  return {people:[],notes:[]}
 }
 if(await db.prepare('SELECT 1 FROM mf_timeouts WHERE target=? AND until>?').bind(id,now).first())throw Object.assign(Error('World access paused.'),{status:403})
 const cutoff=now-7*86400000
 const args=[id,id,id,now]
 const name=r=>r.is_public&&r.display_name?r.display_name.slice(0,22):'Climber'
 // A shared camp may outlive its owner's live position. Only present visitors
 // on the same ledge can enter, write notes or leave supplies.
 const nearby=`a.camp>=0 AND a.seen>? AND EXISTS(SELECT 1 FROM peak_people v
  WHERE v.player=? AND v.seen>? AND abs(v.y-a.camp*20)<1.1)`
 const visitArgs=[cutoff,id,now-60000]
 if(b.action==='visit'){
  if(!valid(b.peer,1,Number.MAX_SAFE_INTEGER)||!valid(b.camp,0,1049))fail()
  const r=await db.prepare(`INSERT INTO peak_visits(owner,player,camp,seen)
    SELECT a.player,?,a.camp,? FROM peak_people a ${visible}
    AND a.player=? AND a.camp=? AND ${nearby}
    ON CONFLICT(owner,player) DO UPDATE SET camp=excluded.camp,seen=excluded.seen`)
    .bind(id,now,...args,b.peer,b.camp,...visitArgs).run()
  const host=await db.prepare(`SELECT a.tier,a.color,a.seen,a.display,e.display_name,e.is_public FROM peak_people a ${visible}
    AND a.player=? AND a.camp=? AND ${nearby}`).bind(...args,b.peer,b.camp,...visitArgs).first()
  if(!r.meta.changes||!host)fail()
  return {host:{id:b.peer,camp:b.camp,name:name(host),tier:host.tier,color:host.color,...(host.tier===2&&host.display?selection(JSON.parse(host.display)):{}),online:now-host.seen<18000}}
 }
 if(b.action==='guestbook'){
  const entries=await db.prepare(`SELECT e.display_name,e.is_public,a.seen,a.camp,n.msg
   FROM peak_visits a LEFT JOIN peak_notes n ON n.owner=a.owner AND n.player=a.player AND n.sent>?
   ${visible} AND a.owner=? AND a.seen>? ORDER BY a.seen DESC LIMIT 16`).bind(cutoff,...args,id,cutoff).all()
  const gifts=await db.prepare(`SELECT e.display_name,e.is_public,a.item,a.player,a.sent FROM peak_gifts a
   ${visible} AND a.owner=? AND a.sent>? AND a.claimed=0 ORDER BY a.sent LIMIT 12`).bind(...args,id,cutoff).all()
  return {visits:entries.results.map(r=>({name:name(r),seen:r.seen,camp:r.camp,msg:r.msg})),
   gifts:gifts.results.map(r=>({name:name(r),item:r.item,peer:r.player,sent:r.sent}))}
 }
 if(b.action==='give'||b.action==='claim'){
  const give=b.action==='give'
  if(!valid(b.peer,1,Number.MAX_SAFE_INTEGER)||b.peer===id||!['wood','berries','meals'].includes(b.item))fail()
  const {revision,save}=await checkpoint(db,id,{action:'load'},now)
  if(!save?.pack||save.hold||revision!==b.revision||save.n>=1050)fail()
  const bag=save.pack
  if(give){
   if(!bag[b.item]||save.n!==b.camp)fail()
   bag[b.item]--
  }else{
   if(weight(bag)>=capacity||!Number.isSafeInteger(b.sent))fail()
   bag[b.item]++
  }
  // Inventory and mailbox change together, guarded by the same checkpoint
  // revision. A retried request cannot spend or collect the item twice.
  const check=give?`SELECT 1 FROM peak_people a ${visible}
   AND a.player=? AND a.camp=? AND ${nearby}
   AND EXISTS(SELECT 1 FROM peak_visits v WHERE v.owner=a.player AND v.player=? AND v.camp=a.camp AND v.seen>?)
   AND NOT EXISTS(SELECT 1 FROM peak_gifts g WHERE g.owner=a.player AND g.player=? AND (g.sent>? OR (g.sent>? AND g.claimed=0)))
   AND (SELECT count(*) FROM peak_gifts g WHERE g.owner=a.player AND g.sent>? AND g.claimed=0)<12`:
   `SELECT 1 FROM peak_gifts a ${visible} AND a.owner=? AND a.player=? AND a.item=? AND a.sent=? AND a.sent>? AND a.claimed=0`
  const params=give?[...args,b.peer,b.camp,...visitArgs,id,now-600000,id,now-86400000,cutoff,cutoff]:
   [...args,id,b.peer,b.item,b.sent,cutoff]
  const [update]=await db.batch([
   db.prepare('UPDATE ascent_saves SET payload=?,revision=revision+1 WHERE player=? AND revision=? AND EXISTS('+check+')')
    .bind(JSON.stringify(save),id,revision,...params),
   give?db.prepare('INSERT OR REPLACE INTO peak_gifts(owner,player,item,sent,claimed) SELECT ?,?,?,?,0 WHERE changes()=1').bind(b.peer,id,b.item,now):
    db.prepare('UPDATE peak_gifts SET claimed=1 WHERE changes()=1 AND owner=? AND player=? AND sent=?').bind(id,b.peer,b.sent)
  ])
  if(!update.meta.changes)fail()
  return {owner:id,revision:revision+1,save}
 }
 if(b.action==='note'){
  if(!valid(b.peer,1,Number.MAX_SAFE_INTEGER)||!valid(b.msg,0,3))fail()
  const r=await db.prepare(`INSERT INTO peak_notes(owner,player,msg,sent)
    SELECT a.player,?,?,? FROM peak_people a ${visible}
    AND a.player=? AND ${nearby}
    ON CONFLICT(owner,player) DO UPDATE SET msg=excluded.msg,sent=excluded.sent`)
    .bind(id,b.msg,now,...args,b.peer,cutoff,id,now-60000).run()
  if(!r.meta.changes)fail()
  return {}
 }
 if(b.action==='check')return {shared:!!await db.prepare('SELECT 1 FROM peak_people WHERE player=? AND seen>?').bind(id,cutoff).first()}
 if(b.action!=='sync'||!valid(b.skin,0,25)||!valid(b.tier??0,0,2)||!valid(b.color,0,3)||!valid(b.camp,-1,1049)||
  !Number.isFinite(b.x)||!Number.isFinite(b.y)||b.y<0||b.y>21000)fail()
 const walkZ=b.walkZ??null
 if(walkZ===null?Math.abs(b.x)>8:!onTrail(Math.floor(b.y/pitch),b.x,walkZ)||b.y%pitch>1.1)fail()
 if(b.skin===2&&!await summitStatus(db,id,true))b={...b,skin:0}
 // Publish a snapshot only on explicit sharing. Reading a visit never
 // consults later private changes to a climber's save.
 let display=null
 if(b.tier===2&&b.camp>=0&&b.display!==undefined){
  const {save}=await checkpoint(db,id,{action:'load'},now)
  const wanted=JSON.stringify(selection(b.display))
  if(save?.camp?.tier===2&&save.camp.n===b.camp&&wanted===JSON.stringify(earned(save,save.camp)))display=wanted
 }
 await db.prepare(`INSERT INTO peak_people(player,seen,x,y,skin,camp,color,walk_z,tier,display) VALUES(?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(player) DO UPDATE SET seen=excluded.seen,x=excluded.x,y=excluded.y,skin=excluded.skin,
   camp=excluded.camp,color=excluded.color,walk_z=excluded.walk_z,tier=excluded.tier,
   display=CASE WHEN camp=excluded.camp AND tier=excluded.tier THEN coalesce(excluded.display,display) ELSE excluded.display END`)
   .bind(id,now,b.x,b.y,b.skin,b.camp,b.color,walkZ,b.tier??0,display).run()
 const rows=await db.prepare(`SELECT a.*,e.display_name,e.is_public FROM peak_people a ${visible}
 AND ((seen>? AND abs(y-?)<25) OR (camp>=0 AND seen>? AND abs(camp*20-?)<35)) ORDER BY (camp>=0 AND abs(camp*20-?)<1.1) DESC,seen DESC LIMIT 14`)
 .bind(...args,now-18000,b.y,cutoff,b.y,b.y).all()
 const inbox=await db.prepare(`SELECT e.display_name,e.is_public,a.msg FROM peak_notes a ${visible}
 AND a.owner=? AND a.sent>? ORDER BY a.sent DESC LIMIT 12`).bind(...args,id,cutoff).all()
 return {...(display?{published:true}:{}),notes:inbox.results.map(r=>({name:name(r),msg:r.msg})),people:rows.results.map(r=>({
  id:r.player,name:name(r),camp:r.camp,color:r.color,tier:r.tier??0,
  ...(now-r.seen<18000?{x:r.x,y:r.y,skin:r.skin,...(r.walk_z!=null?{walkZ:r.walk_z}:{})}:{})
 }))}
}
