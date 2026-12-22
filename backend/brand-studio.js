// Only the authenticated Desk may call this module. No paid model or external generation requests.
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const limits={name:48,bio:280,voice:32,audience:70,projects:250,wins:250,contact:120,link:250,color:7,font:24,logo:24000}
const month=()=>new Date().toISOString().slice(0,7)
function clean(value,keys){
 if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'Check the form.')
 const out={}
 for(const [key,n] of Object.entries(keys)){
  const v=value[key]??''
  if(typeof v!=='string'||v.length>n)fail(400,'Check '+key+'.')
  out[key]=v.trim()
 }
 return out
}
function brand(value){
 const kit=clean(value,limits)
 if(!kit.name||!/^#[a-f0-9]{6}$/i.test(kit.color))fail(400,'Add your brand name and color.')
 if(kit.logo&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(kit.logo))fail(400,'Choose a smaller logo.')
 if(kit.link){
  let url
  try{url=new URL(kit.link)}catch{}
  if(url?.protocol!=='https:'||url.username||url.password)fail(400,'Use a public https link.')
 }
 return kit
}
export async function brandStudio({db,id,active,holder,write,b,ok}){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const action=write?b?.action:'home'
 const premium=active===true
 const limit=premium?30:3
 if(!['home','generate','save','clear'].includes(action)||write&&action==='home')fail(400,'Unknown Studio action.')
 if(action==='save'&&!premium)fail(403,'Upgrade to save your brand kit.')
 await db.prepare(`CREATE TABLE IF NOT EXISTS mf_brand_studio(
 owner INTEGER PRIMARY KEY,period TEXT NOT NULL,used INTEGER NOT NULL DEFAULT 0,
 version INTEGER NOT NULL DEFAULT 0,kit TEXT,plan TEXT)`).run()
 const period=month()
 if(action==='generate'){
  // Atomic across tabs and devices. One request reserves one complete content pack.
  const row=await q(`INSERT INTO mf_brand_studio(owner,period,used) VALUES(?,?,1)
   ON CONFLICT(owner) DO UPDATE SET period=excluded.period,
   used=CASE WHEN period=excluded.period THEN used+1 ELSE 1 END
   WHERE period<excluded.period OR (period=excluded.period AND used<?) RETURNING used`,id,period,limit).first()
  if(!row)fail(429,'Monthly pack limit reached. Editing and exporting are still available.')
  return ok({period,used:row.used,limit})
 }
 if(write){
  if(!Number.isSafeInteger(b.version)||b.version<0)fail(400,'Refresh Studio.')
  let kit=null,plan=null
  if(action==='save'){
   kit=JSON.stringify(brand(b.kit))
   if(!Array.isArray(b.plan)||b.plan.length>7)fail(400,'Keep up to seven drafts.')
   plan=JSON.stringify(b.plan.map(item=>clean(item,{day:10,body:800})))
  }
  await q('INSERT OR IGNORE INTO mf_brand_studio(owner,period) VALUES(?,?)',id,period).run()
  const row=await q('UPDATE mf_brand_studio SET kit=?,plan=?,version=version+1 WHERE owner=? AND version=? RETURNING version',kit,plan,id,b.version).first()
  if(!row)fail(409,'Studio changed elsewhere. Reload before saving.')
  return ok({version:row.version})
 }
 const row=await q('SELECT * FROM mf_brand_studio WHERE owner=?',id).first()
 const profile=await q('SELECT display_name name,app_username handle,bio,is_public public FROM employees WHERE id=?',id).first()
 const data={owner:id,profile,premium,holder,period,limit,used:row?.period===period?row.used:0,version:row?.version||0,hasSaved:!!row?.kit}
 if(!premium)return ok(data)
 data.kit=JSON.parse(row?.kit||'null')
 data.plan=JSON.parse(row?.plan||'[]')
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(r=>r.name))
 if(tables.has('mf_studio_visits'))data.opens=await q('SELECT sum(profiles) profiles,sum(posts) posts FROM mf_studio_visits WHERE owner=? AND day>=?',id,Math.floor(Date.now()/86400000)-6).first()
 if(tables.has('maxi_people_follows'))data.followers=await q("SELECT COUNT(*) total,COUNT(CASE WHEN created_at>=datetime('now','-7 days') THEN 1 END) week FROM maxi_people_follows WHERE target_employee_id=?",id).first()
 if(tables.has('mf_links'))data.requests=(await q('SELECT COUNT(*) n FROM mf_links WHERE (lo=? OR hi=?) AND sender<>? AND created>=?',id,id,id,Date.now()-604800000).first()).n
 if(['maxi_floor_posts','mf_floor_replies','maxi_floor_likes'].every(t=>tables.has(t))){
  data.posts=(await q(`SELECT p.id,p.body,p.created_at,
   (SELECT COUNT(*) FROM maxi_floor_likes l WHERE l.post_id=p.id) likes,
   (SELECT COUNT(*) FROM mf_floor_replies r WHERE r.post_id=p.id) replies
   FROM maxi_floor_posts p WHERE p.employee_id=? AND p.status='active' AND p.team_id IS NULL
   AND p.created_at>=datetime('now','-30 days') ORDER BY p.created_at DESC LIMIT 100`,id).all()).results
 }
 return ok(data)
}

// Keep seven daily buckets per recipient, without a visitor log or raw referrer.
export async function studioVisit({db,id,b,ok}){
 const {kind,target}=b||{}
 if(!['profile','post'].includes(kind)||!Number.isSafeInteger(target)||target<=0)fail(400,'Invalid destination.')
 const post=kind==='post'
 const person=await db.prepare(`SELECT e.id FROM employees e
  ${post?'JOIN maxi_floor_posts p ON p.employee_id=e.id':''}
  WHERE ${post?"p.id=? AND p.status='active' AND p.team_id IS NULL":"e.id=?"}
  AND e.id<>? AND e.is_public=1 AND e.status='ACTIVE'`).bind(target,id).first()
 if(person){
  const day=Math.floor(Date.now()/86400000)
  await db.prepare('CREATE TABLE IF NOT EXISTS mf_studio_visits(owner INTEGER,slot INTEGER,day INTEGER,profiles INTEGER,posts INTEGER,PRIMARY KEY(owner,slot))').run()
  await db.prepare(`INSERT INTO mf_studio_visits VALUES(?,?,?,?,?) ON CONFLICT(owner,slot) DO UPDATE SET
   profiles=excluded.profiles+CASE WHEN day=excluded.day THEN profiles ELSE 0 END,
   posts=excluded.posts+CASE WHEN day=excluded.day THEN posts ELSE 0 END,day=excluded.day`)
   .bind(person.id,day%7,day,Number(!post),Number(post)).run()
 }
 return ok({})
}
