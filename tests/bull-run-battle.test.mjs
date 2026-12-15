import test from 'node:test'
import assert from 'node:assert/strict'
import {race,conditions,route,hollywood,step} from '../backend/paused-play/bull-run/motor.js'
import {items,supply,draw} from '../backend/paused-play/bull-run/battle.js'

function match(track=route){
 const g=race(0,conditions(),false,track,false,true,()=>.55)
 const [me,rival,...rest]=g.grid
 for(const r of rest)r.out=true
 Object.assign(me,{s:29,x:0,v:24})
 Object.assign(rival,{s:37,x:0,v:24})
 const b=g.battle
 function press(...bag){
  me.kit.bag=bag
  b.begin({item:true},step)
 }
 function advance(n){
  for(let i=0;i<n;i++){
   g.time+=step;b.begin({},step);b.end(step)
  }
 }
 return {g,me,rival,b,press,advance}
}

test('Circuit and solo Explore stay item-free',()=>{
 for(const solo of [true,false]){
  const g=race(0,conditions(),false,route,solo,solo)
  assert.equal(g.battle,null)
  assert.equal(g.me.kit,undefined)
  g.tick({item:true,swap:true})
 }
})
test('Position affects odds and a new crate avoids repeating the previous item',()=>{
 const roll=place=>Array.from({length:72},(_,i)=>draw(place,i/72))
 assert.equal(Object.keys(items).length,9)
 assert.deepEqual(new Set(roll(3)),new Set(Object.keys(items)))
 assert.ok(!roll(1).includes('rocket'))
 assert.ok(roll(6).filter(id=>id==='rocket').length>roll(3).filter(id=>id==='rocket').length)
 for(const place of [1,3,6])for(let i=0;i<72;i++){
  const last=draw(place,i/72)
  assert.notEqual(draw(place,i/72,last),last)
 }
})
for(const track of [route,hollywood]){
 test(track.name+' has crates on every road, capped at two items with one draw per row per lap',()=>{
  const {me,b}=match(track)
  const rows=supply(track)
  const main=rows.filter(r=>!r.branch)
  assert.equal(main.length,9)
  const cross=(s,road=null)=>{
   me.branch=road;me.s=s-.1;b.begin({},step);me.s+=.2;b.end(step)
  }
  for(const row of rows)assert.ok(row.s>0&&row.s<track.length)
  cross(main[0].s);cross(main[0].s)
  assert.equal(me.kit.bag.length,1)
  cross(main[0].s+track.length);cross(main[1].s+track.length)
  assert.equal(me.kit.bag.length,2)
  assert.equal(me.kit.seen.size,1)
  assert.equal(me.kit.seen.get(b.rows[0]),1)
  for(const road of track.branches){
   me.kit.bag=[]
   const branchRows=rows.filter(r=>r.branch===road)
   assert.equal(branchRows.length,2)
   for(const {s} of branchRows)cross(s,road)
   assert.equal(me.kit.bag.length,2)
  }
 })
 test(track.name+' runs a complete battle with AI and a clean restart',()=>{
  let n=7
  const g=race(0,conditions(),false,track,false,true,()=>((n=n*16807%2147483647)/2147483647))
  for(let i=0;i<12600&&!g.result;i++)g.tick({item:i%33===0,swap:i%100===0,boost:true})
  assert.ok(g.me.done>0)
  assert.equal(g.splits.length,3)
  assert.ok(g.me.kit.used>0)
  assert.ok(g.grid.slice(1).every(r=>r.kit.used>0))
  assert.ok(g.grid.every(r=>r.kit.bag.length<=2&&Number.isFinite(r.v)))
  const next=match(track)
  assert.deepEqual(next.b.effects,[])
  assert.equal(next.me.kit.used,0)
 })
}
test('Swap and use are edge-triggered, and two distinct quick uses earn one combo',()=>{
 const {me,b,advance}=match()
 me.kit.bag=['rocket','shield']
 for(let i=0;i<3;i++)b.begin({swap:true},step)
 assert.equal(me.kit.bag[0],'shield')
 for(let i=0;i<26;i++)b.begin({item:true},step)
 assert.equal(me.kit.used,1)
 advance(1)
 b.begin({item:true},step)
 assert.equal(me.kit.combos,1)
 assert.ok(me.turbo>3&&me.kit.shield>3)
 assert.equal(me.kit.bag.length,0)
})
test('Three impacts force a spin and auto-repair, and clean driving repairs wear',()=>{
 const {me,b,press,advance}=match()
 for(let i=0;i<3;i++)assert.equal(b.impact(me),true)
 assert.ok(me.kit.spin>0&&me.charge>=.5)
 assert.equal(me.kit.wear,0)
 b.impact(me)
 press('repair')
 assert.equal(me.kit.wear+me.kit.spin+me.stun,0)
 assert.ok(me.turbo>1)
 b.impact(me);advance(362)
 assert.equal(me.kit.wear,0)
})
test('Diamond Hands absorbs attacks and one impact, while a second quick hit gets a grace period',()=>{
 const {me,rival,b,press,advance}=match()
 rival.kit.shield=1
 press('wave');advance(10)
 assert.equal(rival.kit.blocks,1)
 assert.equal(b.impact(rival),false)
 assert.equal(rival.kit.shield,0)
 advance(12);press('drain')
 assert.equal(me.kit.hits,1)
 advance(24);press('outage')
 assert.equal(rival.kit.locked,0)
 advance(102);press('outage')
 assert.equal(rival.kit.locked,2)
})
test('Liquidation drains the nearest rival and an impossible target costs no item',()=>{
 const {me,rival,press,advance}=match()
 rival.turbo=1;rival.charge=.9;rival.s=160
 press('drain')
 assert.equal(me.kit.used,0)
 rival.s=46;advance(1);press('drain')
 assert.equal(me.charge,.45)
 assert.ok(rival.charge<.3&&!rival.turbo)
})
test('Rugs can be jumped and do not hit their owner',()=>{
 const {rival,me,press,advance}=match()
 rival.s=me.s-2;rival.air=1
 press('rug');advance(2)
 assert.equal(rival.kit.wear,0)
 rival.air=0;advance(2)
 assert.equal(rival.kit.wear,1)
 assert.ok(rival.kit.spin>0)
 assert.equal(me.kit.wear,0)
})
test('Whale has a warning period, can be dodged, and only strikes once',()=>{
 const {b,rival,press,advance}=match()
 press('whale')
 rival.s=b.effects[0].s
 advance(48)
 assert.equal(rival.kit.wear,0)
 rival.x=5;advance(10)
 assert.equal(rival.kit.wear,0)
 rival.x=0;advance(80)
 assert.equal(rival.kit.wear,1)
 assert.equal(b.effects.length,0)
})
test('Shortcuts isolate attacks and a wave expires at the merge',()=>{
 const {b,rival,me,press,advance}=match()
 const road=me.branch=route.branches[0]
 me.s=road.end-10;rival.s=me.s+4
 press('wave');advance(16)
 assert.equal(rival.kit.wear,0)
 assert.equal(b.effects.length,0)
 advance(10);press('outage')
 assert.equal(me.kit.bag.length,1)
 assert.equal(rival.kit.locked,0)
})
test('Scan widens crate collection and expires, a late second item gives no combo',()=>{
 const {b,me,press,advance}=match()
 me.s=7;me.x=6.5
 press('inside');me.s=8.5;b.end(step)
 assert.equal(me.kit.bag.length,1)
 advance(602)
 assert.equal(me.kit.scan,0)
 press('rocket')
 assert.equal(me.kit.combos,0)
})
test('Stampede keeps the pursuing herd active with items and ends on elimination',()=>{
 const g=race(0,conditions(),true,route,false,true,()=>.5)
 g.me.kit.bag=['shield']
 g.tick({item:true})
 assert.ok(g.me.kit.shield>0)
 g.herd=g.me.s+1
 g.tick()
 assert.equal(g.result,'Liquidated')
})
test('Rear impacts wear down the faster car only at high closing speed',()=>{
 for(const v of [12,27]){
  const {g,me,rival}=match()
  me.v=v;rival.s=me.s+1.52;rival.v=4
  g.tick()
  assert.equal(me.kit.wear,v>20?1:0)
  assert.equal(rival.kit.wear,0)
 }
})
