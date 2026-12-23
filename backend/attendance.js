import {friendsInstall,friendsGrant} from './friends.js'
const reject=(status,message)=>{throw Object.assign(Error(message),{status})}
export async function attendance(db,id,b,day,eligible,now=Date.now()){
 if(!Number.isSafeInteger(b.item)||!Number.isSafeInteger(b.hub))reject(400,'Select an event.')
 const q=(sql,...values)=>db.prepare(sql).bind(...values)
 const event=await q(`SELECT c.applicant,a.starts FROM studio_entries a JOIN token_claims c ON c.id=a.hub
 JOIN employees e ON e.id=c.applicant WHERE a.hub=? AND a.id=? AND a.kind='Event'
 AND a.closed=0 AND c.state='approved' AND c.asset NOT LIKE 'sandbox:%' AND e.status='ACTIVE' AND e.is_public=1`,b.hub,b.item).first()
 if(!event||now<event.starts||now>=event.starts+3600000)reject(409,'Check in during the first hour of the event.')
 await db.prepare('CREATE TABLE IF NOT EXISTS friends_codes(hub INTEGER,item INTEGER,owner INTEGER,code TEXT,expires INTEGER,PRIMARY KEY(hub,item))').run()
 if(id===event.applicant){
  if(b.action!=='host')reject(403,'Hosts cannot claim attendance.')
  const code=crypto.randomUUID().slice(0,8).toUpperCase()
  await q(`INSERT INTO friends_codes VALUES(?,?,?,?,?) ON CONFLICT(hub,item) DO UPDATE SET
    code=excluded.code,expires=excluded.expires,owner=excluded.owner WHERE expires<=? OR owner<>excluded.owner`,
    b.hub,b.item,id,code,Math.min(now+600000,event.starts+3600000),now).run()
  return q('SELECT code,expires FROM friends_codes WHERE hub=? AND item=? AND owner=?',b.hub,b.item,id).first()
 }
 if(b.action!=='attend')reject(403,'Only the event owner can show the code.')
 const code=String(b.code||'').trim().toUpperCase()
 if(!/^[0-9A-F]{8}$/.test(code)||!await q(`SELECT 1 FROM friends_codes c JOIN studio_activity a ON c.hub=a.hub AND c.item=a.item
 JOIN employees e ON e.id=a.member WHERE c.hub=? AND c.item=? AND c.owner=? AND c.code=? AND c.expires>?
 AND a.member=? AND a.kind='rsvp' AND a.hits=1 AND e.status='ACTIVE' AND e.is_public=1`,b.hub,b.item,event.applicant,code,now,id).first())
  reject(403,'Check your RSVP, public profile and current host code.')
 await friendsInstall(db)
 // Stable per-event key prevents another claim across Pacific midnight.
 const key='event/'+b.hub+'/'+b.item
 await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS friends_event_once ON friends_points(owner,kind) WHERE substr(kind,1,6)='event/'").run()
 await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS friends_event_day ON friends_points(owner,day) WHERE substr(kind,1,6)='event/'").run()
 if(await q("SELECT 1 FROM friends_points WHERE owner=? AND substr(kind,1,6)='event/' AND (day=? OR kind=?)",id,day,key).first())return {credited:false}
 const result=await friendsGrant(db,id,day,[[key,25]],await eligible())
 return {credited:!!result[0].meta?.changes}
}
