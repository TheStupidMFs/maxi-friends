export const voiceTable='sx_voice(id TEXT PRIMARY KEY,owner INTEGER UNIQUE,title TEXT,expires INTEGER,live INTEGER DEFAULT 0)'
const instance=(env,id)=>env.WORLD.get(env.WORLD.idFromName('sx-voice:'+id))
const valid=id=>/^[0-9a-f-]{36}$/.test(id)
export function socket(request,env){
 const id=new URL(request.url).searchParams.get('room')
 if(!valid(id)||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||request.headers.get('Origin')!=='https://maxifriends.com')return new Response('Unavailable',{status:403})
 return instance(env,id).fetch(request)
}
export async function audio({env,session,me,now,write,q,read,publicOnly,id,b,str,fail,mod,visible,access,ok}){
 if(!write){
  return ok({mod,rooms:await read(q(`SELECT r.*,e.display_name name FROM sx_voice r JOIN employees e ON e.id=r.owner
   WHERE r.expires>? AND (r.live=1 OR r.owner=?) AND ${visible} AND ${access} ORDER BY r.owner=? DESC,r.expires DESC LIMIT 40`,now,id,id,id,id))})
 }
 if(b.action==='create'){
  publicOnly()
  const room=crypto.randomUUID()
  await q('DELETE FROM sx_voice WHERE owner=? AND expires<=?',id,now).run()
  const r=await q('INSERT OR IGNORE INTO sx_voice(id,owner,title,expires) VALUES(?,?,?,?)',room,id,str(b.title,50),now+3600000).run()
  if(!r.meta.changes)fail(409,'Close your current room first.')
  return ok({room})
 }
 if(!valid(b.room))fail(400,'Choose a room.')
 const room=await q(`SELECT r.* FROM sx_voice r JOIN employees e ON e.id=r.owner WHERE r.id=? AND r.expires>? AND ((${visible} AND ${access}) OR r.owner=? OR ?=1)`,b.room,now,id,id,id,+mod).first()
 if(!room)fail(404,'Room unavailable.')
 const relay=instance(env,room.id)
 const send=(path,data)=>relay.fetch('https://internal/sx/'+path,{method:'POST',body:JSON.stringify(data)})
 if(b.action==='end'&&(room.owner===id||mod)){
  await q('DELETE FROM sx_voice WHERE id=?',room.id).run()
  await send('end',{})
  return ok({})
 }
 if(b.action!=='ticket')fail(403,'Only the host can close this room.')
 publicOnly()
 const blocked=await read(q("SELECT iif(peer=?,player,peer) other FROM world_social WHERE (player=? OR peer=?) AND state='block'",id,id,id))
 const result=await send('ticket',{room:room.id,id,name:me.display_name,host:id===room.owner,blocked:blocked.map(x=>x.other),expires:Math.min(room.expires,Date.parse(session.expires_at)||room.expires)})
 if(!result.ok)fail(409,'Room unavailable. Try again shortly.')
 return ok(await result.json())
}
// Dedicated namespace per audio room. Only one speaker at a time. No audio storage.
export class VoiceRelay{
 constructor(change=()=>{}){
  this.change=change
  this.tickets=new Map()
  this.peers=new Map()
  this.kicked=new Set()
  this.closed=false
 }
 handle(request){
  const path=new URL(request.url).pathname
  if(path==='/seasons/socket'){
   const [proto,key]=String(request.headers.get('Sec-WebSocket-Protocol')).split(/,\s*/)
   const t=this.tickets.get(key)
   this.tickets.delete(key)
   if(proto!=='maxiaudio'||!t||t.deadline<Date.now()||this.closed)return new Response('Expired',{status:403})
   const {0:client,1:ws}=new WebSocketPair()
   ws.binaryType='arraybuffer'
   ws.accept()
   this.join(ws,t)
   return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'maxiaudio'}})
  }
  if(request.method!=='POST'||this.closed)return new Response('Unavailable',{status:403})
  if(path==='/sx/end'){
   this.closed=true
   this.tickets.clear()
   for(const p of this.peers.values())this.drop(p,'Room closed')
   return Response.json({})
  }
  if(path==='/sx/ticket')return this.issue(request)
  return new Response(null,{status:404})
 }
 async issue(request){
  const t=await request.json(),now=Date.now()
  for(const [k,v] of this.tickets)if(v.deadline<=now)this.tickets.delete(k)
  if(this.tickets.size>=50||this.kicked.has(t.id)||this.closed)return new Response(null,{status:409})
  const key=crypto.randomUUID()
  this.tickets.set(key,{...t,deadline:now+25000})
  return Response.json({key})
 }
 join(ws,t){
  if(this.closed||this.kicked.has(t.id)||t.expires<=Date.now()||
   [...this.peers.values()].some(p=>p.blocked.includes(t.id)||t.blocked.includes(p.id)))return ws.close(4000,'Room unavailable')
  if(this.peers.has(t.id))this.drop(this.peers.get(t.id),'Joined elsewhere')
  if(!t.host&&![...this.peers.values()].some(p=>p.host))return ws.close(4000,'Waiting for host. Join again shortly.')
  if(this.peers.size>=8)return ws.close(4000,'Room full')
  const p={...t,ws,rate:0,last:Date.now()}
  this.peers.set(p.id,p)
  if(p.host)this.change(p.room,true)
  p.timer=setTimeout(()=>this.drop(p,'Session ended'),t.expires-Date.now())
  ws.addEventListener('close',()=>this.drop(p))
  ws.addEventListener('error',()=>this.drop(p))
  ws.addEventListener('message',event=>this.receive(p,event.data))
  this.broadcast()
 }
 send(p,data){try{p.ws.send(data)}catch{}}
 broadcast(){
  const roster=[...this.peers.values()].map(({id,name,host})=>({id,name,host}))
  const state=JSON.stringify({roster,speaker:this.speaker?.id||0})
  for(const peer of this.peers.values())this.send(peer,state)
 }
 release(){
  clearTimeout(this.timeout)
  this.speaker=null
  this.broadcast()
 }
 drop(p,why){
  if(this.peers.get(p.id)!==p)return
  this.peers.delete(p.id)
  if(p.host)this.change(p.room,false)
  clearTimeout(p.timer)
  if(this.speaker===p)this.release()
  if(why)try{p.ws.close(4000,why)}catch{}
  if(p.host)for(const peer of this.peers.values())this.drop(peer,'Host left')
  this.broadcast()
 }
 receive(p,data){
  if(this.peers.get(p.id)!==p)return
  const now=Date.now()
  if(now-p.last>=1000){p.last=now;p.rate=0}
  if(++p.rate>42||now>=p.expires)return this.drop(p,'Session ended')
  if(typeof data==='string'){
   if(data==='talk'&&!this.speaker){
    this.speaker=p
    this.timeout=setTimeout(()=>this.release(),60000)
    this.broadcast()
   }else if(data==='mute'&&this.speaker===p)this.release()
   else if(p.host&&/^kick:\d+$/.test(data)){
    const other=this.peers.get(Number(data.slice(5)))
    if(other&&!other.host){this.kicked.add(other.id);this.drop(other,'Removed by host')}
   }
   return
  }
  if(this.speaker!==p||!(data instanceof ArrayBuffer)||data.byteLength!==1600)return
  for(const peer of this.peers.values())if(peer!==p)this.send(peer,data)
 }
}
