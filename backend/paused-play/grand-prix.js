// Direction and dash are the only client inputs. Track coordinates are arc length
// along a closed centerline and lateral displacement in its local reference frame.
export const lap=336,finish=lap*2,limit=75
export const circuits=[
 ['Maxi Mart GP','Fooly’s closing shift. Grab green groceries, dodge crates and take the STAFF shortcut. Hold into bends to drift, release for speed.','Grocery run'],
 ['STUCK Escape','Get out of Konrad’s stream. Red screens switch lanes. Take the webcam shortcut and chain green signals to beat the buffer.','Escape the feed'],
 ['Bitcoin Mountain','Climb through the gold vault. Catch green arrows on the way up and ride a bull run downhill. Dodge red barriers.','Summit run']
]
export const seconds=k=>k>=10?limit:20
const tau=2*Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export function heading(k,m){
 const a=m/lap*tau
 return a+[.32,.48,.23][k-10]*Math.sin(a*2)+[.29,-.28,.32][k-10]*Math.sin(a*4+.3)
}
export function height(k,m){
 return k===12?6*(1-Math.cos(tau*m/lap)):0
}
export function section(k,n,t){
 const at=18+n*21
 const lane=3.25*([0,-1,1,-1,0,1,1,0,-1,1,0,-1,0,1,-1,0][(n+5*(k-10))%16])
 let block=lane===0?(n%2?-3.25:3.25):n%2?0:-lane
 if(k===11)block=lane?Math.sin(t*1.45+n)*1.35-lane*.56:(n%2?-1:1)*(3.59+.59*Math.sin(t*1.45+n))
 const type=n%8===3?'cut':n%4===1?'jump':'pad'
 return {at,lane,block,type}
}
export function startGP(g){
 g.bodies.forEach((p,i)=>Object.assign(p,{m:0,x:[-3.45,1.15,-1.15,3.45][i],z:0,v:0,speed:6,boost:0,drift:0,chain:0,jump:0,bump:0,done:0,notice:'',flash:0}))
}
export function place(g,p){
 return 1+g.bodies.filter(q=>q.m>p.m||q.done&&p.done&&q.done<p.done).length
}
function note(p,s){p.notice=s;p.flash=.81}
function step(r,dt,now){
 const {round:k,game:g}=r
 g.time+=dt
 g.bodies.forEach((p,i)=>{
  if(p.done)return
  const u=r.players[i],human=u?.ws
  const n=Math.floor((p.m+3)/21),o=section(k,n,g.time)
  const bend=heading(k,p.m+7)-heading(k,p.m)
  const aim=(n*5+i*3+k)%11<4?o.block:o.lane
  const input=human?(u.input&&now-u.input.at<400?u.input.x:0):clamp((aim-p.x)*.61+bend*.65,-.76,.76)
  for(const key of ['cd','dash','boost','jump','hit','bump','flash'])p[key]=Math.max(0,p[key]-dt)
  if(!p.cd&&(human?u.burst&&u.burst>=now-400:(n+i)%5===0&&o.at-p.m<4)){
   p.dash=.56;p.cd=2.4;p.hit=0;note(p,'DASH')
  }
  if(u){u.burst=false;if(human&&Math.abs(input)>.1)u.active+=dt}
  if(input*bend>.065&&Math.abs(input)>.33&&!p.hit)p.drift=Math.min(1,p.drift+dt*1.65)
  else if(p.drift>.47){p.boost=Math.max(p.boost,.75*p.drift);note(p,'DRIFT +');p.drift=0}
  else p.drift=Math.max(0,p.drift-2*dt)
  p.v+=((input*8.7-bend*5)-p.v)*(1-Math.exp(-dt*10))
  p.x+=p.v*dt
  if(Math.abs(p.x)>4.97){
   if(Math.abs(p.v)>3&&!p.hit&&!p.dash){p.hit=.36;note(p,'BUMP')}
   p.x=clamp(p.x,-4.96,4.96);p.v=-p.v*.38
  }
  const downhill=k===12&&p.m%lap>lap/2
  const draft=g.bodies.some(q=>!q.done&&q.m>p.m+1.6&&q.m<p.m+7&&Math.abs(q.x-p.x)<1.1)
  const target=p.hit?4.4:11+(downhill?2.6:0)+(p.boost?5:0)+(p.dash?8:0)+(draft?1.8:0)
  p.speed+=(target-p.speed)*(1-Math.exp(-dt*(p.hit?10:5)))
  const before=p.m
  p.m+=p.speed*dt/(1-clamp(p.x*bend/7,-.21,.21))
  if(before<o.at&&p.m>=o.at){
   if(Math.abs(p.x-o.lane)<1.37){
    p.chain=Math.min(4,p.chain+1)
    if(o.type==='jump'){p.jump=.91;p.boost=.9;note(p,'AIR TIME')}
    else if(o.type==='cut'){p.m+=10;p.boost=.65;note(p,'SHORTCUT')}
    else {p.boost=.8+.11*p.chain;note(p,k===10?'GROCERIES +':k===11?'SIGNAL +':'BULL RUN')}
   }else{
    p.chain=0
    if(!p.dash&&Math.abs(p.x-o.block)<1.54){p.hit=.87;p.boost=0;note(p,'CRASH')}
   }
  }
  if(before<lap&&p.m>=lap)note(p,'FINAL LAP')
  if(p.m>=finish){p.done=g.time-dt*(p.m-finish)/(p.m-before);p.m=finish;p.jump=0}
 })
 for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
  const a=g.bodies[i],b=g.bodies[j]
  if(a.done||b.done||a.jump||b.jump||Math.abs(a.m-b.m)>1.8||Math.abs(a.x-b.x)>1.28)continue
  const dir=a.x>b.x?1:-1
  const push=(1.29-Math.abs(a.x-b.x))*.5
  a.x=clamp(a.x+dir*push,-4.96,4.96);b.x=clamp(b.x-dir*push,-4.96,4.96)
  if(!a.bump&&!b.bump){
   a.bump=b.bump=.42;a.v=dir*(b.dash?9:4);b.v=-dir*(a.dash?9:4)
   if(!a.dash)a.speed*=.9
   if(!b.dash)b.speed*=.9
  }
 }
}
export function advanceGP(r,dt,now){
 const g=r.game,end=Math.min(limit,g.time+dt)
 while(g.time<end-1e-9)step(r,Math.min(.02,end-g.time),now)
 g.time=end
 g.scores.fill(0)
 for(const [i,p] of g.bodies.entries())g.scores[i>>1]+=[5,3,2,1][place(g,p)-1]
 if(g.bodies.every(p=>p.done))g.time=limit
}
