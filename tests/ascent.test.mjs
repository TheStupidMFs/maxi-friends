import test from 'node:test'
import assert from 'node:assert/strict'
import {start,tick,clip,choose,challenge,options,peak,routes,width} from '../backend/paused-play/ascent/climb.js'

function until(p,goal,control=()=>({})){
 for(let i=0;i<2400000&&!goal(p);i++)tick(p,1/60,control(p))
 assert.ok(goal(p), 'stalled at '+p.y+' in '+p.mode)
}
function route(p,side=-1){
 if(p.mode!=='cling')return {up:1}
 const next=choose(p,side),test=challenge(p,next)
 if(p.hold.rest&&p.grip<99||test?.cursor!=null&&!test.ready)return {}
 return {hand:p.hand===1?-1:1,tap:next}
}
const forward=p=>route(p)
test('W alone never chooses a route and missed reaches cost grip',()=>{
 const p=start()
 for(let i=0;i<600;i++)tick(p,1/60,{up:1})
 assert.equal(p.hold.row,0)
 assert.equal(choose(p,0),undefined)
 until(p,p=>p.mode==='cling'&&p.hold.row===3,forward)
 const q=p.hold
 for(let i=0;i<9;i++)tick(p,1/60)
 const grip=p.grip
 tick(p,.016,{hand:1})
 assert.equal(p.hold,q)
 assert.ok(grip-p.grip>=12)
 until(p,p=>p.hold.row===4,forward)
})
for(const x of [-.55,.6]){
 test('continuous full ascent '+(x<0?'via rest shelves':'via leaps'),()=>{
  const p=start()
  until(p,p=>p.mode==='summit',p=>route(p,x))
  assert.equal(p.y,peak)
  assert.equal(p.falls,0)
  assert.equal(p.steps,x<0?26250:24150)
  assert.equal(p.bolts,2)
 })
}
test('fork markers and intentional leaps',()=>{
 const p=start()
 until(p,p=>p.mode==='cling',forward)
 const [left,right]=options(p)
 assert.equal(left.line,-1)
 tick(p,.016,{tap:right,hand:-1})
 assert.equal(p.hold,right)
 until(p,p=>p.hold?.row===5&&p.mode==='cling',p=>route(p,1))
 for(let i=0;i<60;i++)tick(p,1/60,{up:1})
 assert.equal(p.hold.row,5)
 until(p,p=>p.hold.row===7,p=>route(p,1))
})
test('fatigue catches at the last clip and respects two clips per section',()=>{
 const p=start(3)
 until(p,p=>p.hold?.row===2&&p.mode==='cling',forward)
 const anchor=p.hold
 assert.ok(clip(p))
 assert.equal(clip(p),false)
 until(p,p=>p.hold?.row===4&&p.mode==='cling',forward)
 until(p,p=>p.falls===1&&p.mode==='cling')
 assert.equal(p.hold,anchor)
 assert.equal(p.grip,100)
 until(p,p=>p.hold?.row===3&&p.mode==='cling',forward)
 assert.ok(clip(p))
 until(p,p=>p.hold?.row===4&&p.mode==='cling',forward)
 assert.equal(clip(p),false)
})
test('unclipped slip preserves checkpoint and highest point',()=>{
 const p=start(2)
 until(p,p=>p.hold?.row===4&&p.mode==='cling',forward)
 const high=p.best
 until(p,p=>p.mode==='walk')
 assert.equal(p.y,40)
 assert.equal(p.best,high)
 assert.equal(p.falls,1)
})
test('all holds stay on rock and have a way up',()=>{
 routes.forEach((nodes,n)=>nodes.forEach(hold=>{
  assert.ok(Math.abs(hold.x)<width(n))
  assert.equal(options({hold,n}).length,hold.row===24?0:!hold.line||hold.bridge||[1,9].includes(hold.row%12)?2:1)
 }))
})
test('each hand commits one reach, steering or a picked ring alone cannot move',()=>{
 const p=start()
 until(p,p=>p.mode==='cling',forward)
 const left=options(p)[0]
 tick(p,.016,{tap:left,up:1,x:-1,action:true})
 assert.equal(p.hold.row,0)
 tick(p,.016,{tap:left,hand:1})
 assert.equal(p.hand,1)
 assert.equal(p.hold,left)
 until(p,p=>p.mode==='cling')
 const same={...p},alternate={...p}
 tick(same,.016,{hand:1,x:-1})
 tick(alternate,.016,{hand:-1,x:-1})
 assert.equal(same.hold,alternate.hold)
 assert.equal(alternate.grip-same.grip,6)
})
test('loose rock breaks and catches on last solid clip, blue traverse bypasses it',()=>{
 const p=start()
 until(p,p=>p.mode==='cling'&&p.hold.row===1,forward)
 const anchor=p.hold
 assert.ok(clip(p))
 tick(p,.016,{hand:-1})
 until(p,p=>p.mode==='cling')
 assert.ok(p.hold.loose)
 assert.ok(!clip(p))
 for(let i=0;i<275;i++)tick(p,1/60)
 assert.equal(p.mode,'fall')
 assert.ok(p.broken)
 until(p,p=>p.mode==='cling')
 assert.equal(p.hold,anchor)
 tick(p,.016,{hand:1})
 assert.ok(p.hold.bridge)
 until(p,p=>p.mode==='cling')
 assert.deepEqual(options(p).map(o=>o.line),[-1,1])
 tick(p,.016,{hand:1})
 assert.equal(p.hold.line,1)
})

test('each shelf has a continuous walkable return line and no side shortcuts up the wall',async()=>{
 const {levels,clearing,span,landing,onTrail,walkBounds,lookouts}=await import('../backend/paused-play/ascent/climb.js')
 for(let n=0;n<levels;n++){
  for(const side of [-1,1]){
   const extent=span(n,side)
   assert.ok(extent>width(n))
   if(clearing(n))assert.ok(extent>=17)
   for(let d=0;d<extent-.68;d+=.35){
    assert.ok(onTrail(n,d*side,landing(n)+2.15))
   }
   const p=start(n)
   p.x=side*(extent-.7)
   p.z=walkBounds(n,p.x).min
   tick(p,1/60,{up:1,action:true})
   assert.equal(p.mode,'walk')
   assert.ok(onTrail(n,p.x,p.z))
  }
 }
 for(const [i,{n,x}] of lookouts.entries()){
  const p=start(n)
  for(let j=0;j<220&&p.stamps===0;j++)tick(p,1/60,{x:Math.sign(x)})
  assert.equal(p.stamps,1<<i)
 }
})
