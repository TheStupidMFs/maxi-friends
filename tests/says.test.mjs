import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceGame,input,newGame,snapshot,standings} from '../play/says/rules.js'

function next(g,phase){
 assert.equal(advanceGame(g,g.until-1),false)
 assert.equal(advanceGame(g,g.until,()=>.55),true)
 assert.equal(g.phase,phase)
}
const call=(g,slot,real=true)=>input(g,slot,{type:'call',number:g.number,move:2,real},g.until-100)
const tap=(g,slot,move=2)=>input(g,slot,{type:'answer',number:g.number,move},g.until-100)

test('MAXI Says keeps a call secret and accepts one timely answer per runner',()=>{
 const g=newGame([1,3,5],0)
 next(g,'pick')
 assert.equal(call(g,3),false)
 assert.ok(call(g,1))
 assert.equal(call(g,1),false)
 for(const key of ['pending','real','move'])assert.ok(!(key in snapshot(g)))
 assert.equal(tap(g,3),false)
 next(g,'act')
 assert.equal(snapshot(g).move,2)
 assert.equal(tap(g,1),false)
 assert.equal(tap(g,3,4),false)
 assert.equal(tap(g,3,'2'),false)
 assert.equal(input(g,3,{type:'answer',number:0,move:2},g.until-1),false)
 assert.ok(tap(g,3))
 assert.equal(tap(g,3,1),false)
 assert.equal(input(g,5,{type:'answer',number:1,move:2},g.until),false)
 assert.ok(!('move' in snapshot(g).seats[1]))
 next(g,'reveal')
 assert.equal(snapshot(g).seats[1].move,2)
 assert.equal(g.seats[2].lives,2)
 assert.equal(g.missed,1)
 assert.equal(g.seats[0].points,95)
})
test('MAXI Says rewards stillness on fakes, rotates callers and disallows consecutive fakes',()=>{
 const g=newGame([0,1,2],0)
 next(g,'pick');assert.ok(call(g,0,false));next(g,'act')
 assert.ok(tap(g,1));next(g,'reveal')
 assert.equal(g.seats[1].lives,2)
 assert.equal(g.seats[2].points,100)
 next(g,'pick');assert.equal(g.caller,1)
 assert.equal(call(g,1,false),false)
 next(g,'armed');next(g,'act')
 assert.equal(g.real,true)
 next(g,'reveal')
 assert.equal(g.seats[1].lives,1)
 assert.equal(g.seats[1].points,0)
})
test('MAXI Says practice teaches both calls, doubles streaks, accelerates and ends at ten',()=>{
 const g=newGame([0,1,2],0,true)
 let duration=Infinity
 for(let i=1;i<=10;i++){
  next(g,'pick');next(g,'armed');next(g,'act')
  assert.equal(g.caller,-1)
  assert.equal(g.real,i!==2)
  assert.ok(g.duration<duration);duration=g.duration
  if(g.real)for(let s=0;s<3;s++)assert.ok(tap(g,s))
  next(g,'reveal')
  if(i===3)assert.ok(g.seats[0].delta>=200)
 }
 next(g,'end');assert.deepEqual(g.winners,[0,1,2])
 assert.ok(standings(g).every(s=>s.lives===3))
})
test('MAXI Says gives priority to lives and excludes leavers even if they scored more',()=>{
 const g=newGame([0,1,2],0)
 g.seats[0].left=true;g.seats[1].lives=0;g.seats[1].points=999
 next(g,'end')
 assert.deepEqual(g.winners,[2])
})
