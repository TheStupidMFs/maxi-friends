// Private progress is independent of the opt-in public presence table.
import {trailRecord,validRecord} from './paused-play/ascent/backcountry.js'
import {earned,validDisplay} from './paused-play/ascent/collection.js'
import {readPack} from './paused-play/ascent/survival.js'
import {onTrail,levels,peak,makePitch} from './paused-play/ascent/climb.js'
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
function invalid(){throw Object.assign(Error('Invalid expedition checkpoint.'),{status:400})}
function canonical(s){
 if(s===null)return null
 if(!s||!int(s.n,0,levels)||!int(s.stamps,0,16777215)||!int(s.skin,0,25)||
    !int(s.camp?.n,-1,Math.min(s.n,levels-1))||!int(s.camp?.color,0,3)||!int(s.camp?.tier??0,0,2)||
    !int(s.bolts,0,2)||!int(s.steps,0,1e9)||!int(s.clips,0,1e9)||!int(s.falls,0,1e9)||
    !Number.isFinite(s.time)||s.time<0||s.time>1e10||
    !Number.isFinite(s.grip)||s.grip<0||s.grip>100||
    !Number.isFinite(s.best)||s.best<s.n*20||s.best>peak)invalid()
 if(!int(s.tea??0,0,2)||!int(s.met??0,0,2097151)||!int(s.stocked??-1,-1,s.n))invalid()
 if(!int(s.caves??0,0,2097151)||!int(s.rescues??0,0,2097151)||!int(s.mission??-1,-1,20))invalid()
 const hand=s.hand??0,strain=s.strain??0
 if(!int(hand,-1,1)||!Number.isFinite(strain)||strain<0||strain>4.5)invalid()
 if(!validRecord(s)||!validDisplay(s,s.camp))invalid()
 const pack=readPack(s.pack)
 if(!pack)invalid()
 const holds=s.n===levels?[]:makePitch(s.n)
 function key(a){
  if(a===null)return null
  if(!Array.isArray(a)||a.length!==2||!holds.some(q=>q.row===a[0]&&q.line===a[1]))invalid()
  return a
 }
 const hold=key(s.hold),anchor=key(s.anchor),brace=key(s.brace??null)
 if(brace&&(!hold||brace[0]+1!==hold[0]))invalid()
 if(anchor&&(!hold||anchor[0]>hold[0]))invalid()
 const {n,stamps,skin,steps,clips,falls,bolts,time,grip,best,camp}=s
 return {pack,...trailRecord(s),...(!hold&&onTrail(n,s.walkX,s.walkZ)?{walkX:s.walkX,walkZ:s.walkZ}:{}),n,hand,brace,strain,stamps,skin,steps,clips,falls,bolts,time,grip,best,hold,anchor,caves:s.caves??0,rescues:s.rescues??0,mission:s.mission??-1,tea:s.tea??0,met:s.met??0,stocked:s.stocked??-1,camp:{n:camp.n,color:camp.color,...earned(s,camp),...(camp.tier!=null?{tier:camp.tier}:{})}}
}
let initialized
async function init(db){
 if(initialized===db)return
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS ascent_saves(player INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS summit_records(player INTEGER PRIMARY KEY, origin INTEGER, started INTEGER, earned INTEGER)'),
  // Migrate existing Phase 3 cloud saves once, before accepting new writes.
  db.prepare(`INSERT OR IGNORE INTO summit_records(player,origin,started,earned)
    SELECT player, MIN(1000,json_extract(payload,'$.n')), unixepoch()*1000-500000,
    CASE WHEN json_extract(payload,'$.n')=1050 AND json_extract(payload,'$.steps')>=24150
      AND json_extract(payload,'$.time')>=10500 THEN unixepoch()*1000 END
    FROM ascent_saves WHERE payload<>'null' AND NOT EXISTS(SELECT 1 FROM summit_records WHERE player=0)`),
  db.prepare('INSERT OR IGNORE INTO summit_records(player,origin,started) VALUES(0,0,0)')
 ])
 initialized=db
}
export async function summitStatus(db,id,own=false){
 await init(db)
 const r=await db.prepare(`SELECT 1 FROM summit_records r JOIN employees e ON e.id=r.player
  WHERE player=? AND earned IS NOT NULL AND e.status='ACTIVE' AND (e.is_public=1 OR ?=1)`).bind(id,Number(own)).first()
 return !!r
}
export async function checkpoint(db,id,b,now=Date.now()){
 if(!int(id,1,Number.MAX_SAFE_INTEGER))invalid()
 await init(db)
 const status=async()=>!!(await db.prepare('SELECT earned FROM summit_records WHERE player=?').bind(id).first())?.earned
 const read=async()=>{
  const r=await db.prepare('SELECT revision,payload FROM ascent_saves WHERE player=?').bind(id).first()
  return {owner:id,revision:r?.revision??0,save:r?JSON.parse(r.payload):null,maxi:await status()}
 }
 if(b.action==='load')return read()
 if(b.action!=='save'||!int(b.revision,0,Number.MAX_SAFE_INTEGER-1))invalid()
 const run=canonical(b.save)
 if(run?.skin===2&&!await status())run.skin=0
 const payload=JSON.stringify(run)
 const write=b.revision===0?
  db.prepare('INSERT OR IGNORE INTO ascent_saves(player,revision,payload) VALUES(?,1,?)').bind(id,payload):
  db.prepare('UPDATE ascent_saves SET payload=?,revision=revision+1 WHERE player=? AND revision=?').bind(payload,id,b.revision)
 // One transaction. A rejected revision cannot establish an origin or grant a badge.
 // Require server elapsed time from the first checkpoint, including at least
 // the final stage for imported runs. A restart never clears earned status.
 const batch=[write]
 if(!run){
  batch.push(db.prepare('DELETE FROM summit_records WHERE changes()=1 AND player=? AND earned IS NULL').bind(id))
 }else if(run.n<levels){
  batch.push(db.prepare(`INSERT OR IGNORE INTO summit_records(player,origin,started)
    SELECT ?,?,? WHERE changes()=1`).bind(id,Math.min(levels-50,run.n),now))
 }else if(run.steps>=levels*23&&run.time>=levels*10){
  batch.push(db.prepare(`UPDATE summit_records SET earned=? WHERE changes()=1 AND player=?
   AND earned IS NULL AND ?-started >= (?-origin)*10000`).bind(now,id,now,levels))
 }
 const [r]=await db.batch(batch)
 return r.meta.changes?{owner:id,revision:b.revision+1,maxi:await status()}:{...await read(),conflict:true}
}
