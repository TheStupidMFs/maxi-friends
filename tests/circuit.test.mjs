import test from 'node:test'
import assert from 'node:assert/strict'
import {startRound,advance,exit,rounds,lavaTile,paintTile} from '../play/circuit.js'
function match(round){
 const players=Array.from({length:4},()=>({ws:true}))
 const r={round,players}
 startRound(r)
 return r
}
test('Room 24 requires both locks before escape, with separate progress per side',()=>{
 const r=match(1),g=r.game
 g.goals=[{x:-4,z:0},{x:4,z:0}]
 const [p,q,c,d]=g.bodies
 Object.assign(p,g.goals[0]);Object.assign(q,exit)
 Object.assign(c,g.goals[1]);Object.assign(d,exit)
 advance(r,.04,1000)
 assert.deepEqual(g.locks,[1,2]);assert.deepEqual(g.scores,[0,0])
 Object.assign(p,g.goals[1])
 advance(r,.04,1040)
 assert.deepEqual(g.scores,[3,0])
 assert.deepEqual(g.locks,[0,2])
})
test('Dash has a cooldown, and idle drift does not earn activity',()=>{
 const r=match(1),p=r.players[0],b=r.game.bodies[0]
 Object.assign(b,{x:1,z:0})
 p.burst=1000
 advance(r,.05,1000)
 assert.equal(b.cd,2.4)
 p.burst=1050
 advance(r,.05,1050)
 assert.ok(b.cd<2.4);assert.equal(p.active,0)
})
test('Lava rewards free islands and paint tiles can be stolen or contested',()=>{
 const r=match(4),g=r.game
 g.safe=[0,4,13]
 ;[0,4,0,8].forEach((v,i)=>Object.assign(g.bodies[i],lavaTile(v)))
 g.time=2.45;advance(r,.06,1000)
 assert.deepEqual(g.scores,[5,2])
 const a=match(5),t=a.game
 Object.assign(t.bodies[0],paintTile(32));advance(a,.04,1000)
 assert.equal(t.paint[32],1)
 Object.assign(t.bodies[2],paintTile(32));advance(a,.04,1040)
 assert.equal(t.paint[32],1)
 Object.assign(t.bodies[0],paintTile(33));advance(a,.04,1080)
 assert.equal(t.paint[32],2)
})
test('Every arena runs with bots at phone and room step sizes',()=>{
 for(let round=0;round<rounds.length;round++)for(const dt of [.02,.08]){
  const r={round,players:[null,null,null,null]}
  startRound(r)
  for(let i=0;i<20/dt+1;i++)advance(r,dt,1000+i*dt*1000)
  assert.equal(r.game.time,20)
  assert.ok(r.game.bodies.every(b=>Number.isFinite(b.x)&&Number.isFinite(b.z)))
  assert.ok(r.game.scores.every(Number.isSafeInteger))
 }
})

import {gate} from '../play/sprint.js'
test('A boost chains, a firewall stalls, a timed dash clears it and idle players get no activity',()=>{
 for(const k of [7,8,9]){
  const r=match(k),g=r.game
  const o=gate(k,0,g.seed)
  for(const [i,b] of g.bodies.entries())Object.assign(b,{m:o.at-.02,x:i?o.block:o.x,chain:1})
  r.players[2].burst=1000
  advance(r,.02,1000)
  const [boost,stall,dash]=g.bodies
  assert.ok(boost.boost>0&&boost.chain===2)
  assert.ok(stall.hit>0&&!stall.chain)
  assert.ok(!dash.hit&&dash.cd>0)
  assert.ok(r.players.every(p=>p.active===0))
 }
})
