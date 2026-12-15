import {clubSpace,clubAction,leaveCrew} from './club.js'
// One shared square per WorldRoom. Only signed-in, opted-in visitors appear.
const send=(p,msg)=>{try{p.ws.send(JSON.stringify(msg))}catch{}}
const close=(ws,why)=>{try{ws.close(4000,why)}catch{}}
const canSee=(a,b)=>!!a&&!!b&&a.space===b.space&&!a.blocked.has(b.id)&&!b.blocked.has(a.id)
const limit=(v,n)=>Math.max(-n,Math.min(n,v))
const position=p=>({id:p.id,x:p.x,z:p.z,tx:p.tx,tz:p.tz})
const profile=p=>({...position(p),outfit:p.outfit,name:p.name,avatar:p.avatar,public:p.public})
function move(p,now){
 const dx=p.tx-p.x,dz=p.tz-p.z
 const k=Math.min(1,Math.max(0,now-p.at)*.006/Math.max(.00001,Math.hypot(dx,dz)))
 p.x+=dx*k;p.z+=dz*k;p.at=now
}
export class Plaza {
 constructor(host){
  this.host=host
  this.people=new Map()
 }
 pair(id,peer){return id!==peer&&canSee(this.people.get(id),this.people.get(peer))}
 block(id,peer){
  const a=this.people.get(id),b=this.people.get(peer)
  if(a)a.blocked.add(peer)
  if(b)b.blocked.add(id)
  if(a?.team&&a.team===b?.team)leaveCrew(a)
  if(a&&b&&a.space===b.space){this.cancel(a,b);send(a,{type:'gone',id:peer});send(b,{type:'gone',id})}
 }
 broadcast(p,msg){
  for(const other of this.people.values())if(canSee(p,other))send(other,msg)
 }
 enter(ws,t){
  if(!t.id||this.people.has(t.id)||[...this.host.rooms.values()].some(r=>r.players.some(p=>p?.id===t.id)))return close(ws,'You already have a seat. Close the other tab or try again in 25 seconds.')
  if(this.people.size>=100||[...this.people.values()].filter(p=>p.space===(t.space||'')).length>=20)return close(ws,'This Plaza is full. Try again soon.')
  const now=Date.now()
  let x=this.people.size?Math.random()*7-3.5:0,z=2
  if(clubSpace(t.space)){
   const present=[...this.people.values()].filter(q=>q.space===t.space)
   // Keep the first party in earshot and avoid stacking arrivals.
   for(const q of present)move(q,now)
   const slots=[0,-1.9,1.9,-3.8,3.8,-5.7,5.7,-7.6,7.6,-9.5,9.5]
   const free=[2,-1.5,5.2].flatMap(b=>slots.map(a=>[a,b]))
    .find(([a,b])=>present.every(q=>Math.hypot(a-q.x,b-q.z)>1.65))
   if(free)[x,z]=free
  }
  const p={ws,outfit:t.outfit,space:t.space||'',id:t.id,name:t.name,maxi:t.maxi===true,avatar:t.avatar===2&&!t.maxi?0:t.avatar,public:!!t.public,blocked:new Set(t.blocked),expires:t.expires,
   x,tx:x,z,tz:z,at:now,last:now,rate:0,window:now}
  const people=[]
  for(const q of this.people.values()){
   if(!canSee(p,q))continue
   move(q,now);people.push(profile(q));send(q,{type:'arrived',person:profile(p)})
  }
  this.people.set(p.id,p)
  send(p,{type:'welcome',me:p.id,people:[profile(p),...people]})
  const lost=()=>this.drop(p)
  ws.addEventListener('close',lost);ws.addEventListener('error',lost)
  ws.addEventListener('message',e=>{
   if(this.people.get(p.id)!==p)return
   const time=Date.now()
   if(time-p.window>=1000){p.window=time;p.rate=0}
   if(typeof e.data!=='string'||e.data.length>1650||++p.rate>42)return this.drop(p)
   let m
   try{m=JSON.parse(e.data)}catch{return}
   if(!m?.type||time>=p.expires)return
   p.last=time
   this.action(p,m,time)
  })
  if(!this.timer)this.timer=setInterval(()=>this.sweep(Date.now()),3000)
 }
 cancel(p,q){
  if(!p||!q||p.offer?.other!==q.id||q.offer?.other!==p.id)return
  p.offer=q.offer=null
  for(const user of [p,q])send(user,{type:'cancelled'})
 }
 drop(p){
  if(this.people.get(p.id)!==p)return
  this.cancel(p,this.people.get(p.offer?.other))
  leaveCrew(p)
  this.people.delete(p.id)
  this.broadcast(p,{type:'gone',id:p.id})
  close(p.ws,'Left the Plaza.')
  if(!this.people.size){clearInterval(this.timer);this.timer=null}
 }
 sweep(now){
  for(const p of this.people.values()){
   if(now>=p.expires||now-p.last>45000)this.drop(p)
   else if(p.offer?.until<now)this.cancel(p,this.people.get(p.offer.other))
  }
 }
 action(p,m,now){
  if(m.type==='leave')return this.drop(p)
  if(m.type==='listen'){p.listening=m.on===true;return}
  if(m.type==='audio'&&p.listening&&typeof m.data==='string'&&m.data.length===1368&&/^[A-Za-z0-9+/]{1366}==$/.test(m.data)&&now-(p.audio||0)>=55){
   p.audio=now;move(p,now)
   for(const q of this.people.values()){
    if(p===q||!q.listening||q.expires<=now||!canSee(p,q))continue
    move(q,now)
    if(Math.hypot(p.x-q.x,p.z-q.z)<5)send(q,{type:'audio',id:p.id,data:m.data})
   }
   return
  }
  if(m.type==='walk'&&Number.isFinite(m.x)&&Number.isFinite(m.z)&&now-(p.walk||0)>=65){
   move(p,now);p.walk=now;p.tx=limit(m.x,11.5);p.tz=Math.max(-3,Math.min(6,m.z))
   this.broadcast(p,{type:'walk',...position(p)})
  }
  if(m.type==='skin'&&(m.avatar!==2||p.maxi)&&Number.isInteger(m.avatar)&&m.avatar>=0&&m.avatar<26&&now-(p.skin||0)>1200){
   move(p,now);p.skin=now;p.avatar=m.avatar;this.broadcast(p,{type:'arrived',person:profile(p)})
  }
  if(m.type==='say'&&typeof m.text==='string'&&m.text.trim()&&now-(p.said||0)>1100){
   p.said=now;this.broadcast(p,{type:'say',id:p.id,text:m.text.trim().slice(0,100)})
  }
  if(clubSpace(p.space))return clubAction(this,p,m,now)
  const q=this.people.get(m.peer)
  if(!q||!this.pair(p.id,q.id))return
  if(m.type==='invite'){
   if(p.offer||q.offer||now-(p.asked||0)<9000)return send(p,{type:'notice',text:'Please wait before inviting again.'})
   const until=now+25000
   p.asked=now;p.offer={other:q.id,until,out:true};q.offer={other:p.id,until,out:false}
   send(q,{type:'offer',from:p.id});send(p,{type:'waiting',for:q.id})
  }
  if(p.offer?.other!==q.id||q.offer?.other!==p.id)return
  if(m.type==='decline')this.cancel(p,q)
  if(m.type==='accept'&&!p.offer?.out&&q.offer?.out&&p.offer.until>now&&[p,q].every(x=>x.expires>now)){
   const room=this.host.createRoom(true)
   if(!room){this.cancel(p,q);return send(p,{type:'notice',text:'All rooms busy. Try again shortly.'})}
   room.reserved=[q.id,p.id]
   p.offer=q.offer=null
   for(const user of [q,p]){
    send(user,{type:'party',code:room.code})
    this.drop(user)
   }
  }
 }
}
