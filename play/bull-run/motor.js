import {createBattle} from './battle.js?v=br4'
import {branches} from './routes.js?v=br4'
// Distances are in RC scale. The simulation runs in course coordinates:
// distance along the surveyed line, offset to the right, height above pavement.
export const cars=[
 // Top speed, acceleration, steering response, tire grip
 {name:'Satoshi',no:'09',type:'Street coupe',color:'#ff7514',ink:'#1c1632',spec:[29,12,12,8]},
 {name:'Anatoly',no:'20',type:'Hypercar',color:'#9546ff',ink:'#35ffd5',spec:[32,10,11,6]},
 {name:'Vitalik',no:'15',type:'Electric GT',color:'#f4f5ff',ink:'#465aff',spec:[28,13,15,9]},
 {name:'Saylor',no:'21',type:'Muscle',color:'#363a49',ink:'#ffbf39',spec:[31,12,10,6]},
 {name:'Shibetoshi',no:'13',type:'Rally hatch',color:'#ffcb31',ink:'#ef3931',spec:[28,14,13,6]},
 {name:'Krueger',no:'21',type:'Drag coupe',color:'#ff2947',ink:'#fcf6d2',spec:[30,16,10,7]}
]
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const laps=3,half=7.6,step=1/60,rcScale=.46
export const bodyWidth=1.82*rcScale,bodyLength=3.12*rcScale
const rail=half-bodyWidth/2
export const mod=(x,n)=>((x%n)+n)%n
export function conditions(data,now=Date.now()){
 const a=Array.isArray(data?.assets)&&data.assets.find(v=>v?.symbol==='BTC')
 const age=now-Date.parse(a?.providerUpdatedAt||data?.updatedAt)
 const value=age>=-60000&&age<=900000&&!data?.stale&&Number.isFinite(a?.change24h)?a.change24h:null
 const state=value==null?'Neutral':value>=2?'Bull':value<=-2?'Bear':'Steady'
 return {value,state,herd:value==null?25.45:25.45+Math.min(2.2,Math.abs(value)*.36),bonus:state==='Bull'?1.65:1.25}
}
export function course(west=false){
 const path=west?[[0,0],[0,72],[-17,120],[-81,133],[-130,99],[-144,47],[-112,16],[-97,-29],[-134,-68],[-132,-120],[-85,-151],[-18,-143],[28,-100],[20,-52]]:[[0,0],[0,53],[6,101],[41,130],[95,128],[124,93],[112,50],[68,18],[69,-12],[121,-35],[175,-53],[178,-104],[129,-148],[58,-148],[12,-111],[0,-60]]
 const pts=[],arcs=[]
 let length=0
 for(let i=0;i<path.length;i++){
  const [a,b,c,d]=[-1,0,1,2].map(j=>path[mod(i+j,path.length)])
  for(let j=0;j<100;j++){
   const t=j/100
   const axis=k=>b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])))
   const x=axis(0),y=axis(1),p=pts.at(-1)
   if(p)length+=Math.hypot(x-p.x,y-p.y)
   pts.push({x,y});arcs.push(length)
  }
 }
 length+=Math.hypot(pts.at(-1).x,pts.at(-1).y)
 const N=Math.round(length*2),map=[]
 let j=0
 for(let i=0;i<N;i++){
  const s=i*length/N
  while(j+1<pts.length&&arcs[j+1]<s)j++
  const p=pts[j],q=pts[(j+1)%pts.length],u=(s-arcs[j])/((arcs[j+1]??length)-arcs[j])
  map.push({x:p.x+(q.x-p.x)*u,y:p.y+(q.y-p.y)*u})
 }
 for(let i=0;i<N;i++){
  const p=map[mod(i-2,N)],q=map[(i+2)%N]
  map[i].a=Math.atan2(q.x-p.x,q.y-p.y)
 }
 const angle=(a,b)=>mod(b-a+Math.PI,Math.PI*2)-Math.PI
 for(let i=0;i<N;i++)map[i].k=angle(map[mod(i-6,N)].a,map[(i+6)%N].a)*N/(12*length)
 function at(s,x=0){
  const f=mod(s,length)*N/length,i=Math.floor(f),t=f-i,p=map[i],q=map[(i+1)%N],a=p.a+angle(p.a,q.a)*t
  return {x:p.x+(q.x-p.x)*t+Math.cos(a)*x,z:-p.y-(q.y-p.y)*t+Math.sin(a)*x,a,k:p.k+(q.k-p.k)*t}
 }
 const track={length,at,map,west,key:west?'la':'ny',name:west?'Hollywood':'Times Square',city:west?'LA':'NYC'}
 track.branches=branches(track)
 return track
}
export const route=course()
export const hollywood=course(true)
export function obstacles(market,track=route){
 const out=[]
 const add=(pct,x,kind,w)=>out.push({s:pct*track.length,x,kind,w})
 // A clear outside line always exists beside each optional stunt.
 if(track.west){
  for(const [d,x] of [[.042,3.3],[.19,-4],[.302,-3.5],[.438,4],[.662,-4],[.838,3.4]])add(d,x,'pad',1.84)
  for(const [d,x] of [[.084,-3.5],[.218,3.5],[.406,-3.8],[.55,3.4],[.718,3.6],[.937,3.7]]){
   add(d,x,'ramp',2.12);add(d+.012,x,'gate',2.47)
  }
  for(const [d,x] of [[.063,3.8],[.146,0],[.259,3.8],[.334,-3.7],[.383,3.6],[.48,0],[.597,-3.6],[.688,0],[.775,4],[.881,-3.6],[.907,0]])add(d,x,'block',2.78)
  if(market.state==='Bear')for(const [d,x] of [[.36,2.8],[.804,-4.2]])add(d,x,'bear',2.4)
  if(market.state==='Bull')for(const [d,x] of [[.36,3],[.804,-4]])add(d,x,'pad',2.1)
 }else{
  for(const [d,x] of [[.058,-3.8],[.209,3.8],[.342,-3.6],[.516,3.8],[.745,-3.8],[.937,3.5]])add(d,x,'pad',1.84)
  for(const [d,x] of [[.099,3.7],[.266,-3.4],[.609,2.8],[.852,-3]]){
   add(d,x,'ramp',2.12);add(d+.011,x,'gate',2.47)
  }
  for(const [d,x] of [[.024,0],[.15,-3.7],[.316,4.5],[.366,0],[.395,-3.5],[.459,3.4],[.544,-3.5],[.675,-3.4],[.766,0],[.798,3],[.916,-3]])add(d,x,'block',2.78)
  if(market.state==='Bear')for(const [d,x] of [[.187,4.4],[.72,-4.2]])add(d,x,'bear',2.4)
  if(market.state==='Bull')for(const [d,x] of [[.184,-2.9],[.704,3.2]])add(d,x,'pad',2.1)
 }
 return out.sort((a,b)=>a.s-b.s)
}
export function contactWidth(h){
 return h.kind==='pad'||h.kind==='ramp'?h.w:h.w*.8+bodyWidth*.45
}
export function race(index=0,market=conditions(),stampede=true,track=route,explore=false,items=false,random=Math.random){
 if(explore)stampede=false
 const hazards=obstacles(market,track)
 const grid=[index,...cars.map((_,i)=>i).filter(i=>i!==index)].map((id,i)=>({
  id,i,branch:null,stars:0,s:Math.floor((i+1)/2)*3.3-10.6,x:[0,-2.6,2.6,-3.4,3.4,0][i],v:0,side:0,turn:0,air:0,lift:0,
  drift:0,turbo:0,stun:0,charge:0,boosts:0,hits:0,lap:1,done:0,out:false,style:0,inv:0
 }))
 if(explore)grid.length=1
 const me=grid[0],finish=laps*track.length
 const state={explore,discoveries:{},track,me,grid,market,hazards,stampede,herd:-37.6,time:0,result:'',place:6,flash:'',notice:0,bump:0,sound:'',lapTime:0,splits:[]}
 const battle=state.battle=items&&!explore?createBattle(state,random):null
 if(explore){
  me.charge=1
  const spawn={...me}
  state.retry=b=>{
   if(!track.branches.includes(b))return
   Object.assign(me,spawn,{s:b.start-10,x:b.entry})
   state.notice=0;state.bump=0;state.sound=''
  }
 }
 function say(text,sound){
  state.flash=text;state.notice=1.12;state.sound=sound
 }
 function bot(r,k){
  const d=mod(r.s,track.length)
  if(r.branch){
   const star=r.branch.stars.find(p=>p.s>d&&p.s-d<26)
   return clamp(((star?.x||0)-r.x)*.28+k*9-.05*r.side,-1,1)
  }
  const gate=track.branches.find(b=>b.start>d&&b.start-d<29)
  if(gate&&(r.lap+r.i)%3===0)return clamp((gate.entry-r.x)*.29+k*9-.05*r.side,-1,1)
  const next=hazards.find(h=>h.s>d+1&&h.s<d+37)
  let lane=(r.i-3)*1.77+Math.sin(r.s*.034+r.i)*1.35
  if(next&&['block','gate','bear'].includes(next.kind)&&Math.abs(lane-next.x)<next.w+.55)lane=next.x-(Math.sign(next.x)||Math.sign(r.i-3.5))*(next.w+1.1+r.i*.24)
  if(next&&next.kind==='pad'&&(r.lap+r.i)%3===0)lane=next.x
  return clamp((lane-r.x)*.243+k*11-.033*r.side,-1,1)
 }
 function car(r,input){
  if(r.out||r.done)return
  const [speed,acc,response,grip]=cars[r.id].spec
  const here=(r.branch||track).at(r.s)
  const k=r.branch?clamp(here.k*.71,-.031,.031):here.k,player=r===me
  const steer=player?clamp(input.steer||0,-1,1):bot(r,k)
  const braking=explore&&input.drift&&!r.air
  const slide=player&&!explore&&input.drift&&r.v>11&&!r.air&&!r.stun
  const last=r.s
  r.inv=Math.max(0,r.inv-step);r.turbo=Math.max(0,r.turbo-step);r.stun=Math.max(0,r.stun-step)
  if(explore)r.charge=Math.min(1,r.charge+.125*step)
  if(braking)r.turbo=0
  if(player&&!braking&&input.boost&&r.charge>=.999&&!r.stun&&!r.turbo){
   r.charge=0;r.turbo=1.68;r.boosts++;say('Overdrive','boost')
  }
  r.turn+=(steer-r.turn)*step*(r.air?4:slide?6:10)
  const cap=(explore?18:player?speed:25.55+.69*r.i+Math.sin(r.i+r.lap)*.8)+(r.turbo?9:0)-(slide?3:0)
  r.v+=clamp(cap-r.v,-9*step,(r.turbo?38:acc)*step)
  if(braking)r.v=Math.max(0,r.v-54*step)
  const force=k*r.v*r.v*(slide?.64:1.02)
  const want=(r.stun?0:r.turn)*response*(slide?1.23:1)*Math.min(1,r.v*.086)
  r.side+=((want-r.side)*(r.air?1.4:slide?3.2:grip)-(r.air?0:force))*step
  if(player&&!r.air&&!slide&&!r.turbo)r.v=Math.max(0,r.v-Math.max(0,Math.abs(k)*r.v*r.v*1.075-2.45)*step*Math.max(0,1-Math.sign(k)*r.turn*2.6))
  if(braking&&!r.v)r.side=0
  r.x+=r.side*step
  r.s+=step*r.v*clamp(1+k*r.x*.78,.74,1.23)
  r.style+=((slide?1:0)-r.style)*step*8
  if(slide&&Math.abs(r.turn)>.26){
   r.drift+=step
   r.charge=Math.min(1,r.charge+step*(Math.sign(k)===Math.sign(r.turn)&&Math.abs(k)>.012?.82:.37))
  }else if(!slide)r.drift=0
  if(r.air>0||r.lift>0){
   r.lift-=23*step;r.air=Math.max(0,r.air+r.lift*step)
   if(!r.air){r.lift=0;if(player){state.bump=.105;say('Clean landing','land');r.charge=Math.min(1,r.charge+.45)}}
  }
  const d=mod(r.s,track.length),before=d-(r.s-last)
  if(!r.branch){
   const gate=track.branches.find(b=>before<b.start&&d>=b.start&&Math.abs(b.entry-r.x)<=2.36)
   if(gate){
    r.branch=gate;r.x-=gate.entry;r.side*=.23;r.turn*=.4;r.stars=0
    if(player){state.notice=0;state.sound='jump'}
   }
  }else{
   const b=r.branch
   b.stars.forEach(({s,x,bit})=>{
    if(before<s&&d>=s&&Math.abs(r.x-x)<1.54){
     r.stars|=bit
     r.charge=Math.min(1,r.charge+.38)
     r.turbo=Math.max(r.turbo,.7)
     if(player){
      state.discoveries[b.id]=(state.discoveries[b.id]||0)|bit
      say(r.stars===7?'Perfect run':'Star boost','boost')
     }
    }
   })
   if(d>=b.end){
    r.branch=null;r.x=clamp(r.x+b.entry,-rail,rail);r.side*=.45
    if(player){
     state.discoveries[b.id]??=0
     say(b.name+'  ✓','lap')
    }
   }
  }
  const hit=label=>{
   if(r.inv||r.air>.48)return
   if(battle&&!battle.impact(r))return
   r.inv=.76;r.stun=.16;r.turbo=0;r.v*=.47;r.hits++
   if(player){state.bump=.21;say(label,'hit')}
  }
  const limit=r.branch?r.branch.at(r.s).width-bodyWidth/2:rail
  if(Math.abs(r.x)>limit){
   const side=Math.sign(r.x)
   r.x=side*limit
   if(r.side*side>(r.branch?3.8:1.3))hit('Rail impact')
   r.side=-side*Math.max(1.25,Math.abs(r.side)*.46)
   r.v=Math.max(0,r.v-step*12)
  }
  if(!r.branch)for(const h of hazards){
   const loc=h.s+Math.floor(r.s/track.length)*track.length
   if(last>=loc||loc>r.s||Math.abs(h.x-r.x)>contactWidth(h)||r.air>.48)continue
   if(h.kind==='ramp'){
    r.air=.65;r.lift=10.8;r.v=Math.max(26,r.v)
    if(player)say('Air time','jump')
   }else if(h.kind==='pad'){
    r.turbo=market.bonus;r.charge=Math.min(1,r.charge+.32)
    if(player)say('Boost strip','boost')
   }else hit(h.kind==='bear'?'Bear trap':'Barrier hit')
  }
  if(explore&&r.s>=track.length)r.s-=track.length
  if(!explore&&r.s>=r.lap*track.length){
   // Interpolate the crossing within the fixed step for photo finishes.
   const crossed=state.time-step*(r.s-r.lap*track.length)/Math.max(1e-8,r.s-last)
   if(player){
    state.splits.push(crossed-state.lapTime);state.lapTime=crossed
    if(r.lap<laps)say(r.lap===1?'Lap 2':'Final lap','lap')
   }
   if(r.s>=finish)r.done=crossed
   else r.lap++
  }
  if(stampede&&state.herd>=r.s&&!r.done)r.out=true
 }
 state.tick=(input={})=>{
  if(state.result)return
  state.time+=step;state.notice=Math.max(0,state.notice-step);state.bump=Math.max(0,state.bump-step)
  if(stampede){
   // Give drivers time to learn the first turn before the pack closes in.
   const start=state.time<9?-2.8:state.time<37?.9:0
   state.herd+=step*(market.herd+Math.min(3.15,state.time*.044)+1.32*Math.sin(state.time*.74)-Math.max(0,15-3.5*state.time)+start)
  }
  battle?.begin(input,step)
  for(const r of grid)car(r,input)
  for(const a of grid)for(const b of grid){
   if(a.i>=b.i||a.branch!==b.branch||a.out||b.out||a.done||b.done||Math.abs(a.s-b.s)>bodyLength||Math.abs(a.air-b.air)>.38)continue
   const dx=a.x-b.x
   if(Math.abs(dx)>bodyWidth)continue
   if(Math.abs(dx)<bodyWidth*.73&&Math.abs(a.s-b.s)>bodyLength*.72){
    const rear=a.s<b.s?a:b,front=rear===a?b:a
    if(rear.v>front.v){
     const impact=rear.v-front.v
     // Only the car driving into a much slower rival takes body damage.
     if(battle&&impact>13&&!rear.inv&&battle.impact(rear)){
      rear.inv=.76;rear.hits++
     }
     rear.v=Math.max(0,rear.v-impact*.64);front.v+=impact*.32
    }
    rear.s=Math.max(rear.s-step*rear.v,front.s-bodyLength)
    continue
   }
   const x=(dx>=0?1:-1)*(bodyWidth-Math.abs(dx))*.49
   const limit=a.branch?Math.min(a.branch.at(a.s).width,b.branch.at(b.s).width)-bodyWidth/2:rail
   a.x=clamp(a.x+x,-limit,limit);b.x=clamp(b.x-x,-limit,limit);a.side+=x*2;b.side-=x*2
  }
  battle?.end(step)
  state.place=1+grid.slice(1).filter(r=>!r.out&&(r.done&&(!me.done||r.done<me.done)||!me.done&&r.s>me.s)).length
  if(me.done)state.time=me.done
  if(me.out||me.done)state.result=me.out?'Liquidated':state.place===1?'Victory':'Finished'
 }
 return state
}
