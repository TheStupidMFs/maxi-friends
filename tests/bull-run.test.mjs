import test from 'node:test'
import assert from 'node:assert/strict'
import {race,route,cars,conditions,mod,obstacles,laps,half} from '../play/bull-run/motor.js'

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
