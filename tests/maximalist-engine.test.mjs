import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import {Decks} from '../maximalist/decks.js'
import {MaxiGame as game} from '../maximalist/engine.js'
const room=await readFile(new URL('../maximalist/room.js',import.meta.url),'utf8')
const Room=vm.runInNewContext(room+'\n;Room',{Image:class{}})
const clone=x=>JSON.parse(JSON.stringify(x))
const start=100000
const first=Decks.deal(0).pack
const play=(pack=first,timed=false,set=0)=>game.create(pack,start,timed,set)
const act=(pack,state,type,pick,now=start+1,index=state.index)=>game.step(pack,state,{type,pick,index},now)
const tap=(pack,state,hit=true,now)=>act(pack,state,'choose',pack[state.index].choices.findIndex(a=>(a===pack[state.index].answer)===hit),now)
const next=(pack,state,now)=>act(pack,state,'next',null,now)

test('Opening question is concrete and each pack has a fair point progression',()=>{
  assert.match(first[0].question,/BONK/)
  assert.equal(first[0].answer,'Solana')
  assert.equal(game.tiers[2].name,'Clocked In')
  for (const i of [0,1]){
    const {pack}=Decks.deal(i)
    assert.equal(pack.length,7)
    assert.deepEqual(clone(pack.map(q=>q.tier)),[1,2,2,3,3,4,5])
    assert.equal(new Set(pack.map(q=>q.question)).size,7)
  }
})
test('All 165 questions get dealt with 4 unique buttons, one right answer and a verifiable explanation',()=>{
  const prompts=new Set()
  for(const index of [0,1]){
    let seen
    for(let run=0;run<35;run++){
      const deal=Decks.deal(index,seen,()=>((run*17)%41)/41)
      seen=clone(deal.seen)
      const pack=deal.pack
      assert.deepEqual(clone(Decks.restore(pack.map(q=>q.id),index)),clone(pack))
      for(const q of pack){
        prompts.add(q.question)
        assert.ok(q.question.endsWith('?'),q.question)
        assert.ok(q.explanation&&q.category)
        if(q.source)assert.equal(new URL(q.source).protocol,'https:')
        else assert.match(q.explanation,/ = /)
        assert.equal(q.choices.length,4)
        assert.equal(new Set(q.choices).size,4)
        assert.equal(q.choices.filter(text=>text===q.answer).length,1)
        for(const [i,label] of q.choices.entries()){
          const out=act([q],play([q]),'choose',i)
          const hit=label===q.answer
          assert.equal(out.phase,'reveal')
          assert.equal(out.score,hit?game.tiers[q.tier].points:0)
          assert.equal(Room.count(out),hit?1:0)
          assert.equal(game.valid([q],clone(out)),true)
        }
      }
    }
  }
  assert.equal(prompts.size,165)
})
test('Practice is untimed by default and explanations never advance on their own',()=>{
  const state=play()
  assert.equal(state.deadline,0)
  assert.equal(act(first,state,'tick',null,start+999999),state)
  const missed=tap(first,state,false,start+999999)
  assert.equal(missed.history[0].reason,'miss')
  assert.equal(act(first,missed,'tick',null,start+9999999),missed)
  assert.equal(Room.count(missed),0)
  assert.equal(next(first,missed).deadline,0)
})
test('There is exactly one attempt and stale taps never affect the next question',()=>{
  const state=play()
  for(const pick of [-1,4,null,NaN,0.5,'0'])assert.equal(act(first,state,'choose',pick),state)
  assert.equal(next(first,state),state)
  for(const hit of [true,false]){
    const locked=tap(first,state,hit)
    assert.equal(tap(first,locked,!hit),locked)
    const resumed=next(first,locked)
    assert.equal(act(first,resumed,'choose',1,start+20,0),resumed)
    assert.equal(next(first,resumed),resumed)
    assert.equal(resumed.history.length,1)
    assert.equal(state.history.length,0)
  }
})
test('Optional 25s timer expires only the active question and rejects late taps',()=>{
  const state=play(first,true)
  assert.equal(state.deadline,start+25000)
  assert.equal(tap(first,state,true,start+24999).score,10)
  const expired=tap(first,state,true,start+25000)
  assert.equal(expired.history[0].reason,'timeout')
  assert.equal(expired.score,0)
  assert.equal(game.valid(first,expired),true)
  assert.equal(act(first,expired,'tick',null,start+500000),expired)
  assert.equal(next(first,expired,start+500000).deadline,start+525000)
})
test('A reload preserves order and selected wrong answer and rejects invalid saves',()=>{
  const saved=clone(tap(first,play(),false))
  const pack=Decks.restore(saved.packIds,saved.set)
  assert.deepEqual(clone(pack),clone(first))
  assert.equal(game.valid(pack,saved),true)
  assert.notEqual(pack[0].choices[saved.history[0].pick],pack[0].answer)
  for(const bad of [null,['facts-1-memes'], [...saved.packIds].reverse(),['origins:1:0000',...saved.packIds.slice(1)]]){
    assert.equal(Decks.restore(bad,0),null)
  }
  for(const bad of [{score:10},{history:[null]},{deadline:123},{timed:1},{phase:'done'},{index:8},{history:[{...saved.history[0],pick:6}]}]){
    assert.equal(game.valid(pack,{...saved,...bad}),false)
  }
})
test('All correct answers unlock the penthouse, a mixed run earns one upgrade per hit',()=>{
  for(const set of [0,1])for(const timed of [true,false])for(const perfect of [true,false]){
    const {pack}=Decks.deal(set)
    let state=play(pack,timed,set),hits=0
    for(const [i,q] of pack.entries()){
      const hit=perfect||i%2===0
      if(hit)hits++
      state=tap(pack,state,hit,start+i*2000+1)
      assert.equal(Room.count(state),hits)
      assert.equal(game.valid(pack,clone(state)),true)
      state=next(pack,clone(state),start+i*2000+2)
      assert.equal(game.valid(pack,state),true)
    }
    assert.equal(state.phase,'done')
    assert.equal(Room.count(state),perfect?7:4)
    if(perfect){
      assert.equal(state.score,375)
      assert.equal(Room.names[Room.count(state)],'MAXI penthouse')
    }
    assert.equal(next(pack,state),state)
  }
})
test('Game uses a choice group and no hint board, typed guesses or submit button',async()=>{
  const html=await readFile(new URL('../maximalist/index.html',import.meta.url),'utf8')
  assert.match(html,/id="choices" role="group"/)
  assert.match(html,/Tap one answer/)
  assert.doesNotMatch(html,/id="(?:guess|answer|clues)"|>Submit<|five guesses|type="text"/i)
})
