import test from 'node:test'
import assert from 'node:assert/strict'
import {race,route,hollywood,rcScale,bodyWidth,bodyLength,cars,conditions,mod,obstacles,laps,half} from '../backend/paused-play/bull-run/motor.js'

const now=Date.parse('2026-05-01T12:00:00Z')
const quote=(change24h,age=0)=>({assets:[{symbol:'BTC',change24h}],updatedAt:new Date(now-age).toISOString()})
const market=x=>conditions(quote(x),now)
test('only fresh BTC changes alter the circuit and herd',()=>{
 for(const bad of [null,{},quote(null),quote('12'),quote(Infinity),quote(12,900001),quote(-20,-61000),{...quote(-10),stale:true}])
  assert.deepEqual(conditions(bad,now),conditions())
 assert.equal(market(1.99).state,'Steady')
 assert.equal(market(2).state,'Bull')
 assert.equal(market(-2).state,'Bear')
 assert.ok(market(10).herd>market(2).herd)
 assert.equal(obstacles(market(-3)).filter(h=>h.kind==='bear').length,2)
 const pads=c=>obstacles(c).filter(h=>h.kind==='pad').length
 assert.equal(pads(market(2))-pads(conditions()),2)
})
test('closed racing line, continuous across start and grid',()=>{
 assert.ok(route.length>800)
 for(let s=-45;s<route.length;s+=.7){
  const p=route.at(s),q=route.at(s+route.length),r=route.at(s+.7)
  assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.00001)
  assert.ok(Math.hypot(p.x-r.x,p.z-r.z)<.71)
 }
})
test('boost needs charge, drift earns it and turbo spends it',()=>{
 const g=race(),r=g.me
 r.s=36;r.v=23;r.turn=1
 g.tick({boost:true,drift:true,steer:1})
 assert.ok(r.charge>0&&r.charge<.1)
 assert.equal(r.boosts,0)
 r.charge=1;g.tick({boost:true})
 assert.ok(r.turbo>1)
 assert.equal(r.charge,0)
 assert.equal(r.boosts,1)
})
test('take a ramp to clear the striped gate or risk impact',()=>{
 for(const jump of [true,false]){
  const g=race(),r=g.me,h=g.hazards.find(h=>h.kind===(jump?'ramp':'gate'))
  r.s=h.s-.1;r.x=h.x;r.v=27
  g.tick()
  if(jump){
   assert.ok(r.air>0)
   for(let j=0;j<66;j++)g.tick()
   assert.equal(r.air,0);assert.equal(r.hits,0);assert.ok(r.charge>=.45)
  }else{
   assert.equal(r.hits,1);assert.ok(r.v<16)
  }
 }
})
function play(g,steer){
 const route=g.track
 for(let i=0;i<11000&&!g.result;i++){
  const r=g.me,d=mod(r.s,route.length),k=route.at(r.s+6).k
  const h=g.hazards.find(h=>h.s>d&&h.s<d+32)
  let lane=k*70
  if(h)lane=h.kind==='pad'||h.kind==='ramp'||h.kind==='gate'&&r.air?h.x:h.x>0?-3.25:3.25
  g.tick(steer?{steer:(lane-r.x)*.27+k*11-.034*r.side,drift:Math.abs(k)>.018,boost:r.charge>=1}:{})
  assert.ok(Math.abs(r.x)<half)
 }
 assert.ok(g.result)
 const t=g.time;g.tick()
 assert.equal(g.time,t)
 return g
}
test('six-car garage, all six can outrun the bulls, none win hands off',()=>{
 assert.equal(cars.length,6)
 for(let i=0;i<cars.length;i++){
  const g=play(race(i),true)
  assert.deepEqual(new Set(g.grid.map(r=>r.id)),new Set(cars.map((_,j)=>j)))
  assert.ok(g.me.done&&g.me.boosts)
  assert.equal(g.splits.length,laps)
  assert.ok(Math.abs(g.splits.reduce((a,b)=>a+b)-g.time)<.00001)
  assert.equal(play(race(i),false).result,'Liquidated')
 }
})
test('circuit finishes with the herd disabled, stampede stops on contact',()=>{
 const g=play(race(0,market(-7),false),false)
 assert.equal(g.me.out,false)
 assert.equal(g.me.lap,laps)
 const chase=race()
 chase.herd=chase.me.s
 chase.tick();assert.equal(chase.result,'Liquidated')
})
test('photo finish within one frame goes to the car that crossed first',()=>{
 for(const first of [false,true]){
  const g=race(),line=route.length*laps
  for(const [r,wins] of [[g.me,first],[g.grid[1],!first]]){
   r.lap=laps;r.s=line-(wins?.01:.34);r.v=27
  }
  g.tick()
  assert.ok(g.me.done>0&&g.grid[1].done>0)
  assert.equal(g.me.done<g.grid[1].done,first)
  assert.equal(g.place,first?1:2)
  assert.equal(g.result,first?'Victory':'Finished')
 }
})
test('the contact footprint follows the miniature chassis',()=>{
 assert.equal(bodyWidth,1.82*rcScale)
 assert.equal(bodyLength,3.12*rcScale)
 for(const [offset,behind] of [[1,0],[0,1.65]]){
  const g=race()
  const a=g.me,b=g.grid[1]
  b.x=offset;b.s=a.s-behind
  g.tick()
  assert.ok(Math.abs(a.x)<.001&&Math.abs(b.x-offset)<.001)
 }
 const g=race()
 g.grid[1].x=.3;g.grid[1].s=g.me.s
 g.tick()
 assert.ok(g.grid[1].x-g.me.x>bodyWidth*.95)
})
test('Hollywood has a separate loop with six jump lines and both modes',()=>{
 assert.notEqual(hollywood.length,route.length)
 assert.notEqual(hollywood.key,route.key)
 assert.deepEqual(hollywood.at(0),hollywood.at(hollywood.length))
 for(const track of [route,hollywood]){
  const items=obstacles(market(-5),track)
  assert.equal(items.filter(h=>h.kind==='bear').length,2)
  assert.equal(items.filter(h=>h.kind==='ramp').length,track.west?6:4)
  assert.ok(items.every((h,i)=>h.s>0&&h.s<track.length&&(!i||items[i-1].s<h.s)))
 }
 for(const id of cars.keys()){
  const g=play(race(id,conditions(),true,hollywood),true)
  assert.ok(g.me.done)
  assert.equal(g.splits.length,laps)
  assert.equal(play(race(id,conditions(),true,hollywood),false).result,'Liquidated')
 }
 assert.ok(play(race(0,market(6),false,hollywood),false).me.done)
})
test('all four roads meet both ends of the main road, even after multiple laps',()=>{
 for(const track of [route,hollywood]){
  assert.equal(track.branches.length,2)
  for(const b of track.branches){
   for(const d of [b.start,b.end]){
    const p=track.at(d,b.entry)
    for(const lap of [0,1,2]){
     const q=b.at(d+lap*track.length)
     assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.001)
     assert.ok(Math.abs(p.a-q.a)<.001)
     assert.ok(q.width>2)
    }
   }
   for(let s=b.start;s<=b.end;s+=.25){
    const p=b.at(s)
    assert.ok([p.x,p.z,p.k,p.pitch,p.width,p.y,p.a].every(Number.isFinite))
    assert.ok(p.width>=2.7&&p.y>=0)
   }
  }
 }
})
test('entry depends on steering, and detours rejoin without spending or skipping laps',()=>{
 for(const t of [route,hollywood])for(const b of t.branches){
  for(const useGate of [false,true]){
   const g=race(0,conditions(),false,t),r=g.me
   Object.assign(r,{s:t.length+b.start-.01,x:useGate?b.entry:0,lap:2,v:24})
   g.tick()
   assert.equal(r.branch,useGate?b:null)
   if(!useGate)continue
   for(let i=0;i<2000&&r.branch;i++)g.tick()
   assert.equal(r.branch,null)
   assert.ok(r.s>=t.length+b.end&&r.s<t.length+b.end+1)
   assert.equal(r.lap,2);assert.equal(g.splits.length,0)
  }
 }
})
test('Explore is solo, stops on brake, loops freely and retries all entrances',()=>{
 for(const track of [route,hollywood])for(const id of cars.keys()){
  const g=race(id,market(-6),true,track,true)
  assert.equal(g.grid.length,1);assert.equal(g.stampede,false)
  const r=g.me
  for(const b of track.branches){
   g.retry(b)
   for(let i=0;i<165&&!r.branch;i++)g.tick()
   assert.equal(r.branch,b)
   for(let i=0;i<100;i++)g.tick({drift:true})
   const dist=r.s
   g.tick({drift:true});assert.equal(r.v,0);assert.equal(r.s,dist)
  }
  Object.assign(r,{branch:null,v:28,s:track.length-.01})
  g.tick()
  assert.ok(r.s<1);assert.equal(g.splits.length,0);assert.equal(g.result,'')
 }
})
test('stars grant speed once per crossing and progress survives a route retry',()=>{
 for(const t of [route,hollywood])for(const b of t.branches){
  const g=race(0,conditions(),false,t,true)
  const r=g.me
  for(const star of b.stars){
   g.retry(b)
   Object.assign(r,{branch:b,x:star.x,s:star.s-.1,v:20})
   g.tick();assert.equal(r.stars,star.bit);assert.ok(r.turbo>0)
   const boost=r.turbo;g.tick();assert.ok(r.turbo<boost)
  }
  g.retry(b);assert.equal(g.discoveries[b.id],7);assert.equal(r.stars,0)
 }
})
