import {entitlement} from './plus.js'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):''
const uuid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x)
const valid=x=>Number.isSafeInteger(x)&&x>0
export async function podcast(request,url,env,cors,h){
 const ok=data=>h.json({success:true,...data},200,{...cors,'Cache-Control':'private, no-store'})
 const room=id=>env.WORLD.get(env.WORLD.idFromName('podcast-v1:'+id))
 if(url.pathname==='/desk/podcast/socket'){
  const id=Number(url.searchParams.get('host'))
  if(!valid(id)||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!['https://maxifriends.com','https://www.maxifriends.com'].includes(request.headers.get('Origin')))fail(403,'Invalid studio.')
  return room(id).fetch(request)
 }
 if(request.method!=='POST')fail(405,'Use POST.')
 const b=await h.readJson(request,5000)
 await h.securityRateLimit(request,env,'podcast',60,60)
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 const schema=()=>env.DB.prepare('CREATE TABLE IF NOT EXISTS mf_episodes (id TEXT PRIMARY KEY, owner INTEGER, body TEXT)').run()
 if(b.action==='view'){
  if(!uuid(b.id))fail(400,'Invalid link.')
  await schema()
  const row=await q("SELECT body FROM mf_episodes JOIN employees e ON e.id=owner WHERE mf_episodes.id=? AND e.status='ACTIVE'",b.id).first()
  if(!row)fail(404,'Episode unavailable.')
  return ok(JSON.parse(row.body))
 }
 async function relay(id,data){
  const res=await room(id).fetch('https://internal/podcast',{method:'POST',body:JSON.stringify(data)})
  const r=await res.json()
  if(r.error)fail(409,r.error)
  return ok({...r,host:id})
 }
 if(['preview','join'].includes(b.action)){
  if(!valid(b.host)||!uuid(b.invite))fail(400,'Check your invitation.')
  return relay(b.host,{action:b.action,invite:b.invite,name:clean(b.name,32),consent:b.consent===true})
 }
 const session=await h.requireSession(request,env)
 const id=Number(session.employee_id)
 if(!valid(id))fail(401,'Sign in first.')
 const person=await q("SELECT display_name name FROM employees WHERE id=? AND status='ACTIVE'",id).first()
 if(!person)fail(403,'Account unavailable.')
 if(b.action==='remove'){
  await schema()
  await q('DELETE FROM mf_episodes WHERE owner=? AND id=?',id,b.id).run()
  return ok({})
 }
 // Match Desk's collection check. Both routes use the same employee's room and meter.
 let holder=false,verificationFailed=false
 if(session.wallet_address&&!session.wallet_address.startsWith('member:')){
  try{holder=(await h.ownedNfts(session.wallet_address,env.HELIUS_API_KEY)).length>0}
  catch{verificationFailed=true}
 }
 if(!holder){
  const plus=await entitlement(env,id,b.action==='home')
  if(!plus?.active){
   if(verificationFailed||plus?.unavailable)fail(409,'Membership verification unavailable. Please retry shortly.')
   fail(403,'Host with MAXI+ or a verified Stupid MFs NFT.')
  }
 }
 if(b.action==='home'){
  await schema()
  const episodes=(await q('SELECT id,body FROM mf_episodes WHERE owner=? ORDER BY rowid DESC LIMIT 50',id).all()).results.map(e=>({id:e.id,title:JSON.parse(e.body).title}))
  const usage=await room(id).fetch('https://internal/podcast',{method:'POST',body:'{"action":"usage"}'})
  return ok({id,name:person.name,episodes,client:env.GOOGLE_CLIENT_ID,...await usage.json()})
 }
 const title=clean(b.title,80)
 if(!title)fail(400,'Enter a title.')
 if(b.action==='publish'){
  if(!/^[\w-]{11}$/.test(String(b.video))||typeof b.video!=='string'||b.public!==true)fail(400,'Confirm your YouTube link.')
  const key=crypto.randomUUID()
  const markers=Array.isArray(b.markers)?b.markers.filter(m=>Number.isInteger(m?.time)&&m.time>=0&&m.time<=3600).slice(0,24).map(m=>({time:m.time,label:clean(m.label,55)})):[]
  await schema()
  await q('INSERT INTO mf_episodes VALUES(?,?,?)',key,id,JSON.stringify({title,video:b.video,markers,by:person.name,owner:id,credits:clean(b.credits,100)})).run()
  return ok({id:key})
 }
 if(b.action!=='open'||b.consent!==true)fail(400,'Confirm recording consent.')
 return relay(id,{action:'open',name:person.name||'Host',title,audio:b.audio===true})
}

// A separate WORLD instance per canonical host. Only signaling travels through it.
const month=now=>new Date(now).toISOString().slice(0,7)
export class PodcastRoom{
 constructor(sql){
  this.sql=sql
  sql.exec('CREATE TABLE IF NOT EXISTS meter (period TEXT PRIMARY KEY, used INTEGER)')
  this.people=new Map()
  this.tickets=new Map()
 }
 used(now){return [...this.sql.exec('SELECT used FROM meter WHERE period=?',month(now))][0]?.used||0}
 save(n){this.sql.exec('INSERT OR REPLACE INTO meter VALUES(?,?)',this.period,n)}
 start(now){
  const prior=this.used(now)
  if(this.active||prior>=3600000)return false
  const end=Math.min(now+3600000-prior,Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth()+1,1))
  Object.assign(this,{begin:now,prior,end,period:month(now),active:true})
  this.reserve(now)
  return true
 }
 reserve(now){
  // Charge ahead in short leases so a process restart loses at most 30 seconds.
  this.save(this.prior+Math.min(now+30000,this.end)-this.begin)
 }
 finish(now){
  if(!this.active)return
  this.active=false
  this.save(this.prior+Math.max(1,Math.min(this.end,now)-this.begin))
  if(this.friendsAt&&Math.min(this.end,now)-this.friendsAt>=900000){
   try{this.sql.exec("INSERT OR REPLACE INTO meter VALUES('completed',?)",Math.min(this.end,now))}catch{}
  }
  clearInterval(this.timer)
  const people=[...this.people.values()]
  this.people.clear();this.tickets.clear();this.invite=null
  for(const p of people)try{p.ws.close(1000,'Session ended')}catch{}
 }
 async fetch(req){
  if(new URL(req.url).pathname==='/desk/podcast/socket')return this.socket(req)
  const b=await req.json(),now=Date.now()
  const r=this.issue(b,now)
  return Response.json(r)
 }
 issue(b,now){
  if(b.action==='usage')return {completedAt:[...this.sql.exec("SELECT used FROM meter WHERE period='completed'")][0]?.used||0,left:this.active?Math.max(0,this.end-now):3600000-this.used(now),busy:!!this.active}
  for(const [k,t] of this.tickets)if(t.until<=now)this.tickets.delete(k)
  const ticket=crypto.randomUUID()
  if(b.action==='open'){
   if(this.active||this.used(now)>=3600000)return {error:'Room already open or monthly allowance reached.'}
   this.tickets.clear()
   this.tickets.set(ticket,{...b,host:true,until:now+30000})
   return {ticket}
  }
  if(!this.active||now>=this.end||!this.invite||b.invite!==this.invite)return {error:'This invitation has expired.'}
  if(b.action==='preview')return {title:this.title,audio:this.audio,by:this.people.get('host').name}
  if(!b.consent||!b.name||this.people.size+this.tickets.size>=4)return {error:'Check consent and your name, or ask the host for a seat.'}
  this.tickets.set(ticket,{name:b.name,until:now+30000})
  return {ticket}
 }
 socket(req){
  const [proto,key]=(req.headers.get('Sec-WebSocket-Protocol')||'').split(/,\s*/)
  const t=this.tickets.get(key),now=Date.now()
  this.tickets.delete(key)
  if(proto!=='studio'||!t||t.until<=now||(t.host?!this.start(now):!this.active||this.people.size>=4||now>=this.end))return new Response('Expired',{status:403})
  const [client,ws]=Object.values(new WebSocketPair())
  ws.accept()
  this.attach(t,ws)
  return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'studio'}})
 }
 attach(t,ws){
  const id=t.host?'host':crypto.randomUUID()
  const p={ws,name:t.name,admitted:!!t.host,beat:Date.now(),count:0}
  this.people.set(id,p)
  if(t.host){
   this.invite=crypto.randomUUID();this.title=t.title;this.audio=t.audio;this.recording=false;this.friendsAt=0
   this.timer=setInterval(()=>{
    const now=Date.now()
    if(now>=this.end||now-p.beat>40000)return this.finish(now)
    if(now-(this.last||0)>14000){this.reserve(now);this.last=now}
   },500)
  }else this.send('host',{type:'waiting',id,name:p.name})
  this.send(id,{type:'ready',id,left:this.end-Date.now(),invite:t.host?this.invite:undefined})
  ws.addEventListener('message',e=>{
   if(this.people.get(id)!==p)return
   if(Date.now()>=this.end)return this.finish(Date.now())
   if(typeof e.data!=='string'||e.data.length>32768||++p.count>180)return ws.close(4000,'Signal limit')
   try{this.signal(id,p,JSON.parse(e.data))}catch{}
  })
  const leave=()=>{
   if(this.people.get(id)!==p)return
   if(t.host)return this.finish(Date.now())
   this.people.delete(id)
   for(const k of this.people.keys())this.send(k,{type:'leave',id})
  }
  ws.addEventListener('close',leave);ws.addEventListener('error',leave)
 }
 send(k,msg){try{this.people.get(k)?.ws.send(JSON.stringify(msg))}catch{}}
 signal(id,p,m){
  if(m.type==='ping'){if(Date.now()-p.beat>5000){p.count=0;p.beat=Date.now()}return}
  const peer=this.people.get(m.to)
  if(id==='host'){
   if(m.type==='end')return this.finish(Date.now())
   if(m.type==='remove'&&peer&&m.to!==id)return peer.ws.close(4000,'Removed')
   if(m.type==='record'){
    this.recording=true;this.friendsAt ||= Date.now()
    for(const [k,v] of this.people)if(v.admitted)this.send(k,{type:'record'})
   }
   if(m.type==='admit'&&peer&&!peer.admitted){
    peer.admitted=true
    for(const [k,v] of this.people)if(k!==m.to&&v.admitted){
     this.send(k,{type:'peer',id:m.to,name:peer.name,offer:true})
     this.send(m.to,{type:'peer',id:k,name:v.name})
    }
    if(this.recording)this.send(m.to,{type:'record'})
   }
  }
  if(p.admitted&&peer?.admitted&&m.type==='rtc')this.send(m.to,{type:'rtc',id,data:m.data})
 }
}
