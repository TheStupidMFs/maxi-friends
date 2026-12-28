// Room membership is independent of public teams, profiles and token claims.
const ready=new WeakSet()
async function install(db){
 if(ready.has(db))return
 await db.batch([
  'CREATE TABLE IF NOT EXISTS mf_rooms(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER,name TEXT,about TEXT,listed INTEGER,source TEXT,invite TEXT UNIQUE,expires INTEGER,pin INTEGER,created INTEGER)',
  'CREATE TABLE IF NOT EXISTS mf_room_people(room INTEGER,person INTEGER,role TEXT,seen INTEGER DEFAULT 0,muted INTEGER DEFAULT 0,PRIMARY KEY(room,person))',
  'CREATE INDEX IF NOT EXISTS mf_room_by_user ON mf_room_people(person,role)',
  'CREATE TABLE IF NOT EXISTS mf_room_chat(id INTEGER PRIMARY KEY AUTOINCREMENT,room INTEGER,author INTEGER,body TEXT,reply INTEGER,created INTEGER,nonce TEXT,UNIQUE(room,author,nonce))',
  'CREATE INDEX IF NOT EXISTS mf_chat_order ON mf_room_chat(room,id)',
  'CREATE TABLE IF NOT EXISTS mf_room_board(id INTEGER PRIMARY KEY AUTOINCREMENT,room INTEGER,author INTEGER,kind TEXT,label TEXT,path TEXT,starts INTEGER,created INTEGER)',
  'CREATE INDEX IF NOT EXISTS mf_board_order ON mf_room_board(room,id)',
  'CREATE TABLE IF NOT EXISTS mf_room_hearts(message INTEGER,person INTEGER,PRIMARY KEY(message,person))'
 ].map(s=>db.prepare(s)))
 ready.add(db)
}
const list=async s=>(await s.all()).results
const active="role IN ('owner','admin','member')"
const clear="NOT EXISTS(SELECT 1 FROM world_social w WHERE w.state='block' AND ((w.player=?1 AND w.peer=c.author) OR (w.peer=?1 AND w.player=c.author)))"
const publicName="CASE WHEN e.is_public=1 AND e.status='ACTIVE' THEN coalesce(nullif(e.display_name,''),e.app_username,'Member') ELSE 'Member' END"
async function origins(q,id){
 const tables=await list(q("SELECT name FROM sqlite_master WHERE name IN ('maxi_teams','studio_hubs','token_claims')"))
 const has=n=>tables.some(t=>t.name===n)
 const items=[]
 if(has('maxi_teams'))items.push(...await list(q("SELECT 'team:'||id key,name FROM maxi_teams WHERE owner_employee_id=? AND status='active'",id)))
 if(has('studio_hubs')&&has('token_claims'))items.push(...await list(q("SELECT 'hub:'||h.hub key,h.symbol name FROM studio_hubs h JOIN token_claims c ON h.hub=c.id WHERE c.applicant=? AND c.state='approved' AND c.asset NOT LIKE 'sandbox:%'",id)))
 return items
}
export async function roomApi({db,q,id,b,write,now,send,error,pass,limit}){
 if(!id)error(401,'Sign in to open team chats.')
 await install(db)
 const act=write?b.action:'read'
 const room=Number(b.room),peer=Number(b.peer),msg=Number(b.message)
 const deny=()=>error(403,'This room is unavailable.')
 const text=(s,max,min=0)=>{
  if(typeof s!=='string'||s.trim().length<min||s.length>max)error(400,'Check the text length.')
  return s.trim()
 }
 if(write)await limit(act==='post'?'send':'manage',act==='post'?40:30)
 if(!write&&b.access==='create'){
  await limit('access',12)
  const access=await pass(true)
  if(access?.unavailable)error(409,'Membership verification unavailable. Please try again.')
  return send({canCreate:access?.active===true})
 }
 if(!write&&!b.room){
  const mine=await list(q(`SELECT r.id,r.name,r.about,r.source,m.role,m.muted,
    (SELECT count(*) FROM mf_room_chat c WHERE c.room=r.id AND c.id>m.seen AND c.author<>?1 AND ${clear}) unread,
    (SELECT max(c.id) FROM mf_room_chat c WHERE c.room=r.id) latest,
    (SELECT count(*) FROM mf_room_people p WHERE p.room=r.id AND p.role='pending' AND m.role IN ('owner','admin')) requests
    FROM mf_room_people m JOIN mf_rooms r ON r.id=m.room WHERE m.person=?1 AND m.${active} ORDER BY latest DESC,r.id DESC`,id))
  if(b.summary)return send({mine})
  const explore=await list(q(`SELECT r.id,r.name,r.about,m.role FROM mf_rooms r LEFT JOIN mf_room_people m ON m.room=r.id AND m.person=?1
    WHERE r.listed=1 AND (m.role IS NULL OR m.role='pending') AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((peer=?1 AND player=r.owner) OR (player=?1 AND peer=r.owner))) ORDER BY r.id DESC LIMIT 50`,id))
  return send({mine,explore,origins:await origins(q,id)})
 }
 if(act==='create'){
  const name=text(b.name,48,1),about=text(b.about||'',180),source=text(b.source||'',40)
  if(source&&!(await origins(q,id)).some(s=>s.key===source))deny()
  if(!(await pass(false))?.active)error(403,'Verify a Stupid MF NFT or join MAXI+ to create a team chat.')
  const key=crypto.randomUUID()
  await db.batch([
   q('INSERT INTO mf_rooms(owner,name,about,listed,source,invite,expires,created) VALUES(?,?,?,?,?,?,?,?)',id,name,about,b.listed===true?1:0,source,key,now+604800000,now),
   q("INSERT INTO mf_room_people(room,person,role) SELECT id,owner,'owner' FROM mf_rooms WHERE invite=?",key)
  ])
  return send({room:(await q('SELECT id FROM mf_rooms WHERE invite=?',key).first()).id})
 }
 if(act==='join'){
  const key=text(b.invite||'',40)
  const r=await q(`SELECT id FROM mf_rooms WHERE ((invite=? AND expires>?) OR (listed=1 AND id=?)) AND NOT EXISTS(SELECT 1 FROM world_social WHERE state='block' AND ((peer=? AND player=owner) OR (player=? AND peer=owner)))`,key,now,room||0,id,id).first()
  if(!r)deny()
  await q("INSERT OR IGNORE INTO mf_room_people(room,person,role) VALUES(?,?,'pending')",r.id,id).run()
  return send({requested:true})
 }
 if(!Number.isSafeInteger(room)||room<1)deny()
 const me=await q(`SELECT role,muted,seen FROM mf_room_people WHERE room=? AND person=? AND ${active}`,room,id).first()
 if(!me)deny()
 const owner=me.role==='owner',staff=owner||me.role==='admin'
 const member=`EXISTS(SELECT 1 FROM mf_room_people WHERE room=?2 AND person=?1 AND ${active})`
 const staffGate="EXISTS(SELECT 1 FROM mf_room_people WHERE room=?2 AND person=?1 AND role IN ('owner','admin'))"
 if(!write){
  const details=await q(`SELECT name,about,listed,pin,source${staff?',invite,expires':''} FROM mf_rooms WHERE id=?2 AND ${member}`,id,room).first()
  if(!details)deny()
  const members=await list(q(`SELECT CASE WHEN e.is_public=1 OR ${staffGate} THEN p.person ELSE 0 END person,p.role,${publicName} name,e.is_public public FROM mf_room_people p JOIN employees e ON e.id=p.person WHERE p.room=?2 AND ${member} AND (p.${active} OR (p.role='pending' AND ${staffGate})) ORDER BY p.role DESC`,id,room))
  const before=Number(b.before)||Number.MAX_SAFE_INTEGER
  const chat=await list(q(`SELECT c.id,CASE WHEN e.is_public=1 OR c.author=?1 THEN c.author ELSE 0 END author,c.body,c.created,c.reply,${publicName} name,
   (SELECT count(*) FROM mf_room_hearts WHERE message=c.id) hearts,
   EXISTS(SELECT 1 FROM mf_room_hearts WHERE message=c.id AND person=?1) liked
   FROM mf_room_chat c JOIN employees e ON e.id=c.author WHERE c.room=?2 AND ${member} AND ${clear} AND c.id<?3 ORDER BY c.id DESC LIMIT 60`,id,room,before))
  const board=await list(q(`SELECT id,author,kind,label,path,starts FROM mf_room_board WHERE room=?2 AND ${member} AND (starts=0 OR starts>?3) ORDER BY id DESC LIMIT 50`,id,room,now-3600000))
  const pinned=details.pin?await q(`SELECT c.body,${publicName} name FROM mf_room_chat c JOIN employees e ON e.id=c.author WHERE c.room=?2 AND c.id=?3 AND ${member} AND ${clear}`,id,room,details.pin).first():null
  return send({details,members,me,board,pinned,chat:chat.reverse()})
 }
 if(act==='board'){
  const label=text(b.label,64,1),kind=b.kind,starts=kind==='event'?Number(b.starts):0
  let path=''
  if(kind==='event'){
   if(!staff)deny()
   if(!Number.isSafeInteger(starts)||starts<now||starts>now+366*86400000)error(400,'Choose a future time within one year.')
  }else if(kind==='market'||kind==='live'){
   let u
   try{u=new URL(text(b.link,320,1))}catch{error(400,'Paste a MAXI Friends chart or channel link.')}
   const live=kind==='live',field=live?'channel':u.searchParams.has('dex')?'dex':'asset'
   const key=u.searchParams.get(field)||''
   if(!['maxifriends.com','www.maxifriends.com'].includes(u.hostname)||u.protocol!=='https:'||u.pathname.replace(/\/$/,'')!==(live?'/live':'/markets')||!/^[A-Za-z0-9:_-]{1,160}$/.test(key))error(400,'Use a MAXI Friends link to one chart or live channel.')
   path=(live?'/live/':'/markets/')+'?'+new URLSearchParams({[field]:key})
  }else deny()
  const gate=kind==='event'?staffGate:member
  await q(`INSERT INTO mf_room_board(author,room,kind,label,path,starts,created) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE ${gate}`,id,room,kind,label,path,starts,now).run()
 }else if(act==='unboard'){
  await q(`DELETE FROM mf_room_board WHERE room=?2 AND id=?3 AND (author=?1 OR ${staffGate})`,id,room,msg).run()
 }else if(act==='post'){
  const body=text(b.body,800,1),nonce=text(b.nonce,64,12)
  await q(`INSERT OR IGNORE INTO mf_room_chat(author,room,body,reply,created,nonce)
   SELECT ?1,?2,?3,?4,?5,?6 WHERE ${member} AND (?4=0 OR EXISTS(SELECT 1 FROM mf_room_chat c WHERE c.room=?2 AND c.id=?4 AND ${clear}))`,id,room,body,msg||0,now,nonce).run()
  if(!await q('SELECT id FROM mf_room_chat WHERE room=? AND author=? AND nonce=?',room,id,nonce).first())deny()
 }else if(act==='seen'){
  await q('UPDATE mf_room_people SET seen=max(seen,?) WHERE room=? AND person=? AND EXISTS(SELECT 1 FROM mf_room_chat WHERE room=? AND id=?)',msg,room,id,room,msg).run()
 }else if(act==='mute'){
  await q('UPDATE mf_room_people SET muted=? WHERE room=? AND person=?',b.value?1:0,room,id).run()
 }else if(act==='leave'&&!owner){
  await q("DELETE FROM mf_room_people WHERE room=? AND person=? AND role<>'owner'",room,id).run()
 }else if(act==='rotate'&&owner){
  await q('UPDATE mf_rooms SET invite=?,expires=? WHERE id=? AND owner=?',crypto.randomUUID(),now+604800000,room,id).run()
 }else if(act==='settings'&&owner){
  await q('UPDATE mf_rooms SET name=?,about=?,listed=? WHERE id=? AND owner=?',text(b.name,48,1),text(b.about||'',180),b.listed===true?1:0,room,id).run()
 }else if(staff&&['approve','remove','reject','promote','demote'].includes(act)&&peer!==id){
  const roles={approve:['pending','member'],reject:['pending','removed'],remove:['member','removed'],promote:['member','admin'],demote:['admin','member']}
  const [old,next]=roles[act]
  if(!owner&&(old==='admin'||next==='admin'))deny()
  const r=await q(`UPDATE mf_room_people SET role=?4 WHERE room=?2 AND person=?3 AND role=?5 AND ${staffGate}`,id,room,peer,next,old).run()
  if(!r.meta.changes)deny()
 }else if(act==='heart'){
  if(b.value)await q(`INSERT OR IGNORE INTO mf_room_hearts(person,message) SELECT ?1,c.id FROM mf_room_chat c WHERE c.room=?2 AND c.id=?3 AND ${member} AND ${clear}`,id,room,msg).run()
  else await q('DELETE FROM mf_room_hearts WHERE person=? AND message=?',id,msg).run()
 }else if(act==='pin'&&staff){
  await q(`UPDATE mf_rooms SET pin=?3 WHERE id=?2 AND ${staffGate} AND (?3=0 OR EXISTS(SELECT 1 FROM mf_room_chat WHERE room=?2 AND id=?3))`,id,room,msg||0).run()
 }else if(act==='delete'){
  await db.batch([
   q(`DELETE FROM mf_room_chat WHERE room=?2 AND id=?3 AND (author=?1 OR ${staffGate})`,id,room,msg),
   q('DELETE FROM mf_room_hearts WHERE message=? AND NOT EXISTS(SELECT 1 FROM mf_room_chat WHERE id=?)',msg,msg),
   q('UPDATE mf_rooms SET pin=0 WHERE id=? AND pin=? AND NOT EXISTS(SELECT 1 FROM mf_room_chat WHERE id=?)',room,msg,msg)
  ])
 }else deny()
 return send({ok:true})
}
