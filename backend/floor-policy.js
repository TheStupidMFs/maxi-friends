// Omitted or unknown settings cannot publish email posts. Pausing is separate
// from rollout so it cannot accidentally open an account during a rehearsal.
import {entitlement} from './plus.js'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
export const paused=env=>env.FLOOR_EMAIL_PAUSED==='yes'
export const released=env=>env.FLOOR_EMAIL_RELEASE==='open'
export const pauseMessage='Free email posting is paused. You can still browse the Floor.'
export async function emailWriter(env,s,display=false){
 if(!released(env)||s.account_type!=='builder'||!s.wallet_address?.startsWith('member:'))return null
 // Both providers require verification in access.js before a mapping is saved.
 // Match the authenticated account, never an email value supplied by a client.
 const member=await env.DB.prepare(`SELECT e.created_at FROM employees e JOIN mf_logins l ON l.account=e.wallet_address
  WHERE e.id=? AND e.status='ACTIVE' AND e.wallet_address=? AND l.kind IN ('email','google')`)
  .bind(s.employee_id,s.wallet_address).first()
 if(!member)return null
 if(paused(env)||(await setting(env.DB)).paused){
  const plus=await entitlement(env,s.employee_id,display)
  if(!plus?.active||plus.privatePass)return {paused:true}
 }
 return member
}
export function firstDay(member){
 const time=Date.parse(String(member.created_at).replace(' ','T').replace(/(\d\d:\d\d:\d\d)$/,'$1Z'))
 return !Number.isFinite(time)||Date.now()-time<86400000
}
export function checkLink(text){
 if(/(https?:|www\.|[a-z0-9-]+\.[a-z]{2,63}\b|(?:\d{1,3}\.){3}\d{1,3})/iu.test(text.normalize('NFKC').replace(/\p{Cf}/gu,'')))
  fail(403,'Links unlock after your first 24 hours. Try plain text for now.')
}
export const socialTable='CREATE TABLE IF NOT EXISTS world_social(player INTEGER,peer INTEGER,state TEXT,PRIMARY KEY(player,peer))'
// Only server-selected SQL columns and bound placeholders go here.
export const visible=(author,viewer)=>`NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block'
 AND ((w.player=${author} AND w.peer=${viewer}) OR (w.peer=${author} AND w.player=${viewer})))`
export async function blocked(db,a,b){
 return !!await db.prepare("SELECT 1 FROM world_social WHERE state='block' AND ((player=? AND peer=?) OR (player=? AND peer=?))").bind(a,b,b,a).first()
}
// Compare in the INSERT itself so simultaneous retries cannot both win.
const canonical=field=>`lower(replace(replace(replace(replace(${field},' ',''),char(10),''),char(13),''),char(9),''))`
export const sameBody=canonical('body')+'='+canonical('?')
export const recent="created_at>=datetime('now','-10 minutes')"

const installed=new WeakSet()
async function switchTable(db){
 if(installed.has(db))return
 await db.prepare('CREATE TABLE IF NOT EXISTS mf_floor_switch(id INTEGER PRIMARY KEY,paused INTEGER NOT NULL,actor INTEGER,changed TEXT DEFAULT CURRENT_TIMESTAMP)').run()
 installed.add(db)
}
async function setting(db){
 await switchTable(db)
 return await db.prepare('SELECT id,paused FROM mf_floor_switch ORDER BY id DESC LIMIT 1').first()||{id:0,paused:0}
}
export async function floorSwitch(request,env,cors,h){
 const s=await h.requireSession(request,env)
 if(!await h.isPlatformOwner(env.DB,s))fail(403,'Only the platform owner can change Floor posting.')
 let row=await setting(env.DB)
 if(request.method==='POST'){
  const data=await h.readJson(request)
  if(typeof data?.paused!=='boolean'||!Number.isSafeInteger(data.revision))fail(400,'Choose pause or resume.')
  const result=await env.DB.prepare(`INSERT INTO mf_floor_switch(paused,actor)
    SELECT ?,? WHERE coalesce((SELECT max(id) FROM mf_floor_switch),0)=?`)
    .bind(Number(data.paused),s.employee_id,data.revision).run()
  if(!result.meta.changes)fail(409,'The setting changed. Refresh before trying again.')
  row=await setting(env.DB)
 }
 return h.json({success:true,revision:row.id,released:released(env),forced:paused(env),paused:paused(env)||!!row.paused},200,cors)
}

export async function manageBlocks(request,env,cors,h){
 const s=await h.requireSession(request,env),db=env.DB,id=Number(s.employee_id)
 await db.prepare(socialTable).run()
 if(request.method==='POST'){
  await h.securityRateLimit(request,env,'floor-block-'+id,30,60)
  const data=await h.readJson(request)
  const peer=h.positiveId(data?.peer,'Choose a member.')
  if(peer===id||typeof data?.blocked!=='boolean')fail(400,'Choose another member.')
  if(data.blocked){
   const saved=await db.prepare("INSERT OR REPLACE INTO world_social(player,peer,state) SELECT ?,id,'block' FROM employees WHERE id=? AND status='ACTIVE'").bind(id,peer).run()
   if(!saved.meta.changes)fail(404,'Member not found.')
  }else await db.prepare("DELETE FROM world_social WHERE player=? AND peer=? AND state='block'").bind(id,peer).run()
 }
 const {results}=await db.prepare(`SELECT b.peer,e.display_name name FROM world_social b
   LEFT JOIN employees e ON e.id=b.peer WHERE b.player=? AND b.state='block' ORDER BY b.peer`).bind(id).all()
 return h.json({success:true,items:results},200,cors)
}
