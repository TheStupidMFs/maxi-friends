// The battle simulation runs on the same fixed clock as driving and never
// consults wall time. A crate row is available once per car per lap.
export const items={
 rug:['Rug Pull','Drop a red carpet behind you. Rivals who cross it spin out.','#ff456d'],
 shield:['Diamond Hands','Block incoming items and one hard collision for four seconds.','#4dfaff'],
 wave:['Short Squeeze','Send a wave of green candles down your lane.','#76ff90'],
 whale:['Whale Alert','A whale splashes down ahead of the next rival. Dodge the blue circle.','#73baff'],
 drain:['Liquidation','Drain boost from the closest rival ahead and cut their turbo.','#ff8367'],
 outage:['Exchange Outage','Disable nearby rivals’ items for two seconds.','#dd8dff'],
 inside:['Insider Trading','Preview hazards and gate directions. Collect crates across any lane for 10 seconds.','#fcf2ac'],
 rocket:['God Candle','Full speed and a brief shield for a comeback.','#ffdd42'],
 repair:['Buy the Dip','Repair damage, snap out of a spin and boost back up to speed.','#ffa6db']
}
const pools=[
 ['rug','shield','rug','inside','outage','repair','wave','shield'],
 ['wave','whale','drain','shield','rug','outage','repair','inside','rocket'],
 ['rocket','whale','repair','rocket','wave','shield','repair','drain','inside']
]
export function draw(place,roll,last){
 const pool=pools[place===1?0:place>=5?2:1]
 let n=Math.floor(roll*pool.length)%pool.length
 while(pool[n]===last)n=(n+1)%pool.length
 return pool[n]
}
const living=r=>!r.done&&!r.out
const same=(a,b)=>a!==b&&living(b)&&a.branch===b.branch
const ahead=(a,b)=>same(a,b)&&b.s>a.s&&b.s-a.s<=115
export function supply(track){
 const rows=[]
 const lane=(s,branch=null)=>rows.push({s,branch,xs:branch?[-2.5,0,2.5]:[-4.4,0,4.4]})
 for(const d of track.west?[8,107,202,305,411,489,556,646,724]:[8,113,207,312,423,502,593,709,815])lane(d)
 for(const b of track.branches)for(const u of [.15,.65])lane(b.start+(b.end-b.start)*u,b)
 return rows
}
export function createBattle(state,random=Math.random){
 const {grid,me,track}=state,rows=supply(track),effects=[]
 const cycle=s=>((s%track.length)+track.length)%track.length
 let pressed=false,swapping=false
 const battle={rows,effects,message:'',until:0,sound:'',mood:'',reactUntil:0}
 const message=(text,sound='item',mood='')=>{
  battle.message=text;battle.until=state.time+1.16;battle.sound=sound
  if(mood){battle.mood=mood;battle.reactUntil=state.time+.7}
 }
 for(const r of grid)r.kit={
  bag:[],previous:r.s,road:r.branch,seen:new Map(),last:'',ai:0,
  shield:0,immune:0,locked:0,scan:0,spin:0,wear:0,repair:0,chain:0,
  cooldown:0,used:0,hits:0,blocks:0,combos:0,crashes:0
 }
 function burst(r,type){
  effects.push({type,owner:r,branch:r.branch,s:r.s,x:r.x,age:0,life:.48})
 }
 function block(r){
  const k=r.kit
  if(k.shield>0){
   k.blocks++
   burst(r,'guard')
   if(r===me)message('Blocked','guard','cheer')
   return true
  }
  return false
 }
 function damage(r,spin){
  const k=r.kit
  k.wear++;k.repair=6
  const crash=k.wear>=3
  if(crash){
   k.wear=0;k.crashes++;r.v*=.66;k.immune=Math.max(k.immune,2)
   r.charge=Math.max(r.charge,.5)
  }
  if(spin||crash){k.spin=.54;r.stun=Math.max(.19,r.stun)}
  return crash
 }
 function strike(source,r,type){
  const k=r.kit
  if(k.immune>0||block(r))return
  k.immune=1.65
  let label=items[type][0]
  if(type==='outage')k.locked=2
  else if(type==='drain'){
   source.charge=Math.min(1,source.charge+Math.min(.45,r.charge))
   r.turbo=0;r.charge=Math.max(0,r.charge-.62);r.v*=.86
  }else{
   r.v*=type==='rug'?.67:.75;r.turbo=0
   if(damage(r,type==='rug'))label='Auto repair'
  }
  source.kit.hits++
  burst(r,type==='outage'?'jam':'impact')
  if(r===me){state.bump=.13;message(label,'impact','ouch')}
  else if(source===me)message('Hit  +1','score','cheer')
 }
 function use(r){
  const k=r.kit,type=k.bag[0]
  if(!type||k.cooldown>0||k.locked>0)return
  const targets=grid.filter(t=>ahead(r,t)).sort((a,b)=>a.s-b.s)
  const target=targets[0]
  const nearby=grid.filter(t=>same(r,t)&&Math.abs(t.s-r.s)<43)
  if(type==='drain'&&!target||type==='outage'&&!nearby.length){
   if(r===me)message('No rival in range','deny')
   return
  }
  const effect=(s,x,life)=>effects.push({type,owner:r,branch:r.branch,s,x,age:0,life,hit:new Set()})
  const combo=k.chain>0&&type!==k.last
  k.bag.shift();k.used++;k.last=type;k.cooldown=.32;k.chain=combo?0:3
  if(r===me)message(items[type][0])
  switch(type){
   case 'shield':k.shield=4;k.locked=0;break
   case 'repair':
    k.spin=k.wear=r.stun=0;k.immune=Math.max(k.immune,1.2);r.v=Math.max(27,r.v);r.turbo=Math.max(r.turbo,1.22);break
   case 'rocket':r.turbo=Math.max(r.turbo,2.65);r.v=Math.max(35,r.v);k.shield=Math.max(k.shield,1.55);break
   case 'inside':k.scan=10;break
   case 'rug':effect(r.s-2.6,r.x,5.6);break
   case 'wave':effect(r.s+1,r.x,2.4);break
   case 'whale':{
    const t=target||r
    const s=t.s+Math.max(16,t.v*.98)
    const point=r.branch?Math.min(s,r.s+Math.max(0,r.branch.end-cycle(r.s)-2)):s
    effect(point,t.x,1.75)
    break
   }
   case 'drain':effect(r.s,r.x,.42);effects.at(-1).target=target;strike(r,target,type);break
   case 'outage':effect(r.s,r.x,.58);for(const t of nearby)strike(r,t,type);break
  }
  if(combo){
   k.combos++;r.turbo+=.82
   if(r===me)message('Combo boost','score','cheer')
  }
 }
 const impact=r=>{
  const k=r.kit
  if(k.shield>0){block(r);k.shield=0;r.inv=.55;return false}
  const crash=damage(r,false)
  if(r===me)message(crash?'Auto repair':'Impact','impact','ouch')
  return true
 }
 function begin(input,dt){
  for(const r of grid){
   if(!living(r))continue
   const k=r.kit
   k.previous=r.s;k.road=r.branch
   for(const key of ['shield','immune','locked','scan','spin','cooldown','chain','repair','ai'])k[key]=Math.max(0,k[key]-dt)
   if(!k.repair&&k.wear){k.wear--;k.repair=4}
  }
  if(input.swap&&!swapping&&me.kit.bag.length===2)me.kit.bag.reverse()
  if(input.item&&!pressed)use(me)
  swapping=!!input.swap;pressed=!!input.item
  for(const r of grid){
   if(!living(r)||r===me)continue
   const k=r.kit
   if(k.bag.length&&k.ai===0){
    const action=k.bag[0],attack=grid.some(t=>ahead(r,t))
    if(action==='drain'&&!attack||action==='outage'&&!grid.some(t=>same(r,t)&&Math.abs(t.s-r.s)<43)){
     if(k.bag.length===2)k.bag.reverse()
    }else if(!['rug','wave'].includes(action)||k.bag.length===2||grid.some(t=>same(r,t)&&Math.abs(r.x-t.x)<2.6&&(action==='wave'?t.s>r.s:t.s<r.s)))use(r)
    k.ai=1.1+random()*1.5
   }
  }
 }
 function end(dt){
  for(const r of grid){
   if(!living(r))continue
   const k=r.kit
   if(k.bag.length>=2||k.road!==r.branch)continue
   const lap=Math.floor(r.s/track.length)
   for(const row of rows){
    if(row.branch!==r.branch||k.seen.get(row)===lap)continue
    const d=row.s+lap*track.length
    if(k.previous>=d||r.s<d||(!k.scan&&!row.xs.some(x=>Math.abs(x-r.x)<1.55)))continue
    const place=1+grid.filter(t=>t!==r&&!t.out&&t.s>r.s).length
    const next=draw(place,random(),k.bag[0]||k.last)
    k.seen.set(row,lap);k.bag.push(next)
    if(r===me)message(items[next][0],'pickup','grab')
    else if(k.bag.length===1)k.ai=.85+random()*1.8
   }
  }
  for(let i=effects.length-1;i>=0;i--){
   const e=effects[i]
   e.age+=dt
   if(e.age>=e.life){effects.splice(i,1);continue}
   if(!['whale','rug','wave'].includes(e.type))continue
   if(e.type==='wave'){
    e.s+=dt*62
    if(e.branch&&cycle(e.s)>e.branch.end){effects.splice(i,1);continue}
   }
   if(e.type==='whale'&&e.age<.84)continue
   for(const r of grid){
    if(!living(r)||r===e.owner||e.hit.has(r)||r.branch!==e.branch||r.air>.55)continue
    const size=e.type==='whale'?3.6:e.type==='rug'?1.62:2.24
    if(Math.abs(r.s-e.s)>size||Math.abs(r.x-e.x)>size)continue
    e.hit.add(r);strike(e.owner,r,e.type)
   }
  }
 }
 return Object.assign(battle,{begin,end,impact})
}
