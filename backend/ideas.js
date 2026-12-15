import {floorImage} from './floor-tools.js'

const tables = [
 'br_pitch(id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER, title TEXT, topic TEXT, body TEXT, ask TEXT, video TEXT, stage INTEGER DEFAULT 0, created INTEGER, changed INTEGER, hidden INTEGER DEFAULT 0)',
 'br_photo(pitch INTEGER PRIMARY KEY, jpeg TEXT)',
 'br_ballot(pitch INTEGER, voter INTEGER, pick TEXT, PRIMARY KEY(pitch,voter))',
 'br_note(id INTEGER PRIMARY KEY AUTOINCREMENT, pitch INTEGER, writer INTEGER, kind TEXT, body TEXT, created INTEGER, hidden INTEGER DEFAULT 0)',
 'br_flag(id INTEGER PRIMARY KEY AUTOINCREMENT, pitch INTEGER, note INTEGER, reporter INTEGER, reason TEXT, created INTEGER, decision TEXT, reviewer INTEGER, UNIQUE(pitch,note,reporter))',
 'br_focus(owner INTEGER PRIMARY KEY, role TEXT, topic TEXT)',
 'br_saved(owner INTEGER, pitch INTEGER, PRIMARY KEY(owner,pitch))',
 'br_close(owner INTEGER, day TEXT, body TEXT, PRIMARY KEY(owner,day))',
 'world_social(player INTEGER,peer INTEGER,state TEXT,PRIMARY KEY(player,peer))'
]
const installed=new WeakSet()
async function setup(db){
 if(installed.has(db))return
 await db.batch([...tables.map(t=>db.prepare('CREATE TABLE IF NOT EXISTS '+t)),
   db.prepare('CREATE INDEX IF NOT EXISTS br_timeline ON br_note(pitch,id)'),
   db.prepare('CREATE INDEX IF NOT EXISTS br_recent ON br_pitch(hidden,changed)')])
 installed.add(db)
}
const topics=['Art','Crypto','Tech','Business','Media','Other']
const roles=['Builder','Creator','Professional','Market watcher','Explore']
function fail(status,message){throw Object.assign(new Error(message),{status})}
function choice(v,list){
 if(!list.includes(v))fail(400,'Choose one of the available options.')
 return v
}
function idOf(v){
 const id=Number(v)
 if(!Number.isSafeInteger(id)||id<1)fail(400,'Invalid item.')
 return id
}
function line(value,max,min=1){
 const s=typeof value==='string'?value.trim():''
 if(s.length<min||s.length>max)fail(400,'Use '+min+'–'+max+' characters for each required field.')
 if(/https?:|www\.|\b(?:seed phrase|send (?:me )?(?:sol|eth|btc)|guaranteed returns?|token presale|buy now)\b/i.test(s))
  fail(400,'Keep it about the work. Leave out links, solicitations and sales pitches.')
 return s
}
function clip(value){
 if(!value)return ''
 let u
 try{u=new URL(value)}catch{fail(400,'Use a YouTube video link.')}
 const key=u.hostname==='youtu.be'?u.pathname.slice(1):['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)?(u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/shorts\/(.+)$/)?.[1]):''
 if(u.protocol!=='https:'||!key||!/^[-\w]{11}$/.test(key))fail(400,'Use a YouTube video link.')
 return key
}

export async function ideas(req,url,env,cors,h){
 const db=env.DB, name=url.pathname.slice('/ideas/'.length), params=url.searchParams
 const get=req.method==='GET'
 const ok=data=>h.json({success:true,...data},200,cors)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const one=(...a)=>q(...a).first(), rows=async(...a)=>(await q(...a).all()).results
 if(!get&&req.method!=='POST')fail(405,'Unsupported method.')
 const mod=name==='reports'||name==='review'
 const session=await (mod?h.requireModerator:get?h.optionalSession:h.requireSession)(req,env)
 const me=session?idOf(session.employee_id):0
 await setup(db)
 let b={}
 if(!get){
  await h.securityRateLimit(req,env,'br-write',100,600)
  await h.securityRateLimit(req,env,'br-'+me,45,600)
  b=await h.readJson(req,name==='pitch'?1210000:6000)
  if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Check the fields.')
 }
 if(name==='focus'){
  if(!me)fail(401,'Sign in first.')
  if(!get)await q('INSERT OR REPLACE INTO br_focus VALUES(?,?,?)',me,choice(b.role,roles),choice(b.topic,['All',...topics])).run()
  return ok({focus:await one('SELECT role,topic FROM br_focus WHERE owner=?',me)||null})
 }
 if(name==='close'){
  if(!me)fail(401,'Sign in first.')
  const day=h.pacificDate()
  if(!await one('SELECT 1 FROM attendance WHERE employee_id=? AND clock_in_date=?',me,day))fail(403,'Clock in first.')
  if(!get){
   if(b.day!==day)fail(409,'A new day just started. Refresh your shift.')
   if(typeof b.body!=='string'||b.body.length>400)fail(400,'Use up to 400 characters.')
   await q('INSERT OR REPLACE INTO br_close VALUES(?,?,?)',me,day,b.body.trim()).run()
  }
  return ok({day,items:await rows("SELECT day,body FROM br_close WHERE owner=? AND day<=? AND body<>'' ORDER BY day DESC LIMIT 7",me,day)})
 }
 if(name==='reports'&&get){
  return ok({items:await rows(`SELECT f.id,f.pitch,f.note,f.reason,f.created,p.title,
   CASE WHEN f.note=0 THEN p.body||' '||p.ask ELSE n.body END body
   FROM br_flag f JOIN br_pitch p ON p.id=f.pitch LEFT JOIN br_note n ON n.id=f.note
   WHERE f.decision IS NULL AND p.hidden=0 AND (f.note=0 OR n.hidden=0) ORDER BY f.id LIMIT 50`)})
 }
 if(name==='review'&&!get){
  const decision=choice(b.decision,['hide','dismiss'])
  const item=await one('SELECT pitch,note FROM br_flag WHERE id=? AND decision IS NULL',idOf(b.id))
  if(!item)fail(404,'Report already resolved.')
  const ops=[q('UPDATE br_flag SET decision=?,reviewer=? WHERE pitch=? AND note=? AND decision IS NULL',decision,me,item.pitch,item.note)]
  if(decision==='hide')ops.push(item.note?q('UPDATE br_note SET hidden=1 WHERE id=?',item.note):q('UPDATE br_pitch SET hidden=1 WHERE id=?',item.pitch))
  await db.batch(ops)
  return ok({})
 }
 // A private profile never exposes its pitches or signed feedback. Ballots are aggregate only.
 const visible=alias=>`${alias}.status='ACTIVE' AND ${alias}.is_public=1 AND NOT EXISTS
  (SELECT 1 FROM world_social WHERE state='block' AND ((player=${alias}.id AND peer=${me}) OR (player=${me} AND peer=${alias}.id)))`
 const from=`FROM br_pitch p JOIN employees e ON e.id=p.owner WHERE p.hidden=0 AND ${visible('e')}`
 const fields=`p.id,p.title,p.topic,p.body,p.ask,p.created,p.changed,p.stage,p.video,p.owner,e.display_name author,
   EXISTS(SELECT 1 FROM br_photo WHERE pitch=p.id) photo,
   (SELECT count(*) FROM br_ballot WHERE pitch=p.id AND pick='build') build,
   (SELECT count(*) FROM br_ballot WHERE pitch=p.id AND pick='work') work,
   (SELECT count(*) FROM br_ballot WHERE pitch=p.id AND pick='scrap') scrap,
   EXISTS(SELECT 1 FROM br_saved WHERE pitch=p.id AND owner=${me}) saved,
   (SELECT pick FROM br_ballot WHERE pitch=p.id AND voter=${me}) mine,
   (SELECT count(*) FROM br_note n JOIN employees a ON a.id=n.writer WHERE n.pitch=p.id AND n.hidden=0 AND ${visible('a')}) replies`
 if(name==='list'&&get){
  let filter='',args=[]
  if(params.get('topic')){filter+=' AND p.topic=?';args.push(choice(params.get('topic'),topics))}
  if(params.get('owner')){filter+=' AND p.owner=?';args.push(idOf(params.get('owner')))}
  if(params.has('saved')){
   if(!me)fail(401,'Sign in to see your saved ideas.')
   filter+=' AND EXISTS(SELECT 1 FROM br_saved WHERE pitch=p.id AND owner=?)'
   args.push(me)
  }
  if(params.get('stage')==='projects')filter+=' AND p.stage>0'
  if(params.get('before')){filter+=' AND p.id<?';args.push(idOf(params.get('before')))}
  const order=params.has('recent')?'p.changed DESC,p.id DESC':'p.id DESC'
  const limit=params.has('recent')?4:16
  const items=await rows('SELECT '+fields+' '+from+filter+' ORDER BY '+order+' LIMIT '+limit,...args)
  return ok({items,me})
 }
 const now=Date.now()
 const publish=async()=>{
  if(!await one("SELECT 1 FROM employees WHERE id=? AND status='ACTIVE' AND is_public=1",me))
   fail(403,'Make your profile public in Me → Account before posting.')
 }
 if(name==='pitch'&&!get){
  await publish()
  await h.securityRateLimit(req,env,'br-publish-'+me,6,3600)
  const image=floorImage(b.image,(status,message)=>Object.assign(new Error(message),{status}))
  const title=line(b.title,80,4),topic=choice(b.topic,topics)
  const ops=[q('INSERT INTO br_pitch(owner,title,topic,body,ask,video,created,changed) VALUES(?,?,?,?,?,?,?,?)',
   me,title,topic,line(b.body,1000,15),line(b.ask,180,6),clip(b.video),now,now)]
  if(image)ops.push(q('INSERT INTO br_photo(pitch,jpeg) SELECT max(id),? FROM br_pitch WHERE owner=?',image,me))
  const [result]=await db.batch(ops)
  return ok({id:result.meta.last_row_id})
 }
 const id=idOf(get?params.get('id'):b.id)
 if(name==='remove'&&!get){
  const r=b.note?await q('UPDATE br_note SET hidden=1 WHERE id=? AND pitch=? AND writer=?',idOf(b.note),id,me).run():
   await q('UPDATE br_pitch SET hidden=1 WHERE id=? AND owner=?',id,me).run()
  if(!r.meta.changes)fail(403,'You can only remove your own work.')
  return ok({})
 }
 if(name==='image'&&get){
  const file=await one('SELECT (SELECT jpeg FROM br_photo WHERE pitch=p.id) jpeg '+from+' AND p.id=?',id)
  if(!file?.jpeg)fail(404,'Image unavailable.')
  return new Response(Uint8Array.from(atob(file.jpeg.split(',')[1]),c=>c.charCodeAt(0)),{headers:{...cors,'Cache-Control':'no-store','Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff'}})
 }
 const item=await one('SELECT '+fields+' '+from+' AND p.id=?',id)
 if(!item)fail(404,'This idea is no longer public.')
 if(name==='detail'&&get){
  const before=params.has('before')?idOf(params.get('before')):Number.MAX_SAFE_INTEGER
  const notes=await rows(`SELECT n.id,n.writer,e.display_name author,n.kind,n.created,n.body FROM br_note n
    JOIN employees e ON e.id=n.writer WHERE n.pitch=? AND n.id<? AND n.hidden=0 AND ${visible('e')} ORDER BY n.id DESC LIMIT 40`,id,before)
  return ok({item,notes,me})
 }
 if(get)fail(404,'Unknown page.')
 if(name==='save'){
  if(b.saved===true)await q('INSERT OR IGNORE INTO br_saved VALUES(?,?)',me,id).run()
  else if(b.saved===false)await q('DELETE FROM br_saved WHERE owner=? AND pitch=?',me,id).run()
  else fail(400,'Choose a save status.')
 }else if(name==='vote'){
  if(item.owner===me)fail(403,'You cannot vote on your own pitch.')
  if(b.pick==='')await q('DELETE FROM br_ballot WHERE pitch=? AND voter=?',id,me).run()
  else await q('INSERT OR REPLACE INTO br_ballot VALUES(?,?,?)',id,me,choice(b.pick,['build','work','scrap'])).run()
 }else if(name==='note'){
  await publish()
  const kind=choice(b.kind,['potential','problem','solution','join','update'])
  const body=line(b.body,600,6)
  if(kind==='update'){
   if(me!==item.owner)fail(403,'Only the author can post milestones.')
   const stage=choice(b.stage,[0,1,2,3])
   if(stage<item.stage||stage>item.stage+1)fail(409,'Refresh and check the next stage.')
   const [r]=await db.batch([
    q('UPDATE br_pitch SET stage=?,changed=? WHERE id=? AND stage=? AND hidden=0',stage,now,id,item.stage),
    q('INSERT INTO br_note(pitch,writer,kind,body,created) SELECT ?,?,?,?,? WHERE changes()=1',id,me,kind,body,now)])
   if(!r.meta.changes)fail(409,'Refresh and try again.')
  }else{
   if(kind==='join'&&me===item.owner)fail(400,'Choose a feedback category.')
   await h.securityRateLimit(req,env,'br-feedback-'+me,30,3600)
   await q('INSERT INTO br_note(pitch,writer,kind,body,created) VALUES(?,?,?,?,?)',id,me,kind,body,now).run()
  }
 }else if(name==='report'){
  const note=b.note?idOf(b.note):0
  if(note&&!await one(`SELECT 1 FROM br_note n JOIN employees a ON n.writer=a.id WHERE n.pitch=? AND n.id=? AND n.hidden=0 AND ${visible('a')}`,id,note))fail(404,'Feedback unavailable.')
  await q('INSERT OR IGNORE INTO br_flag(pitch,note,reporter,reason,created) VALUES(?,?,?,?,?)',id,note,me,choice(b.reason,['Spam','Harassment','Impersonation','Solicitation','Other']),now).run()
 }else fail(404,'Unknown action.')
 return ok({})
}
export {setup as installIdeas}
