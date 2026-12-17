import {coins} from '../community/rules.js'
export const circleSchema=[
 'cm_groups(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER,name TEXT,created INTEGER)',
 "cm_members(room INTEGER,person INTEGER,state TEXT,PRIMARY KEY(room,person))",
 'cm_notes(id INTEGER PRIMARY KEY AUTOINCREMENT,room INTEGER,author INTEGER,kind TEXT,body TEXT,created INTEGER,done INTEGER DEFAULT 0)',
 'cm_stars(room INTEGER,coin TEXT,author INTEGER,PRIMARY KEY(room,coin))'
]
export async function circleRoute({limit=12,db,q,id,write,b,params,now,fail,safeId,read,accessible,visible}){
 const member=(room,person)=>q("SELECT state FROM cm_members WHERE room=? AND person=?",room,person).first()
 const txt=(value,max)=>{
  if(typeof value!=='string'||!value.trim()||value.trim().length>max)fail(400,'Check the length of your entry.')
  return value.trim()
 }
 const friend=` FROM mf_links l JOIN employees e ON e.id=iif(l.lo=?,l.hi,l.lo) WHERE
  (l.lo=? OR l.hi=?) AND l.state='accepted' AND ${visible} AND ${accessible}`
 const unavailable=()=>fail(404,'Circle unavailable.')
 if(!write&&!params.has('room')){
  return {rooms:await read(q(`SELECT g.*,m.state,e.display_name host,
    (SELECT count(*) FROM cm_members WHERE room=g.id AND state='joined') members
    FROM cm_groups g JOIN cm_members m ON m.room=g.id JOIN employees e ON e.id=g.owner
    WHERE m.person=? AND e.status='ACTIVE' AND ${accessible} ORDER BY g.id DESC`,id,id,id))}
 }
 if(write&&b.action==='create'){
  const name=txt(b.name,45)
  if((await q("SELECT count(*) n FROM cm_groups WHERE owner=?",id).first()).n>=limit)fail(409,'You can host up to '+limit+' circles.')
  const [created]=await db.batch([q('INSERT INTO cm_groups(owner,name,created) VALUES(?,?,?)',id,name,now),
   q("INSERT INTO cm_members SELECT max(id),?,'joined' FROM cm_groups",id)])
  return {room:created.meta.last_row_id}
 }
 const room=safeId(write?b.room:params.get('room'))
 const group=await q(`SELECT g.*,m.state FROM cm_groups g JOIN cm_members m ON m.room=g.id JOIN employees e ON e.id=g.owner
  WHERE g.id=? AND m.person=? AND e.status='ACTIVE' AND ${accessible}`,room,id,id,id).first()
 if(!group)unavailable()
 const host=group.owner===id
 if(write&&b.action==='leave'){
  if(host)fail(400,'The host must close the circle.')
  await q('DELETE FROM cm_members WHERE room=? AND person=?',room,id).run()
  return {left:true}
 }
 if(write&&b.action==='accept'&&group.state==='invited'){
  await q("UPDATE cm_members SET state='joined' WHERE room=? AND person=? AND state='invited'",room,id).run()
  return {room}
 }
 if(group.state!=='joined')unavailable()
 if(!write){
  const members=await read(q(`SELECT m.person id,e.display_name name,m.state FROM cm_members m JOIN employees e ON e.id=m.person
   WHERE m.room=? AND e.status='ACTIVE' AND (m.state='joined' OR ?=1) AND ${accessible} ORDER BY m.person`,room,+host,id,id))
  const friends=host?await read(q(`SELECT e.id,e.display_name name${friend} AND NOT EXISTS(SELECT 1 FROM cm_members WHERE room=? AND person=e.id) ORDER BY name LIMIT 200`,id,id,id,id,id,room)):[]
  const notes=await read(q(`SELECT n.*,e.display_name name FROM cm_notes n JOIN employees e ON n.author=e.id
   WHERE n.room=? AND e.status='ACTIVE' AND ${accessible} ORDER BY n.id DESC LIMIT 100`,room,id,id))
  const stars=await read(q('SELECT coin FROM cm_stars WHERE room=? ORDER BY coin',room))
  return {group,members,friends,notes,stars:stars.map(x=>x.coin)}
 }
 const action=b.action
 if(['invite','remove','close'].includes(action)&&!host)fail(403,'Only the host can do that.')
 if(action==='close'){
  await db.batch(['cm_notes','cm_stars','cm_members'].map(t=>q('DELETE FROM '+t+' WHERE room=?',room)).concat(q('DELETE FROM cm_groups WHERE id=?',room)))
  return {left:true}
 }
 if(action==='invite'){
  const peer=safeId(b.peer)
  if(!await q('SELECT e.id'+friend+' AND e.id=?',id,id,id,id,id,peer).first())fail(403,'Invite a connected friend.')
  if(await member(room,peer))fail(409,'Already invited.')
  const [r]=await db.batch([q(`INSERT OR IGNORE INTO cm_members SELECT ?,?,'invited'
    WHERE (SELECT count(*) FROM cm_members WHERE room=?)<25 AND EXISTS(SELECT 1 FROM cm_groups WHERE id=?)`,room,peer,room,room),
   q(`INSERT INTO maxi_notifications(employee_id,notification_type,title,body,target_type,target_id)
    SELECT ?,'circle','Circle invitation','Open Circles to review your invitation.','circle',?
    WHERE changes()=1 AND COALESCE((SELECT messages FROM maxi_notification_preferences WHERE employee_id=?),1)=1`,peer,room,peer)])
  if(!r.meta.changes)fail(409,'This circle is full or the invite already exists.')
 }else if(action==='remove'){
  const peer=safeId(b.peer)
  if(peer===id)fail(400,'The host cannot leave.')
  await q('DELETE FROM cm_members WHERE room=? AND person=?',room,peer).run()
 }else if(action==='star'){
  if(!coins.includes(b.coin))fail(400,'Choose a market.')
  if(b.add===true)await q(`INSERT OR IGNORE INTO cm_stars SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM cm_members WHERE room=? AND person=? AND state='joined')`,room,b.coin,id,room,id).run()
  else await q('DELETE FROM cm_stars WHERE room=? AND coin=?',room,b.coin).run()
 }else if(action==='post'){
  if(!['Discussion','Research','Project'].includes(b.kind))fail(400,'Choose a type.')
  const r=await q(`INSERT INTO cm_notes(room,author,kind,body,created) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cm_members WHERE room=? AND person=? AND state='joined')`,room,id,b.kind,txt(b.body,900),now,room,id).run()
  if(!r.meta.changes)unavailable()
 }else if(action==='done'||action==='delete'){
  const note=safeId(b.note)
  const r=action==='done'?await q("UPDATE cm_notes SET done=? WHERE room=? AND id=? AND kind='Project'",+(b.done===true),room,note).run():
   await q('DELETE FROM cm_notes WHERE room=? AND id=? AND (author=? OR ?=1)',room,note,id,+host).run()
  if(!r.meta.changes)unavailable()
 }else fail(400,'Unknown circle action.')
 return {room}
}
