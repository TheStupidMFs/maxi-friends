// All racers see the same course. Only the simulation moves the finish odometer.
export const races=[
 ['Bassline Blvd','Atch dropped a beat on the freeway. Chain mint arrows for bigger boosts. Avoid red speakers. Most team meters in 20s wins.','Chain the arrows'],
 ['Buffer Break','Konrad’s stream locked up again. Slip through the mint gap or dash through red firewalls. Most team meters in 20s wins.','Find the gap'],
 ['Daybreak FM','Catch Rasta’s morning broadcast. Rain makes the pier slippery. Steer early, ride the arrows and dodge red buoys. Most team meters in 20s wins.','Steer early']
]
export function gate(k,n,seed){
 let h=Math.imul(seed+n,0x45d9f3b)
 h=Math.imul(h^(h>>>16),0x45d9f3b)
 const lane=((h^(h>>>16))>>>0)%3
 return {at:15+n*(k===8?16:13),x:3*(lane-1),block:3*((lane+1+((h>>>8)&1))%3-1)}
}
export function grid(g){
 g.seed=Math.floor(Math.random()*100000)
 g.bodies.forEach((p,i)=>Object.assign(p,{x:(i-1.5)*2.3,z:0,m:0,v:0,n:0,boost:0,chain:0}))
}
export function race(r,dt,now){
 const {round:k,game:g}=r
 g.scores.fill(0)
 g.bodies.forEach((p,i)=>{
  const u=r.players[i],human=u?.ws,o=gate(k,p.n,g.seed)
  const miss=(p.n*7+i*3+g.seed)%10<3
  const aim=miss?o.block:o.x
  const x=human?(u.input&&now-u.input.at<400?u.input.x:0):Math.max(-.73,Math.min(.73,(aim-p.x)*.78))
  for(const key of ['cd','dash','hit','boost'])p[key]=Math.max(0,p[key]-dt)
  if(!p.cd&&(human?u.burst&&u.burst>=now-400:o.at-p.m<3&&(p.n+i)%3===0)){
   p.dash=.38;p.cd=2.4;p.hit=0
  }
  if(u){u.burst=false;if(human&&Math.abs(x)>.1)u.active+=dt}
  p.v+=(x*9-p.v)*(1-Math.exp(-dt*(k===9?6:19)))
  p.x=Math.max(-4.45,Math.min(4.45,p.x+p.v*dt))
  p.m+=dt*(p.hit?3:10+g.time*.12+(p.dash?9:0)+(p.boost?6:0))
  if(p.m>=o.at){
   p.n++
   if(Math.abs(p.x-o.x)<=1.42){
    p.chain=Math.min(4,p.chain+1)
    p.boost=k===7?.33+.15*p.chain:.69
   }else{
    p.chain=0
    if(!p.dash&&(k===8||Math.abs(p.x-o.block)<1.45)){p.hit=.7;p.boost=0}
   }
  }
  g.scores[i>>1]+=Math.floor(p.m)
 })
}
