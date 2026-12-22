import {PodcastRoom} from './podcast.js'
import {VoiceRelay} from './season-voice.js'
import {stage,startShow,showState,showMessage,stepShow} from './says.js'
import {seconds} from './paused-play/grand-prix.js'
import {Plaza} from './plaza.js'
import {advance,startRound,finishRound} from './world-game.js'
import {saveMatch} from './world.js'
const send=(ws,o)=>{try{ws?.send(JSON.stringify(o))}catch{}}
const close=(ws,why)=>{try{ws?.close(4000,why)}catch{}}
const connected=r=>r.players.filter(p=>p?.ws)
const emit=(r,msg)=>connected(r).forEach(p=>send(p.ws,msg))
const all=(r,msg)=>{emit(r,msg);for(const w of r.watchers)send(w.ws,msg)}
const watchable=r=>!r.private&&['play','count','break'].includes(r.phase)
function state(r){
 const {code,phase,round,wins,until,roster}=r
 const players=r.players.map(p=>p&&({id:p.id,name:p.name,ready:p.ready,online:!!p.ws,voice:p.voice,xp:p.xp,saved:p.saved}))
 const msg={type:'room',...showState(r),gp:r.gp,racing:r.racing,code,phase,round,wins,left:Math.max(0,until-Date.now()),roster,private:r.private,players,saving:r.saving,failed:r.failed,scores:r.game?.scores,watchers:r.watchers.size}
 emit(r,msg)
 for(const w of r.watchers)send(w.ws,{...msg,players:players.map(p=>p&&({online:p.online}))})
}
function start(r){
 r.id=crypto.randomUUID();r.wins=[0,0];r.round=r.gp?10:r.racing?7:0;r.failed=false
 for(const p of r.players)if(p){p.xp=p.rounds=0;p.saved=p.ready=false}
 if(r.says)startShow(r,Date.now())
 else startRound(r)
}
function ready(r){
 const people=connected(r)
 if(['lobby','end'].includes(r.phase)&&!r.saving&&people.length>=2&&!r.reserved&&people.every(p=>p.ready)&&r.players.filter(Boolean).length===people.length)start(r)
 state(r)
}
function newCode(){return Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('')}
export class WorldRoom {
 constructor(ctx,env){this.env=env;this.ctx=ctx;this.rooms=new Map();this.tickets=new Map();this.plaza=new Plaza(this)}
 async fetch(request){
  const path=new URL(request.url).pathname,now=Date.now()
  if(path==='/podcast'||path==='/desk/podcast/socket'){this.pod??=new PodcastRoom(this.ctx.storage.sql);return this.pod.fetch(request)}
  if(path.startsWith('/sx/')||path==='/seasons/socket'){
   this.audio??=new VoiceRelay((room,live)=>{
    this.ctx.waitUntil(this.env.DB.prepare('UPDATE sx_voice SET live=? WHERE id=?').bind(+live,room).run())
   })
   return this.audio.handle(request)
  }
  if(path==='/world/socket'){
   const [proto,key]=String(request.headers.get('Sec-WebSocket-Protocol')).split(/,\s*/)
   const t=this.tickets.get(key);this.tickets.delete(key)
   if(proto!=='maxi'||!t||t.deadline<now||t.expires<=now)return new Response('Invalid ticket',{status:403})
   const [client,ws]=Object.values(new WebSocketPair())
   ws.accept()
   this.enter(ws,t)
   return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'maxi'}})
  }
  if(request.method!=='POST')return new Response('Denied',{status:403})
  const data=await request.json(),rooms=[...this.rooms.values()]
  if(path==='/online')return Response.json({ids:data.peers.filter(id=>{
   const p=this.plaza.people.get(id)
   return p&&p.public&&!p.space&&!p.blocked.has(data.id)&&p.expires>now
  })})
  if(path==='/ticket'){
   for(const [k,t] of this.tickets)if(t.deadline<=now)this.tickets.delete(k)
   if(this.tickets.size>=200)return Response.json({})
   const key=crypto.randomUUID()
   this.tickets.set(key,{...data,deadline:now+20000})
   return Response.json({key})
  }
  if(path==='/list')return Response.json({visitors:[...this.plaza.people.values()].filter(p=>!p.space).length,rooms:rooms.filter(r=>!r.private&&connected(r).length&&r.phase!=='end').map(r=>({
   ...(r.says?{says:true,capacity:r.players.length}:{}),gp:r.gp,racing:r.racing,code:r.code,count:connected(r).length,phase:r.phase,round:r.round,watchers:r.watchers.size,join:r.phase==='lobby'&&r.players.some(p=>!p)
  }))})
  const r=rooms.find(r=>[data.id,data.peer].every(id=>r.players.some(p=>p?.id===id)))
  if(path==='/block'){
   this.plaza.block(data.id,data.peer)
   for(const [k,t] of this.tickets)if([data.id,data.peer].includes(t.id))this.tickets.delete(k)
   if(r)this.drop(r,r.players.find(p=>p?.id===data.id),true)
  }
  return Response.json({ok:!!r||this.plaza.pair(data.id,data.peer)})
 }
 createRoom(privateRoom){
  if(this.rooms.size>=20)return null
  let code
  do{code=newCode()}while(this.rooms.has(code))
  const r={code,phase:'lobby',private:privateRoom,players:Array(4).fill(null),roster:[0,1,12,3],watchers:new Set(),wins:[0,0],round:0,until:Date.now()+600000}
  this.rooms.set(code,r)
  if(privateRoom)setTimeout(()=>{if(this.rooms.get(code)===r){if(!r.players.some(Boolean))this.remove(r);else if(r.reserved){delete r.reserved;ready(r)}}},30000)?.unref?.()
  return r
 }
 enter(ws,t){
  if(t.mode==='plaza')return this.plaza.enter(ws,t)
  const visitor=this.plaza.people.get(t.id)
  if(visitor)this.plaza.drop(visitor)
  const rooms=[...this.rooms.values()],watch=t.mode==='watch'
  const existing=rooms.find(r=>r.players.some(p=>p?.id===t.id))
  let r=this.rooms.get(t.code),p
  const allowed=r=>(!r.reserved||r.reserved.includes(t.id))&&!r.players.some(p=>p&&t.blocked.includes(p.id))
  if(existing&&!watch&&!!existing.says!==!!t.says)return close(ws,'You have a seat in another game. Leave that room first.')
  if(r&&['watch','join','resume'].includes(t.mode)&&!!r.says!==!!t.says){
   if(r.says&&allowed(r))send(ws,{type:'routeSays',code:r.code,watch})
   return close(ws,'Open the correct game for this room.')
  }
  if(watch){
   if(!r||!watchable(r)||r.watchers.size>=12)return close(ws,'Spectating unavailable')
   p={watch,slot:-1};r.watchers.add(p)
  }else if(existing){
   r=existing;p=r.players.find(p=>p?.id===t.id)
   if(p.ws||!allowed(r))return close(ws,'Already playing. Close the other tab first.')
  }else{
   if(t.mode==='resume')return close(ws,'Your seat has expired.')
   if(t.mode==='quick')r=rooms.find(r=>!!r.says===!!t.says&&!!r.gp===!!t.gp&&!!r.racing===!!t.racing&&!r.private&&r.phase==='lobby'&&r.players.includes(null)&&allowed(r))
   if(t.mode==='join'&&(!r||!allowed(r)||r.phase!=='lobby'||!r.players.includes(null)))return close(ws,'Room full, unavailable or in progress.')
   if(!r||['private','public'].includes(t.mode)){
    r=this.createRoom(t.mode==='private')
    if(r&&t.says)stage(r)
    else if(r){r.racing=!!t.racing;r.gp=!!t.gp}
    if(!r)return close(ws,'All rooms busy. Try again soon.')
   }
   const slot=r.reserved?r.reserved.indexOf(t.id):r.players.indexOf(null),idx=r.roster.indexOf(t.avatar)
   if(r.says)r.roster[slot]=t.avatar
   else if(idx<0||!r.players[idx]){
    if(idx>=0)r.roster[idx]=r.roster[slot]
    r.roster[slot]=t.avatar
   }
   if(r.roster[slot]===2&&!t.maxi)r.roster[slot]=[0,1,3,4,5].find(i=>!r.roster.includes(i))
   p=r.players[slot]={slot,id:t.id,name:t.name,ready:false,xp:0}
   if(r.reserved&&r.players.filter(Boolean).length===r.reserved.length)delete r.reserved
  }
  Object.assign(p,{ws,listening:false,voice:false,expires:t.expires,rate:0,window:Date.now(),last:Date.now()})
  ws.addEventListener('message',e=>{
   if(p.ws!==ws)return
   const now=Date.now()
   if(now-p.window>=1000){p.rate=0;p.window=now}
   if(typeof e.data!=='string'||e.data.length>12000||++p.rate>50)return this.drop(r,p,true)
   let msg
   try{msg=JSON.parse(e.data)}catch{return}
   p.last=now
   if(msg?.type==='leave')return this.drop(r,p,true)
   if(msg&&!watch&&now<p.expires)this.action(r,p,msg,now)
  })
  const lost=()=>{if(p.ws===ws)this.drop(r,p,false)}
  ws.addEventListener('close',lost);ws.addEventListener('error',lost)
  send(ws,{type:'seat',slot:p.slot,code:r.code})
  if(r.says&&!watch&&r.show?.phase==='act'){
   const answers=r.show.seats.find(s=>s.slot===p.slot)?.answers
   if(answers)send(ws,{type:'resumeSteps',number:r.show.number,answers})
  }
  state(r)
  if(!this.timer){this.last=Date.now();this.timer=setInterval(()=>this.tick(),80)}
 }
 drop(r,p,explicit){
  const ws=p.ws
  p.ws=p.input=null;p.voice=p.ready=false;p.lost=Date.now()
  close(ws,explicit?'Left room':'Disconnected')
  if(p.watch)r.watchers.delete(p)
  else if(explicit)r.players[p.slot]=null
  if(!r.players.some(Boolean))this.remove(r)
  else state(r)
 }
 remove(r){
  this.rooms.delete(r.code)
  for(const p of [...connected(r),...r.watchers]){close(p.ws,'Room ended');p.ws=null}
 }
 action(r,p,m,now){
  if(r.says&&!['chat','ready'].includes(m.type))return showMessage(r,p,m,now,send,state)
  if(m.type==='move'&&r.phase==='play'&&[m.x,m.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)){p.input={x:m.x,z:m.z,at:now};if(m.dash===true)p.burst=now}
  if(m.type==='ready'&&['lobby','end'].includes(r.phase)&&!r.saving&&now-(p.toggle||0)>350){
   p.toggle=now;p.ready=!p.ready;ready(r)
  }
  if(m.type==='chat'&&typeof m.text==='string'&&m.text.trim()&&now-(p.chat||0)>850){
   p.chat=now;emit(r,{type:'chat',slot:p.slot,text:m.text.trim().slice(0,120)})
  }
  if(m.type==='voice'&&p.voice!==!!m.on&&(!m.on||now-(p.lastVoice||0)>500)){p.lastVoice=now;p.voice=!!m.on;state(r)}
  if(m.type==='signal'&&p.voice){
   const partner=r.players[p.slot^1]
   if(partner?.voice&&partner.ws)send(partner.ws,{type:'signal',from:p.slot,data:m.data})
  }
 }
 save(r){
  r.saving=true
  if(!r.says)for(const w of [...r.watchers])this.drop(r,w,true)
  this.ctx.waitUntil(saveMatch(this.env.DB,r).then(ids=>{
   for(const p of r.players)if(p)p.saved=ids.includes(p.id)
  }).catch(()=>{r.failed=true}).finally(()=>{r.saving=false;state(r)}))
 }
 tick(){
  const now=Date.now(),dt=Math.min(.2,(now-this.last)/1000);this.last=now
  for(const r of this.rooms.values()){
   for(const p of [...r.players,...r.watchers]){
    if(!p)continue
    if(p.ws&&(p.expires<=now||now-p.last>35000))this.drop(r,p,true)
    else if(!p.ws&&now-p.lost>25000){r.players[p.slot]=null;ready(r)}
   }
   if(!r.players.some(Boolean)){if(!r.reserved)this.remove(r);continue}
   if(r.says&&(r.phase==='count'||r.phase==='play')){
    if(!stepShow(r,now))continue
    if(r.phase==='end')this.save(r)
    state(r)
    continue
   }
   if(r.phase==='play'){
    advance(r,dt,now)
    all(r,{type:'frame',...r.game})
    if(r.game.time<seconds(r.round))continue
    finishRound(r)
    if(r.phase==='end')this.save(r)
    state(r)
   }else if(now>=r.until){
    if(r.phase==='count'){r.phase='play';r.until=now+seconds(r.round)*1000;all(r,{type:'frame',...r.game})}
    else if(r.phase==='break'){r.round++;startRound(r)}
    else {this.remove(r);continue}
    state(r)
   }
  }
  if(!this.rooms.size){clearInterval(this.timer);this.timer=null}
 }
}
