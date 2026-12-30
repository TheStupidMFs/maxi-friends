import {earnsBucks,livePlus} from './buck-eligibility.js'
import {bucks} from './bucks.js'
import {attendance as eventAttendance} from './attendance.js'
import {friendsActivity} from './friends.js'
import {emailWriter,visible,blocked,socialTable} from './floor-policy.js'
import {memberTest} from './member-test.js'
import {pairState} from './identity-link.js'
import {appPreview} from './app-preview.js'
import {canPreview} from './monthly-preview.js'
import {entitlement} from './plus.js'
import {hq} from './hq.js'
// Morning Shift uses the portal's Pacific attendance row as its only clock authority.
const ready=new WeakSet()
const schema=[
 'hq_equipped(owner INTEGER,slot TEXT,item TEXT,PRIMARY KEY(owner,slot))',
 'hq_preferences(owner INTEGER PRIMARY KEY,presence INTEGER)',
 'shift_ledger(owner INTEGER,entry TEXT,amount INTEGER,day TEXT,created INTEGER,PRIMARY KEY(owner,entry))',
 'shift_desk(owner INTEGER PRIMARY KEY,theme TEXT DEFAULT \'ink\',note TEXT DEFAULT \'\')',
 'shift_focus(owner INTEGER,day TEXT,task TEXT,done INTEGER,PRIMARY KEY(owner,day,task))',
 'shift_profile(owner INTEGER PRIMARY KEY,content TEXT,published INTEGER)',
 'shift_credit(author INTEGER,recipient INTEGER,project TEXT,skill TEXT,body TEXT,accepted INTEGER,PRIMARY KEY(author,recipient))',
 'shift_business(license TEXT PRIMARY KEY,owner INTEGER,content TEXT,published INTEGER)',
 // Separate consent from the existing brand publication flag. A new owner
 // cannot inherit an old character URL or show the previous owner's text.
 'shift_collection(id INTEGER PRIMARY KEY AUTOINCREMENT,license TEXT NOT NULL UNIQUE,owner INTEGER NOT NULL,highlight TEXT NOT NULL)'
]
export async function install(db){
 if(ready.has(db))return
 await db.batch(schema.map(s=>db.prepare('CREATE TABLE IF NOT EXISTS '+s)))
 ready.add(db)
}
// Use only collection items verified on the server. One rate per Pacific day.
export function dailyBucks(nfts){
 const count=new Set(nfts.map(n=>n.mint).filter(Boolean)).size
 return rateForCount(count)
}
function rateForCount(count){
 return count>=10?100:count>=5?80:count>=3?65:count>=1?50:0
}
export async function recordPunch(db,id,today,xp,verified,plus=false){
 await install(db)
 const amount=Math.max(dailyBucks(verified),plus===true?50:0)
 // D1 batches commit together. Replays cannot overwrite a previously paid shift.
 const [attendance]=await db.batch([
  db.prepare('INSERT OR IGNORE INTO attendance (employee_id,clock_in_date,xp_earned) VALUES (?,?,?)').bind(id,today,xp),
  db.prepare(`INSERT OR IGNORE INTO shift_ledger(owner,entry,amount,day,created)
    SELECT employee_id,?,?,clock_in_date,? FROM attendance
    WHERE employee_id=? AND clock_in_date=?`).bind('punch/'+today,amount,Date.now(),id,today)
 ])
 return attendance
}
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const str=(s,n)=>typeof s==='string'?s.trim().slice(0,n):''
const link=s=>{
 if(!s)return ''
 let u
 try{u=new URL(str(s,400))}catch{}
 if(!u||u.protocol!=='https:'||u.username||u.password)fail(400,'Use an HTTPS web address.')
 return u.href
}
export const themes={ink:0,cobalt:25,rose:75,jade:125}
export function attendance(days,today){
 const list=[...new Set(days)].sort().reverse()
 let date=list[0]===today?today:offset(today,-1),streak=0
 for(const day of list){if(day!==date)break;streak++;date=offset(date,-1)}
 return {today,active:list[0]===today,total:list.length,streak,dates:list.filter(d=>d.startsWith(today.slice(0,7)))}
}
function offset(date,n){return new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)}
const publicUser="e.status='ACTIVE' AND e.is_public=1"
const parseSkills=s=>{try{return JSON.parse(s).filter(x=>typeof x==='string')}catch{return []}}
export const words=s=>[...new Set(String(s).toLowerCase().match(/[a-z0-9+#]{3,}/g)||[])].filter(x=>!['for','and','the','with','looking','work','open','new','our','from','are','you','can'].includes(x))
export function rank(items,terms){
 return items.map(item=>{
  const hay=words(Object.values(item).join(' '))
  return {...item,match:terms.filter(w=>hay.includes(w)).slice(0,4)}
 }).sort((a,b)=>b.match.length-a.match.length)
}
export async function shift(req,url,env,cors,h){
 const db=env.DB,path=url.pathname.slice(7),get=req.method==='GET'
 const ok=data=>h.json({success:true,...data},200,cors)
 const query=(sql,...args)=>db.prepare(sql).bind(...args)
 const rows=async(...a)=>(await query(...a).all()).results
 const first=(...a)=>query(...a).first()
 if(path==='app-preview')return appPreview(req,env,cors,h)
 await install(db)
 if(['profile','resume','credit','collection'].includes(path))await db.prepare(socialTable).run()
 const endorsements=owner=>rows(`SELECT c.author,e.display_name name,c.project,c.skill,c.body FROM shift_credit c JOIN employees e ON e.id=c.author WHERE c.recipient=? AND c.accepted=1 AND ${publicUser} AND ${visible('c.author','c.recipient')} LIMIT 30`,owner)
 const licenses=async wallet=>{
  const nfts=await h.ownedNfts(wallet,env.HELIUS_API_KEY)
  return Promise.all([...new Map(nfts.filter(n=>n.mint).map(n=>[n.mint,n])).values()].map(async n=>{
   let art=''
   try{
    const u=new URL(n.image)
    if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.href.length<600&&
       !u.href.includes(n.mint)&&!u.href.includes(wallet))art=u.href
   }catch{}
   return {key:await h.sha256('license/'+n.mint),name:str(n.name,80),art}
  }))
 }
 if(path==='collection'&&get){
  await h.securityRateLimit(req,env,'shift-gallery',20,60)
  const viewer=req.headers?.get('Authorization')?Number((await h.requireSession(req,env)).employee_id):0
  const number=k=>{
   if(!url.searchParams.has(k))return null
   const raw=url.searchParams.get(k),n=Number(raw)
   if(!/^[1-9]\d*$/.test(raw)||!Number.isSafeInteger(n))fail(400,'Choose a valid card.')
   return n
  }
  const brand=number('brand'),before=number('before'),term=str(url.searchParams.get('q'),60).toLowerCase()
  const list=await rows(`SELECT c.id,c.license,c.highlight,s.content,e.id owner,e.wallet_address,e.display_name host
   FROM shift_collection c JOIN shift_business s ON s.license=c.license AND s.owner=c.owner AND s.published=1
   JOIN employees e ON e.id=s.owner WHERE ${publicUser} AND ${visible('e.id','?')}
   AND (? IS NULL OR c.id=?) AND (? IS NULL OR c.id<?)
   AND instr(lower(json_extract(s.content,'$.name')||' '||coalesce(e.display_name,'')||' '||
    coalesce(json_extract(s.content,'$.category'),'')),?)>0 ORDER BY c.id DESC LIMIT 7`,viewer,viewer,brand,brand,before,before,term)
  const checked=new Map()
  const items=await Promise.allSettled(list.slice(0,6).map(async r=>{
   if(!checked.has(r.owner))checked.set(r.owner,licenses(r.wallet_address))
   const nft=(await checked.get(r.owner)).find(n=>n.key===r.license)
   if(!nft)return null
   const {logo,name,description,url,category,theme,cta}=JSON.parse(r.content)
   return {id:r.id,character:nft.name,art:nft.art,highlight:r.highlight,owner:r.owner,host:r.host,
    logo,name,description,url,category,theme,cta}
  }))
  return ok({cards:items.flatMap(x=>x.value?[x.value]:[]),partial:items.some(x=>x.status==='rejected'),next:list.length>6?list[5].id:null})
 }
 if(path==='profile'&&get){
  const target=Number(url.searchParams.get('id'))
  if(!Number.isSafeInteger(target)||target<1)fail(400,'Choose a profile.')
  const person=await first(`SELECT e.wallet_address,p.content FROM employees e LEFT JOIN shift_profile p ON p.owner=e.id AND p.published=1 WHERE e.id=? AND ${publicUser}`,target)
  if(!person)return ok({profile:null,businesses:[],credits:[]})
  const shops=await rows('SELECT license,content FROM shift_business WHERE owner=? AND published=1 LIMIT 30',target)
  let businesses=[]
  if(shops.length){
   await h.securityRateLimit(req,env,'shift-public-business',60,60)
   const keys=await licenses(person.wallet_address).catch(()=>[])
   businesses=shops.filter(s=>keys.some(k=>k.key===s.license)).map(s=>JSON.parse(s.content))
  }
  return ok({profile:JSON.parse(person.content||'null'),credits:await endorsements(target),businesses})
 }
 const session=await h.requireSession(req,env),id=Number(session.employee_id),day=h.pacificDate()
 if(path==='member-test')return memberTest({req,env,h,session,day,ok})
 const body=get?{}:await h.readJson(req,path==='business'?30000:path==='bucks'?20000:7000)
 if(!get){
  if(req.method!=='POST'||!body)fail(400,'Invalid request.')
  await h.securityRateLimit(req,env,'shift-'+id,40,60)
 }
 if(path==='bucks'){
  if(get)await h.securityRateLimit(req,env,'bucks-'+id,36,60)
  const result=await bucks({db,q:query,id,day,get,body,params:url.searchParams,h,env,session})
  return h.json({success:true,...result},200,{...cors,'Cache-Control':'private, no-store'})
 }
 const eligible=()=>earnsBucks(env,id,session.wallet_address,h.ownedNfts,entitlement)
 if(path==='attendance'&&!get){
  await h.securityRateLimit(req,env,'attendance-'+id,8,60)
  return ok(await eventAttendance(db,id,body,day,eligible))
 }
 if(path==='activity'&&!get){
  await h.securityRateLimit(req,env,'friends-'+id,6,60)
  return ok(await friendsActivity(env,id,day,eligible,body.checkPodcast===true))
 }
 const balance=async()=>Number((await first('SELECT COALESCE(SUM(amount),0) balance FROM shift_ledger WHERE owner=?',id)).balance)
 if(path.startsWith('hq'))return hq({db,path,id,day,get,body,first,rows,query,balance,ok})
 const state=async()=>{
  const days=await rows('SELECT clock_in_date day FROM attendance WHERE employee_id=? AND clock_in_date<=? ORDER BY clock_in_date DESC',id,day)
  const person=await first('SELECT display_name name,employee_number number,is_public visible FROM employees WHERE id=?',id)
  const desk=await first('SELECT theme,note FROM shift_desk WHERE owner=?',id)
  const ledger=await rows("SELECT CASE WHEN entry LIKE 'referral/%' THEN 'referral' WHEN entry LIKE 'gift/in/%' THEN 'gift/in' WHEN entry LIKE 'gift/out/%' THEN 'gift/out' WHEN entry LIKE 'purchase/%' THEN 'purchase' WHEN entry LIKE 'sale/%' THEN 'sale' WHEN entry LIKE 'back/%' THEN 'back' WHEN entry LIKE 'spotlight/%' THEN 'spotlight' ELSE entry END entry,amount,day,created FROM shift_ledger WHERE owner=? ORDER BY created DESC LIMIT 30",id)
  const unlocked=await rows("SELECT entry FROM shift_ledger WHERE owner=? AND entry LIKE 'style/%'",id)
  const punch=await first('SELECT amount FROM shift_ledger WHERE owner=? AND entry=?',id,'punch/'+day)
  return {...attendance(days.map(r=>r.day),day),person:{...person,id,liveManager:!!(await h.isPlatformOwner?.(db,session))},desk:desk||{theme:'ink',note:''},balance:await balance(),ledger,styles:['ink',...unlocked.map(r=>r.entry.slice(6))],award:punch?.amount||0}
 }
 if(path==='state'&&get){
  const writer=await emailWriter(env,session,true).catch(()=>null)
  return ok({...await state(),emailFloor:writer?.paused?'paused':writer?'open':'closed'})
 }
 if(path==='claim'&&!get){
  // Only recover an older attendance row without a ledger entry. XP on
  // its own cannot authorize a reward, and an existing rate is always final.
  const current=await state()
  if(!current.active)fail(403,'Clock in first.')
  const missing=await first(`SELECT xp_earned FROM attendance WHERE employee_id=? AND clock_in_date=?
    AND NOT EXISTS(SELECT 1 FROM shift_ledger WHERE owner=? AND entry=?)`,id,day,id,'punch/'+day)
  if(!missing)return ok({...current,claimed:false})
  const amount=missing.xp_earned>0 && await eligible()?50:0
  const result=await query(`INSERT OR IGNORE INTO shift_ledger(owner,entry,amount,day,created)
   SELECT employee_id,?,CASE WHEN xp_earned>0 THEN ? ELSE 0 END,clock_in_date,?
   FROM attendance WHERE employee_id=? AND clock_in_date=?`,'punch/'+day,amount,Date.now(),id,day).run()
  return ok({...await state(),claimed:!!result.meta.changes})
 }
 if(path==='style'&&!get){
  const theme=body.theme
  if(typeof theme!=='string'||!Object.hasOwn(themes,theme))fail(400,'Choose a card design.')
  const price=themes[theme],entry='style/'+theme
  if(price)await query(`INSERT OR IGNORE INTO shift_ledger SELECT ?,?,?,?,?
   WHERE (SELECT COALESCE(SUM(amount),0) FROM shift_ledger WHERE owner=?)>=?`,id,entry,-price,day,Date.now(),id,price).run()
  if(price&&!await first('SELECT 1 FROM shift_ledger WHERE owner=? AND entry=?',id,entry))fail(409,'Earn more MAXI Bucks before unlocking this design.')
  await query('INSERT INTO shift_desk(owner,theme) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET theme=excluded.theme',id,theme).run()
  return ok(await state())
 }
 if(path==='member'&&get){
  await h.securityRateLimit(req,env,'shift-membership-'+id,12,60)
  const owned=await licenses(session.wallet_address)
  const shops=await rows('SELECT s.*,c.id gallery,c.highlight FROM shift_business s LEFT JOIN shift_collection c ON c.license=s.license AND c.owner=s.owner WHERE s.owner=?',id)
  const plus=await entitlement(env,id,true)
  const pair=await pairState(env,id)
  const linkActive=pair?.main===Number(id)
  if(plus && (session.account_type!=='builder'||(pair?.main&&!linkActive)))plus.open=false
  const preview=!owned.length&&!plus?.manage&&await canPreview(env,session)
  return ok({...(linkActive?{linkActive:true}:{}),...(preview?{monthlyPreview:true}:{}),plus,dailyBucks:Math.max(rateForCount(owned.length),livePlus(plus)?50:0),licenses:owned.map(n=>{
   const shop=shops.find(b=>b.license===n.key)
   return {...n,store:shop?{...JSON.parse(shop.content),published:!!shop.published,gallery:shop.gallery,highlight:shop.highlight}:null}
  })})
 }
 if(path==='business'&&!get){
  const key=str(body.key,64)
  if(body.remove===true){
   await db.batch([query('DELETE FROM shift_collection WHERE license=? AND owner=?',key,id),
     query('DELETE FROM shift_business WHERE license=? AND owner=?',key,id)])
   return ok({})
  }
  if(!(await licenses(session.wallet_address)).some(n=>n.key===key))fail(403,'Verify the current holder before editing this Brand Slot.')
  const logo=body.logo??''
  if(typeof logo!=='string'||logo.length>24000||(logo&&!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(logo)))fail(400,'Choose a smaller logo image.')
  const data={logo,name:str(body.name,60),description:str(body.description,240),url:link(body.url),category:str(body.category,36),theme:typeof body.theme==='string'&&Object.hasOwn(themes,body.theme)?body.theme:'ink'}
  if(!data.name||!data.description)fail(400,'Add a brand name and a description.')
  data.cta=['Visit website','View services','Shop','Watch','Listen'].includes(body.cta)?body.cta:'Visit website'
  const published=body.published===true,show=published&&body.gallery===true
  const ops=[
   query('DELETE FROM shift_collection WHERE license=? AND (owner<>? OR ?=0)',key,id,+show),
   query('INSERT INTO shift_business VALUES(?,?,?,?) ON CONFLICT(license) DO UPDATE SET owner=excluded.owner,content=excluded.content,published=excluded.published',key,id,JSON.stringify(data),+published)
  ]
  if(show)ops.push(query(`INSERT INTO shift_collection(license,owner,highlight) VALUES(?,?,?)
   ON CONFLICT(license) DO UPDATE SET highlight=excluded.highlight`,key,id,str(body.highlight,120)))
  await db.batch(ops)
  return ok({})
 }
 if(path==='resume'){
  if(get){
   const p=await first('SELECT * FROM shift_profile WHERE owner=?',id)
   const requests=await rows(`SELECT c.author,e.display_name name,c.project,c.skill,c.body,c.accepted FROM shift_credit c JOIN employees e ON e.id=c.author WHERE c.recipient=? AND ${publicUser} AND ${visible('c.author','c.recipient')} ORDER BY c.accepted LIMIT 50`,id)
   return ok({resume:p?{...JSON.parse(p.content),published:!!p.published}:{},requests})
  }
  const data={preset:['Professional','Creator','Social'].includes(body.preset)?body.preset:'Professional',specialty:str(body.specialty,100),open:str(body.open,110),experience:str(body.experience,600),project:str(body.project,140),url:link(body.url),goal:str(body.goal,180)}
  await query('INSERT OR REPLACE INTO shift_profile VALUES(?,?,?)',id,JSON.stringify(data),+(body.published===true)).run()
  return ok({})
 }
 if(path==='credit'&&!get){
  const peer=Number(body.peer)
  if(!Number.isSafeInteger(peer)||peer<=0||peer===id)fail(400,'Choose another member.')
  if(body.action!=='remove'&&await blocked(db,id,peer))fail(403,'Profile unavailable.')
  if(['accept','remove'].includes(body.action)){
   await query(body.action==='accept'?'UPDATE shift_credit SET accepted=1 WHERE recipient=? AND author=?':'DELETE FROM shift_credit WHERE recipient=? AND author=?',id,peer).run()
   return ok({})
  }
  const project=str(body.project,90),skill=str(body.skill,48),note=str(body.note,240)
  if(!project||!skill||!note)fail(400,'Include a project, a skill and a reference.')
  if(!(await first(`SELECT 1 FROM employees e WHERE e.id=? AND ${publicUser}`,peer)))fail(403,'Profile unavailable.')
  await h.securityRateLimit(req,env,'references-'+id,5,3600)
  const r=await query('INSERT OR IGNORE INTO shift_credit VALUES(?,?,?,?,?,0)',id,peer,project,skill,note).run()
  if(!r.meta.changes)fail(409,'You already submitted a reference for this member.')
  return ok({})
 }
 if(['brief','focus','note'].includes(path)){
  if(!await first('SELECT 1 FROM attendance WHERE employee_id=? AND clock_in_date=?',id,day))fail(403,'Clock in to unlock today’s briefing.')
  if(path==='note'&&!get){
   await query('INSERT INTO shift_desk(owner,note) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET note=excluded.note',id,str(body.note,320)).run()
   return ok({})
  }
  if(path==='focus'&&!get){
   if(!['work','learn','connect'].includes(body.task)||body.day!==day)fail(409,'Refresh your shift.')
   await query('INSERT OR REPLACE INTO shift_focus VALUES(?,?,?,?)',id,day,body.task,+(body.done===true)).run()
   return ok({})
  }
  if(path==='brief'&&get){
   await h.ensureDiscoveryTables(db);await h.ensureJobsTables(db);await h.ensureMaxiCalendarTables(db)
   const d=await first('SELECT skills,looking_for,headline FROM maxi_discovery_profiles WHERE employee_id=?',id)
   const resume=JSON.parse((await first('SELECT content FROM shift_profile WHERE owner=?',id))?.content||'{}')
   const terms=words([...parseSkills(d?.skills),d?.looking_for,d?.headline,resume.specialty,resume.open,resume.goal].join(' '))
   const jobs=await rows(`SELECT j.id,j.title,j.project_name project,j.category,j.created_at FROM maxi_jobs j JOIN employees e ON j.employee_id=e.id WHERE j.status='open' AND (j.closes_at IS NULL OR j.closes_at>unixepoch()*1000) AND e.status='ACTIVE' AND e.id<>? ORDER BY j.id DESC LIMIT 80`,id)
   const profiles=await rows(`SELECT e.id,e.display_name name,d.headline,d.skills,p.content FROM employees e LEFT JOIN maxi_discovery_profiles d ON d.employee_id=e.id LEFT JOIN shift_profile p ON p.owner=e.id AND p.published=1 WHERE ${publicUser} AND e.id<>? AND (d.headline<>'' OR p.content IS NOT NULL) ORDER BY e.updated_at DESC LIMIT 80`,id)
   const peers=profiles.map(({content,skills,...row})=>{
    const p=JSON.parse(content||'{}')
    return {...row,skills:parseSkills(skills),specialty:p.specialty||'',open:p.open||''}
   })
   const events=await rows("SELECT title,event_date day,start_time time,timezone zone FROM maxi_calendar_events WHERE status='published' AND event_date>=? ORDER BY event_date,start_time LIMIT 4",day)
   const tasks=await rows('SELECT task FROM shift_focus WHERE owner=? AND day=? AND done=1',id,day)
   return ok({day,jobs:rank(jobs,terms).slice(0,6),people:rank(peers,terms).slice(0,5),events,tasks:tasks.map(t=>t.task),goal:resume.goal||''})
  }
 }
 fail(404,'Shift action unavailable.')
}

