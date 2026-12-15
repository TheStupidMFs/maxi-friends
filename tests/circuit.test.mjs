import test from 'node:test'
import assert from 'node:assert/strict'
import {startRound,advance,exit,rounds,lavaTile,paintTile} from '../backend/paused-play/circuit.js'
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
 for(let round=0;round<10;round++)for(const dt of [.02,.08]){
  const r={round,players:[null,null,null,null]}
  startRound(r)
  for(let i=0;i<20/dt+1;i++)advance(r,dt,1000+i*dt*1000)
  assert.equal(r.game.time,20)
  assert.ok(r.game.bodies.every(b=>Number.isFinite(b.x)&&Number.isFinite(b.z)))
  assert.ok(r.game.scores.every(Number.isSafeInteger))
 }
})

import {gate} from '../backend/paused-play/sprint.js'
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

import {finish,limit,section,place,seconds} from '../backend/paused-play/grand-prix.js'
test('Grand Prix runs two laps at both simulation rates and awards places only once',()=>{
 for(let round=10;round<rounds.length;round++)for(const dt of [.02,.08]){
  const r={round,players:Array(4).fill(null)}
  startRound(r)
  for(let i=0;i<=limit/dt;i++)advance(r,dt,i*dt*1000)
  const g=r.game
  assert.equal(g.time,seconds(round))
  assert.ok(g.bodies.every(b=>b.done>35&&b.done<limit&&b.m===finish&&Math.abs(b.x)<=4.97))
  assert.equal(g.scores[0]+g.scores[1],11)
  assert.equal(new Set(g.bodies.map(p=>place(g,p))).size,4)
 }
})
test('A staff shortcut grants distance once, a crate slows a cart and dash protects it',()=>{
 const r=match(10),g=r.game,o=section(10,3,0)
 const [a,b,c,d]=g.bodies
 for(const p of [a,b,c])Object.assign(p,{m:o.at-.04,x:p===a?o.lane:o.block})
 r.players[2].burst=1000
 advance(r,.02,1000)
 assert.equal(a.notice,'SHORTCUT');assert.ok(a.m>o.at+9)
 assert.ok(b.hit>0&&!c.hit&&c.cd>0)
 advance(r,.08,1080)
 assert.ok(a.m<o.at+13)
 assert.equal(d.done,0)
 assert.ok(r.players.every(u=>u.active===0))
})
test('Bumps push carts apart and a held turn builds a release boost',()=>{
 const r=match(10),g=r.game
 const [a,b]=g.bodies
 a.x=0;b.x=.3;g.bodies[2].m=40;g.bodies[3].m=80
 advance(r,.02,1000)
 assert.ok(b.x-a.x>1.2&&b.bump>0)
 for(let i=0;i<20;i++){r.players[0].input={x:.6,z:0,at:1000+i*20};advance(r,.02,1000+i*20)}
 assert.ok(a.drift>.47)
 r.players[0].input=null;advance(r,.02,1500)
 assert.ok(a.boost>0)
})
test('STUCK moving screens leave the full reward lane open throughout both laps',()=>{
 for(let i=0;i<32;i++)for(let t=0;t<75;t+=.1){
  const o=section(11,i,t)
  assert.ok(Math.abs(o.lane-o.block)>1.37+1.54)
 }
})
