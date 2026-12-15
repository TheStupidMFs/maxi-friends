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
export const laps=3,half=7.6,step=1/60
export const mod=(x,n)=>((x%n)+n)%n
export function conditions(data,now=Date.now()){
 const a=Array.isArray(data?.assets)&&data.assets.find(v=>v?.symbol==='BTC')
 const age=now-Date.parse(a?.providerUpdatedAt||data?.updatedAt)
 const value=age>=-60000&&age<=900000&&!data?.stale&&Number.isFinite(a?.change24h)?a.change24h:null
 const state=value==null?'Neutral':value>=2?'Bull':value<=-2?'Bear':'Steady'
 return {value,state,herd:value==null?25.45:25.45+Math.min(2.2,Math.abs(value)*.36),bonus:state==='Bull'?1.65:1.25}
}
export function course(){
 const path=[[0,0],[0,53],[6,101],[41,130],[95,128],[124,93],[112,50],[68,18],[69,-12],[121,-35],[175,-53],[178,-104],[129,-148],[58,-148],[12,-111],[0,-60]]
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
 return {length,at,map}
}
export const route=course()
export function obstacles(market){
 const out=[]
 const add=(pct,x,kind,w)=>out.push({s:pct*route.length,x,kind,w})
 // A clear outside line always exists beside each optional stunt.
 for(const [d,x] of [[.058,-3.8],[.209,3.8],[.342,-3.6],[.516,3.8],[.745,-3.8],[.937,3.5]])add(d,x,'pad',1.84)
 for(const [d,x] of [[.099,3.7],[.266,-3.4],[.609,2.8],[.852,-3]]){
  add(d,x,'ramp',2.12);add(d+.011,x,'gate',2.47)
 }
 for(const [d,x] of [[.024,0],[.15,-3.7],[.316,4.5],[.366,0],[.395,-3.5],[.459,3.4],[.544,-3.5],[.675,-3.4],[.766,0],[.798,3],[.916,-3]])add(d,x,'block',2.78)
 if(market.state==='Bear')for(const [d,x] of [[.187,4.4],[.72,-4.2]])add(d,x,'bear',2.4)
 if(market.state==='Bull')for(const [d,x] of [[.184,-2.9],[.704,3.2]])add(d,x,'pad',2.1)
 return out.sort((a,b)=>a.s-b.s)
}
export function race(index=0,market=conditions(),stampede=true){
 const hazards=obstacles(market)
 const grid=[index,...cars.map((_,i)=>i).filter(i=>i!==index)].map((id,i)=>({
  id,i,s:Math.floor((i+1)/2)*4.7-15,x:[0,-2.6,2.6,-3.4,3.4,0][i],v:0,side:0,turn:0,air:0,lift:0,
  drift:0,turbo:0,stun:0,charge:0,boosts:0,hits:0,lap:1,done:0,out:false,style:0,inv:0
 }))
 const me=grid[0],finish=laps*route.length
 const state={me,grid,market,hazards,stampede,herd:-42,time:0,result:'',place:6,flash:'',notice:0,bump:0,sound:'',lapTime:0,splits:[]}
 function say(text,sound){
  state.flash=text;state.notice=1.12;state.sound=sound
 }
 function bot(r,k){
  const d=mod(r.s,route.length)
  const next=hazards.find(h=>h.s>d+1&&h.s<d+37)
  let lane=(r.i-3)*1.77+Math.sin(r.s*.034+r.i)*1.35
  if(next&&['block','gate','bear'].includes(next.kind)&&Math.abs(lane-next.x)<next.w+.55)lane=next.x-(Math.sign(next.x)||Math.sign(r.i-3.5))*(next.w+1.1+r.i*.24)
  if(next&&next.kind==='pad'&&(r.lap+r.i)%3===0)lane=next.x
  return clamp((lane-r.x)*.243+k*11-.033*r.side,-1,1)
 }
 function car(r,input){
  if(r.out||r.done)return
  const [speed,acc,response,grip]=cars[r.id].spec
  const k=route.at(r.s).k,player=r===me
  const steer=player?clamp(input.steer||0,-1,1):bot(r,k)
  const slide=player&&input.drift&&r.v>11&&!r.air&&!r.stun
  const last=r.s
  r.inv=Math.max(0,r.inv-step);r.turbo=Math.max(0,r.turbo-step);r.stun=Math.max(0,r.stun-step)
  if(player&&input.boost&&r.charge>=.999&&!r.stun){
   r.charge=0;r.turbo=1.68;r.boosts++;say('Overdrive','boost')
  }
  r.turn+=(steer-r.turn)*step*(r.air?4:slide?6:10)
  const cap=(player?speed:25.55+.69*r.i+Math.sin(r.i+r.lap)*.8)+(r.turbo?9:0)-(slide?3:0)
  r.v+=clamp(cap-r.v,-9*step,(r.turbo?38:acc)*step)
  const force=k*r.v*r.v*(slide?.64:1.02)
  const want=(r.stun?0:r.turn)*response*(slide?1.23:1)*Math.min(1,r.v*.086)
  r.side+=((want-r.side)*(r.air?1.4:slide?3.2:grip)-(r.air?0:force))*step
  if(player&&!r.air&&!slide&&!r.turbo)r.v=Math.max(0,r.v-Math.max(0,Math.abs(k)*r.v*r.v*1.075-2.45)*step*Math.max(0,1-Math.sign(k)*r.turn*2.6))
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
  const hit=label=>{
   if(r.inv||r.air>.48)return
   r.inv=.76;r.stun=.16;r.turbo=0;r.v*=.47;r.hits++
   if(player){state.bump=.21;say(label,'hit')}
  }
  if(Math.abs(r.x)>half-.81){
   const side=Math.sign(r.x)
   r.x=side*(half-.81)
   if(r.side*side>1.3)hit('Rail impact')
   r.side=-side*Math.max(1.25,Math.abs(r.side)*.46)
   r.v=Math.max(0,r.v-step*12)
  }
  for(const h of hazards){
   const loc=h.s+Math.floor(r.s/route.length)*route.length
   if(last>=loc||loc>r.s||Math.abs(h.x-r.x)>h.w||r.air>.48)continue
   if(h.kind==='ramp'){
    r.air=.65;r.lift=10.8;r.v=Math.max(26,r.v)
    if(player)say('Air time','jump')
   }else if(h.kind==='pad'){
    r.turbo=market.bonus;r.charge=Math.min(1,r.charge+.32)
    if(player)say('Boost strip','boost')
   }else hit(h.kind==='bear'?'Bear trap':'Barrier hit')
  }
  if(r.s>=r.lap*route.length){
   if(player){
    state.splits.push(state.time-state.lapTime);state.lapTime=state.time
    say(r.lap===1?'Lap 2':'Final lap','lap')
   }
   if(r.s>=finish)r.done=state.time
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
  for(const r of grid)car(r,input)
  for(const a of grid)for(const b of grid){
   if(a.i>=b.i||a.out||b.out||a.done||b.done||Math.abs(a.s-b.s)>2.94||Math.abs(a.air-b.air)>.55)continue
   const dx=a.x-b.x
   if(Math.abs(dx)>1.81)continue
   const x=(dx>=0?1:-1)*(1.82-Math.abs(dx))*.49
   a.x=clamp(a.x+x,-6.79,6.79);b.x=clamp(b.x-x,-6.79,6.79);a.side+=x*2;b.side-=x*2
  }
  state.place=1+grid.slice(1).filter(r=>!r.out&&(r.done&&(!me.done||r.done<me.done)||!me.done&&r.s>me.s)).length
  if(me.out||me.done)state.result=me.out?'Liquidated':state.place===1?'Victory':'Finished'
 }
 return state
}
