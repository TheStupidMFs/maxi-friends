// Private progress is independent of the opt-in public presence table.
import {levels,peak,makePitch} from '../play/ascent/climb.js'
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
function invalid(){throw Object.assign(Error('Invalid expedition checkpoint.'),{status:400})}
function canonical(s){
 if(s===null)return null
 if(!s||!int(s.n,0,levels)||!int(s.stamps,0,16777215)||!int(s.skin,15,25)||
    !int(s.camp?.n,-1,Math.min(s.n,levels-1))||!int(s.camp?.color,0,3)||
    !int(s.bolts,0,2)||!int(s.steps,0,1e9)||!int(s.clips,0,1e9)||!int(s.falls,0,1e9)||
    !Number.isFinite(s.time)||s.time<0||s.time>1e10||
    !Number.isFinite(s.grip)||s.grip<0||s.grip>100||
    !Number.isFinite(s.best)||s.best<s.n*20||s.best>peak)invalid()
 const holds=s.n===levels?[]:makePitch(s.n)
 function key(a){
  if(a===null)return null
  if(!Array.isArray(a)||a.length!==2||!holds.some(q=>q.row===a[0]&&q.line===a[1]))invalid()
  return a
 }
 const hold=key(s.hold),anchor=key(s.anchor)
 if(anchor&&(!hold||anchor[0]>hold[0]))invalid()
 const {n,stamps,skin,steps,clips,falls,bolts,time,grip,best,camp}=s
 return {n,stamps,skin,steps,clips,falls,bolts,time,grip,best,hold,anchor,camp:{n:camp.n,color:camp.color}}
}
let initialized
export async function checkpoint(db,id,b){
 if(!int(id,1,Number.MAX_SAFE_INTEGER))invalid()
 if(initialized!==db){
  await db.prepare('CREATE TABLE IF NOT EXISTS ascent_saves(player INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)').run()
  initialized=db
 }
 const read=async()=>{
  const r=await db.prepare('SELECT revision,payload FROM ascent_saves WHERE player=?').bind(id).first()
  return {owner:id,revision:r?.revision??0,save:r?JSON.parse(r.payload):null}
 }
 if(b.action==='load')return read()
 if(b.action!=='save'||!int(b.revision,0,Number.MAX_SAFE_INTEGER-1))invalid()
 const payload=JSON.stringify(canonical(b.save))
 // Keep a revision even on restart so old devices cannot revive a deleted run.
 const r=await (b.revision===0?
  db.prepare('INSERT OR IGNORE INTO ascent_saves(player,revision,payload) VALUES(?,1,?)').bind(id,payload):
  db.prepare('UPDATE ascent_saves SET payload=?,revision=revision+1 WHERE player=? AND revision=?').bind(payload,id,b.revision)).run()
 return r.meta.changes?{owner:id,revision:b.revision+1}:{...await read(),conflict:true}
}
