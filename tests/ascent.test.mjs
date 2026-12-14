import test from 'node:test'
import assert from 'node:assert/strict'
import {start,tick,clip,choose,challenge,options,peak,routes,width} from '../play/ascent/climb.js'

function until(p,goal,control=()=>({})){
 for(let i=0;i<2400000&&!goal(p);i++)tick(p,1/60,control(p))
 assert.ok(goal(p), 'stalled at '+p.y+' in '+p.mode)
}
const forward=p=>({up:1,x:p.mode==='cling'?-1:0})
test('W alone never chooses a route and missed reaches cost grip',()=>{
 const p=start()
 for(let i=0;i<600;i++)tick(p,1/60,{up:1})
 assert.equal(p.hold.row,0)
 assert.equal(choose(p,0),undefined)
 until(p,p=>p.mode==='cling'&&p.hold.row===3,forward)
 const q=p.hold
 for(let i=0;i<9;i++)tick(p,1/60)
 const grip=p.grip
 tick(p,.016,{action:true})
 assert.equal(p.hold,q)
 assert.ok(grip-p.grip>=12)
 until(p,p=>p.hold.row===4,p=>({action:challenge(p,choose(p,0))?.ready}))
})
for(const x of [-.55,.6]){
 test('continuous full ascent '+(x<0?'via rest shelves':'via leaps'),()=>{
  const p=start()
  until(p,p=>p.mode==='summit',p=>{
   if(p.mode!=='cling')return {up:1}
   const test=challenge(p,choose(p,x))
   return {x:test?.direction||x,up:p.hold.rest&&p.grip<99?0:1,action:test?.ready}
  })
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
 tick(p,.016,{tap:right})
 assert.equal(p.hold,right)
 until(p,p=>p.hold?.row===5&&p.mode==='cling',forward)
 for(let i=0;i<60;i++)tick(p,1/60,forward(p))
 assert.equal(p.hold.row,5)
 until(p,p=>p.hold.row===7,p=>({action:challenge(p,choose(p,0))?.ready}))
})
test('fatigue catches at the last clip and respects two clips per section',()=>{
 const p=start(3)
 until(p,p=>p.hold?.row===2&&p.mode==='cling',forward)
 const anchor=p.hold
 assert.ok(clip(p))
 assert.equal(clip(p),false)
 until(p,p=>p.hold?.row===4&&p.mode==='cling',p=>({...forward(p),action:challenge(p,choose(p,-1))?.ready}))
 until(p,p=>p.falls===1&&p.mode==='cling')
 assert.equal(p.hold,anchor)
 assert.equal(p.grip,100)
 until(p,p=>p.hold?.row===3&&p.mode==='cling',forward)
 assert.ok(clip(p))
 until(p,p=>p.hold?.row===4&&p.mode==='cling',p=>({...forward(p),action:challenge(p,choose(p,-1))?.ready}))
 assert.equal(clip(p),false)
})
test('unclipped slip preserves checkpoint and highest point',()=>{
 const p=start(2)
 until(p,p=>p.hold?.row===4&&p.mode==='cling',p=>({...forward(p),action:challenge(p,choose(p,-1))?.ready}))
 const high=p.best
 until(p,p=>p.mode==='walk')
 assert.equal(p.y,40)
 assert.equal(p.best,high)
 assert.equal(p.falls,1)
})
test('all holds stay on rock and have a way up',()=>{
 routes.forEach((nodes,n)=>nodes.forEach(hold=>{
  assert.ok(Math.abs(hold.x)<width(n))
  assert.equal(options({hold,n}).length,hold.row===24?0:hold.line?1:2)
 }))
})
