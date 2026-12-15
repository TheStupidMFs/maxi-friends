import {fresh,effort,recovery,advancePack} from './survival.js?v=peak10'
// The same surface functions drive contact, rock placement and the camera.
export const pitch=20, peak=21000, terrace=3.6
export const levels=peak/pitch
export const stages=['Cedar Spine','Red Canyon','Icefall','Gold Rush','The Narrows','Frostline','Cloud Sea','Night Watch','The Divide','Copper Gate','Wind Tunnel','Cold Storage','Thin Air','Ember Ridge','Black Ice','Moonrise','The Citadel','Afterglow','Whiteout','Last Light','The Crown']
export const region=n=>Math.min(20,Math.floor(n/50))
const foothills=['The Floor','Cedar Spine','Split Rock','Resistance Ridge','The Exposure','Last Light','High Camp','Blue Ice','The Chimney','Cloud Sea','North Face','The Crown','MAX Peak']
export const names=Array.from({length:levels+1},(_,n)=>n===levels?'MAX Peak':n<12?foothills[n]:stages[region(n)])
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
export const mix=(a,b,t)=>a+(b-a)*t
export const wall=(n,y,x)=>-n*terrace-.21*y+.29*Math.sin(x*.73+n)+.16*Math.sin(y*.9+x*.36)
export const width=n=>7.4-Math.min(n,6)*.4
export const landing=n=>wall(n,n*pitch,0)
// Keep the face and holds independent of the traversable terrain. Both the
// renderer and walking controls sample this same irregular ridge outline.
export const clearing=n=>n<levels&&(n%10===0||n%50===25||[3,6,9].includes(n))
export function span(n,side){
 if(!n)return side<0?31:29
 if(n===levels)return 8
 const long=(n%2?1:-1)===side
 if(clearing(n))return (n%50===0?24:17)+(long?3:0)
 return width(n)+(long?3.8:1.9)+Math.cos(n*3+side)*.65
}
export function edgeAt(n,x){
 const a=Math.abs(x),side=Math.sign(x)||1,t=a/span(n,side)
 if(!n)return 33-12*t*t+2*Math.sin(x*.29)+1.2*Math.cos(x*.65)
 if(n===levels)return 4.2-.85*t*t
 const wing=clamp((a-width(n)+.2)/3,0,1)
 const swell=clearing(n)?7.5+2*Math.sin(n+x*.51):1.1+.54*Math.sin(x*1.6+n)
 return 4.04+.17*Math.cos(2*x+n)+wing*swell*(1-.75*t**5)
}
export function bankAt(n,x){
 const a=Math.abs(x)
 if(n===levels)return -10
 return -1.35-clamp((a-width(n)-2)/4,0,1)*(clearing(n)?5+1.45*Math.cos(x*.62+n):0)
}
export const groundEdge=n=>edgeAt(n,0)
export function walkBounds(n,x){
 const center=landing(n)
 const rx=clamp(x,-span(n,-1)+.68,span(n,1)-.68)
 const back=mix(surface(n,rx),center+bankAt(n,rx),clamp(Math.abs(rx)-width(n)-1,0,1))
 return {x:rx,min:back+.72,max:center+edgeAt(n,rx)-.59}
}
export function onTrail(n,x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z)||n>=levels)return false
 const b=walkBounds(n,x)
 return b.x===x&&z>=b.min-.001&&z<=b.max+.001
}
export const surface=(n,x)=>n===levels?landing(n)-3:wall(n,n*pitch,x)
export function makePitch(n){
 const nodes=[]
 const base=n*pitch
 for(let row=0;row<=24;row++){
  const junction=row%12===0
  for(const line of junction?[0]:[-1,1]){
   // One longer move per exposed traverse. Both lines rejoin on a rest shelf.
   const gap=n<12?6:4+((n*17+Math.floor(row/12)*3)%5)
   if(line===1&&row%12===gap)continue
   const phase=row%12/12
   const sweep=Math.sin(phase*Math.PI)*(1+Math.min(6,n)*.045)
   const drift=n<12?0:Math.sin(phase*Math.PI)*Math.sin(n*2.28+phase*5)*.43
   const x=drift+(n>=6?.42*Math.sin(phase*Math.PI*3)*Math.cos(n):0)+Math.sin(row*Math.PI/12)*(n%2?-.68:.68)+line*sweep*(2.1+.63*Math.sin(phase*7+n))+(row%2?.15:0)
   const y=base+1.55+row*.74
   const rest=junction||line<0&&row%6===0
   const cx=clamp(x,-4.35,4.35)
   const r=row%12
   const weakSide=(n+Math.floor(row/12)+(r===10?1:0))%2?1:-1
   const loose=(r===2||r===10)&&line===weakSide
   nodes.push({row,line,loose,x:cx,y,z:wall(n,y,cx)+.21,rest,step:row%12===gap+1&&line===1})
  }
  // A traverse stays on the same row schedule as the two original routes.
  if(row%12===2||row%12===10){
   const a=nodes.at(-2),b=nodes.at(-1),x=(a.x+b.x)/2,y=a.y
   nodes.push({row,line:2,x,y,z:wall(n,y,x)+.21,bridge:true})
  }
 }
 return nodes
}
// Build the hold graph only for pitches visited in this session.
export const routes=new Array(levels)
for(let n=0;n<levels;n++)Object.defineProperty(routes,n,{configurable:true,get(){
 const nodes=makePitch(n)
 Object.defineProperty(routes,n,{value:nodes})
 return nodes
}})
export const options=p=>routes[p.n]?.filter(q=>{
 if(!p.hold)return q.row===0
 const d=q.row-p.hold.row
 return (!p.hold.line||!q.line||q.bridge||p.hold.bridge||q.line===p.hold.line)&&(d===1||d===2&&q.step)
})?.sort((a,b)=>a.x-b.x)||[]
export function choose(p,steer){
 const list=options(p)
 if(list.length<2)return list[0]
 return Math.abs(steer)>.31?list[steer<0?0:1]:undefined
}
// Stable by pitch so restoring a checkpoint never rerolls a difficult move.
export function challenge(p,next){
 if(!next||!p.hold||!p.hold.line)return
 const row=p.hold.row%12,seed=p.n*7+Math.floor(p.hold.row/12)*5
 const grade=region(p.n)
 if(next.step||row===3+seed%2&&next.line===-1||grade>=5&&row===7&&next.line===-1){
  const width=.44-grade*.008
  const duration=1.36-grade*.018
  const phase=Math.max(0,p.clock-.12)/duration%2
  const cursor=1-Math.abs(1-phase)
  return {cursor,width,ready:Math.abs(cursor-.5)<=width/2}
 }
 if(row===8+2*(seed%2)||grade>=2&&row===2&&!p.hold.loose){
  return {direction:next.x>p.hold.x?1:-1}
 }
}
export const looseLimit=n=>4.5-region(n)*.105
export const lookouts=[{n:3,x:4.1},{n:6,x:-3.85},{n:9,x:3.85},...stages.map((_,i)=>({n:i*50+25,x:i%2?-14:14}))]
export function start(n=0){
 return {n,pack:fresh(),hand:0,previousHand:0,brace:null,previousBrace:null,broken:null,caves:0,rescues:0,mission:-1,tea:0,met:0,stocked:-1,stamps:0,x:0,y:n*pitch,z:n===0?19:landing(n)+2.15,mode:'walk',grip:100,hold:null,anchor:null,
  bolts:2,clock:0,v:0,angle:0,dist:0,stride:0,falls:0,clips:0,best:n*pitch,time:0,high:n,
  wait:0,flash:'',notice:0,paused:false,steps:0,air:0}
}
function say(p,s){p.flash=s;p.notice=1.9}
function stage(p,mode){p.mode=mode;p.clock=0}
export function clip(p){
 if(p.mode!=='cling')return false
 if(p.hold.loose){say(p,'Loose rock · Cannot clip');return false}
 if(p.anchor===p.hold){say(p,'Already clipped here');return false}
 if(!p.bolts){say(p,'Clips refill at the next ledge');return false}
 p.anchor=p.hold;p.bolts--;p.clips++;say(p,'Rope secured');return true
}
function target(q){return {x:q.x,y:q.y-1.43,z:q.z+.51}}
export function slip(p){
 if(p.mode==='fall'||p.mode==='summit')return
 p.falls++
 p.broken=p.hold?.loose?p.hold:null
 p.from={x:p.x,y:p.y,z:p.z}
 p.to=p.anchor?target(p.anchor):{x:0,y:p.n*pitch,z:landing(p.n)+1.85}
 p.duration=clamp(Math.sqrt(Math.max(0,p.y-p.to.y)/6),.54,1.9)
 p.hold=null;p.air=0;p.v=0;stage(p,'fall')
}
export function recover(p){
 const state=start(p.n)
 Object.assign(p,{...state,pack:p.pack,caves:p.caves,rescues:p.rescues,mission:p.mission,tea:p.tea,met:p.met,stocked:p.stocked,stamps:p.stamps,best:p.best,falls:p.falls,clips:p.clips,time:p.time,steps:p.steps,
  bolts:p.bolts,anchor:p.anchor})
 if(p.anchor){Object.assign(p,target(p.anchor));p.hold=p.anchor;p.mode='cling'}
 else p.z=landing(p.n)+1.85
 say(p,p.anchor?'Rope caught you':'Back on the ledge')
}
function move(p,q,hand=0){
 const repeat=hand&&p.hand===hand&&!p.hold?.rest
 // Keep the supporting hand on its last rock while the other reaches.
 // Long transfers, jumps and crumbling footholds require a fresh brace.
 p.previousBrace=p.brace
 p.brace=p.hold&&!p.hold.loose&&!q.step&&!repeat&&Math.abs(q.x-p.hold.x)<.66?p.hold:null
 p.previousHand=p.hand;p.hand=hand
 p.previousTime=p.clock
 p.from={x:p.x,y:p.y,z:p.z};p.prev=p.hold;p.to=target(q);p.hold=q
 p.duration=q.step?.83:(q.line===1?.49:.78)+Math.abs(p.x-q.x)*.18
 p.steps++
 p.grip=Math.max(0,p.grip-(repeat?6:0)-(q.step?13:q.bridge?9:q.line===1?4.8+Math.min(5,p.n)*.28:7+Math.min(5,p.n)*.56+Math.abs(q.x-p.x)*1.9))
 stage(p,'reach')
}
export function tick(p,dt,input={}){
 if(p.paused||p.mode==='summit')return
 const {x=0,up=0,action=false,tap=null,hand=0}=input
 p.clock+=dt;p.time+=dt;p.notice=Math.max(0,p.notice-dt);p.wait=Math.max(0,p.wait-dt)
 if(p.mode==='walk'){
  if(p.wait>0&&!action)return
  const wasX=p.x,wasZ=p.z,speed=Math.hypot(x,up)
  p.stride=speed>.78?4.35:2.2
  if(speed>.05){
   p.x+=x*p.stride*dt
   p.z-=up*p.stride*dt;p.angle=Math.atan2(x,up);p.dist+=speed*p.stride*dt
  }
  p.walking=speed>.05
  if(action&&!p.air&&!p.v)p.v=5.1
  p.v-=dt*14;p.air+=p.v*dt
  if(p.air<=0)p.air=p.v=0
  p.y=p.n*pitch+p.air
  const limits=walkBounds(p.n,p.x)
  p.x=limits.x;p.z=clamp(p.z,limits.min,limits.max)
  effort(p.pack,p.n,input.weather,Math.hypot(p.x-wasX,p.z-wasZ)*.24)
  const back=surface(p.n,p.x)
  const k=lookouts.findIndex(a=>a.n===p.n)
  if(k>=0&&!(p.stamps&(1<<k))){
   const x=lookouts[k].x
   if(Math.abs(x-p.x)<.74&&Math.abs(p.z-landing(p.n)-2)<1.35){
    p.stamps|=1<<k
    say(p,'Lookout found · '+p.stamps.toString(2).replaceAll('0','').length+' / '+lookouts.length)
   }else if(p.notice<=0)say(p,x>0?'Explore right for a lookout →':'← Explore left for a lookout')
  }
  p.grip=Math.min(100,p.grip+dt*42)
  if(Math.abs(p.x)<width(p.n)&&(up>.2||tap||action)&&p.z-back<1.68){
   if(Math.abs(p.x)<1.48){
    p.angle=0;p.v=p.air=0;move(p,routes[p.n][0])
   }else say(p,p.x>0?'← Move left to the chalk mark':'Move right to the chalk mark →')
  }
 }else if(p.mode==='cling'){
  const q=p.hold
  if(q.loose&&p.clock>=looseLimit(p.n)){slip(p);return}
  if(q.rest&&up<.2)p.grip=Math.min(100,p.grip+dt*(input.weather===1?53:41)*recovery(p.pack))
  else p.grip=Math.max(0,p.grip-dt*(1.8+(input.weather===-1?.75:0)+Math.min(5,p.n)*.25))
  if(!p.grip){slip(p);return}
  if(q.row===24){
   p.from=target(q);p.to={x:0,y:(p.n+1)*pitch,z:wall(p.n,(p.n+1)*pitch,0)-1.36}
   p.duration=1.14;stage(p,'mantle');return
  }
  // A hand press commits exactly one move. Steering alone never advances.
  if(hand===-1||hand===1){
   const next=tap?options(p).find(o=>o===tap):choose(p,Math.abs(x)>.31?x:hand)
   if(!next)return
   const test=challenge(p,next)
   if(test?.direction&&!tap&&x*test.direction<.31&&hand!==test.direction)return
   if(test?.cursor!=null){
    if(p.wait>0)return
    if(!test.ready){
     p.grip=Math.max(0,p.grip-12);p.wait=.34
     say(p,'Missed · −12 grip');p.notice=.6
     if(!p.grip)slip(p)
     return
    }
   }
   if(next.step&&p.grip<20){slip(p);return}
   effort(p.pack,p.n,input.weather,next.step?1.6:1)
   move(p,next,hand)
  }
 }else{
  const t=clamp(p.clock/p.duration,0,1),fall=p.mode==='fall',mantle=p.mode==='mantle'
  const f=t*t*(3-2*t),e=fall?t*t:f
  p.x=mix(p.from.x,p.to.x,e)
  p.y=mix(p.from.y,p.to.y,mantle?1-(1-t)**3:e)+(p.hold?.step?.32*Math.sin(t*Math.PI):0)
  p.z=mix(p.from.z,p.to.z,mantle?f*f:f)+(fall?1.25:.09)*Math.sin(Math.PI*t)
  if(t>=1){
   if(fall){recover(p);return}
   if(mantle){
    advancePack(p.pack)
    p.n++;p.hand=0;p.brace=p.hold=p.anchor=null;p.grip=100;p.bolts=2;p.walking=false;p.angle=0
    p.wait=.32;p.high=p.n;p.best=p.y;stage(p,p.n===levels?'summit':'walk')
    say(p,(p.n%50?'':('Stage '+p.n/50+' complete · '))+names[p.n]+' · '+p.n*pitch+' m')
   }else{
    stage(p,'cling');p.wait=p.hold.rest?.51:.105
    if(!p.grip&&!p.hold.rest)slip(p)
   }
  }
 }
 p.best=Math.max(p.best,Math.min(peak,p.y))
}
