// All movement, targets, scoring and round clocks run in the room.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const clamp=(a,v)=>Math.max(-a,Math.min(a,v))
function target(avoid=[],radius=1.65){
 let p
 for(let n=0;n<60;n++){
  p={x:Math.random()*10.8-5.4,z:Math.random()*7-3.5}
  if(avoid.every(o=>dist(o,p)>radius))break
 }
 return p
}
function pair(){const p=target();return [p,target([p],5)]}
export function startRound(r){
 r.phase='count'
 r.until=Date.now()+5500
 r.game={bodies:Array.from({length:4},(_,i)=>({x:i<2?-4.7:4.7,z:i%2?2:-2,load:false})),
  goals:[],scores:[0,0],time:0}
 const g=r.game
 if(r.round===0||r.round===6)for(let i=0;i<8;i++)g.goals.push(target(g.goals))
 else if(r.round===2)g.goals=[{x:0,z:0}]
 else g.goals=pair()
 for(const p of r.players)if(p){p.input=null;p.active=0}
}
function auto(g,i,k){
 const pos=g.bodies[i],other=g.bodies[i^1],a=g.goals
 if(k===5)return a[i%2]
 if(k===6&&pos.load)return {x:0,z:0}
 if(k===0||k===6)return a.reduce((b,o)=>dist(o,pos)<dist(b,pos)?o:b)
 if(k===1)return a[dist(other,a[0])<dist(other,a[1])?1:0]
 if(k===3)return a[+pos.load]
 if(k===4)return a[Math.floor(g.time/2.5)%2]
 return a[0]
}
export function advance(r,dt,now){
 const {game:g,round:k}=r,beat=Math.floor(g.time*2)
 g.time+=dt
 const pulse=beat!==Math.floor(g.time*2)
 const a=g.goals
 if(k===2){a[0].x=4.65*Math.sin(g.time*1.16);a[0].z=3*Math.sin(g.time*1.84)}
 if(k===4&&Math.floor(g.time/5)!==Math.floor((g.time-dt)/5))g.goals=pair()
 g.bodies.forEach((p,i)=>{
  const u=r.players[i],human=u?.ws,goal=human?null:auto(g,i,k)
  const {x,z}=human?(u.input&&now-u.input.at<400?u.input:{x:0,z:0}):{x:goal.x-p.x,z:goal.z-p.z}
  const speed=dt*(human?6.6:3.45)/Math.max(human?1:.38,Math.hypot(x,z))
  const nx=clamp(6.25,p.x+x*speed),nz=clamp(4.15,p.z+z*speed)
  if(human&&Math.hypot(nx-p.x,nz-p.z)>.02)u.active+=dt
  p.x=nx;p.z=nz
 })
 // Resolve pickups by distance, independent of team iteration order.
 if(k===5){
  // Each uncontested pad earns a point per beat. Shift both pads every four seconds.
  if(pulse)for(const pad of a){
   const sides=new Set()
   g.bodies.forEach((p,i)=>{if(dist(p,pad)<1.53)sides.add(i>>1)})
   if(sides.size===1)g.scores[[...sides][0]]++
  }
  if(Math.floor(g.time/4)!==Math.floor((g.time-dt)/4))g.goals=pair()
 }
 if(k===6){
  for(let i=0;i<4;i++){
   const p=g.bodies[i]
   if(p.load&&Math.hypot(p.x,p.z)<2.1){g.scores[i>>1]+=2;p.load=false}
  }
  a.forEach((s,j)=>{
   if(Math.hypot(s.x,s.z)<2.6){a[j]=target([{x:0,z:0}],2.8);return}
   const hit=g.bodies.filter(p=>!p.load&&dist(s,p)<.9).sort((a,b)=>dist(s,a)-dist(s,b))[0]
   if(hit){hit.load=true;a[j]=target([...a,...g.bodies],1.1)}
  })
 }
 if(k===0)a.forEach((s,j)=>{
  let best=-1,d=.88
  g.bodies.forEach((p,i)=>{if(dist(s,p)<d){best=i;d=dist(s,p)}})
  if(best>=0){g.scores[best>>1]++;a[j]=target([...a,...g.bodies],1.3)}
 })
 if(k===1){
  let hit=false
  for(const i of [0,2]){
   const p=g.bodies[i],q=g.bodies[i+1]
   if(a.some((s,j)=>dist(p,s)<1.54&&dist(q,a[j^1])<1.54)){hit=true;g.scores[i>>1]+=3}
  }
  if(hit)g.goals=pair()
 }
 if(k===3)g.bodies.forEach((p,i)=>{
  if(dist(p,a[+p.load])<1.45){if(p.load)g.scores[i>>1]+=2;p.load=!p.load}
 })
 if(pulse&&(k===2||k===4)){
  const goal=k===2?a[0]:g.goals[Math.floor(g.time/2.5)%2]
  g.bodies.forEach((p,i)=>{if(dist(p,goal)<(k===2?2.16:1.55))g.scores[i>>1]++})
 }
}
export function finishRound(r){
 const [a,b]=r.game.scores,win=a===b?-1:a>b?0:1
 if(win>=0)r.wins[win]++
 r.players.forEach((p,i)=>{
  if(p?.ws&&p.active>=1.5){p.xp+=10+((i>>1)===win?5:0);p.rounds++}
 })
 r.phase=r.round===6?'end':'break'
 r.until=Date.now()+(r.phase==='end'?90000:9500)
}
