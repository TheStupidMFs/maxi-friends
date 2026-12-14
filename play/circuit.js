import {circuits,startGP,advanceGP} from './grand-prix.js?v=gp1'
import {races,grid as raceGrid,race} from './sprint.js?v=r2'
// Same simulation for couch play and the server. Clients send direction and dash only.
export const rounds=[
 ['Magpie Pier','Magpie lost the stash. Grab gold stars for one point. Chase the moving blue comet for three. Dash to beat a rival to it.','Gold +1 · Blue +3'],
 ['STUCK · Room 24','Konrad is still live. Hit both green locks in either order, then run to the exit for three points. Your teammate can help.','Hit both locks → Exit'],
 ['Disco Drift','Fooly’s watch party is live. Stay in the spotlight to score on each beat. Dash through the spinning pink bar.','Follow the light · Dodge the bar'],
 ['Midnight Mart','Labia needs a towel run. Pick up a parcel on mint and deliver it on gold for two points. Dodge the express carts.','Mint → Gold · Avoid carts'],
 ['Lava Lounge','Keep Bean’s daily streak alive. Reach a blue island before the countdown ends. Each blue landing scores two, plus one if no rival lands there.','Get to blue before the drop'],
 ['Icy’s Turf','IcyEuro’s tournament starts now. Run over tiles to claim them. Every two seconds the team with more tiles scores two points. Steal their colors!','Paint more tiles · Steal theirs'],
 ['Vault Rush','Protect the original gold chains. Collect a star, then bank it in the center for two points. Dash through the orbiting guards.','Carry stars to the vault'],...races,...circuits
]
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const bound=(x,m)=>Math.max(-m,Math.min(x,m))
const center={x:0,z:0}
function target(avoid=[],radius=1.65){
 let p
 for(let n=0;n<80;n++){
  p={x:Math.random()*10.8-5.4,z:Math.random()*7-3.5}
  if(avoid.every(o=>dist(o,p)>radius))break
 }
 return p
}
export const exit={x:0,z:-3.65}
function switches(){return [-1,1].map(s=>({x:s*(3+Math.random()*2.2),z:Math.random()*5.4-2.2}))}
const grid=(i,n,m)=>({x:14*((i%n+.5)/n-.5),z:10*((Math.floor(i/n)+.5)/m-.5)})
export const lavaTile=i=>grid(i,5,3)
export const paintTile=i=>grid(i,10,7)
export function tileAt(p,n,m){
 return Math.floor((p.x+7)*n/14)+Math.floor((p.z+5)*m/10)*n
}
function safeTiles(old=[]){
 const list=Array.from({length:15},(_,i)=>i).filter(i=>!old.includes(i)),out=[]
 while(out.length<3)out.push(list.splice(Math.floor(Math.random()*list.length),1)[0])
 return out
}
export function hazards(k,t){
 if(k===2){
  const a=t*1.42
  return [-1,1].map(s=>({x:s*2.6*Math.cos(a),z:s*2.6*Math.sin(a),a}))
 }
 if(k===3)return [-1,1].map(s=>({x:1.65*s,z:s*5.9*Math.sin(t*1.75),s}))
 if(k===6)return [0,1,2].map(i=>({x:3.38*Math.cos(t*1.6+i*2*Math.PI/3),z:3.38*Math.sin(t*1.6+i*2*Math.PI/3)}))
 return []
}
export function startRound(r){
 r.phase='count';r.until=Date.now()+5500
 const k=r.round,g=r.game={bodies:Array.from({length:4},(_,i)=>({x:i<2?-4.7:4.7,z:i%2?2:-2,load:false,cd:0,dash:0,hit:0,dx:i<2?1:-1,dz:0})),goals:[],scores:[0,0],time:0}
 if(k>=10)startGP(g)
 else if(k>=7)raceGrid(g)
 else if(k===0||k===6){
  for(let i=0;i<8;i++)g.goals.push(spawn(g,k))
 }else if(k===1){g.goals=switches();g.locks=[0,0]}
 else if(k===2)g.goals=[{x:0,z:0}]
 else if(k===3)g.goals=[{x:-5,z:0},{x:5,z:0}]
 else if(k===4)g.safe=safeTiles()
 else if(k===5)g.paint=Array(70).fill(0)
 for(const p of r.players)if(p){p.input=null;p.active=0;p.burst=false}
}
function spawn(g,k){
 let p
 for(let i=0;i<30;i++){
  p=target([...g.goals,...g.bodies],1.28)
  if(k!==6||dist(p,center)>3)return p
 }
 return {x:4,z:3}
}
const nearest=(p,list)=>list.reduce((b,o)=>dist(o,p)<dist(b,p)?o:b)
function bot(g,i,k){
 const p=g.bodies[i],a=g.goals
 if(k===1){
  const mask=g.locks[i>>1]
  if(mask===3)return exit
  return a[mask===1?1:mask===2?0:i%2]
 }
 if(k===2)return a[0]
 if(k===3)return a[+p.load]
 if(k===4){
  // Bots commit to one island per drop. Players can contest or take a free island.
  const n=g.safe.join(',')
  if(p.turn!==n){p.turn=n;p.tile=g.safe[Math.floor(Math.random()*3)]}
  return lavaTile(p.tile)
 }
 if(k===5){
  const options=g.paint.flatMap((v,j)=>v===(i>>1)+1?[]:[paintTile(j)])
  if(!options.length)return center
  if(p.dest==null||g.paint[p.dest]===(i>>1)+1){
   const close=options.sort((a,b)=>dist(p,a)-dist(p,b)).slice(0,3)
   p.dest=tileAt(close[Math.floor(Math.random()*close.length)],10,7)
  }
  return paintTile(p.dest)
 }
 return p.load?center:nearest(p,a)
}
function collide(p,o,k){
 if(p.hit>0||p.dash>0)return
 let x=p.x-o.x,z=p.z-o.z
 if(k===2){
  const c=Math.cos(o.a),s=Math.sin(o.a),along=bound(x*c+z*s,2.25)
  x-=along*c;z-=along*s
  if(Math.hypot(x,z)>.56)return
 }else if(k===3){
  if(Math.abs(x)>.86||Math.abs(z)>1.04)return
 }else if(Math.hypot(x,z)>.92)return
 const mag=Math.hypot(x,z)||1
 p.hit=.45;p.kx=x/mag;p.kz=z/mag
}
export function advance(r,dt,now){
 const g=r.game,k=r.round,a=g.goals,last=g.time
 if(k>=10)return advanceGP(r,dt,now)
 g.time=Math.min(20,last+dt)
 if(k>=7)return race(r,g.time-last,now)
 const t=g.time,crossed=period=>Math.floor((t+1e-7)/period)>Math.floor((last+1e-7)/period)
 if(k===0){a[0].x=4.8*Math.sin(1.26*t);a[0].z=3.2*Math.sin(2.52*t)}
 if(k===2){a[0].x=4.35*Math.sin(1.12*t);a[0].z=2.85*Math.sin(1.72*t)}
 const obstacles=hazards(k,t)
 g.bodies.forEach((p,i)=>{
  const u=r.players[i],human=u?.ws,goal=human?null:bot(g,i,k)
  const raw=human?(u.input&&now-u.input.at<400?u.input:center):{x:goal.x-p.x,z:goal.z-p.z}
  const length=Math.hypot(raw.x,raw.z),x=raw.x/Math.max(length,human?1:.4),z=raw.z/Math.max(length,human?1:.4)
  p.cd=Math.max(0,p.cd-dt);p.dash=Math.max(0,p.dash-dt);p.hit=Math.max(0,p.hit-dt)
  if(!p.dash&&length>.12){p.dx=raw.x/length;p.dz=raw.z/length}
  if(human&&u.burst&&!p.cd&&u.burst>=now-400){p.dash=.2;p.cd=2.4;p.hit=0}
  if(u)u.burst=false
  let vx=x*(human?6.55:3.55),vz=z*(human?6.55:3.55)
  if(k===1&&Math.abs(p.x)<2.55&&p.z> -2.4)vz+=p.x>0?2.6:-2.6
  if(p.dash){vx=p.dx*14;vz=p.dz*14}
  else if(p.hit>.19){vx=p.kx*7.8;vz=p.kz*7.8}
  if(human&&length>.12&&p.hit<=.19)u.active+=dt
  p.x=bound(p.x+vx*dt,6.25);p.z=bound(p.z+vz*dt,4.15)
  for(const o of obstacles)collide(p,o,k)
 })
 if(k===0||k===6){
  if(k===6)g.bodies.forEach((p,i)=>{if(p.load&&dist(p,center)<2.1){g.scores[i>>1]+=2;p.load=false}})
  a.forEach((s,j)=>{
   if(s.sleep>t)return
   let best=-1,d=.86
   g.bodies.forEach((p,i)=>{if(!p.load&&dist(s,p)<d){best=i;d=dist(s,p)}})
   if(best<0)return
   if(k===0&&j===0){g.scores[best>>1]+=3;s.sleep=t+1.65;return}
   if(k===0)g.scores[best>>1]++
   else g.bodies[best].load=true
   a[j]=spawn(g,k)
  })
 }else if(k===1){
  let escaped=false
  g.bodies.forEach((p,i)=>{
   const side=i>>1
   a.forEach((o,j)=>{if(dist(p,o)<1.48)g.locks[side]|=1<<j})
   if(g.locks[side]===3&&dist(p,exit)<1.4){
    g.scores[side]+=3;g.locks[side]=0;escaped=true
   }
  })
  if(escaped)g.goals=switches()
 }else if(k===2&&crossed(.5)){
  g.bodies.forEach((p,i)=>{if(dist(p,a[0])<2.16)g.scores[i>>1]++})
 }else if(k===3){
  g.bodies.forEach((p,i)=>{if(dist(p,a[+p.load])<1.43){if(p.load)g.scores[i>>1]+=2;p.load=!p.load}})
 }else if(k===4&&crossed(2.5)){
  const land=g.bodies.map(p=>tileAt(p,5,3))
  land.forEach((cell,i)=>{
   if(g.safe.includes(cell))g.scores[i>>1]+=land.some((other,j)=>cell===other&&(i>>1)!==(j>>1))?2:3
  })
  g.safe=safeTiles(g.safe)
 }else if(k===5){
  const touched=new Map()
  g.bodies.forEach((p,i)=>{const cell=tileAt(p,10,7);touched.set(cell,(touched.get(cell)||0)|(1<<(i>>1)))})
  for(const [cell,side] of touched)if(side!==3)g.paint[cell]=side
  if(crossed(2)){
   const diff=g.paint.reduce((s,v)=>s+(v===1?1:v===2?-1:0),0)
   if(diff)g.scores[diff>0?0:1]+=2
  }
 }
}
